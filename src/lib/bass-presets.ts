import type { BassPreset } from './instrument-factory';

export const BASS_PRESET_INFO: Record<string, { description: string; color: string; } | null> = {
  bass_jazz_warm: { description: 'Warm, round, finger-style jazz bass.', color: '#A0522D' },
  bass_jazz_fretless: { description: 'Expressive "mwah" sound of a fretless bass.', color: '#4682B4' },
  bass_blues: { description: 'Classic blues bass with a slight grit.', color: '#000080' },
  bass_ambient: { description: 'Deep, slow, atmospheric sub-bass.', color: '#2F4F4F' },
  bass_ambient_dark: { description: 'Very low, rumbling drone for dark soundscapes.', color: '#191970' },
  bass_trance_acid: { description: 'Resonant, squelchy acid bass.', color: '#FFD700' },
  bass_reggae: { description: 'Deep, round, and dubby reggae bass.', color: '#228B22' },
  bass_dub: { description: 'Heavier dub bass with prominent delay.', color: '#556B2F' },
  bass_house: { description: 'Tight, modern, 808-style bass for house music.', color: '#FF69B4' },
  bass_808: { description: 'Classic 808 sub-bass with long decay.', color: '#DC143C' },
  bass_deep_house: { description: 'Warm and groovy bass for deep house.', color: '#9932CC' },
  bass_rock_pick: { description: 'Aggressive picked bass for rock music.', color: '#B22222' },
  bass_slap: { description: 'Bright, percussive slap bass for funk.', color: '#FF4500' },
  bass_cs80: { description: 'Legendary CS80 pitched down for deep synth bass.', color: '#00ced1' },
  classicBass: { description: 'Classic rock bass sound.', color: '#8B4513' },
  glideBass: { description: 'Substituted with Ambient Bass for purity.', color: '#2F4F4F' },
  ambientDrone: { description: 'Deep, evolving drone.', color: '#1A0033' },
  resonantGliss: { description: 'Singing, resonant lead bass.', color: '#8B008B' },
  hypnoticDrone: { description: 'Pulsating, wide drone.', color: '#483D8B' },
  livingRiff: { description: 'Dynamic, expressive riffing bass.', color: '#FF4500' },
};

export const BASS_PRESETS: Record<string, BassPreset> = {
    bass_jazz_warm: {
        type: 'bass' as const,
        name: 'Jazz Upright',
        volume: 0.75, // Усилено
        osc: [ 
            { type: 'sine' as const, octave: 0, detune: 0, gain: 0.8 }, 
            { type: 'sine' as const, octave: 1, detune: 0, gain: 0.1 } 
        ],
        sub: { on: true, type: 'sine' as const, octave: -1, gain: 0.6 },
        adsr: { a: 0.03, d: 0.5, s: 0.6, r: 0.4 },
        filter: { type: 'lowpass' as const, cutoff: 450, q: 0.5, keyTrack: 0.1 },
        comp: { threshold: -22, ratio: 2, attack: 0.01, release: 0.2, makeup: 2 },
        eq: { lowShelf: { freq: 80, gain: 2 }, mid: { freq: 800, q: 1.2, gain: -4 }, highShelf: { freq: 2500, gain: -8 } },
        stringNoise: { on: true, type: 'finger' as const, amount: 0.05 },
        reverbMix: 0.05
    },
    bass_ambient: {
        type: 'bass' as const,
        name: 'Ambient Sub',
        volume: 0.72, // Усилено
        osc: [ { type: 'sine' as const, octave: 0, detune: 0, gain: 0.7 }, { type: 'sine' as const, octave: -1, detune: 0, gain: 0.8 } ],
        adsr: { a: 0.3, d: 0.8, s: 0.85, r: 1.5 },
        filter: { type: 'lowpass' as const, cutoff: 350, q: 0.5, keyTrack: 0.1 },
        comp: { threshold: -20, ratio: 2, attack: 0.02, release: 0.3, makeup: 2 },
        eq: { lowShelf: { freq: 60, gain: 3 }, mid: { freq: 400, q: 0.8, gain: -5 }, highShelf: { freq: 1500, gain: -10 } },
        reverbMix: 0.2
    },
    bass_blues: {
        type: 'bass' as const,
        name: 'Blues Bass',
        volume: 0.78, // Усилено
        osc: [ { type: 'sine' as const, octave: 0, detune: 0, gain: 0.7 }, { type: 'triangle' as const, octave: 0, detune: 3, gain: 0.3 } ],
        adsr: { a: 0.012, d: 0.35, s: 0.65, r: 0.3 },
        filter: { type: 'lowpass' as const, cutoff: 900, q: 0.6, keyTrack: 0.2 },
        drive: { on: true, type: 'tube' as const, amount: 0.15, tone: 2000 },
        comp: { threshold: -15, ratio: 3, attack: 0.008, release: 0.12, makeup: 3 },
        eq: { lowShelf: { freq: 90, gain: 2 }, mid: { freq: 600, q: 1.0, gain: 0 }, highShelf: { freq: 2800, gain: -6 } },
        reverbMix: 0.08
    },
    bass_808: {
        type: 'bass' as const,
        name: '808 Sub',
        volume: 0.82, // Усилено
        osc: [ { type: 'sine' as const, octave: 0, detune: 0, gain: 1.0 }, { type: 'sine' as const, octave: -1, detune: 0, gain: 0.7 } ],
        adsr: { a: 0.001, d: 0.4, s: 0.2, r: 0.5 },
        filter: { type: 'lowpass' as const, cutoff: 400, q: 0.4 },
        reverbMix: 0.05
    }
};

// ... Rest of the file remained same
