/**
 * @fileOverview Telecaster Pick Transient Bank for synth guitars.
 * Loads 4 single-note Telecaster samples via AudioVault once per AudioContext,
 * trims leading silence, and caches peak-normalized 22 ms mono pick-attack slices.
 */

import { vault } from './audio-cache';

export const TRANSIENT_SLICE_SEC = 0.022;
export const TRANSIENT_PRE_ROLL_SEC = 0.0015;
export const TRANSIENT_FADE_IN_SEC = 0.001;
export const TRANSIENT_FADE_OUT_SEC = 0.008;
export const TRANSIENT_ONSET_RATIO = 0.12;
export const TRANSIENT_MIN_RATE = 0.78;
export const TRANSIENT_MAX_RATE = 1.32;

const TELECASTER_SOURCES: ReadonlyArray<{ midi: number; url: string }> = [
  { midi: 45, url: '/assets/acoustic_guitar_samples/telecaster/TELECASTER_A2.ogg' },
  { midi: 57, url: '/assets/acoustic_guitar_samples/telecaster/TELECASTER_A3.ogg' },
  { midi: 67, url: '/assets/acoustic_guitar_samples/telecaster/TELECASTER_G4.ogg' },
  { midi: 76, url: '/assets/acoustic_guitar_samples/telecaster/TELECASTER_E5.ogg' },
];

interface TransientEntry {
  midi: number;
  buffer: AudioBuffer;
}

interface ContextBank {
  entries: TransientEntry[];
  loading: Promise<void> | null;
}

const bankByContext = new WeakMap<AudioContext, ContextBank>();

/**
 * Pure PCM helper: trims leading silence, extracts a 22 ms window starting
 * 1.5 ms before onset, applies a 1 ms fade-in and 8 ms raised-cosine fade-out,
 * and peak-normalizes to 0.9.
 */
export function slicePickTransientSamples(
  samples: Float32Array,
  sampleRate: number
): Float32Array | null {
  if (!samples || samples.length === 0 || !isFinite(sampleRate) || sampleRate <= 0) {
    return null;
  }

  let peak = 0;
  const scanLimit = Math.min(samples.length, Math.floor(sampleRate * 0.5));
  for (let i = 0; i < scanLimit; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
  }
  if (peak < 1e-4) return null;

  const threshold = peak * TRANSIENT_ONSET_RATIO;
  let onset = 0;
  for (let i = 0; i < scanLimit; i++) {
    if (Math.abs(samples[i]) >= threshold) {
      onset = i;
      break;
    }
  }

  const preRoll = Math.floor(sampleRate * TRANSIENT_PRE_ROLL_SEC);
  const start = Math.max(0, onset - preRoll);
  const length = Math.max(16, Math.round(sampleRate * TRANSIENT_SLICE_SEC));
  const out = new Float32Array(length);

  let slicePeak = 0;
  for (let i = 0; i < length; i++) {
    const srcIdx = start + i;
    const v = srcIdx < samples.length ? samples[srcIdx] : 0;
    out[i] = v;
    const abs = Math.abs(v);
    if (abs > slicePeak) slicePeak = abs;
  }
  if (slicePeak < 1e-5) return null;

  const norm = 0.9 / slicePeak;
  const fadeInLen = Math.max(1, Math.min(Math.round(sampleRate * TRANSIENT_FADE_IN_SEC), Math.floor(length * 0.2)));
  const fadeOutLen = Math.max(1, Math.min(Math.round(sampleRate * TRANSIENT_FADE_OUT_SEC), Math.floor(length * 0.6)));
  const fadeOutStart = length - fadeOutLen;

  for (let i = 0; i < length; i++) {
    let env = 1;
    if (i < fadeInLen) {
      env = i / fadeInLen;
    } else if (i >= fadeOutStart) {
      const t = (i - fadeOutStart) / fadeOutLen;
      env = 0.5 * (1 + Math.cos(Math.PI * t));
    }
    out[i] *= norm * env;
  }

  return out;
}

/**
 * Non-blocking warm-up: loads & slices the 4 Telecaster pick transients once per AudioContext.
 * Safe in offline, mobile, and SSR/Node environments.
 */
export function ensureGuitarPickTransients(ctx: AudioContext): Promise<void> {
  if (!ctx || typeof ctx.decodeAudioData !== 'function' || typeof ctx.createBuffer !== 'function') {
    return Promise.resolve();
  }

  let bank = bankByContext.get(ctx);
  if (!bank) {
    bank = { entries: [], loading: null };
    bankByContext.set(ctx, bank);
  }
  if (bank.entries.length > 0) return Promise.resolve();
  if (bank.loading) return bank.loading;

  const targetBank = bank;
  targetBank.loading = (async () => {
    try {
      const results = await Promise.all(
        TELECASTER_SOURCES.map(async (src) => {
          try {
            const raw = await vault.fetch(src.url);
            if (!raw || raw.byteLength === 0) return null;
            // Copy ArrayBuffer because decodeAudioData detaches the passed buffer
            const decoded = await ctx.decodeAudioData(raw.slice(0));
            const ch0 = decoded.getChannelData(0);
            const sliced = slicePickTransientSamples(ch0, decoded.sampleRate);
            if (!sliced) return null;
            const monoBuf = ctx.createBuffer(1, sliced.length, decoded.sampleRate);
            monoBuf.copyToChannel(sliced, 0);
            return { midi: src.midi, buffer: monoBuf };
          } catch {
            return null;
          }
        })
      );
      targetBank.entries = results.filter((r): r is TransientEntry => r !== null);
    } finally {
      targetBank.loading = null;
    }
  })();

  return targetBank.loading;
}

/**
 * Returns the nearest loaded Telecaster pick transient buffer and a gently
 * clamped playbackRate for the requested MIDI pitch, or null if not ready yet.
 */
export function getLoadedPickTransient(
  ctx: AudioContext,
  midi: number
): { buffer: AudioBuffer; playbackRate: number } | null {
  const bank = bankByContext.get(ctx);
  if (!bank || bank.entries.length === 0) return null;

  let best = bank.entries[0];
  let bestDist = Math.abs(midi - best.midi);
  for (let i = 1; i < bank.entries.length; i++) {
    const dist = Math.abs(midi - bank.entries[i].midi);
    if (dist < bestDist) {
      best = bank.entries[i];
      bestDist = dist;
    }
  }

  const rawRate = Math.pow(2, (midi - best.midi) / 24); // gentle half-rate pitch tracking
  const playbackRate = Math.max(TRANSIENT_MIN_RATE, Math.min(TRANSIENT_MAX_RATE, rawRate));
  return { buffer: best.buffer, playbackRate };
}

/**
 * Clears cached transient buffers for a given AudioContext (or test isolation).
 */
export function clearGuitarPickTransients(ctx: AudioContext): void {
  bankByContext.delete(ctx);
}

/**
 * Registers a pre-built transient bank entry (useful for tests or custom transients).
 */
export function registerGuitarPickTransient(ctx: AudioContext, midi: number, buffer: AudioBuffer): void {
  let bank = bankByContext.get(ctx);
  if (!bank) {
    bank = { entries: [], loading: null };
    bankByContext.set(ctx, bank);
  }
  const existingIdx = bank.entries.findIndex((e) => e.midi === midi);
  if (existingIdx >= 0) bank.entries[existingIdx] = { midi, buffer };
  else bank.entries.push({ midi, buffer });
}
