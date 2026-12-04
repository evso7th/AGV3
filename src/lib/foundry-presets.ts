/**
 * @fileOverview Foundry Presets Library V5.0 — "Acoustic Separation & Sub-Purge Standard".
 * @version V5.0
 * @updated 2026-12-04
 * 
 * #ЗАЧЕМ: Полное устранение акустического гула и интерференции между басом и аккомпанементом:
 * - Убран 16' суб-регистр (1-й регистровый движок) из органов foorgan и foorgansoftjazz ([0, 8, 8, ...]).
 * - Исключены суб-осцилляторы (octave: -1) из всех пэдов (fosynth, fosynthambientpadlush, fosynthcavepad).
 * - Поднят защитный HPF до 140–160 Гц для гигиенической расчистки суб-диапазона под бас.
 */

export const FOUNDRY_PRESETS = {
  // ───── PADS & SYNTHS (Dynamic Group: dynamicPad) ─────
  fosynth: { 
    type: 'synth',
    name: 'Industrial Pulse Pad',
    volume: 0.65, 
    osc: [
      { type: 'sawtooth', detune: 0, octave: 0, gain: 0.8 }, 
      { type: 'sine', detune: 0, octave: 1, gain: 0.25 } 
    ],
    noise: { on: false },
    adsr: { a: 0.08, d: 0.35, s: 0.65, r: 0.45 }, 
    lpf: { cutoff: 3200, q: 0.7, keyTrack: 0.35 }, 
    hpf: 150,
    humanize: { pitchCents: 4 },
    drive: { type: 'soft', amount: 0.18 },
    calibrationTrimDb: 0,
    reverbMix: 0.08
  },

  fosynthambientpadlush: {
    type: 'synth',
    name: 'Stable Steel Pad',
    volume: 0.62, 
    osc: [
      { type: 'sawtooth', detune: 0, octave: 0, gain: 0.7 },
      { type: 'sine', detune: 0, octave: 1, gain: 0.25 }
    ],
    adsr: { a: 0.8, d: 1.2, s: 0.7, r: 0.9 }, 
    lpf: { cutoff: 2400, q: 0.7, keyTrack: 0.35 }, 
    hpf: 160,
    humanize: { pitchCents: 3 },
    drive: { type: 'soft', amount: 0.15 }, 
    calibrationTrimDb: 0,
    reverbMix: 0.12
  },

  fosynthcavepad: {
    type: 'synth',
    name: 'Industrial Abyssal Wall',
    volume: 0.58,
    osc: [
      { type: 'sawtooth', detune: -5, octave: 0, gain: 0.55 },
      { type: 'sawtooth', detune: 5, octave: 0, gain: 0.45 },
      { type: 'sine', detune: 0, octave: 1, gain: 0.25 }
    ],
    adsr: { a: 1.4, d: 1.5, s: 0.75, r: 1.6 },
    lpf: { cutoff: 1600, q: 0.7, keyTrack: 0.3 },
    hpf: 140,
    humanize: { pitchCents: 2 },
    drive: { type: 'soft', amount: 0.20 },
    calibrationTrimDb: 0,
    reverbMix: 0.25
  },

  // ───── ORGANS (Dynamic Group: dynamicOrgan) ─────
  foorgan: {
    type: 'organ',
    name: 'Industrial B3 (Dirty)',
    volume: 0.48, 
    drawbars: [0, 8, 8, 5, 0, 0, 0, 0, 0], // #ЗАЧЕМ: 16' суб-регистр обнулен (0) для исключения столкновения с басом
    adsr: { a: 0.006, d: 0.05, s: 0.95, r: 0.10 }, 
    lpf: { cutoff: 2800, q: 0.8, keyTrack: 0 },
    hpf: 150,
    humanize: { pitchCents: 3, detuneCents: 2.5 },
    drive: { type: 'soft', amount: 0.25 },
    calibrationTrimDb: 0,
    reverbMix: 0.08,
    leslie: { rate: 7.5, pitchDepth: 0.0001, ampDepth: 0.10, driftPct: 0.15, driftRate: 0.3 }
  },

  foorgansoftjazz: {
    type: 'organ',
    name: 'Industrial Soft Jazz',
    volume: 0.42,
    drawbars: [0, 6, 8, 4, 2, 0, 0, 0, 0], // #ЗАЧЕМ: 16' суб-регистр обнулен (0)
    lpf: { cutoff: 2200, q: 0.7, keyTrack: 0 },
    hpf: 150,
    humanize: { pitchCents: 3 },
    adsr: { a: 0.006, d: 0.05, s: 0.95, r: 0.10 }, 
    drive: { type: 'soft', amount: 0.18 },
    calibrationTrimDb: 0,
    reverbMix: 0.08
  },

  // ───── GUITARS ─────
  foguitarclean: {
    type: 'guitar',
    name: 'Industrial Clean',
    volume: 0.58, 
    osc: { width: 0.44 },
    lpf: { keyTrack: 0 },
    hpf: 95,
    humanize: { pitchCents: 5 },
    adsr: { a: 0.006, d: 0.90, s: 0.30, r: 0.50 }, 
    pluckBrightness: 0.75,
    calibrationTrimDb: 0,
    cab: {},
    reverbMix: 0.05
  },

  foguitarshineon: {
    type: 'guitar',
    name: 'Industrial Shine Lead',
    volume: 0.72, 
    osc: { width: 0.48 },
    drive: { type: 'plexi', amount: 0.70, preGain: 2.0, asym: 0.14 },
    post: { lpf: 4300 }, 
    lpf: { keyTrack: 0 },
    hpf: 95,
    humanize: { pitchCents: 6 },
    adsr: { a: 0.010, d: 0.35, s: 0.72, r: 1.00 },
    delay: { time: 0.35, fb: 0.30, mix: 0.20 },
    pluckBrightness: 0.78,
    calibrationTrimDb: 0,
    cab: {},
    mud: { freq: 420, gainDb: 0, q: 1 },
    reverbMix: 0.1
  },

  foguitar_muffLead: {
    type: 'guitar',
    name: 'Industrial Muff Lead',
    volume: 0.75, 
    osc: { width: 0.50 },
    drive: { type: 'fuzz', amount: 0.80, preGain: 2.6, asym: 0.06 },
    post: { lpf: 4200 },
    lpf: { keyTrack: 0 },
    hpf: 95,
    humanize: { pitchCents: 8 },
    adsr: { a: 0.008, d: 0.40, s: 0.70, r: 0.90 },
    delay: { time: 0.28, fb: 0.20, mix: 0.15 },
    pluckBrightness: 0.70,
    calibrationTrimDb: 0,
    cab: { bodyDb: 5 },
    mud: { freq: 420, gainDb: 0, q: 1 },
    reverbMix: 0.1
  },

  foeprhodeswarm: {
    type: 'synth',
    name: 'Industrial Rhodes',
    volume: 0.36, 
    osc: [
      { type: 'sine', octave: 0, detune: 0, gain: 0.6 },
      { type: 'triangle', octave: 1, detune: 0, gain: 0.2 }
    ],
    adsr: { a: 0.005, d: 1.4, s: 0.25, r: 0.4 }, 
    lpf: { cutoff: 3000, q: 0.7, keyTrack: 0.3 }, 
    hpf: 140,
    humanize: { pitchCents: 3 },
    drive: { type: 'soft', amount: 0.20 },
    calibrationTrimDb: 0,
    reverbMix: 0.08
  }
};
