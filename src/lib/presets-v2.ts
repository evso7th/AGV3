/**
 * @fileOverview V2 Presets Library V2.0 — "Anti-Hum & Harmonic Clarity".
 * @version V2.0
 * @updated 2026-12-04
 * 
 * #ЗАЧЕМ: Устранение суб-басового гула в классических органах и пэдах:
 * - Внедрение явных HPF параметров для органов (95 Гц), пэдов (125–130 Гц) и Rhodes (110 Гц).
 * - Сглаживание резонанса LPF (Q = 0.7) для исключения накопления стоячих волн при аккордовой игре.
 */

import { BASS_PRESETS } from './bass-presets';
import { FOUNDRY_PRESETS } from './foundry-presets';
import { SB_PRESETS } from './sb_presets';

export const V2_PRESETS = {
  // ═══════════════════════════════════════════════════════════════════════════
  // SYNTH (Pads, Leads, Keys)
  // ═══════════════════════════════════════════════════════════════════════════

  synth: { 
    type: 'synth',
    volume: 0.45,
    osc: [
      { type: 'sawtooth', detune: -5, octave: 0, gain: 0.4 },
      { type: 'sawtooth', detune: +5, octave: 0, gain: 0.4 },
      { type: 'sine', detune: 0, octave: -1, gain: 0.25 }
    ],
    noise: { on: true, gain: 0.012 },
    adsr: { a: 0.8, d: 1.2, s: 0.6, r: 1.25 }, 
    lpf: { cutoff: 950, q: 0.7 }, 
    hpf: 125,
    reverbMix: 0,
    humanize: { pitchCents: 4 } 
  },

  synth_ambient_pad_lush: {
    type: 'synth',
    name: 'Velvet Lush Pad',
    volume: 0.45,
    osc: [
      { type: 'sine', detune: -4, octave: 0, gain: 0.6 },
      { type: 'sawtooth', detune: +4, octave: 0, gain: 0.3 },
      { type: 'sine', detune: 0, octave: -1, gain: 0.25 }
    ],
    adsr: { a: 2.0, d: 2.5, s: 0.6, r: 2.0 }, 
    lpf: { cutoff: 650, q: 0.7 }, 
    hpf: 130,
    reverbMix: 0,
    humanize: { pitchCents: 2 }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // ORGAN
  // ═══════════════════════════════════════════════════════════════════════════

  organ: {
    type: 'organ',
    name: 'Clean Organ',
    volume: 0.35,
    drawbars: [8, 8, 4, 0, 0, 0, 0, 0, 0],
    adsr: { a: 0.05, d: 0.1, s: 0.85, r: 0.8 },
    lpf: 1800,
    hpf: 95,
    reverbMix: 0,
    leslie: { rate: 5.5, pitchDepth: 0.0002, ampDepth: 0.03, driftPct: 0.18, driftRate: 0.2 },
    humanize: { detuneCents: 2.5, levelPct: 0.05, brightnessPct: 0.06, pitchCents: 3 }
  },

  organ_soft_jazz: {
    type: 'organ',
    name: 'Clean Jazz Organ',
    volume: 0.35,
    drawbars: [8, 0, 8, 2, 0, 0, 0, 0, 0],
    lpf: 1400,
    hpf: 95,
    adsr: { a: 0.03, d: 0.1, s: 0.8, r: 0.6 },
    reverbMix: 0,
    leslie: { rate: 5.0, pitchDepth: 0.0002, ampDepth: 0.025, driftPct: 0.18, driftRate: 0.17 },
    humanize: { detuneCents: 2.5, levelPct: 0.05, brightnessPct: 0.06, pitchCents: 2 }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // GUITAR (PHYSICAL MODEL V2)
  // ═══════════════════════════════════════════════════════════════════════════

  guitar_clean: {
    type: 'guitar',
    name: 'Black Acoustic',
    volume: 0.65,
    osc: { width: 0.42 },
    adsr: { a: 0.005, d: 0.25, s: 0.6, r: 2.5 }, 
    lpf: 5000, 
    pluckBrightness: 0.9, 
    reverbMix: 0,
    calibrationTrimDb: -2.99,
    humanize: { pitchCents: 5 }
  },

  guitar_shineOn: {
    type: 'guitar',
    name: 'Liquid Shine Lead',
    volume: 0.55, 
    osc: { width: 0.46 },
    drive: { type: 'soft', amount: 0.25 },
    post: { lpf: 5000 }, 
    adsr: { a: 0.020, d: 0.35, s: 0.65, r: 1.8 }, 
    delay: { time: 0.42, fb: 0.32, mix: 0.28 }, 
    reverbMix: 0.08,
    attackTransient: 0.15,
    pluckBrightness: 0.95,
    vibrato: { rate: 5.2, depthCents: 12, delay: 0.40 },
    calibrationTrimDb: 7.54,
    humanize: { pitchCents: 6 }
  },

  guitar_muffLead: {
    type: 'guitar',
    name: 'Muff Lead (Garage Grit)',
    volume: 0.5, 
    osc: { width: 0.45 },
    drive: { type: 'muff', amount: 0.85 }, 
    post: { lpf: 4000 },
    adsr: { a: 0.018, d: 0.5, s: 0.55, r: 2.8 }, 
    delay: { time: 0.30, fb: 0.18, mix: 0.12 },
    reverbMix: 0.12,
    attackTransient: 0.10,
    pluckBrightness: 0.7,
    vibrato: { rate: 5.5, depthCents: 22, delay: 0.30 },
    calibrationTrimDb: 4.5,
    humanize: { pitchCents: 8 }
  },

  ep_rhodes: {
    type: 'synth',
    name: 'Warm Rhodes',
    volume: 0.18, 
    osc: [
      { type: 'sine', octave: 0, detune: 0, gain: 0.6 },
      { type: 'triangle', octave: 1, detune: 0, gain: 0.15 }
    ],
    adsr: { a: 0.01, d: 0.3, s: 0.6, r: 1.2 }, 
    lpf: { cutoff: 2400, q: 0.7 }, 
    hpf: 110,
    reverbMix: 0.05,
    humanize: { pitchCents: 3 }
  }
} as const;

export const UNIFIED_V2_REGISTRY: Record<string, any> = {
    ...V2_PRESETS,
    ...FOUNDRY_PRESETS,
    ...SB_PRESETS
};

export type PresetName = keyof typeof V2_PRESETS;
export type PresetConfig = typeof V2_PRESETS[PresetName];

export const V1_TO_V2_PRESET_MAP: Record<string, string> = {
    synth: 'synth',
    organ: 'organ',
    electricGuitar: 'guitar_shineOn',
    ambientPad: 'synth_ambient_pad_lush',
    acousticGuitar: 'guitar_clean',
    lead: 'synth',
    pad: 'synth_ambient_pad_lush',
    bass: 'bass_jazz',
    leadmorph: 'dynamic_lead',
    hybrid1: 'dynamic_hybrid_1',
    hybrid2: 'dynamic_hybrid_2',
    blackshine: 'dynamic_black_shine'
};

export const BASS_PRESET_MAP: Record<string, string> = {
    classicBass: 'bass_jazz_warm',
    glideBass: 'bass_ambient',
    ambientDrone: 'bass_ambient_dark',
    resonantGliss: 'bass_trance_acid',
    hypnoticDrone: 'bass_ambient',
    linkRiff: 'bass_house'
};

export function getPreset(name: string): any {
  const mapped = V1_TO_V2_PRESET_MAP[name] || name;
  if (mapped in UNIFIED_V2_REGISTRY) return UNIFIED_V2_REGISTRY[mapped];
  if (mapped in BASS_PRESETS) return BASS_PRESETS[mapped as keyof typeof BASS_PRESETS];
  return /bass/i.test(mapped) ? BASS_PRESETS.bass_jazz_warm : UNIFIED_V2_REGISTRY.synth;
}
