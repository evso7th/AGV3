/**
 * @fileOverview Центральная фабрика инструментов V28.1 — "SSR & Memory Integrity".
 * @version V28.1
 * 
 * #ЗАЧЕМ: Реализация плана №3805 (Этап 1).
 * - Полная изоляция от SSR (защита от ReferenceError на сервере).
 * - Глобальная зачистка реестра голосов (globalPurge).
 * - Ограничение кэша кривых (LRU/FIFO 64).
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

// Множества экспортируются для внешнего аудита, но управляются внутри
export let globalActiveVoices = new Set<VoiceRecord>();
export const fadingVoices = new Set<VoiceRecord>();
let globalVoiceLimit = 64;

const STEAL_FADE_SEC = 0.1; 
const TEXTURE_SEED = 0x9E3779B9;
let instrumentCounter = 0;

const VALID_OSC_TYPES = ['sine', 'square', 'sawtooth', 'triangle'];

// ───── FLAGS & CAPS ─────

const ENABLE_ROLE_BALANCE = true;
const ENABLE_RELEASE_CAP = true;
const ENABLE_FILTER_LFO = true;

const RELEASE_CAP_DESKTOP: Record<string, number> = { guitar: 4.5, organ: 1.0, synth: 4.5, bass: 2.5 };
const RELEASE_CAP_MOBILE:  Record<string, number> = { guitar: 4.0, organ: 0.6, synth: 4.0, bass: 1.5 };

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
    const key = `${type}:${q}:v28`;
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

const getReverbIR = (ctx: AudioContext): AudioBuffer => {
    const len = ctx.sampleRate * 2.5;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    const rand = mulberry32(TEXTURE_SEED);
    for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) {
            const t = i / ctx.sampleRate;
            d[i] = (rand() * 2 - 1) * Math.pow(1 - t / 2.5, 2.0);
        }
    }
    return buf;
};

// ───── PURGE & CLEANUP ─────

/**
 * #ЗАЧЕМ: Жесткое удаление голоса с очисткой всех ссылок.
 * Добавлены SSR guards для безопасного вызова в любых условиях.
 */
export const hardKill = (v: VoiceRecord | any) => {
  if (!v || v.hardKilled) return;
  v.hardKilled = true;
  
  // 1. Разрыв связей AudioParam (LFO, etc.)
  if (v.paramLinks) {
    v.paramLinks.forEach((link: ParamLink) => {
      try { link.src.disconnect(link.param); } catch (e) {}
    });
  }

  // 2. Остановка и отключение узлов
  if (v.nodes) {
    const isBrowser = typeof window !== 'undefined';
    v.nodes.forEach((n: any) => {
      try {
        if (isBrowser) {
          // Используем строковые проверки для OscillatorNode и AudioBufferSourceNode
          const cName = n.constructor?.name;
          if (cName === 'OscillatorNode' || cName === 'AudioBufferSourceNode') {
            n.onended = null;
            n.stop();
          }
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
 * #ЗАЧЕМ: Полная зачистка всех активных и гаснущих голосов.
 */
export const globalAllNotesOff = () => {
  // Копируем множества перед итерацией, так как hardKill удаляет из них
  const active = Array.from(globalActiveVoices);
  const fading = Array.from(fadingVoices);
  active.forEach(v => hardKill(v));
  fading.forEach(v => hardKill(v));
};

/**
 * #ЗАЧЕМ: Сброс фабрики в исходное состояние (при unmount).
 */
export const globalPurge = () => {
    globalAllNotesOff();
    curveCache.clear();
    instrumentCounter = 0;
};

/**
 * #ЗАЧЕМ: Мягкое вытеснение голоса (Voice Stealing) с фейд-аутом 100мс.
 */
export const deepCleanup = (voiceRecord: VoiceRecord | any, immediate = false) => {
  if (!voiceRecord || voiceRecord.disposed) return;
  voiceRecord.disposed = true;
  globalActiveVoices.delete(voiceRecord);
  
  const gain: GainNode | null = voiceRecord.voiceState?.node ?? null;
  const ctx: AudioContext | null = voiceRecord.ctx ?? null;
  
  if (immediate || !gain || !ctx || ctx.state === 'closed') { 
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
    g.exponentialRampToValueAtTime(0.0001, stopAt);
  } catch (e) { 
    hardKill(voiceRecord); 
    return; 
  }
  
  voiceRecord.nodes?.forEach((n: any) => {
    try {
      const cName = n.constructor?.name;
      if (cName === 'OscillatorNode' || cName === 'AudioBufferSourceNode') { 
        n.onended = null; 
        n.stop(stopAt + 0.005); 
      }
    } catch (e) {}
  });
  
  voiceRecord.hardStopTime = stopAt + 0.01;
  fadingVoices.add(voiceRecord);
};

export const collectExpiredVoices = (audioCtxTime: number) => {
  // 1. Собираем те, чье время фейда истекло
  const fading = Array.from(fadingVoices);
  for (const v of fading) {
    if (v.hardStopTime && v.hardStopTime <= audioCtxTime) hardKill(v);
  }

  // 2. Собираем те, чья длительность (duration + release) вышла
  const active = Array.from(globalActiveVoices);
  for (const voice of active) {
    if (voice.expirationTime < audioCtxTime || voice.disposed) {
      deepCleanup(voice, true);
    }
  }
};

export const enforceVoiceLimit = () => {
  if (globalActiveVoices.size <= globalVoiceLimit) return;
  const toKillCount = globalActiveVoices.size - globalVoiceLimit;
  
  // Создаем массив только из живых, чтобы не сортировать лишнее
  const allVoices = Array.from(globalActiveVoices).filter(v => !v.disposed);
  
  // Сортировка O(N log N) - в идеале заменить на приоритетную очередь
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
  
  let peak = velocity * (isEcho ? 0.65 : 0.45);

  const voiceGain = ctx.createGain();
  const nodes: AudioNode[] = [voiceGain];
  const paramLinks: ParamLink[] = [];

  const MIN_EVENT = 0.002;
  const dur = Math.max(duration, 0.02);
  const attackTime = clamp(Math.min(adsr.a, dur * 0.4), type === 'bass' ? 0.005 : 0.001, 8);
  const decayTau = Math.max(adsr.d / 3, 0.001);
  const noteOffTime = now + Math.max(dur, attackTime + MIN_EVENT);
  const releaseStart = Math.max(noteOffTime, now + attackTime + MIN_EVENT);

  const capTable = globalActiveVoices.size > 100 ? RELEASE_CAP_MOBILE : RELEASE_CAP_DESKTOP;
  const releaseTime = ENABLE_RELEASE_CAP ? Math.min(adsr.r, capTable[type] ?? 4.0) : adsr.r;
  const releaseTau = Math.max(releaseTime / 3, 0.02);
  const expirationTime = releaseStart + releaseTau * 5 + 0.05;

  const balanceKey = (ENABLE_ROLE_BALANCE ? (normalizeRole(role) ?? type) : type);
  const roleMult = (MIXER_SETTINGS.roleBalance as any)[balanceKey] ?? 1.0;
  const level = clamp(peak * roleMult, 0, 1.5);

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

  chainHead.connect(filter);
  chainHead = filter;
  nodes.push(filter);

  chainHead.connect(output);
  
  voiceGain.gain.setValueAtTime(0.0001, now);
  voiceGain.gain.linearRampToValueAtTime(level, now + attackTime);
  voiceGain.gain.setTargetAtTime(level * adsr.s, now + attackTime, decayTau);
  voiceGain.gain.setTargetAtTime(0.0001, releaseStart, releaseTau);

  const record: VoiceRecord = {
    nodes, paramLinks, voiceState: { node: voiceGain, startTime: now },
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
    organ: 150,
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
    Array.from(globalActiveVoices).filter(v => v.instrumentId === instrumentId).forEach(v => deepCleanup(v, immediate));
    Array.from(fadingVoices).filter(v => v.instrumentId === instrumentId).forEach(v => hardKill(v));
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
