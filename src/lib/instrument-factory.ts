/**
 * @fileOverview Центральная фабрика инструментов V19.6 — "Cabinet Emulation".
 * #ЗАЧЕМ: Реализация ПЛАНА №3503 (Часть 3 и 4). Улучшение гитарных тембров.
 * #ЧТО: Внедрена атака медиатора (12мс), затухание гармоник и эмуляция кабинета (2.8кГц).
 */

import { dbToGain } from './guitar-loudness';
import { MIXER_SETTINGS } from './mixer-settings';

// ───── AUDIT PATCH FLAGS ─────
const ENABLE_ROLE_BALANCE = true;
const ENABLE_NON_BASS_REVERB = false;
const ENABLE_RELEASE_CAP = true;
const ENABLE_FILTER_LFO = true;

// ───── DETERMINISM HELPERS ─────
const mulberry32 = (a: number) => () => {
  a |= 0; a = (a + 0x6D2B79F5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const hash32 = (...nums: number[]) => {
  let h = 0x811c9dc5;
  for (const n of nums) { h ^= (n | 0); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
};

const TEXTURE_SEED = 0x9E3779B9;
let instrumentCounter = 0;

// ───── VOICE TYPES & INTERFACES ─────
export interface ParamLink {
  src: AudioNode;
  param: AudioParam;
}

export interface VoiceRecord {
  nodes: AudioNode[] | null;
  paramLinks: ParamLink[] | null;
  voiceState: { node: GainNode; startTime: number } | null;
  disposed: boolean;
  type: string;
  role: string | null;
  instrumentId: string;
  expirationTime: number;
  hardStopTime?: number;
  ctx: AudioContext;
}

// ───── GLOBAL REGISTRY & LIMITS ─────
export let globalActiveVoices = new Set<VoiceRecord>();
let globalVoiceLimit = 128;
const fadingVoices = new Set<VoiceRecord>();

const STEAL_FADE_SEC = 0.005; 

const STEAL_PRIORITY: Record<string, number> = {
  'sparkle': 0,
  'sparkles': 0,
  'sfx': 0,
  'melody': 1,
  'drums': 1,
  'accompaniment': 2,
  'harmony': 2,
  'bass': 3,
  'pianoAccompaniment': 4
};

// ROLE HELPERS
const ROLE_ALIASES: Record<string, string> = {
  sparkle: 'sparkles', rhodes: 'pianoAccompaniment', piano: 'pianoAccompaniment'
};
const normalizeRole = (r?: string | null) => (r ? (ROLE_ALIASES[r] ?? r) : null);

export const hardKill = (v: VoiceRecord | any) => {
  if (!v) return;
  if (v.paramLinks) {
    v.paramLinks.forEach((link: ParamLink) => {
      try { link.src.disconnect(link.param); } catch (e) {}
    });
  }
  if (v.nodes) {
    v.nodes.forEach((n: AudioNode) => {
      try {
        if (n instanceof OscillatorNode || n instanceof AudioBufferSourceNode) { 
          n.onended = null; 
          n.stop(); 
        }
        n.disconnect();
      } catch (e) {}
    });
  }
  v.nodes = null; v.paramLinks = null; v.voiceState = null; v.instrumentId = null;
  v.disposed = true;
  fadingVoices.delete(v); globalActiveVoices.delete(v);
};

export const setGlobalVoiceLimit = (limit: number) => {
  if (isFinite(limit) && limit > 0) globalVoiceLimit = limit;
};

export const globalAllNotesOff = () => {
  Array.from(globalActiveVoices).forEach(v => deepCleanup(v, true));
  Array.from(fadingVoices).forEach(v => hardKill(v));
};

export const deepCleanup = (voiceRecord: VoiceRecord | any, immediate = false) => {
  if (!voiceRecord || voiceRecord.disposed) return;
  voiceRecord.disposed = true;
  globalActiveVoices.delete(voiceRecord);
  const gain: GainNode | null = voiceRecord.voiceState?.node ?? null;
  const ctx: AudioContext | null = voiceRecord.ctx ?? null;
  if (immediate || !gain || !ctx) { hardKill(voiceRecord); return; }
  const t = ctx.currentTime;
  const stopAt = t + STEAL_FADE_SEC;
  try {
    const g = gain.gain;
    const cur = g.value;
    g.cancelScheduledValues(t);
    g.setValueAtTime(cur, t);
    g.linearRampToValueAtTime(0.0001, stopAt);
  } catch (e) { hardKill(voiceRecord); return; }
  voiceRecord.nodes?.forEach((n: AudioNode) => {
    try {
      if (n instanceof OscillatorNode || n instanceof AudioBufferSourceNode) { 
        n.onended = null; 
        n.stop(stopAt + 0.002); 
      }
    } catch (e) {}
  });
  voiceRecord.hardStopTime = stopAt + 0.02;
  fadingVoices.add(voiceRecord);
};

export const collectExpiredVoices = (audioCtxTime: number) => {
  for (const v of fadingVoices) if (v.hardStopTime && v.hardStopTime <= audioCtxTime) hardKill(v);
  for (const voice of globalActiveVoices) {
    if (voice.expirationTime < audioCtxTime || voice.disposed) deepCleanup(voice, true);
  }
};

export const enforceVoiceLimit = () => {
  if (globalActiveVoices.size <= globalVoiceLimit) return;
  const toKillCount = globalActiveVoices.size - globalVoiceLimit;
  const allVoices = Array.from(globalActiveVoices).filter(v => !v.disposed);
  allVoices.sort((a, b) => {
    const prioA = STEAL_PRIORITY[a.role ?? a.type] ?? 1;
    const prioB = STEAL_PRIORITY[b.role ?? b.type] ?? 1;
    if (prioA !== prioB) return prioA - prioB;
    return (a.voiceState?.startTime ?? 0) - (b.voiceState?.startTime ?? 0);
  });
  const targets = allVoices.slice(0, toKillCount);
  targets.forEach(v => deepCleanup(v));
};

// ───── DSP HELPERS ─────
const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const getADSR = (p: any, params?: any) => {
  const a = p.adsr || p;
  let rawA = isFinite(params?.attack) ? params.attack : (isFinite(a.a) ? a.a : (isFinite(a.attack) ? a.attack : 0.01));
  let rawD = isFinite(params?.decay) ? params.decay : (isFinite(a.d) ? a.d : (isFinite(a.decay) ? a.decay : 0.1));
  let rawS = isFinite(params?.sustain) ? params.sustain : (isFinite(a.s) ? a.s : (isFinite(a.sustain) ? a.sustain : 0.7));
  let rawR = isFinite(params?.release) ? params.release : (isFinite(a.r) ? a.r : (isFinite(a.release) ? a.release : 0.3));
  return { a: rawA, d: rawD, s: rawS, r: rawR };
};

const waveCache = new WeakMap<AudioContext, Map<string, PeriodicWave>>();
const getCachedWave = (ctx: AudioContext, key: string, build: () => PeriodicWave): PeriodicWave => {
  let perCtx = waveCache.get(ctx);
  if (!perCtx) { perCtx = new Map(); waveCache.set(ctx, perCtx); }
  let wave = perCtx.get(key);
  if (!wave) { wave = build(); perCtx.set(key, wave); }
  return wave;
};

const getGuitarWave = (ctx: AudioContext, width: number): PeriodicWave =>
  getCachedWave(ctx, `g:${Math.round(width * 1e4) / 1e4}:v2`, () => {
    const real = new Float32Array(65), imag = new Float32Array(65);
    for (let n = 1; n < 65; n++) {
      let amplitude = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * width);
      if (n % 2 !== 0) amplitude *= 1.5;
      real[n] = amplitude;
    }
    return ctx.createPeriodicWave(real, imag);
  });

const getOrganWave = (ctx: AudioContext, drawbars: number[]): PeriodicWave =>
  getCachedWave(ctx, `o:${drawbars.join(',')}`, () => {
    const real = new Float32Array(17), imag = new Float32Array(17);
    const indices = [1, 3, 2, 4, 6, 8, 10, 12, 16];
    drawbars.forEach((v: number, i: number) => { if (v > 0) real[indices[i]] = v / 8; });
    return ctx.createPeriodicWave(real, imag);
  });

const curveCache = new Map<string, Float32Array>();
const DRIVE_REF_LEVEL = 0.45;
const shapeAt = (type: string, x: number, k: number) =>
  type === 'muff' ? Math.tanh(x * k) : x / (1 + k * Math.abs(x));

const getDriveCurve = (type: string, amount: number): Float32Array => {
  const q = Math.round(amount * 100) / 100;
  const key = `${type}:${q}:norm2`;
  const hit = curveCache.get(key); if (hit) return hit;
  const n = 4096, c = new Float32Array(n);
  const k = type === 'muff' ? 1 + q * 6 : q * 4;
  const refOut = shapeAt(type, DRIVE_REF_LEVEL, k);
  const norm = refOut > 1e-6 ? DRIVE_REF_LEVEL / refOut : 1;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = clamp(shapeAt(type, x, k) * norm, -1.5, 1.5);
  }
  curveCache.set(key, c);
  return c;
};

const noiseCache = new WeakMap<AudioContext, AudioBuffer>();
const getNoiseBuffer = (ctx: AudioContext): AudioBuffer => {
  const cached = noiseCache.get(ctx); if (cached) return cached;
  const len = Math.floor(ctx.sampleRate * 0.5);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const rand = mulberry32(TEXTURE_SEED); 
  for (let i = 0; i < len; i++) d[i] = rand() * 2 - 1;
  noiseCache.set(ctx, buf); return buf;
};

const irCache = new WeakMap<AudioContext, AudioBuffer>();
const getReverbIR = (ctx: AudioContext): AudioBuffer => {
  const cached = irCache.get(ctx); if (cached) return cached;
  const len = Math.floor(ctx.sampleRate * 1.2);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const rand = mulberry32(TEXTURE_SEED + ch); 
    for (let i = 0; i < len; i++) {
      const t = i / len;
      d[i] = (rand() * 2 - 1) * Math.pow(1 - t, 2.6);
    }
  }
  irCache.set(ctx, buf); return buf;
};

const transientCache = new WeakMap<AudioContext, Map<string, AudioBuffer>>();

const buildProceduralTransient = (ctx: AudioContext, name: string, variant: number): AudioBuffer => {
  const spec = name === 'key_click'
    ? { dur: 0.006, decay: 0.0012, ping: 4200, pingMix: 0.45 }
    : { dur: 0.012, decay: 0.0025, ping: 3200, pingMix: 0.30 };   // pick_strike, 12 мс на 3.2 кГц (ПЛАН №3503)
  const rand = mulberry32(hash32(TEXTURE_SEED, variant, name.length));
  const len = Math.max(8, Math.floor(ctx.sampleRate * spec.dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const t = i / ctx.sampleRate, env = Math.exp(-t / spec.decay);
    d[i] = ((rand() * 2 - 1) * (1 - spec.pingMix) + Math.sin(2 * Math.PI * spec.ping * t) * spec.pingMix) * env * 0.8;
  }
  return buf;
};

const getTransient = (ctx: AudioContext, name: string, variant: number): AudioBuffer => {
  let m = transientCache.get(ctx); if (!m) { m = new Map(); transientCache.set(ctx, m); }
  const key = `${name}:${variant}`;
  let b = m.get(key);
  if (!b) { b = buildProceduralTransient(ctx, name, variant); m.set(key, b); }
  return b;
};

const BASS_PURITY_CHAIN = true;
const SUB_MIN_HZ = 35;

const readCutoff = (v: any): number | null => {
  if (typeof v === 'number' && isFinite(v) && v > 0) return v;
  if (v && typeof v === 'object' && isFinite(v.cutoff) && v.cutoff > 0) return v.cutoff;
  return null;
};
const resolveBaseCutoff = (p: any): number =>
  readCutoff(p?.post?.lpf) ?? readCutoff(p?.lpf) ?? readCutoff(p?.filter) ?? 2000;

const resolveQ = (p: any): number => {
  const q = (typeof p?.lpf === 'object' ? p.lpf.q : undefined) ?? p?.filter?.q ?? p?.post?.q;
  return isFinite(q) ? clamp(q, 0.0001, 12) : 0.7;
};

const RELEASE_CAP_DESKTOP: Record<string, number> = { guitar: 1.6, organ: 0.35, synth: 2.6, bass: 1.2 };
const RELEASE_CAP_MOBILE:  Record<string, number> = { guitar: 0.9, organ: 0.25, synth: 1.6, bass: 0.8 };

const createIndependentVoice = (
  ctx: AudioContext,
  type: string,
  preset: any,
  output: AudioNode,
  midi: number,
  when: number,
  velocity: number,
  duration: number,
  instrumentId: string,
  sharedDelayNode: AudioNode | null = null,
  eventParams: any = null,
  tempo: number = 72,
  role: string | null = null,
  extras?: { rand?: () => number; vibBus?: AudioNode; lfoBus?: AudioNode } 
) => {
  enforceVoiceLimit();

  const f0 = midiToHz(midi);
  const adsr = getADSR(preset, eventParams);
  const now = Math.max(when, ctx.currentTime);
  const rand = extras?.rand ?? Math.random; 

  const isEcho = eventParams?.isEcho === true;
  const isPhaseLocked = (type === 'bass' && preset.phaseLock !== false);
  
  const humanizeCents = preset.humanize?.pitchCents || 0;
  const randomDetune = (rand() * 2 - 1) * humanizeCents;
  
  let peak = velocity * (isEcho ? 0.65 : (type === 'bass' ? 1.15 : 0.82));

  const voiceGain = ctx.createGain();
  const nodes: AudioNode[] = [voiceGain];
  const paramLinks: { src: AudioNode; param: AudioParam }[] = [];

  const MIN_EVENT = 0.002;
  const dur = Math.max(duration, 0.02);
  const rawAttack = isPhaseLocked ? 0.002 : adsr.a;
  const attackTime = clamp(Math.min(rawAttack, dur * 0.4), type === 'bass' ? 0.005 : 0.001, 8);
  const decayTau = Math.max(adsr.d / 3, 0.001);
  const noteOffTime = now + Math.max(dur, attackTime + MIN_EVENT);
  const releaseStart = Math.max(noteOffTime, now + attackTime + MIN_EVENT);

  const capTable = globalActiveVoices.size > globalVoiceLimit * 0.5 ? RELEASE_CAP_MOBILE : RELEASE_CAP_DESKTOP;
  const releaseTime = ENABLE_RELEASE_CAP ? Math.min(adsr.r, capTable[type] ?? 2.0) : adsr.r;
  const releaseTau = Math.max(releaseTime / 3, 0.02);
  const expirationTime = releaseStart + releaseTau * 5 + 0.03;

  const balanceKey = (ENABLE_ROLE_BALANCE ? (normalizeRole(role) ?? type) : type);
  const roleMult = (MIXER_SETTINGS.roleBalance as any)[balanceKey] ?? 1.0;
  const level = clamp(peak * roleMult, 0, 1.5);

  const oscs: OscillatorNode[] = [];
  let primarySource: OscillatorNode | null = null;

  if (type === 'guitar') {
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(getGuitarWave(ctx, preset.osc?.width || 0.45));
    osc.frequency.setValueAtTime(f0, now);
    osc.detune.setValueAtTime(randomDetune, now);
    osc.connect(voiceGain);
    osc.start(now);
    osc.stop(expirationTime);
    nodes.push(osc);
    oscs.push(osc);
    primarySource = osc;
  } else if (type === 'organ') {
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(getOrganWave(ctx, preset.drawbars || [8, 0, 0, 0, 0, 0, 0, 0, 0]));
    osc.frequency.setValueAtTime(f0, now);
    osc.detune.setValueAtTime(randomDetune, now);
    osc.connect(voiceGain);
    osc.start(now);
    osc.stop(expirationTime);
    nodes.push(osc);
    oscs.push(osc);
    primarySource = osc;
  } else {
    const rawOscs = preset.oscs || preset.osc || [{ type: 'sine', gain: 0.5 }];
    const oscDefs = Array.isArray(rawOscs) ? rawOscs : [rawOscs];
    
    oscDefs.forEach((o: any, idx: number) => {
      const osc = ctx.createOscillator();
      const validTypes = ['sine', 'square', 'sawtooth', 'triangle'];
      osc.type = validTypes.includes(o.type) ? o.type : 'sine';
      osc.frequency.setValueAtTime(f0 * Math.pow(2, o.octave || 0), now);
      const totalDetune = (o.detune || 0) + randomDetune;
      osc.detune.setValueAtTime(totalDetune, now);
      const g = ctx.createGain();
      g.gain.value = o.gain ?? 0.5;
      osc.connect(g).connect(voiceGain);
      osc.start(now);
      osc.stop(expirationTime);
      nodes.push(osc, g);
      oscs.push(osc);
      if (idx === 0) primarySource = osc;
    });

    if (type === 'bass' && preset.sub?.on) {
      const subHz = f0 * Math.pow(2, preset.sub.octave ?? -1);
      if (subHz >= SUB_MIN_HZ) {
        const subOsc = ctx.createOscillator();
        subOsc.type = preset.sub.type || 'sine';
        subOsc.frequency.setValueAtTime(subHz, now);
        subOsc.detune.setValueAtTime(randomDetune, now);
        const sg = ctx.createGain();
        sg.gain.value = preset.sub.gain ?? 0.5;
        subOsc.connect(sg).connect(voiceGain);
        subOsc.start(now);
        subOsc.stop(expirationTime);
        nodes.push(subOsc, sg);
        oscs.push(subOsc);
      }
    }
  }

  if (extras?.vibBus && preset.vibrato) {
    const vg = ctx.createGain();
    // #ЗАЧЕМ: ПЛАН №3503. Лимит глубины и задержка для гитары.
    const vDepth = type === 'guitar' ? clamp(preset.vibrato.depthCents ?? 0, 0, 6) : (preset.vibrato.depthCents ?? 0);
    const vDelay = type === 'guitar' ? Math.max(preset.vibrato.delay ?? 0.3, 0.5) : (preset.vibrato.delay ?? 0.3);
    
    vg.gain.setValueAtTime(0, now);
    vg.gain.linearRampToValueAtTime(vDepth, now + vDelay);
    extras.vibBus.connect(vg);
    oscs.forEach(o => {
      vg.connect(o.detune);
      paramLinks.push({ src: vg, param: o.detune });
    });
    nodes.push(vg);
  }

  let chainHead: AudioNode = voiceGain;
  const driveAmount = (eventParams?.drive ?? preset.drive?.amount ?? 0);
  const driveType = preset.drive?.type || 'soft';

  if (driveAmount > 0.01) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = getDriveCurve(driveType, driveAmount);
    shaper.oversample = '2x';
    chainHead.connect(shaper);
    chainHead = shaper;
    nodes.push(shaper);
  }

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const baseCutoff = resolveBaseCutoff(preset);
  filter.Q.value = resolveQ(preset);
  const NYQUIST_SAFE = Math.min(16000, ctx.sampleRate * 0.45);
  let finalCutoff = baseCutoff;
  const isBassVoice = type === 'bass';
  if (isBassVoice) {
    const kt = preset.filter?.keyTrack;
    if (kt) finalCutoff *= Math.pow(2, (midi - 36) * kt / 12);
  } else {
    const kt = preset.lpf?.keyTrack ?? preset.filter?.keyTrack ?? 0.5;
    finalCutoff = baseCutoff * Math.pow(2, (midi - 60) * kt / 12);
  }
  finalCutoff = clamp(finalCutoff, 60, NYQUIST_SAFE);

  if (isBassVoice) {
    filter.frequency.setValueAtTime(finalCutoff, now);
    filter.frequency.setTargetAtTime(finalCutoff * 0.6, now + 0.3, 1.2);
  } else if (type === 'guitar') {
    // #ЗАЧЕМ: ПЛАН №3503. Pluck Harmonic Decay.
    filter.frequency.setValueAtTime(finalCutoff, now);
    filter.frequency.setTargetAtTime(finalCutoff * 0.45, now + 0.01, 0.5); 
  } else {
    filter.frequency.value = finalCutoff;
  }

  if (extras?.lfoBus) {
    extras.lfoBus.connect(filter.frequency);
    paramLinks.push({ src: extras.lfoBus, param: filter.frequency });
  }

  chainHead.connect(filter);
  chainHead = filter;
  nodes.push(filter);

  // ───── TRANSIENT INJECTION (PLAN №3503) ─────
  const trAmount = preset.attackTransient ?? 0;
  const overQuota = globalActiveVoices.size > 0.8 * globalVoiceLimit;
  if (trAmount > 0.01 && !overQuota) {
      const name = type === 'organ' ? 'key_click' : 'pick_strike';
      const variant = Math.floor(rand() * 3);
      const ts = ctx.createBufferSource();
      ts.buffer = getTransient(ctx, name, variant);
      ts.playbackRate.value = 0.97 + rand() * 0.06;
      const tg = ctx.createGain();
      tg.gain.value = trAmount * (0.4 + 0.6 * velocity);
      ts.connect(tg).connect(output);
      ts.start(now);
      nodes.push(ts, tg);
  }

  chainHead.connect(output);
  
  voiceGain.gain.setValueAtTime(0, now);
  voiceGain.gain.linearRampToValueAtTime(level, now + attackTime);
  voiceGain.gain.setTargetAtTime(level * adsr.s, now + attackTime, decayTau);
  voiceGain.gain.setTargetAtTime(0.0001, releaseStart, releaseTau);

  const record: VoiceRecord = {
    nodes,
    paramLinks,
    voiceState: { node: voiceGain, startTime: now },
    disposed: false,
    type,
    role: balanceKey,
    instrumentId,
    expirationTime,
    ctx
  };

  if (primarySource) {
    primarySource.onended = () => {
      if (primarySource) primarySource.onended = null;
      deepCleanup(record, true);
    };
  }

  globalActiveVoices.add(record);
  return record; 
};

export interface InstrumentAPI {
  connect: (dest?: AudioNode) => void;
  disconnect: () => void;
  noteOn: (midi: number, when?: number, velocity?: number, duration?: number, params?: any) => void;
  allNotesOff: () => void;
  setPreset: (p: any) => void;
  setVolume: (level: number) => void;
  setPan: (pan: number) => void; 
  dispose: () => void;
  readonly preset: any;
}

const HPF_BY_TYPE: Record<string, number> = { bass: 35, guitar: 80, organ: 60, synth: 120 };

export async function buildMultiInstrument(ctx: AudioContext, {
  type = 'synth',
  preset = {} as any,
  output = ctx.destination,
  role = null,
  seed 
}: { type?: string, preset?: any, output?: AudioNode, role?: string | null, seed?: number } = {}): Promise<InstrumentAPI> {
  
  const instSeed = isFinite(seed as number)
    ? hash32(seed as number, instrumentCounter++)
    : (Math.random() * 4294967296) >>> 0;
  const instrumentId = `inst_${instSeed.toString(36)}`;
  let noteCounter = 0;

  let currentPreset = { ...preset };
  const instrumentGain = ctx.createGain();
  instrumentGain.gain.setValueAtTime(isFinite(currentPreset.volume) ? currentPreset.volume : 0.7, ctx.currentTime);

  let currentOut: AudioNode = output;
  let destroyed = false;

  const panner = ctx.createStereoPanner();
  const hpf = ctx.createBiquadFilter();
  hpf.type = 'highpass';
  const mudCut = ctx.createBiquadFilter();
  
  // #ЗАЧЕМ: ПЛАН №3503 (Часть 4). Эмуляция кабинета для электрогитар.
  const cabFilter = ctx.createBiquadFilter();

  const pure = (BASS_PURITY_CHAIN && type === 'bass') ? currentPreset : null;

  const comp = pure?.comp ? ctx.createDynamicsCompressor() : null;
  const makeup = (comp && isFinite(pure?.comp?.makeup)) ? ctx.createGain() : null;
  const applyComp = (p: any) => {
    if (!comp || !p?.comp) return;
    comp.threshold.value = p.comp.threshold ?? -22;
    comp.ratio.value = p.comp.ratio ?? 2;
    comp.attack.value = p.comp.attack ?? 0.01;
    comp.release.value = p.comp.release ?? 0.2;
    comp.knee.value = 6;
    if (makeup) makeup.gain.value = dbToGain(p.comp.makeup ?? 0);
  };
  applyComp(pure);

  const eqNodes: BiquadFilterNode[] = [];

  const resolveHpf = (p: any): number => {
    const override = p?.post?.hpf ?? p?.hpf;
    if (isFinite(override) && override >= 0) return override;
    return HPF_BY_TYPE[type] ?? 80;
  };

  const applyTone = (p: any) => {
    const now = ctx.currentTime;
    const acoustic = type === 'guitar';
    mudCut.type = 'peaking';
    mudCut.frequency.setTargetAtTime(400, now, 0.03);
    mudCut.Q.setTargetAtTime(acoustic ? 2.0 : 1.0, now, 0.03);
    mudCut.gain.setTargetAtTime(acoustic ? -6.0 : (type === 'bass' ? 0 : -3.5), now, 0.03);
    hpf.frequency.setTargetAtTime(resolveHpf(p), now, 0.03);

    // #ЗАЧЕМ: ПЛАН №3503. Эмуляция гитарного кабинета.
    // Электрогитары получают "рык" на 2.8кГц (+4дБ), остальные — нейтральны.
    const isElectricGuitar = type === 'guitar' && (p.drive?.amount > 0 || p.drive?.type);
    if (isElectricGuitar) {
        cabFilter.type = 'peaking';
        cabFilter.frequency.setTargetAtTime(2800, now, 0.03);
        cabFilter.Q.setTargetAtTime(1.2, now, 0.03);
        cabFilter.gain.setTargetAtTime(4.0, now, 0.03);
    } else {
        cabFilter.gain.setTargetAtTime(0, now, 0.03);
    }
  };
  applyTone(currentPreset);

  const convolver = (ENABLE_NON_BASS_REVERB && type !== 'bass') ? ctx.createConvolver() : null;
  const reverbWet = convolver ? ctx.createGain() : null;
  let reverbActive = false;

  if (convolver && reverbWet) {
    convolver.buffer = getReverbIR(ctx);
    convolver.connect(reverbWet);
  }

  const applyReverb = (p: any) => {
    if (!convolver || !reverbWet) return;
    const mix = p?.reverb?.mix ?? 0;
    const want = mix > 0.01;
    reverbWet.gain.setTargetAtTime(want ? mix : 0, ctx.currentTime, 0.05);
    if (want && !reverbActive) {
      mudCut.connect(convolver);
      reverbWet.connect(currentOut);
      reverbActive = true;
    } else if (!want && reverbActive) {
      try { mudCut.disconnect(convolver); } catch {}
      try { reverbWet.disconnect(currentOut); } catch {}
      reverbActive = false;
    }
  };
  applyReverb(currentPreset);

  let vibBus: GainNode | null = null;
  let vibLfo: OscillatorNode | null = null;
  const ensureVibrato = (p: any) => {
    if (!p?.vibrato || (p.vibrato.depthCents ?? 0) <= 0) return null;
    if (!vibBus) {
      vibLfo = ctx.createOscillator();
      vibBus = ctx.createGain();
      vibLfo.frequency.setValueAtTime(p.vibrato.rate ?? 5, ctx.currentTime);
      vibLfo.connect(vibBus);
      vibLfo.start();
    } else if (vibLfo) {
      vibLfo.frequency.setTargetAtTime(p.vibrato.rate ?? 5, ctx.currentTime, 0.05);
    }
    return vibBus;
  };

  let lfoBus: GainNode | null = null;
  let lfoOsc: OscillatorNode | null = null;
  const ensureLfo = (p: any) => {
    if (!ENABLE_FILTER_LFO) return null;
    const l = p?.lfo || p?.post?.lfo;
    if (!l || (l.amount ?? 0) <= 0.01) return null;
    if (!lfoBus) {
      lfoOsc = ctx.createOscillator();
      lfoBus = ctx.createGain();
      lfoOsc.type = l.type || 'sine';
      lfoOsc.frequency.setValueAtTime(l.rate ?? 0.4, ctx.currentTime);
      lfoBus.gain.setValueAtTime(l.amount, ctx.currentTime);
      lfoOsc.connect(lfoBus);
      lfoOsc.start();
    } else if (lfoOsc) {
      lfoOsc.type = l.type || 'sine';
      lfoOsc.frequency.setTargetAtTime(l.rate ?? 0.4, ctx.currentTime, 0.05);
      lfoBus.setTargetAtTime(l.amount, ctx.currentTime, 0.05);
    }
    return lfoBus;
  };

  let head: AudioNode = instrumentGain;
  if (comp) { head.connect(comp); head = comp; }
  if (makeup) { head.connect(makeup); head = makeup; }
  head.connect(hpf);
  hpf.connect(mudCut);
  
  // #ЗАЧЕМ: ПЛАН №3503. Сигнальная цепь кабинета.
  mudCut.connect(cabFilter);
  let tail: AudioNode = cabFilter;
  
  eqNodes.forEach(n => { tail.connect(n); tail = n; });
  tail.connect(panner);
  panner.connect(currentOut);

  const sharedDelay = ctx.createDelay(2.0);
  const feedback = ctx.createGain();
  const delayMix = ctx.createGain();
  sharedDelay.connect(feedback); feedback.connect(sharedDelay);
  sharedDelay.connect(delayMix); delayMix.connect(panner);
  
  const updateFX = () => {
    const now = ctx.currentTime;
    sharedDelay.delayTime.setTargetAtTime(currentPreset.delay?.time || 0.4, now, 0.1);
    feedback.gain.setTargetAtTime(currentPreset.delay?.fb || 0.3, now, 0.1);
    delayMix.gain.setTargetAtTime(currentPreset.delay?.mix || 0, now, 0.1);
  };
  updateFX();

  const killOwn = (immediate: boolean) => {
    Array.from(globalActiveVoices).filter(v => v.instrumentId === instrumentId).forEach(v => deepCleanup(v, immediate));
    Array.from(fadingVoices).filter(v => v.instrumentId === instrumentId).forEach(v => hardKill(v));
  };
  
  const routeTo = (dest: AudioNode) => {
    if (destroyed || dest === currentOut) return;
    try { panner.disconnect(currentOut); } catch {}
    if (reverbActive) { try { reverbWet.disconnect(currentOut); } catch {} }
    currentOut = dest;
    panner.connect(currentOut);
    if (reverbActive && reverbWet) reverbWet.connect(currentOut);
  };

  return {
    get preset() { return currentPreset; },
    noteOn: (midi, when = ctx.currentTime, velocity = 1.0, duration = 1.0, params = null) => {
      if (destroyed) return;
      const noteSeed = hash32(instSeed, noteCounter++, midi, params?.tick ?? 0);
      const rand = mulberry32(noteSeed);
      createIndependentVoice(ctx, type, currentPreset, instrumentGain, midi, when, velocity, duration,
        instrumentId, sharedDelay, params, params?.tempo || 72,
        normalizeRole(params?.role ?? role ?? null), 
        { rand, vibBus: ensureVibrato(currentPreset), lfoBus: ensureLfo(currentPreset) });
    },
    allNotesOff: () => killOwn(false),
    setPreset: (p) => {
      const prevVolume = currentPreset?.volume;
      currentPreset = { ...p };
      const vol = isFinite(p?.volume) ? p.volume : (isFinite(prevVolume) ? prevVolume : 0.7);
      instrumentGain.gain.setTargetAtTime(vol, ctx.currentTime, 0.05);
      applyTone(currentPreset);
      applyReverb(currentPreset);
      updateFX();
      applyComp(p);
    },
    setVolume: (v) => { instrumentGain.gain.setTargetAtTime(clamp(v, 0, 1), ctx.currentTime, 0.02); },
    setPan: (pan) => { panner.pan.setTargetAtTime(clamp(pan, -1, 1), ctx.currentTime, 0.02); },
    dispose: () => {
      destroyed = true;
      killOwn(true);
      [vibLfo, lfoOsc].forEach(osc => { try { osc?.stop(); } catch(e) {} });
      [instrumentGain, hpf, mudCut, cabFilter, panner, sharedDelay, feedback, delayMix,
       comp, makeup, convolver, reverbWet, ...eqNodes, vibBus, lfoBus].forEach(n => n?.disconnect());
      currentOut = null as any;
    },
    disconnect: () => { 
      [instrumentGain, hpf, mudCut, cabFilter, panner, sharedDelay, feedback, delayMix,
       comp, makeup, convolver, reverbWet, ...eqNodes, vibBus, lfoBus].forEach(n => n?.disconnect()); 
    },
    connect: (dest) => routeTo(dest || output)
  };
}
