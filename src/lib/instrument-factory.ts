/**
 * @fileOverview Центральная фабрика инструментов V30.0 — "Eternal Stability Standard".
 * @version V30.0
 * 
 * #ЗАЧЕМ: Ликвидация утечек памяти в графе Web Audio при длительной игре (PLAN №3950).
 * - Внедрен реестр paramLinks/nodeLinks для разрыва входящих связей (LFO/Buses).
 * - Оптимизирована итерация (удален Array.from) для снижения GC Churn.
 * - Устранено удержание AudioContext через мертвые замыкания.
 */

import { dbToGain } from './guitar-loudness';
import { MIXER_SETTINGS } from './mixer-settings';

// ───── TYPES ─────

type ParamLink = { src: AudioNode; param: AudioParam };
type NodeLink = { src: AudioNode; dest: AudioNode };

type VoiceRecord = {
  nodes: AudioNode[];
  paramLinks: ParamLink[];
  nodeLinks: NodeLink[];
  voiceState: { node: GainNode; startTime: number };
  disposed: boolean;
  type: string;
  role: string | null;
  instrumentId: string;
  expirationTime: number;
  ctx: AudioContext;
  hardStopTime?: number;
  hardKilled?: boolean;
};

// ───── GLOBAL STATE & LIMITS ─────

export const globalActiveVoices = new Set<VoiceRecord>();
export const fadingVoices = new Set<VoiceRecord>();
let globalVoiceLimit = 128;
const MAX_MELODY_VOICES = 32;

const STEAL_FADE_SEC = 0.25; 
const TEXTURE_SEED = 0x9E3779B9;
let instrumentCounter = 0;

const VALID_OSC_TYPES = ['sine', 'square', 'sawtooth', 'triangle'];

// #ЗАЧЕМ: Флаги оптимизации для стабильности.
const ENABLE_RELEASE_CAP = true;
const RELEASE_CAP_DESKTOP: Record<string, number> = { guitar: 2.5, organ: 1.0, synth: 3.5, bass: 1.2 };
const RELEASE_CAP_MOBILE:  Record<string, number> = { guitar: 1.5, organ: 0.6, synth: 2.0, bass: 0.8 };

const STEAL_PRIORITY: Record<string, number> = {
  'sparkle': 0,
  'sparkles': 0,
  'sfx': 0,
  'accompaniment': 1,
  'harmony': 1,
  'pianoAccompaniment': 1,
  'bass': 2,
  'melody': 3,
  'drums': 3
};

const ROLE_ALIASES: Record<string, string> = {
  sparkle: 'sparkles', rhodes: 'pianoAccompaniment', piano: 'pianoAccompaniment'
};

// ───── MATH & PRNG ─────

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

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const normalizeRole = (r?: string | null) => (r ? (ROLE_ALIASES[r] ?? r) : null);

// ───── DSP HELPERS ─────

const curveCache = new Map<string, Float32Array>();
const MAX_CURVES = 64; 
const DRIVE_REF_LEVEL = 0.45;

const shapeAt = (type: string, x: number, k: number) => {
    if (type === 'muff') return Math.tanh(x * k);
    return x / (1 + k * Math.abs(x));
};

const getDriveCurve = (type: string, amount: number): Float32Array => {
    const q = Math.round(amount * 100) / 100;
    const key = `${type}:${q}:v30`;
    const hit = curveCache.get(key); if (hit) return hit;
    
    if (curveCache.size >= MAX_CURVES) {
        const first = curveCache.keys().next().value;
        if (first) curveCache.delete(first);
    }

    const n = 4096, c = new Float32Array(n);
    const k = type === 'muff' ? 1 + q * 6 : q * 4;
    const refOut = shapeAt(type, DRIVE_REF_LEVEL, k);
    const norm = Math.abs(refOut) > 1e-6 ? DRIVE_REF_LEVEL / refOut : 1;
    
    for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        c[i] = clamp(shapeAt(type, x, k) * norm, -1.5, 1.5);
    }
    curveCache.set(key, c);
    return c;
};

// ───── PURGE & CLEANUP ─────

export const hardKill = (v: VoiceRecord) => {
  if (!v || v.hardKilled) return;
  v.hardKilled = true;
  
  // 1. Разрыв внешних связей (КРАЙНЕ ВАЖНО для памяти)
  if (v.paramLinks) {
    for (const link of v.paramLinks) {
      try { link.src.disconnect(link.param); } catch (e) {}
    }
  }
  if (v.nodeLinks) {
    for (const link of v.nodeLinks) {
      try { link.src.disconnect(link.dest); } catch (e) {}
    }
  }

  // 2. Уничтожение внутренних узлов
  if (v.nodes) {
    for (const n of v.nodes) {
      try {
        if (n instanceof OscillatorNode || n instanceof AudioBufferSourceNode) {
          n.onended = null;
          try { n.stop(); } catch(e) {}
        }
        n.disconnect();
      } catch (e) {}
    }
  }
  
  // 3. Обнуление ссылок
  v.nodes = []; 
  v.paramLinks = []; 
  v.nodeLinks = [];
  v.voiceState = null as any; 
  v.instrumentId = '';
  v.disposed = true;

  fadingVoices.delete(v); 
  globalActiveVoices.delete(v);
};

export const setGlobalVoiceLimit = (limit: number) => {
  if (isFinite(limit) && limit > 0) globalVoiceLimit = limit;
};

export const globalAllNotesOff = () => {
  for (const v of globalActiveVoices) hardKill(v);
  for (const v of fadingVoices) hardKill(v);
};

export const globalPurge = () => {
    globalAllNotesOff();
    curveCache.clear();
    instrumentCounter = 0;
};

export const deepCleanup = (voiceRecord: VoiceRecord, immediate = false) => {
  if (!voiceRecord || voiceRecord.disposed) return;
  
  if (immediate || !voiceRecord.voiceState?.node || !voiceRecord.ctx || voiceRecord.ctx.state === 'closed') { 
    hardKill(voiceRecord); 
    return; 
  }

  voiceRecord.disposed = true;
  globalActiveVoices.delete(voiceRecord);
  
  const gain = voiceRecord.voiceState.node;
  const t = voiceRecord.ctx.currentTime;
  const stopAt = t + STEAL_FADE_SEC;
  
  try {
    const cur = gain.gain.value;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(cur, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
  } catch (e) { 
    hardKill(voiceRecord); 
    return; 
  }
  
  if (voiceRecord.nodes) {
    for (const n of voiceRecord.nodes) {
      if (n instanceof OscillatorNode || n instanceof AudioBufferSourceNode) { 
        try {
          n.onended = null; 
          n.stop(stopAt + 0.005); 
        } catch(e) {}
      }
    }
  }
  
  voiceRecord.hardStopTime = stopAt + 0.01;
  fadingVoices.add(voiceRecord);
};

export const collectExpiredVoices = (audioCtxTime: number) => {
  // Используем for...of для исключения аллокаций Array.from каждые 100мс
  for (const v of fadingVoices) {
    if (v.hardStopTime && v.hardStopTime <= audioCtxTime) {
      hardKill(v);
    }
  }

  for (const voice of globalActiveVoices) {
    if (voice.expirationTime <= audioCtxTime || voice.disposed) {
      deepCleanup(voice, true);
    }
  }
};

export const enforceVoiceLimit = () => {
  if (globalActiveVoices.size <= globalVoiceLimit) return;

  const allLive = Array.from(globalActiveVoices).filter(v => !v.disposed);
  
  const melodies = allLive.filter(v => v.role === 'melody');
  const others = allLive.filter(v => v.role !== 'melody');

  if (melodies.length > MAX_MELODY_VOICES) {
    const toKill = melodies.length - MAX_MELODY_VOICES;
    melodies.sort((a, b) => (a.voiceState?.startTime ?? 0) - (b.voiceState?.startTime ?? 0));
    for (let i = 0; i < toKill; i++) deepCleanup(melodies[i]);
  }

  const remainingGlobalLimit = Math.max(32, globalVoiceLimit - melodies.length);
  if (others.length > remainingGlobalLimit) {
      const toKill = others.length - remainingGlobalLimit;
      others.sort((a, b) => {
          const prioA = STEAL_PRIORITY[a.role ?? a.type] ?? 1;
          const prioB = STEAL_PRIORITY[b.role ?? b.type] ?? 1;
          if (prioA !== prioB) return prioA - prioB;
          return (a.voiceState?.startTime ?? 0) - (b.voiceState?.startTime ?? 0);
      });
      for (let i = 0; i < toKill; i++) deepCleanup(others[i]);
  }
};

// ───── INSTRUMENT LOGIC ─────

const getADSR = (p: any, params?: any) => {
  const a = p.adsr || p;
  let rawA = isFinite(params?.attack) ? params.attack : (isFinite(a.a) ? a.a : (isFinite(a.attack) ? a.attack : 0.01));
  let rawD = isFinite(params?.decay) ? params.decay : (isFinite(a.d) ? a.d : (isFinite(a.decay) ? a.decay : 0.1));
  let rawS = isFinite(params?.sustain) ? params.sustain : (isFinite(a.s) ? a.s : (isFinite(a.sustain) ? a.sustain : 0.7));
  let rawR = isFinite(params?.release) ? params.release : (isFinite(a.r) ? a.r : (isFinite(a.release) ? a.release : 0.3));
  return { a: rawA, d: rawD, s: rawS, r: rawR };
};

const resolveBaseCutoff = (p: any): number => {
    if (typeof p?.lpf === 'number') return p.lpf;
    return p?.lpf?.cutoff ?? p?.filter?.cutoff ?? 2000;
};

const resolveQ = (p: any): number => {
    return p?.lpf?.q ?? p?.filter?.q ?? 0.7;
};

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
  const humanizeCents = preset.humanize?.pitchCents || 0;
  const randomDetune = (rand() * 2 - 1) * humanizeCents;
  
  const balanceKey = (normalizeRole(role) ?? type);
  const isMelody = balanceKey === 'melody';

  let activeDur = duration;
  let releaseTime = adsr.r;
  let releaseTau = Math.max(releaseTime / 3, 0.02);

  if (isMelody) {
      activeDur = Math.min(duration, 2.0);
      releaseTime = 1.0;
      releaseTau = 0.3; 
  }

  const MIN_EVENT = 0.002;
  const attackTime = clamp(Math.min(adsr.a, activeDur * 0.4), type === 'bass' ? 0.005 : 0.001, 8);
  const decayTau = Math.max(adsr.d / 3, 0.001);
  const noteOffTime = now + Math.max(activeDur, attackTime + MIN_EVENT);
  const releaseStart = Math.max(noteOffTime, now + attackTime + MIN_EVENT);

  const capTable = globalActiveVoices.size > 100 ? RELEASE_CAP_MOBILE : RELEASE_CAP_DESKTOP;
  const cappedRelease = ENABLE_RELEASE_CAP ? Math.min(releaseTime, capTable[type] ?? 4.0) : releaseTime;
  const expirationTime = releaseStart + releaseTau * 5 + 0.1;

  const roleMult = (MIXER_SETTINGS.roleBalance as any)[balanceKey] ?? 1.0;
  let peak = velocity * (isEcho ? 0.65 : 0.45);
  const level = clamp(peak * roleMult, 0, 1.5);

  const voiceGain = ctx.createGain();
  const nodes: AudioNode[] = [voiceGain];
  const paramLinks: ParamLink[] = [];
  const nodeLinks: NodeLink[] = [];

  const oscs: OscillatorNode[] = [];
  let primarySource: any = null;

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
    osc.setPeriodicWave(getOrganWave(ctx, preset.drawbars || [0, 8, 8, 0, 0, 0, 0, 0, 0]));
    osc.frequency.setValueAtTime(f0, now);
    osc.detune.setValueAtTime(randomDetune, now);
    osc.connect(voiceGain);
    osc.start(now);
    osc.stop(expirationTime);
    nodes.push(osc);
    oscs.push(osc);
    primarySource = osc;
  } else {
    const rawOscs = preset.oscs || preset.osc || [{ type: 'sawtooth', gain: 0.5 }];
    const oscDefs = Array.isArray(rawOscs) ? rawOscs : [rawOscs];
    
    oscDefs.forEach((o: any, idx: number) => {
      const osc = ctx.createOscillator();
      const typeStr = String(o.type || 'sawtooth').toLowerCase();
      osc.type = VALID_OSC_TYPES.includes(typeStr) ? (typeStr as OscillatorType) : 'sawtooth';
      
      osc.frequency.setValueAtTime(f0 * Math.pow(2, o.octave || 0), now);
      osc.detune.setValueAtTime((o.detune || 0) + randomDetune, now);
      const g = ctx.createGain();
      g.gain.value = o.gain ?? 0.5;
      osc.connect(g).connect(voiceGain);
      osc.start(now);
      osc.stop(expirationTime);
      nodes.push(osc, g);
      oscs.push(osc);
      if (idx === 0) primarySource = osc;
    });
  }

  // Подключение внешних шин (LFO/Vib) с регистрацией для очистки
  if (extras?.vibBus) {
      const vg = ctx.createGain();
      vg.gain.value = preset.vibrato?.depthCents || 0;
      extras.vibBus.connect(vg);
      for (const o of oscs) vg.connect(o.detune);
      nodes.push(vg);
      nodeLinks.push({ src: extras.vibBus, dest: vg });
  }

  let chainHead: AudioNode = voiceGain;
  const driveAmount = type === 'bass' ? 0 : (eventParams?.drive ?? preset.drive?.amount ?? 0);
  if (driveAmount > 0.01) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = getDriveCurve(preset.drive?.type || 'soft', driveAmount);
    shaper.oversample = '2x';
    chainHead.connect(shaper);
    chainHead = shaper;
    nodes.push(shaper);
  }

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const baseCutoff = resolveBaseCutoff(preset);
  filter.Q.value = resolveQ(preset);
  let finalCutoff = baseCutoff * Math.pow(2, (midi - 60) * 0.5 / 12);
  filter.frequency.value = clamp(finalCutoff, 60, 16000);

  if (extras?.lfoBus) {
      extras.lfoBus.connect(filter.frequency);
      paramLinks.push({ src: extras.lfoBus, param: filter.frequency });
  }

  chainHead.connect(filter);
  chainHead = filter;
  nodes.push(filter);

  chainHead.connect(output);
  
  voiceGain.gain.setValueAtTime(0.0001, now);
  voiceGain.gain.linearRampToValueAtTime(level, now + attackTime);
  voiceGain.gain.setTargetAtTime(level * adsr.s, now + attackTime, decayTau);
  voiceGain.gain.setTargetAtTime(0.0001, releaseStart, releaseTau);

  const record: VoiceRecord = {
    nodes, paramLinks, nodeLinks, voiceState: { node: voiceGain, startTime: now },
    disposed: false, type, role: balanceKey, instrumentId, expirationTime, ctx
  };

  if (primarySource) {
    primarySource.onended = () => deepCleanup(record, true);
  }

  globalActiveVoices.add(record);
  return record; 
};

const getGuitarWave = (ctx: AudioContext, width: number): PeriodicWave =>
  getCachedWave(ctx, `g:${Math.round(width * 1e4) / 1e4}:v25`, () => {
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

const getCachedWave = (ctx: AudioContext, key: string, build: () => PeriodicWave): PeriodicWave => {
  let perCtx = waveCache.get(ctx);
  if (!perCtx) { perCtx = new Map(); waveCache.set(ctx, perCtx); }
  let wave = perCtx.get(key);
  if (!wave) { wave = build(); perCtx.set(key, wave); }
  return wave;
};

const waveCache = new WeakMap<AudioContext, Map<string, PeriodicWave>>();

const HPF_BY_TYPE: Record<string, number> = {
    bass: 35,
    guitar: 95,
    organ: 140,
    synth: 150
};

export interface InstrumentAPI {
  connect: (dest?: AudioNode) => void;
  disconnect: () => void;
  noteOn: (midi: number, when?: number, velocity?: number, duration?: number, params?: any) => void;
  allNotesOff: () => void;
  setPreset: (p: any) => void;
  setVolume: (level: number) => void;
  dispose: () => void;
  readonly preset: any;
}

export async function buildMultiInstrument(ctx: AudioContext, {
  type = 'synth',
  preset = {} as any,
  output = ctx.destination,
  role = null,
  seed 
}: { type?: string, preset?: any, output?: AudioNode, role?: string | null, seed?: number } = {}): Promise<InstrumentAPI> {
  
  const instSeed = isFinite(seed as number) ? hash32(seed as number, instrumentCounter++) : (Math.random() * 4294967296) >>> 0;
  const instrumentId = `inst_${instSeed.toString(36)}`;
  let noteCounter = 0;
  let currentPreset = { ...preset };
  const instrumentGain = ctx.createGain();
  instrumentGain.gain.value = isFinite(currentPreset.volume) ? currentPreset.volume : 0.7;

  let currentOut: AudioNode = output;
  let destroyed = false;

  const panner = ctx.createStereoPanner();
  const hpf = ctx.createBiquadFilter(); hpf.type = 'highpass';
  const mudCut = ctx.createBiquadFilter(); mudCut.type = 'peaking';

  const applyTone = (p: any) => {
    if (destroyed) return;
    const now = ctx.currentTime;
    mudCut.frequency.setTargetAtTime(type === 'bass' ? 220 : 280, now, 0.03);
    mudCut.gain.setTargetAtTime(type === 'bass' ? -2.5 : -4.5, now, 0.03);
    hpf.frequency.setTargetAtTime(p?.hpf ?? HPF_BY_TYPE[type] ?? 80, now, 0.03);
  };

  instrumentGain.connect(hpf); hpf.connect(mudCut); mudCut.connect(panner); panner.connect(currentOut);
  applyTone(currentPreset);

  const killOwn = (immediate: boolean) => {
    for (const v of globalActiveVoices) {
        if (v.instrumentId === instrumentId) deepCleanup(v, immediate);
    }
    for (const v of fadingVoices) {
        if (v.instrumentId === instrumentId) hardKill(v);
    }
  };

  return {
    get preset() { return currentPreset; },
    noteOn: (midi, when = ctx.currentTime, velocity = 1.0, duration = 1.0, params = null) => {
      if (destroyed || !ctx || ctx.state === 'closed') return;
      const noteSeed = hash32(instSeed, noteCounter++, midi, params?.tick ?? 0);
      const rand = mulberry32(noteSeed);
      createIndependentVoice(ctx, type, currentPreset, instrumentGain, midi, when, velocity, duration,
        instrumentId, null, params, params?.tempo || 72, normalizeRole(params?.role ?? role ?? null), 
        { rand });
    },
    allNotesOff: () => killOwn(false),
    setPreset: (p) => { 
        if (destroyed) return;
        currentPreset = { ...p }; 
        instrumentGain.gain.setTargetAtTime(p.volume ?? 0.7, ctx.currentTime, 0.05); 
        applyTone(p); 
    },
    setVolume: (v) => {
        if (destroyed) return;
        instrumentGain.gain.setTargetAtTime(clamp(v, 0, 1.5), ctx.currentTime, 0.02);
    },
    dispose: () => { 
        destroyed = true; 
        killOwn(true); 
        try {
            [instrumentGain, hpf, mudCut, panner].forEach(n => n?.disconnect()); 
        } catch (e) {}
        currentOut = null as any; 
    },
    disconnect: () => { 
        try {
            [instrumentGain, hpf, mudCut, panner].forEach(n => n?.disconnect()); 
        } catch (e) {}
    },
    connect: (dest) => { 
        if (destroyed || !dest) return; 
        currentOut = dest; 
        try {
            panner.connect(dest); 
        } catch (e) {}
    }
  };
}
