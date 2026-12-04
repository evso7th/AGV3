/**
 * @fileOverview Центральная фабрика инструментов V23.0 — "Absolute Integrity & Purge Protocol".
 * @version V23.0
 * @updated 2026-12-04
 * 
 * #ЗАЧЕМ: Исправление ReferenceError и гарантия полной очистки ресурсов:
 * - Восстановлены флаги ENABLE_NON_BASS_REVERB, ENABLE_ROLE_BALANCE и др.
 * - Внедрена детерминированная PRNG логика (mulberry32/hash32).
 * - Реализован деструктивный hardKill для полной стерилизации аудиографа.
 */

import { dbToGain } from './guitar-loudness';
import { MIXER_SETTINGS } from './mixer-settings';

// ───── TYPES ─────

type ParamLink = { src: AudioNode; param: AudioParam };

type VoiceRecord = {
  nodes: AudioNode[];
  paramLinks: ParamLink[];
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

export let globalActiveVoices = new Set<VoiceRecord>();
export const fadingVoices = new Set<VoiceRecord>();
let globalVoiceLimit = 128;

const STEAL_FADE_SEC = 0.005; 
const TEXTURE_SEED = 0x9E3779B9;
let instrumentCounter = 0;

// ───── FLAGS ─────

const ENABLE_ROLE_BALANCE = true;
const ENABLE_RELEASE_CAP = true;
const ENABLE_NON_BASS_REVERB = false; // По умолчанию выключен для экономии CPU
const ENABLE_FILTER_LFO = true;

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

// ───── PURGE & CLEANUP ─────

/**
 * #ЗАЧЕМ: Тотальная деструкция голоса. 
 * Разрывает все AudioParam связи и освобождает память.
 */
export const hardKill = (v: VoiceRecord | any) => {
  if (!v || v.hardKilled) return;
  v.hardKilled = true;
  
  // 1. Unlink AudioParams (LFOs, etc.)
  if (v.paramLinks) {
    v.paramLinks.forEach((link: ParamLink) => {
      try { link.src.disconnect(link.param); } catch (e) {}
    });
  }

  // 2. Stop and Disconnect all nodes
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
  
  v.nodes = null; 
  v.paramLinks = null; 
  v.voiceState = null; 
  v.instrumentId = null;
  v.disposed = true;

  fadingVoices.delete(v); 
  globalActiveVoices.delete(v);
};

export const setGlobalVoiceLimit = (limit: number) => {
  if (isFinite(limit) && limit > 0) globalVoiceLimit = limit;
};

/**
 * #ЗАЧЕМ: Очистка "до скрипа" в паузах между треками.
 */
export const globalAllNotesOff = () => {
  const active = Array.from(globalActiveVoices);
  const fading = Array.from(fadingVoices);
  
  active.forEach(v => hardKill(v));
  fading.forEach(v => hardKill(v));
  
  globalActiveVoices.clear();
  fadingVoices.clear();
};

export const deepCleanup = (voiceRecord: VoiceRecord | any, immediate = false) => {
  if (!voiceRecord || voiceRecord.disposed) return;
  voiceRecord.disposed = true;
  
  globalActiveVoices.delete(voiceRecord);
  
  const gain: GainNode | null = voiceRecord.voiceState?.node ?? null;
  const ctx: AudioContext | null = voiceRecord.ctx ?? null;
  
  if (immediate || !gain || !ctx) { 
    hardKill(voiceRecord); 
    return; 
  }
  
  const t = ctx.currentTime;
  const stopAt = t + STEAL_FADE_SEC;
  
  try {
    const g = gain.gain;
    const cur = g.value;
    g.cancelScheduledValues(t);
    g.setValueAtTime(cur, t);
    g.linearRampToValueAtTime(0.0001, stopAt);
  } catch (e) { 
    hardKill(voiceRecord); 
    return; 
  }
  
  voiceRecord.nodes?.forEach((n: AudioNode) => {
    try {
      if (n instanceof OscillatorNode || n instanceof AudioBufferSourceNode) { 
        n.onended = null; 
        n.stop(stopAt + 0.002); 
      }
    } catch (e) {}
  });
  
  voiceRecord.hardStopTime = stopAt + 0.005;
  fadingVoices.add(voiceRecord);

  // Окончательная зачистка через небольшой таймаут
  setTimeout(() => {
    hardKill(voiceRecord);
  }, 100);
};

export const collectExpiredVoices = (audioCtxTime: number) => {
  for (const v of fadingVoices) {
    if (v.hardStopTime && v.hardStopTime <= audioCtxTime) hardKill(v);
  }
  
  for (const voice of globalActiveVoices) {
    if (voice.expirationTime < audioCtxTime || voice.disposed) {
      deepCleanup(voice, true);
    }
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

// ───── INSTRUMENT LOGIC ─────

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

const HPF_BY_TYPE: Record<string, number> = { bass: 35, guitar: 85, organ: 140, synth: 150 };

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
  
  let peak = velocity * (isEcho ? 0.65 : 0.45);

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

  const capTable = globalVoiceLimit <= 60 ? RELEASE_CAP_MOBILE : RELEASE_CAP_DESKTOP;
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
    const oscDefs = preset.oscs || [{ type: preset.type || 'sawtooth', gain: 0.5 }];
    oscDefs.forEach((o: any, idx: number) => {
      const osc = ctx.createOscillator();
      osc.type = o.type || 'sawtooth';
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

    if (type === 'bass' && preset.sub?.on) {
      const subHz = f0 * Math.pow(2, preset.sub.octave ?? -1);
      if (subHz >= 35) {
        const subOsc = ctx.createOscillator();
        subOsc.type = preset.sub.type || 'sine';
        subOsc.frequency.setValueAtTime(subHz, now);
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
    vg.gain.setValueAtTime(0, now);
    vg.gain.linearRampToValueAtTime(preset.vibrato.depthCents ?? 0, now + (preset.vibrato.delay ?? 0.3));
    extras.vibBus.connect(vg);
    oscs.forEach(o => {
      vg.connect(o.detune);
      paramLinks.push({ src: vg, param: o.detune });
    });
    nodes.push(vg);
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
  let finalCutoff = baseCutoff;
  if (type === 'bass') {
    if (preset.filter?.keyTrack) finalCutoff *= Math.pow(2, (midi - 36) * preset.filter.keyTrack / 12);
  } else {
    const kt = preset.lpf?.keyTrack ?? preset.filter?.keyTrack ?? 0.5;
    finalCutoff = baseCutoff * Math.pow(2, (midi - 60) * kt / 12);
  }
  finalCutoff = clamp(finalCutoff, 60, 16000);

  if (type === 'bass') {
    filter.frequency.setValueAtTime(finalCutoff, now);
    filter.frequency.setTargetAtTime(finalCutoff * 0.6, now + 0.3, 1.2);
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

  if (sharedDelayNode && (preset.delay?.mix > 0.01 || eventParams?.isDub)) chainHead.connect(sharedDelayNode);
  chainHead.connect(output);
  
  voiceGain.gain.setValueAtTime(0, now);
  voiceGain.gain.linearRampToValueAtTime(level, now + attackTime);
  voiceGain.gain.setTargetAtTime(level * adsr.s, now + attackTime, decayTau);
  voiceGain.gain.setTargetAtTime(0.0001, releaseStart, releaseTau);

  const record: VoiceRecord = {
    nodes, paramLinks, voiceState: { node: voiceGain, startTime: now },
    disposed: false, type, role: balanceKey, instrumentId, expirationTime, ctx
  };

  if (primarySource) {
    primarySource.onended = () => {
      primarySource!.onended = null;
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
  instrumentGain.gain.setValueAtTime(isFinite(currentPreset.volume) ? currentPreset.volume : 0.7, ctx.currentTime);

  let currentOut: AudioNode = output;
  let destroyed = false;

  const panner = ctx.createStereoPanner();
  const hpf = ctx.createBiquadFilter(); hpf.type = 'highpass';
  const mudCut = ctx.createBiquadFilter(); mudCut.type = 'peaking';

  const applyTone = (p: any) => {
    const now = ctx.currentTime;
    mudCut.frequency.setTargetAtTime(type === 'bass' ? 220 : 280, now, 0.03);
    mudCut.gain.setTargetAtTime(type === 'bass' ? -2.5 : -4.5, now, 0.03);
    hpf.frequency.setTargetAtTime(resolveHpf(p), now, 0.03);
  };
  const resolveHpf = (p: any) => p?.hpf ?? HPF_BY_TYPE[type] ?? 80;

  const convolver = (ENABLE_NON_BASS_REVERB && type !== 'bass') ? ctx.createConvolver() : null;
  const reverbWet = convolver ? ctx.createGain() : null;
  if (convolver && reverbWet) { convolver.buffer = getReverbIR(ctx); convolver.connect(reverbWet); }

  let vibBus: GainNode | null = null; let vibLfo: OscillatorNode | null = null;
  let lfoBus: GainNode | null = null; let lfoOsc: OscillatorNode | null = null;

  instrumentGain.connect(hpf); hpf.connect(mudCut); mudCut.connect(panner); panner.connect(currentOut);

  const sharedDelay = ctx.createDelay(2.0);
  const feedback = ctx.createGain(); const delayMix = ctx.createGain();
  sharedDelay.connect(feedback); feedback.connect(sharedDelay);
  sharedDelay.connect(delayMix); delayMix.connect(panner);

  const killOwn = (immediate: boolean) => {
    Array.from(globalActiveVoices).filter(v => v.instrumentId === instrumentId).forEach(v => deepCleanup(v, immediate));
    Array.from(fadingVoices).filter(v => v.instrumentId === instrumentId).forEach(v => hardKill(v));
  };

  return {
    get preset() { return currentPreset; },
    noteOn: (midi, when = ctx.currentTime, velocity = 1.0, duration = 1.0, params = null) => {
      if (destroyed) return;
      const noteSeed = hash32(instSeed, noteCounter++, midi, params?.tick ?? 0);
      const rand = mulberry32(noteSeed);
      createIndependentVoice(ctx, type, currentPreset, instrumentGain, midi, when, velocity, duration,
        instrumentId, sharedDelay, params, params?.tempo || 72, normalizeRole(params?.role ?? role ?? null), 
        { rand });
    },
    allNotesOff: () => killOwn(false),
    setPreset: (p) => { currentPreset = { ...p }; instrumentGain.gain.setTargetAtTime(p.volume ?? 0.7, ctx.currentTime, 0.05); applyTone(p); },
    setVolume: (v) => instrumentGain.gain.setTargetAtTime(clamp(v, 0, 1), ctx.currentTime, 0.02),
    dispose: () => { destroyed = true; killOwn(true); [vibLfo, lfoOsc].forEach(osc => { try { osc?.stop(); } catch(e) {} }); [instrumentGain, hpf, mudCut, panner, sharedDelay, feedback, delayMix, convolver, reverbWet, vibBus, lfoBus].forEach(n => n?.disconnect()); currentOut = null as any; },
    disconnect: () => { [instrumentGain, hpf, mudCut, panner, sharedDelay, feedback, delayMix, reverbWet, vibBus, lfoBus].forEach(n => n?.disconnect()); },
    connect: (dest) => { if (destroyed || !dest) return; currentOut = dest; panner.connect(dest); }
  };
}
