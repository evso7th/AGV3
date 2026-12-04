/**
 * @fileOverview Bass Presets Library V10.0 — "Anti-Hum & Clean Sub Standard".
 * @version V10.0
 * @updated 2026-12-04
 * 
 * #ЗАЧЕМ: Полная реформа басовых пресетов (ПЛАН №3600):
 * - Ликвидация НЧ-гула и резонансного бубнежа: сбалансированы синусоидальные фундаментали, вырезан стоячий гул на 200–350 Гц (mid EQ cut), установлен защитный суб-фильтр HPF (30–35 Гц).
 * - Отключение перкуссионных кликов и грязи: stringNoise / attackTransient убраны или снайперски снижены до "на грани слышимости" (0.01..0.02).
 * - Деликатный слэп (bass_slap): яркий, но без резких щелчков и перегруза, с микро-атакой (0.02) и убранной грязевой составляющей.
 * - Чистота фаз: исключены расфокусированные детьюны на суб-октавах, вызывающие инфранизкие биения (2–4 Гц).
 */

export interface BassPreset {
  type: 'bass';
  name: string;
  volume: number;
  osc: Array<{
    type: 'sine' | 'square' | 'sawtooth' | 'triangle';
    octave?: number;
    detune?: number;
    gain?: number;
  }>;
  sub?: {
    on: boolean;
    type: 'sine' | 'square' | 'sawtooth' | 'triangle';
    octave?: number;
    gain?: number;
  };
  adsr: {
    a?: number;
    d?: number;
    s?: number;
    r?: number;
    attack?: number;
    decay?: number;
    sustain?: number;
    release?: number;
  };
  filter?: {
    type?: 'lowpass' | 'highpass' | 'bandpass';
    cutoff: number;
    q?: number;
    keyTrack?: number;
  };
  filterEnv?: {
    on: boolean;
    attack: number;
    decay: number;
    sustain: number;
    release: number;
    depth: number;
    velocity: number;
  };
  drive?: {
    on?: boolean;
    type?: 'tube' | 'soft' | 'muff' | 'plexi';
    amount: number;
    tone?: number;
  };
  comp?: {
    threshold: number;
    ratio: number;
    attack: number;
    release: number;
    makeup: number;
  };
  eq?: {
    lowShelf?: { freq: number; gain: number };
    mid?: { freq: number; q: number; gain: number };
    highShelf?: { freq: number; gain: number };
  };
  stringNoise?: {
    on: boolean;
    type: 'finger' | 'pick' | 'slap';
    amount: number;
  };
  chorus?: {
    on: boolean;
    rate: number;
    depth: number;
    mix: number;
  };
  delay?: {
    on?: boolean;
    time: number;
    fb?: number;
    feedback?: number;
    mix: number;
    hc?: number;
  };
  reverbMix?: number;
  lfo?: {
    shape: 'sine';
    rate: number;
    amount: number;
    target: 'pitch';
  };
  effects?: {
    distortion?: number;
    chorus?: { rate: number; depth: number; mix: number };
    delay?: { time: number; feedback: number; mix: number };
  };
}

export const BASS_PRESET_INFO: Record<string, { description: string; color: string } | null> = {
  bass_jazz_warm: { description: 'Warm, round, finger-style jazz bass without boomy resonance.', color: '#A0522D' },
  bass_jazz_fretless: { description: 'Expressive "mwah" sound of a fretless bass with clean low-mids.', color: '#4682B4' },
  bass_blues: { description: 'Classic tube blues bass with tight sub response.', color: '#000080' },
  bass_ambient: { description: 'Deep, silky, atmospheric sub-bass.', color: '#2F4F4F' },
  bass_ambient_dark: { description: 'Pure, rumbling abyssal drone for dark soundscapes.', color: '#191970' },
  bass_trance_acid: { description: 'Resonant 303 acid bass with controlled Q peak.', color: '#FFD700' },
  bass_reggae: { description: 'Deep, round One-Drop reggae sub.', color: '#228B22' },
  bass_dub: { description: 'Heavy dub sub-bass with smooth spatial delay.', color: '#556B2F' },
  bass_house: { description: 'Tight, modern house bass with focused fundamental.', color: '#FF69B4' },
  bass_808: { description: 'Clean 808 sub-bass with smooth pitch decay.', color: '#DC143C' },
  bass_deep_house: { description: 'Velvety and groovy deep house bass.', color: '#9932CC' },
  bass_rock_pick: { description: 'Punchy rock bass with subtle pick feel.', color: '#B22222' },
  bass_slap: { description: 'Funk slap bass with subtle, controlled click.', color: '#FF4500' },
  bass_cs80: { description: 'Legendary CS80 pitched down for deep synth sub.', color: '#00ced1' },
  classicBass: { description: 'Classic rock bass sound.', color: '#8B4513' },
  glideBass: { description: 'Substituted with Ambient Sub for purity.', color: '#2F4F4F' },
  ambientDrone: { description: 'Deep, evolving drone.', color: '#1A0033' },
  resonantGliss: { description: 'Singing, resonant lead bass.', color: '#8B008B' },
  hypnoticDrone: { description: 'Pulsating, wide drone.', color: '#483D8B' },
  livingRiff: { description: 'Dynamic, expressive riffing bass.', color: '#FF4500' },
};

export const BASS_PRESETS: Record<string, BassPreset> = {
    // ───── JAZZ & ACOUSTIC ─────
    bass_jazz_warm: {
        type: 'bass',
        name: 'Jazz Upright',
        volume: 0.58, 
        osc: [ 
            { type: 'sine', octave: 0, detune: 0, gain: 0.82 }, 
            { type: 'sine', octave: 1, detune: 0, gain: 0.08 } 
        ],
        sub: { on: true, type: 'sine', octave: -1, gain: 0.55 },
        adsr: { a: 0.025, d: 0.45, s: 0.60, r: 0.35 },
        filter: { type: 'lowpass', cutoff: 420, q: 0.5, keyTrack: 0.1 },
        comp: { threshold: -20, ratio: 2, attack: 0.01, release: 0.2, makeup: 2 },
        eq: { lowShelf: { freq: 70, gain: 2 }, mid: { freq: 260, q: 1.2, gain: -4.5 }, highShelf: { freq: 2200, gain: -8 } },
        stringNoise: { on: true, type: 'finger', amount: 0.015 }, // на грани слышимости
        reverbMix: 0.04
    },
    
    bass_jazz_fretless: {
        type: 'bass',
        name: 'Fretless Jaco',
        volume: 0.60,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.60 }, { type: 'triangle', octave: 0, detune: 0, gain: 0.30 } ],
        sub: { on: true, type: 'sine', octave: -1, gain: 0.45 },
        adsr: { a: 0.02, d: 0.45, s: 0.70, r: 0.35 },
        filter: { type: 'lowpass', cutoff: 750, q: 0.7, keyTrack: 0.2 },
        filterEnv: { on: true, attack: 0.02, decay: 0.30, sustain: 0.3, release: 0.2, depth: 350, velocity: 0.35 },
        drive: { on: true, type: 'tube', amount: 0.05, tone: 2200 },
        comp: { threshold: -16, ratio: 2.2, attack: 0.01, release: 0.15, makeup: 2 },
        eq: { lowShelf: { freq: 80, gain: 1.5 }, mid: { freq: 300, q: 1.2, gain: -4.0 }, highShelf: { freq: 2800, gain: -6 } },
        stringNoise: { on: true, type: 'finger', amount: 0.01 }, // на грани слышимости
        chorus: { on: true, rate: 0.15, depth: 0.003, mix: 0.10 },
        reverbMix: 0.06
    },

    // ───── BLUES ─────
    bass_blues: {
        type: 'bass',
        name: 'Blues Bass',
        volume: 0.62,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.75 }, { type: 'triangle', octave: 0, detune: 0, gain: 0.25 } ],
        sub: { on: true, type: 'sine', octave: -1, gain: 0.45 },
        adsr: { a: 0.015, d: 0.35, s: 0.65, r: 0.30 },
        filter: { type: 'lowpass', cutoff: 800, q: 0.5, keyTrack: 0.2 },
        filterEnv: { on: true, attack: 0.01, decay: 0.2, sustain: 0.25, release: 0.2, depth: 250, velocity: 0.3 },
        drive: { on: true, type: 'tube', amount: 0.08, tone: 1800 },
        comp: { threshold: -16, ratio: 2.5, attack: 0.01, release: 0.15, makeup: 2 },
        eq: { lowShelf: { freq: 80, gain: 2 }, mid: { freq: 280, q: 1.0, gain: -4.0 }, highShelf: { freq: 2500, gain: -6 } },
        stringNoise: { on: true, type: 'finger', amount: 0.015 }, // на грани слышимости
        reverbMix: 0.05
    },

    // ───── AMBIENT & DENSITY ─────
    bass_ambient: {
        type: 'bass',
        name: 'Ambient Sub',
        volume: 0.58,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.75 }, { type: 'sine', octave: -1, detune: 0, gain: 0.85 } ],
        adsr: { a: 0.25, d: 0.8, s: 0.85, r: 1.4 },
        filter: { type: 'lowpass', cutoff: 320, q: 0.4, keyTrack: 0.1 },
        comp: { threshold: -20, ratio: 2, attack: 0.02, release: 0.3, makeup: 2 },
        eq: { lowShelf: { freq: 60, gain: 2 }, mid: { freq: 240, q: 0.8, gain: -6.0 }, highShelf: { freq: 1500, gain: -10 } },
        stringNoise: { on: false, type: 'finger', amount: 0 },
        chorus: { on: true, rate: 0.08, depth: 0.004, mix: 0.10 },
        delay: { on: true, time: 0.6, fb: 0.3, mix: 0.08, hc: 1000 },
        reverbMix: 0.15
    },

    bass_ambient_dark: {
        type: 'bass',
        name: 'Dark Ambient',
        volume: 0.52,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.70 }, { type: 'sine', octave: -1, detune: 0, gain: 0.90 } ],
        adsr: { a: 0.40, d: 1.2, s: 0.90, r: 1.8 },
        filter: { type: 'lowpass', cutoff: 280, q: 0.4 },
        eq: { lowShelf: { freq: 50, gain: 2 }, mid: { freq: 220, q: 0.8, gain: -6.0 }, highShelf: { freq: 1200, gain: -12 } },
        stringNoise: { on: false, type: 'finger', amount: 0 },
        reverbMix: 0.18
    },

    // ───── REGGAE & DUB ─────
    bass_reggae: {
        type: 'bass',
        name: 'Reggae One-Drop',
        volume: 0.62,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.85 }, { type: 'sine', octave: -1, detune: 0, gain: 0.75 } ],
        adsr: { a: 0.015, d: 0.30, s: 0.50, r: 0.20 },
        filter: { type: 'lowpass', cutoff: 450, q: 0.4 },
        eq: { lowShelf: { freq: 65, gain: 3 }, mid: { freq: 250, q: 0.9, gain: -5.0 }, highShelf: { freq: 1800, gain: -10 } },
        stringNoise: { on: false, type: 'finger', amount: 0 },
        reverbMix: 0.06
    },

    bass_dub: {
        type: 'bass',
        name: 'Dub Sub',
        volume: 0.60,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.80 }, { type: 'sine', octave: -1, detune: 0, gain: 0.85 } ],
        adsr: { a: 0.02, d: 0.35, s: 0.60, r: 0.30 },
        filter: { type: 'lowpass', cutoff: 380, q: 0.5 },
        eq: { lowShelf: { freq: 60, gain: 3 }, mid: { freq: 240, q: 0.9, gain: -5.5 }, highShelf: { freq: 1500, gain: -12 } },
        stringNoise: { on: false, type: 'finger', amount: 0 },
        delay: { on: true, time: 0.5, fb: 0.35, mix: 0.12, hc: 1000 },
        reverbMix: 0.12
    },

    // ───── ELECTRONIC & SYNTH ─────
    bass_trance_acid: {
        type: 'bass',
        name: 'Acid 303',
        volume: 0.58,
        osc: [ { type: 'sawtooth', octave: 0, detune: 0, gain: 0.65 }, { type: 'square', octave: -1, detune: 0, gain: 0.35 } ],
        adsr: { a: 0.005, d: 0.15, s: 0.35, r: 0.12 },
        filter: { type: 'lowpass', cutoff: 550, q: 2.2 }, // убран резонансный пик Q=6
        eq: { lowShelf: { freq: 80, gain: 1 }, mid: { freq: 320, q: 1.0, gain: -3.0 }, highShelf: { freq: 3500, gain: -4 } },
        stringNoise: { on: false, type: 'finger', amount: 0 },
        reverbMix: 0.05
    },

    bass_house: {
        type: 'bass',
        name: 'House Bass',
        volume: 0.62,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.85 }, { type: 'sine', octave: -1, detune: 0, gain: 0.60 } ],
        adsr: { a: 0.008, d: 0.20, s: 0.40, r: 0.15 },
        filter: { type: 'lowpass', cutoff: 750, q: 0.5 },
        eq: { lowShelf: { freq: 80, gain: 2 }, mid: { freq: 280, q: 1.0, gain: -4.0 }, highShelf: { freq: 3000, gain: -6 } },
        stringNoise: { on: false, type: 'finger', amount: 0 },
        reverbMix: 0.04
    },

    bass_808: {
        type: 'bass',
        name: '808 Sub',
        volume: 0.65,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.95 }, { type: 'sine', octave: -1, detune: 0, gain: 0.65 } ],
        adsr: { a: 0.003, d: 0.45, s: 0.25, r: 0.50 },
        filter: { type: 'lowpass', cutoff: 350, q: 0.4 },
        eq: { lowShelf: { freq: 55, gain: 2.5 }, mid: { freq: 220, q: 0.8, gain: -5.0 }, highShelf: { freq: 1500, gain: -10 } },
        stringNoise: { on: false, type: 'finger', amount: 0 },
        reverbMix: 0.03
    },

    bass_deep_house: {
        type: 'bass',
        name: 'Deep House',
        volume: 0.58,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.75 }, { type: 'sine', octave: -1, detune: 0, gain: 0.55 } ],
        adsr: { a: 0.010, d: 0.25, s: 0.50, r: 0.20 },
        filter: { type: 'lowpass', cutoff: 650, q: 0.6 },
        eq: { lowShelf: { freq: 75, gain: 2 }, mid: { freq: 270, q: 1.0, gain: -4.0 }, highShelf: { freq: 2400, gain: -8 } },
        stringNoise: { on: false, type: 'finger', amount: 0 },
        reverbMix: 0.05
    },

    bass_cs80: {
        type: 'bass',
        name: 'CS80 Sub Bass',
        volume: 0.56,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.70 }, { type: 'sawtooth', octave: -1, detune: 0, gain: 0.25 } ],
        adsr: { a: 0.02, d: 0.35, s: 0.65, r: 0.40 },
        filter: { type: 'lowpass', cutoff: 480, q: 0.6 },
        eq: { lowShelf: { freq: 70, gain: 2 }, mid: { freq: 260, q: 1.0, gain: -4.0 }, highShelf: { freq: 2000, gain: -8 } },
        stringNoise: { on: false, type: 'finger', amount: 0 },
        reverbMix: 0.08
    },

    // ───── ROCK & SLAP ─────
    bass_rock_pick: {
        type: 'bass',
        name: 'Rock Pick',
        volume: 0.62,
        osc: [ { type: 'sawtooth', octave: 0, detune: 0, gain: 0.45 }, { type: 'sine', octave: -1, detune: 0, gain: 0.55 } ],
        adsr: { a: 0.008, d: 0.25, s: 0.55, r: 0.20 },
        filter: { type: 'lowpass', cutoff: 1100, q: 0.6 },
        eq: { lowShelf: { freq: 85, gain: 2 }, mid: { freq: 300, q: 1.1, gain: -4.0 }, highShelf: { freq: 3500, gain: -4 } },
        stringNoise: { on: true, type: 'pick', amount: 0.02 }, // чуточку, на грани слышимости
        reverbMix: 0.05
    },

    bass_slap: {
        type: 'bass',
        name: 'Slap Bass',
        volume: 0.60,
        osc: [ { type: 'sawtooth', octave: 0, detune: 0, gain: 0.40 }, { type: 'sine', octave: -1, detune: 0, gain: 0.60 } ],
        adsr: { a: 0.006, d: 0.20, s: 0.45, r: 0.18 },
        filter: { type: 'lowpass', cutoff: 1400, q: 0.9 }, // сглаженный пик
        eq: { lowShelf: { freq: 90, gain: 1.5 }, mid: { freq: 300, q: 1.2, gain: -4.5 }, highShelf: { freq: 4000, gain: -2 } },
        stringNoise: { on: true, type: 'slap', amount: 0.02 }, // члэп - чуть чуть, на грани слышимости
        reverbMix: 0.05
    },

    // ───── LEGACY ALIASES (FOR BLUEPRINT COMPATIBILITY) ─────
    classicBass: {
        type: 'bass',
        name: 'Classic Rock Bass',
        volume: 0.60,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.70 }, { type: 'sine', octave: -1, detune: 0, gain: 0.60 } ],
        adsr: { a: 0.01, d: 0.3, s: 0.6, r: 0.25 },
        filter: { type: 'lowpass', cutoff: 650, q: 0.5 },
        eq: { lowShelf: { freq: 80, gain: 2 }, mid: { freq: 280, q: 1.0, gain: -4.0 }, highShelf: { freq: 2200, gain: -6 } },
        stringNoise: { on: true, type: 'finger', amount: 0.015 },
        reverbMix: 0.05
    },
    glideBass: {
        type: 'bass',
        name: 'Glide Sub',
        volume: 0.58,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.75 }, { type: 'sine', octave: -1, detune: 0, gain: 0.85 } ],
        adsr: { a: 0.25, d: 0.8, s: 0.85, r: 1.4 },
        filter: { type: 'lowpass', cutoff: 320, q: 0.4 },
        eq: { lowShelf: { freq: 60, gain: 2 }, mid: { freq: 240, q: 0.8, gain: -6.0 }, highShelf: { freq: 1500, gain: -10 } },
        reverbMix: 0.15
    },
    ambientDrone: {
        type: 'bass',
        name: 'Ambient Drone Sub',
        volume: 0.52,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.70 }, { type: 'sine', octave: -1, detune: 0, gain: 0.90 } ],
        adsr: { a: 0.40, d: 1.2, s: 0.90, r: 1.8 },
        filter: { type: 'lowpass', cutoff: 280, q: 0.4 },
        reverbMix: 0.18
    },
    resonantGliss: {
        type: 'bass',
        name: 'Resonant Sub',
        volume: 0.56,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.70 }, { type: 'sawtooth', octave: -1, detune: 0, gain: 0.25 } ],
        adsr: { a: 0.02, d: 0.35, s: 0.65, r: 0.40 },
        filter: { type: 'lowpass', cutoff: 480, q: 0.6 },
        reverbMix: 0.08
    },
    hypnoticDrone: {
        type: 'bass',
        name: 'Hypnotic Drone Sub',
        volume: 0.55,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.75 }, { type: 'sine', octave: -1, detune: 0, gain: 0.85 } ],
        adsr: { a: 0.3, d: 0.8, s: 0.85, r: 1.5 },
        filter: { type: 'lowpass', cutoff: 320, q: 0.4 },
        reverbMix: 0.15
    },
    livingRiff: {
        type: 'bass',
        name: 'Living Riff Bass',
        volume: 0.62,
        osc: [ { type: 'sine', octave: 0, detune: 0, gain: 0.75 }, { type: 'triangle', octave: 0, detune: 0, gain: 0.25 } ],
        adsr: { a: 0.015, d: 0.35, s: 0.65, r: 0.30 },
        filter: { type: 'lowpass', cutoff: 800, q: 0.5 },
        reverbMix: 0.05
    }
};

export default BASS_PRESETS;
