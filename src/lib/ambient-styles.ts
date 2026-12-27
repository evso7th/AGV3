/**
 * @fileOverview Ambient / Psychedelic Prog-Ambient Style Profiles V1.0
 * #ЗАЧЕМ: Превращает Ambient из пустых текстур в психоделический прог-эмбиент
 *         (в духе Pink Floyd «Shine On You Crazy Diamond», Manfred Mann «Give Me the Good Earth»,
 *         Camel, Tangerine Dream, Klaus Schulze):
 *         - accompaniment      = широкие тёплые пэды и аккорды (фундамент / ландшафт)
 *         - pianoAccompaniment = медленные прог-арпеджио / Rhodes / органное дыхание
 *         - melody             = парящая певучая психоделическая + прог-линия (до A5–C6)
 *         - harmony            = ТОЛЬКО «перчик»: теневая ритм-гитара (guitarChords / yamahaChords / telecasterChords)
 *         - drums              = почти полная замена ударных на живую ритмическую перкуссию
 *                                (perc, tube, cymbal_bell, cowbell, brush, мягкие томы)
 */

import type { FractalEvent, GhostChord, Mood } from '@/types/music';
import type { Dynamics, Phrasing, Technique } from '@/types/fractal';
import { calculateMusiNum, TICK_TO_BEAT, TICKS_PER_BAR } from './music-theory';

export type AmbientStyleId =
  | 'shine_on_horizon'
  | 'good_earth_prog'
  | 'echoes_moon'
  | 'solar_prog'
  | 'cosmic_monolith';

export interface AmbientStyleProfile {
  id: AmbientStyleId;
  label: string;
  melodyCeiling: number;
  melodyFloor: number;
  accompKeepProb: number;
  accompBarChance: number;
  padTimbre: string;
  padWeight: number;
  arpTimbre: string;
  arpChance: number;
  arpDensity: number;
  melodyDefaultTimbre: string;
  melodyPeakTimbre: string;
  melodyAttack: number;
  melodyRelease: number;
  /** Шанс редкого «перчика» теневой ритм-гитары в слое harmony. */
  harmonySpiceChance: number;
  harmonySpiceWeight: number;
  harmonyTimbres: ('guitarChords' | 'telecasterChords' | 'yamahaChords' | 'violin')[];
  percStyle: 'horizon_bells' | 'pastoral_pulse' | 'deep_toms' | 'solar_groove' | 'monolith_poly';
  bassStyle: 'wright_drone' | 'earth_pulse' | 'moon_swell' | 'solar_glide' | 'monolith_sub';
  allowSoftHeartbeatKick: boolean;
  /** Минимальный/максимальный интервал (в тактах) между лёгким музыкальным «хулиганством». */
  mischiefCooldownMin: number;
  mischiefCooldownMax: number;
  /** «Степень озорства» 0..1 — влияет на яркость и выбор штриха. */
  mischiefPlayfulness: number;
  mutationPool: ('none' | 'jitter')[];
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const MIDI_NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const LOADED_PERC = [
  'drum_perc-001', 'drum_perc-002', 'drum_perc-005',
  'drum_perc-006', 'drum_perc-009', 'drum_perc-012',
];
const LOADED_TUBES = [
  'drum_tube-001', 'drum_tube-003', 'drum_tube-004', 'drum_tube-009',
  'drum_tube-011', 'drum_tube-014', 'drum_tube-015', 'drum_tube-016',
  'drum_tube-019', 'drum_tube-020',
];
const METAL_TUBES = [
  'drum_tube-003', 'drum_tube-009', 'drum_tube-011', 'drum_tube-016', 'drum_tube-019',
];

const AMBIENT_PROFILES: Record<AmbientStyleId, AmbientStyleProfile> = {
  shine_on_horizon: {
    id: 'shine_on_horizon',
    label: 'Shine On Horizon',
    melodyCeiling: 83, // B5 — парящие гилморовские фразы
    melodyFloor: 55,
    accompKeepProb: 0.85,
    accompBarChance: 0.96,
    padTimbre: 'synth_ambient_pad_lush',
    padWeight: 0.56,
    arpTimbre: 'ep_rhodes_warm',
    arpChance: 0.68,
    arpDensity: 0.50,
    melodyDefaultTimbre: 'guitar_shineOn',
    melodyPeakTimbre: 'guitar_shineOn',
    melodyAttack: 0.035,
    melodyRelease: 2.6,
    harmonySpiceChance: 0.34,
    harmonySpiceWeight: 0.42,
    harmonyTimbres: ['guitarChords', 'yamahaChords'],
    percStyle: 'horizon_bells',
    bassStyle: 'wright_drone',
    allowSoftHeartbeatKick: false,
    mischiefCooldownMin: 6,
    mischiefCooldownMax: 9,
    mischiefPlayfulness: 0.60,
    mutationPool: ['none', 'none', 'none', 'jitter'],
  },
  good_earth_prog: {
    id: 'good_earth_prog',
    label: 'Good Earth Space Prog',
    melodyCeiling: 84, // C6 — светлый пасторальный простор
    melodyFloor: 55,
    accompKeepProb: 0.88,
    accompBarChance: 0.96,
    padTimbre: 'synth_ambient_pad_lush',
    padWeight: 0.54,
    arpTimbre: 'ep_rhodes_warm',
    arpChance: 0.82,
    arpDensity: 0.68,
    melodyDefaultTimbre: 'guitar_shineOn',
    melodyPeakTimbre: 'synth',
    melodyAttack: 0.02,
    melodyRelease: 2.2,
    harmonySpiceChance: 0.42,
    harmonySpiceWeight: 0.44,
    harmonyTimbres: ['yamahaChords', 'guitarChords'],
    percStyle: 'pastoral_pulse',
    bassStyle: 'earth_pulse',
    allowSoftHeartbeatKick: false,
    mischiefCooldownMin: 5,
    mischiefCooldownMax: 8,
    mischiefPlayfulness: 0.78,
    mutationPool: ['none', 'none', 'none', 'jitter'],
  },
  echoes_moon: {
    id: 'echoes_moon',
    label: 'Echoes of the Moon',
    melodyCeiling: 81, // A5 — глубокая кинематографичная певучесть
    melodyFloor: 52,
    accompKeepProb: 0.82,
    accompBarChance: 0.94,
    padTimbre: 'synth_ambient_pad_lush',
    padWeight: 0.58,
    arpTimbre: 'ep_rhodes_warm',
    arpChance: 0.72,
    arpDensity: 0.55,
    melodyDefaultTimbre: 'guitar_shineOn',
    melodyPeakTimbre: 'guitar_muffLead',
    melodyAttack: 0.03,
    melodyRelease: 2.8,
    harmonySpiceChance: 0.36,
    harmonySpiceWeight: 0.40,
    harmonyTimbres: ['guitarChords', 'telecasterChords', 'violin'],
    percStyle: 'deep_toms',
    bassStyle: 'moon_swell',
    allowSoftHeartbeatKick: true,
    mischiefCooldownMin: 7,
    mischiefCooldownMax: 11,
    mischiefPlayfulness: 0.48,
    mutationPool: ['none', 'none', 'jitter'],
  },
  solar_prog: {
    id: 'solar_prog',
    label: 'Solar Prog',
    melodyCeiling: 84, // C6 — светлые прог-мелодии
    melodyFloor: 57,
    accompKeepProb: 0.88,
    accompBarChance: 0.96,
    padTimbre: 'organ_soft_jazz',
    padWeight: 0.52,
    arpTimbre: 'ep_rhodes_warm',
    arpChance: 0.88,
    arpDensity: 0.78,
    melodyDefaultTimbre: 'synth',
    melodyPeakTimbre: 'guitar_shineOn',
    melodyAttack: 0.015,
    melodyRelease: 1.9,
    harmonySpiceChance: 0.46,
    harmonySpiceWeight: 0.46,
    harmonyTimbres: ['guitarChords', 'yamahaChords'],
    percStyle: 'solar_groove',
    bassStyle: 'solar_glide',
    allowSoftHeartbeatKick: false,
    mischiefCooldownMin: 5,
    mischiefCooldownMax: 7,
    mischiefPlayfulness: 0.90,
    mutationPool: ['none', 'none', 'jitter'],
  },
  cosmic_monolith: {
    id: 'cosmic_monolith',
    label: 'Cosmic Monolith',
    melodyCeiling: 79, // G5 — мрачный поющий сустейн без визга
    melodyFloor: 48,
    accompKeepProb: 0.78,
    accompBarChance: 0.92,
    padTimbre: 'synth_ambient_pad_lush',
    padWeight: 0.60,
    arpTimbre: 'ep_rhodes_warm',
    arpChance: 0.56,
    arpDensity: 0.48,
    melodyDefaultTimbre: 'guitar_muffLead',
    melodyPeakTimbre: 'synth',
    melodyAttack: 0.025,
    melodyRelease: 2.5,
    harmonySpiceChance: 0.34,
    harmonySpiceWeight: 0.44,
    harmonyTimbres: ['telecasterChords', 'guitarChords'],
    percStyle: 'monolith_poly',
    bassStyle: 'monolith_sub',
    allowSoftHeartbeatKick: true,
    mischiefCooldownMin: 7,
    mischiefCooldownMax: 11,
    mischiefPlayfulness: 0.42,
    mutationPool: ['none', 'none', 'jitter'],
  },
};

export function getAmbientStyleProfile(mood: Mood | string): AmbientStyleProfile {
  const m = String(mood || 'calm').toLowerCase();
  switch (m) {
    case 'calm':
    case 'contemplative':
      return AMBIENT_PROFILES.shine_on_horizon;
    case 'dreamy':
      return AMBIENT_PROFILES.good_earth_prog;
    case 'melancholic':
    case 'gloomy':
      return AMBIENT_PROFILES.echoes_moon;
    case 'joyful':
    case 'enthusiastic':
    case 'epic':
      return AMBIENT_PROFILES.solar_prog;
    case 'dark':
    case 'anxious':
      return AMBIENT_PROFILES.cosmic_monolith;
    default:
      return AMBIENT_PROFILES.shine_on_horizon;
  }
}

export function wrapAmbientNote(midi: number, profile: AmbientStyleProfile): number {
  let v = midi;
  if (!isFinite(v) || isNaN(v)) return 64;
  while (v > profile.melodyCeiling) v -= 12;
  while (v < profile.melodyFloor) v += 12;
  return v;
}

function seededRand(seed: number, salt: number): number {
  let h = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(salt | 0, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Широкие пэды и аккорды в слое `accompaniment` (фундамент / ландшафт!).
 * НЕ в harmony — harmony остаётся только для теневой ритм-гитары.
 */
export function renderAmbientPadChords(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number
): FractalEvent[] {
  const root = chord.rootNote + 12;
  const isMinor = chord.chordType === 'minor';
  const third = isMinor ? 3 : 4;
  const seventh = isMinor ? 10 : 11;
  const add9 = 14;

  // На пике в dark добавляем мистическое тритоновое напряжение в верхний голос
  const intervals =
    profile.id === 'cosmic_monolith' && tension > 0.70
      ? [0, 3, 6, 10]
      : [0, third, 7, tension > 0.42 ? seventh : 12, ...(tension > 0.68 ? [add9] : [])];

  // Плавное дыхание по длительности — 1 широкий аккорд на такт с мягким арпеджированием атаки
  const wrapPad = (midi: number) => {
    let n = midi;
    while (n > 76) n -= 12;
    while (n < 48) n += 12;
    return n;
  };

  return intervals.map((iv, idx) => ({
    type: 'accompaniment',
    note: wrapPad(root + iv),
    time: idx * 0.09,
    duration: 3.9,
    weight: clamp(profile.padWeight + tension * 0.08 - idx * 0.035, 0.34, 0.72),
    technique: 'swell' as Technique,
    dynamics: tension > 0.6 ? 'mp' : 'p',
    phrasing: 'legato' as Phrasing,
    pan: idx % 2 === 0 ? -0.22 : 0.22,
    params: {
      attack: 0.48 + idx * 0.06,
      release: 2.8,
      isAmbientPad: true,
      seedOffset: seededRand(seed + epoch, 11 + idx),
    },
  }));
}

/**
 * Медленные текучие прог-арпеджио в `pianoAccompaniment` (Berlin School / Manfred Mann / Camel).
 */
export function renderAmbientArpeggio(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number
): FractalEvent[] {
  if (seededRand(seed + epoch, 211) > profile.arpChance) return [];

  const root = chord.rootNote + 12;
  const isMinor = chord.chordType === 'minor';
  const scale = isMinor ? [0, 3, 7, 10, 12, 14] : [0, 4, 7, 11, 12, 14];
  const slots = profile.percStyle === 'monolith_poly'
    ? [0, 2.4, 4.8, 7.2, 9.6]
    : [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5];
  const count = Math.max(2, Math.round(slots.length * clamp(profile.arpDensity * (0.65 + tension * 0.45), 0.3, 1.0)));

  const events: FractalEvent[] = [];
  for (let i = 0; i < count; i++) {
    const t = slots[i];
    const deg = scale[(i + (epoch % 2) + calculateMusiNum(epoch, 19, seed, 3)) % scale.length];
    events.push({
      type: 'pianoAccompaniment',
      note: wrapAmbientNote(root + deg, profile),
      time: t * TICK_TO_BEAT,
      duration: 1.35 * TICK_TO_BEAT,
      weight: clamp(0.40 + (i % 2 === 0 ? 0.08 : 0) + tension * 0.12, 0.30, 0.68),
      technique: 'swell' as Technique,
      dynamics: 'mp' as Dynamics,
      phrasing: 'legato' as Phrasing,
      pan: i % 2 === 0 ? -0.34 : 0.34,
      params: {
        attack: 0.03,
        release: 1.55,
        isAmbientArp: true,
      },
    });
  }
  return events;
}

/**
 * Парящая психоделическо-прогрессивная мелодия-фолбэк (Shine On / Good Earth),
 * с «дыханием» (длинными нотами и паузами между фразами).
 */
export function renderAmbientFallbackMelody(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number
): FractalEvent[] {
  const barIn4 = ((epoch % 4) + 4) % 4;
  // В 4-м такте оставляем немного больше воздуха, чтобы мотив «дышал»
  const isBreathBar = barIn4 === 3 && tension < 0.62;
  const root = chord.rootNote + 12;
  const isMinor = chord.chordType === 'minor';
  const scale =
    profile.id === 'cosmic_monolith'
      ? [0, 2, 3, 6, 7, 10, 12] // мрачная психоделика с редким ♭5
      : isMinor
        ? [0, 2, 3, 5, 7, 10, 12, 14] // дорийско-минорная певучесть Гилмора
        : [0, 2, 4, 7, 9, 11, 12, 14]; // светлый прог-мажор (Good Earth / Camel)

  const slots = isBreathBar
    ? [0, 6]
    : tension > 0.65
      ? [0, 3, 6, 9]
      : [0, 4.5, 7.5];

  const phraseShift = calculateMusiNum(Math.floor(epoch / 4), 17, seed, 3);
  const events: FractalEvent[] = [];
  slots.forEach((t, i) => {
    const stepIdx = (phraseShift + i * 2 + calculateMusiNum(epoch, 11 + i, seed, 3)) % scale.length;
    const durTicks = i === slots.length - 1 ? 3.8 : 2.6;
    events.push({
      type: 'melody',
      note: wrapAmbientNote(root + scale[stepIdx], profile),
      time: t * TICK_TO_BEAT,
      duration: durTicks * TICK_TO_BEAT,
      weight: clamp(0.76 + tension * 0.16 + (i === 0 ? 0.04 : 0), 0.70, 0.98),
      technique: (i === 0 || i === slots.length - 1 ? 'vb' : 'swell') as Technique,
      dynamics: tension > 0.62 ? 'mf' : 'mp',
      phrasing: 'legato' as Phrasing,
      params: {
        attack: profile.melodyAttack,
        release: profile.melodyRelease,
      },
    });
  });

  return events;
}

/**
 * Слой `harmony` — ТОЛЬКО «перчик» в виде теневой ритм-гитары (guitarChords / yamahaChords / telecasterChords)
 * и редкой скрипичной краски в melancholic. Пэды живут строго в `accompaniment`!
 */
export function renderAmbientHarmonySpice(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number
): { events: FractalEvent[]; timbre: string } | null {
  if (seededRand(seed + epoch, 353) > profile.harmonySpiceChance) return null;

  const timbreIdx = calculateMusiNum(Math.floor(epoch / 2), 23, seed, profile.harmonyTimbres.length);
  const timbre = profile.harmonyTimbres[timbreIdx];
  const root = chord.rootNote + 12;
  const isMinor = chord.chordType === 'minor';
  const pc = ((chord.rootNote % 12) + 12) % 12;
  const chordName = MIDI_NOTE_NAMES_SHARP[pc] + (isMinor ? 'm' : '');
  const barIn2 = ((epoch % 2) + 2) % 2;

  if (timbre === 'violin') {
    const third = isMinor ? 3 : 4;
    return {
      timbre,
      events: [
        {
          type: 'harmony',
          note: wrapAmbientNote(root + (barIn2 === 0 ? third : 7), profile),
          time: 1.5 * TICK_TO_BEAT,
          duration: 3.0,
          weight: clamp(profile.harmonySpiceWeight + tension * 0.08, 0.30, 0.56),
          technique: 'swell' as Technique,
          dynamics: 'p',
          phrasing: 'legato' as Phrasing,
          pan: 0.32,
          params: { attack: 0.55, release: 2.2 },
        },
      ],
    };
  }

  // Теневой гитарный аккорд — мягкий редкий «перчик» на 2-й или 3-й доле (не забивает мелодию и пэд)
  const hitTick = barIn2 === 0 ? 6 : 3;
  return {
    timbre,
    events: [
      {
        type: 'harmony',
        note: wrapAmbientNote(root, profile),
        time: hitTick * TICK_TO_BEAT,
        duration: 2.2,
        weight: clamp(profile.harmonySpiceWeight + tension * 0.10, 0.32, 0.60),
        technique: 'hit' as Technique,
        dynamics: 'mp',
        phrasing: 'legato' as Phrasing,
        chordName,
        pan: barIn2 === 0 ? 0.34 : -0.34,
        params: { attack: 0.015, release: 1.8, isGuitarSpice: true },
      },
    ],
  };
}

/**
 * Живой, дышащий бас-фундамент под пэдами (отделён от перкуссии и не давит).
 */
export function renderAmbientBass(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  constrainBass: (n: number) => number
): FractalEvent[] {
  const root = chord.rootNote - 12;
  const third = chord.chordType === 'minor' ? 3 : 4;
  const fifth = 7;
  const barIn4 = ((epoch % 4) + 4) % 4;

  let steps: { t: number; iv: number; d: number; w: number }[];
  if (profile.bassStyle === 'wright_drone') {
    steps = [
      { t: 0, iv: 0, d: 3.6, w: 0.78 },
      ...(barIn4 === 3 ? [{ t: 9, iv: fifth, d: 1.4, w: 0.60 }] : []),
    ];
  } else if (profile.bassStyle === 'earth_pulse') {
    steps = [
      { t: 0, iv: 0, d: 2.4, w: 0.80 },
      { t: 6, iv: fifth, d: 2.0, w: 0.70 },
      ...(tension > 0.55 ? [{ t: 9, iv: third, d: 1.2, w: 0.62 }] : []),
    ];
  } else if (profile.bassStyle === 'solar_glide') {
    steps = [
      { t: 0, iv: 0, d: 2.0, w: 0.82 },
      { t: 4.5, iv: third, d: 1.2, w: 0.66 },
      { t: 6, iv: fifth, d: 1.9, w: 0.74 },
      { t: 10.5, iv: 0, d: 1.0, w: 0.64 },
    ];
  } else if (profile.bassStyle === 'monolith_sub') {
    steps = [
      { t: 0, iv: 0, d: 3.2, w: 0.88 },
      { t: 6, iv: tension > 0.68 && barIn4 === 3 ? 6 : 0, d: 2.2, w: 0.78 },
    ];
  } else {
    // moon_swell
    steps = [
      { t: 0, iv: 0, d: 2.8, w: 0.80 },
      { t: 7.5, iv: barIn4 % 2 === 1 ? fifth : third, d: 1.8, w: 0.66 },
    ];
  }

  return steps.map(s => ({
    type: 'bass',
    note: constrainBass(root + s.iv),
    time: s.t * TICK_TO_BEAT,
    duration: s.d * TICK_TO_BEAT,
    weight: clamp(s.w * (0.9 + tension * 0.1), 0.55, 0.94),
    technique: 'swell' as Technique,
    dynamics: 'p' as Dynamics,
    phrasing: 'legato' as Phrasing,
    params: { attack: 0.08, release: 1.4, ambientBassStyle: profile.bassStyle },
  }));
}

/**
 * Ритмическая перкуссия вместо стандартных ударных!
 * Все сэмплы строго из BLUES_KIT_CORE (perc, tube, cymbal_bell, cowbell, brush, *_soft toms, ride_wetter).
 * Бочка (kick_soft) — только как редчайший глухой «сердечный пульс» в dark/melancholic.
 */
export function renderAmbientPercussion(
  epoch: number,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number
): FractalEvent[] {
  const events: FractalEvent[] = [];
  const barIn4 = ((epoch % 4) + 4) % 4;
  const barIn8 = ((epoch % 8) + 8) % 8;

  const pushHit = (sample: string, tick: number, weight: number, pan: number, dur: number = 0.18) => {
    events.push({
      type: sample as any,
      note: 60,
      time: tick * TICK_TO_BEAT,
      duration: dur,
      weight: clamp(weight, 0.24, 0.80),
      technique: 'hit' as Technique,
      dynamics: weight > 0.55 ? 'mf' : 'mp',
      phrasing: 'staccato' as Phrasing,
      pan,
    });
  };

  if (profile.percStyle === 'horizon_bells') {
    // Shine On: просторные колокольчики, мягкая щётка, редкая трубка
    pushHit(barIn4 % 2 === 0 ? 'drum_cymbal_bell1' : 'drum_cymbal_bell2', 0, 0.44 + tension * 0.10, -0.35, 0.45);
    pushHit(barIn4 % 2 === 0 ? 'drum_brush1' : 'drum_brush2', 6, 0.42 + tension * 0.12, 0.28, 0.28);
    if (seededRand(seed + epoch, 31) < 0.72) {
      pushHit(LOADED_TUBES[calculateMusiNum(epoch, 19, seed, LOADED_TUBES.length)], 9, 0.46 + tension * 0.12, 0.44);
    }
    if (tension > 0.48) {
      pushHit(LOADED_PERC[calculateMusiNum(epoch + 1, 23, seed, LOADED_PERC.length)], 4.5, 0.40 + tension * 0.12, -0.44);
    }
  } else if (profile.percStyle === 'pastoral_pulse') {
    // Give Me the Good Earth: мягкое, переливающееся «дыхание» перков, трубок и щёток
    pushHit('drum_brush1', 3, 0.44 + tension * 0.10, -0.22);
    pushHit('drum_brush2', 9, 0.44 + tension * 0.10, 0.22);
    [1.5, 7.5].forEach((tick, i) => {
      if (seededRand(seed + epoch, 43 + i) < 0.78) {
        pushHit(LOADED_PERC[calculateMusiNum(epoch + i, 17, seed, LOADED_PERC.length)], tick, 0.48 + tension * 0.12, i === 0 ? -0.42 : 0.42);
      }
    });
    if (barIn4 % 2 === 1 || tension > 0.50) {
      pushHit(LOADED_TUBES[calculateMusiNum(epoch + 2, 29, seed, LOADED_TUBES.length)], 10.5, 0.48 + tension * 0.14, 0.36);
    }
    if (barIn4 === 3) {
      pushHit('drum_cymbal_bell1', 4.5, 0.42, -0.30, 0.35);
    }
  } else if (profile.percStyle === 'deep_toms') {
    // Echoes of the Moon: глубокие мягкие томы + редкие тьюбы + стеклянные колокольчики
    pushHit('drum_lowtom_soft', 0, 0.52 + tension * 0.12, -0.28, 0.32);
    if (barIn4 % 2 === 1) {
      pushHit('drum_midtom_soft', 6, 0.46 + tension * 0.12, 0.28, 0.28);
    }
    if (barIn4 === 3) {
      pushHit('drum_hightom_soft', 9, 0.44, 0.38, 0.25);
    }
    pushHit(LOADED_TUBES[calculateMusiNum(epoch, 23, seed, LOADED_TUBES.length)], 4.5, 0.46 + tension * 0.12, -0.46);
    if (seededRand(seed + epoch, 59) < 0.65) {
      pushHit(barIn8 >= 4 ? 'drum_cymbal_bell2' : 'drum_cymbal_bell1', 10.5, 0.42, 0.42, 0.4);
    }
    // Очень редкий глухой «пульс сердца»
    if (profile.allowSoftHeartbeatKick && barIn4 === 0 && tension > 0.52) {
      pushHit('drum_kick_soft', 0, 0.46, 0, 0.26);
    }
  } else if (profile.percStyle === 'solar_groove') {
    // Solar Prog: живой безбочечный грув из перков, трубок, коубелла, щёток и райда
    [1.5, 4.5, 7.5, 10.5].forEach((tick, i) => {
      if (i % 2 === 0 || seededRand(seed + epoch, 71 + i) < 0.72) {
        const isTube = i === 1 || i === 3;
        const pool = isTube ? LOADED_TUBES : LOADED_PERC;
        pushHit(pool[calculateMusiNum(epoch + i, 19, seed, pool.length)], tick, 0.50 + tension * 0.14, i % 2 === 0 ? -0.40 : 0.40);
      }
    });
    pushHit(barIn4 % 2 === 0 ? 'drum_brush1' : 'drum_ride_wetter', 0, 0.42, -0.18, 0.38);
    pushHit('drum_brush2', 6, 0.42, 0.18, 0.26);
    if (barIn4 === 1 || barIn4 === 3) {
      pushHit('drum_cowbell', 9, 0.44 + tension * 0.10, 0.32);
    }
  } else {
    // monolith_poly (dark): гипнотический полиритм 5 шагов поверх 4/4 из железных трубок + глухой пульс
    const polyTicks = [0, 2.4, 4.8, 7.2, 9.6];
    polyTicks.forEach((tick, i) => {
      if (seededRand(seed + epoch, 83 + i) < 0.62 + tension * 0.24) {
        const sample =
          i === 2
            ? 'drum_cymbal_bell2'
            : i % 2 === 0
              ? METAL_TUBES[calculateMusiNum(epoch + i, 17, seed, METAL_TUBES.length)]
              : LOADED_PERC[calculateMusiNum(epoch + i, 23, seed, LOADED_PERC.length)];
        pushHit(sample, tick, 0.46 + tension * 0.16, i % 2 === 0 ? -0.48 : 0.48);
      }
    });
    if (barIn4 === 2) {
      pushHit('drum_lowtom_soft', 6, 0.52 + tension * 0.12, -0.20, 0.32);
    }
    // Тихий глубокий «сердечный» удар раз в 2 такта
    if (profile.allowSoftHeartbeatKick && barIn4 % 2 === 0) {
      pushHit('drum_kick_soft', 0, 0.50 + tension * 0.12, 0, 0.28);
    }
  }

  return events;
}

const DEGREE_SEMITONE_FALLBACK: Record<string, number> = {
  R: 0, '1': 0, b2: 1, '2': 2, '#2': 3, b3: 3, '3': 4, '4': 5, '#4': 6, b5: 6,
  '5': 7, '#5': 8, b6: 8, '6': 9, b7: 10, '7': 11, '8': 12, b9: 13, '9': 14,
  '#9': 15, '11': 17, '#11': 18, b13: 20, '13': 21,
};

function wrapPianoNote(midi: number, profile: AmbientStyleProfile): number {
  const ceil = profile.id === 'cosmic_monolith' ? 81 : 86; // до D6 (светло, но без визга)
  const floor = 52; // E3
  let v = midi;
  if (!isFinite(v) || isNaN(v)) return 67;
  while (v > ceil) v -= 12;
  while (v < floor) v += 12;
  return v;
}

/**
 * Ненавязчивая пробежка по пианино («оживляж»): каскад, рябь, хроматический подскок
 * или ломаное арпеджио-глиссандо с живой динамикой и лёгким рубато.
 */
export function renderAmbientPianoRun(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number
): { events: FractalEvent[]; label: string } {
  const root = chord.rootNote + 12;
  const isMinor = chord.chordType === 'minor';
  const profileSalt = profile.id.charCodeAt(0) * 31 + profile.id.length * 17;
  const kindIdx = Math.floor(seededRand(seed + epoch + profileSalt, 409) * 4);

  const scale =
    profile.id === 'cosmic_monolith'
      ? [0, 2, 3, 6, 7, 10, 12, 14, 15]
      : isMinor
        ? [0, 2, 3, 5, 7, 9, 10, 12, 14, 15, 19]
        : [0, 2, 4, 7, 9, 11, 12, 14, 16, 19];

  const barStartBeat = 0.5 + seededRand(seed + epoch, 419) * 1.1; // живое смещение старта внутри такта
  let steps: { offset: number; beat: number; dur: number; velBoost: number }[] = [];
  let label = 'Piano Run';

  if (kindIdx === 0) {
    // Искрящаяся восходящая пробежка с зависанием на 9-й/5-й ступени
    label = 'Piano Cascade';
    const seq = [0, 1, 2, 3, 4, 5, 7];
    const stepBeat = 0.19 - profile.mischiefPlayfulness * 0.03;
    steps = seq.map((idx, i) => ({
      offset: scale[idx % scale.length],
      beat: barStartBeat + i * stepBeat + (i % 2 === 1 ? 0.025 : 0),
      dur: i === seq.length - 1 ? 1.15 : 0.24,
      velBoost: i === seq.length - 1 ? 0.14 : (i / seq.length) * 0.16,
    }));
  } else if (kindIdx === 1) {
    // Нисходящая «водная рябь» сверху вниз в терцию/квинту
    label = 'Piano Ripple';
    const seq = [9, 7, 6, 4, 3, 2, 0];
    const stepBeat = 0.20;
    steps = seq.map((idx, i) => ({
      offset: scale[idx % scale.length],
      beat: barStartBeat + i * stepBeat,
      dur: i === seq.length - 1 ? 1.2 : 0.26,
      velBoost: (1 - i / seq.length) * 0.14,
    }));
  } else if (kindIdx === 2) {
    // Озорной хроматический «подскок» (снизу в терцию или квинту с паузой-улыбкой)
    label = 'Chromatic Wink';
    const target = isMinor ? 3 : 4;
    const offsets = [target - 2, target - 1, target, 7, 6, 7];
    const beats = [0, 0.16, 0.34, 0.95, 1.13, 1.32];
    steps = offsets.map((offset, i) => ({
      offset,
      beat: barStartBeat + beats[i],
      dur: i === 2 || i === offsets.length - 1 ? 0.95 : 0.18,
      velBoost: i === 2 || i === offsets.length - 1 ? 0.16 : 0.02,
    }));
  } else {
    // Ломаное прог-глиссандо (вверх через октаву и короткий отскок назад)
    label = 'Keys Flourish';
    const offsets = isMinor
      ? [0, 7, 10, 14, 15, 12, 7]
      : [0, 7, 11, 14, 16, 12, 9];
    steps = offsets.map((offset, i) => ({
      offset,
      beat: barStartBeat + i * 0.21 + (i === 4 ? 0.05 : 0),
      dur: i === offsets.length - 1 ? 1.1 : 0.24,
      velBoost: i === 4 ? 0.18 : 0.06,
    }));
  }

  const events: FractalEvent[] = steps
    .filter(s => s.beat < 3.85)
    .map((s, i) => ({
      type: 'pianoAccompaniment',
      note: wrapPianoNote(root + s.offset, profile),
      time: s.beat,
      duration: s.dur,
      weight: clamp(0.46 + tension * 0.12 + s.velBoost + profile.mischiefPlayfulness * 0.06, 0.38, 0.80),
      technique: (i === steps.length - 1 ? 'vb' : 'hit') as Technique,
      dynamics: tension > 0.6 ? 'mf' : 'mp',
      phrasing: 'legato' as Phrasing,
      pan: -0.4 + (i / Math.max(1, steps.length - 1)) * 0.8,
      params: {
        attack: 0.015,
        release: 1.25,
        isAmbientMischief: true,
        mischiefKind: 'piano_run',
      },
    }));

  return { events, label };
}

/**
 * Короткое выразительное соло-вкрапление в слое `melody` (чтобы разогнать «серьёзные морды»).
 */
export function renderAmbientMiniSolo(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number
): { events: FractalEvent[]; label: string } {
  const root = chord.rootNote + 12;
  const isMinor = chord.chordType === 'minor';
  const profileSalt = profile.id.charCodeAt(0) * 29 + profile.id.length * 13;
  const kindIdx = Math.floor(seededRand(seed + epoch + profileSalt, 521) * 4);

  let phrase: { offset: number; beat: number; dur: number; w: number; tech: Technique }[];
  let label = 'Mini Solo';

  if (kindIdx === 0) {
    // Ироничное блюзовое подмигивание с ♭5 и паузой перед ответом
    label = 'Blues Wink';
    const b3 = isMinor ? 3 : 4;
    phrase = [
      { offset: 7, beat: 0.25, dur: 0.32, w: 0.78, tech: 'hit' },
      { offset: 6, beat: 0.58, dur: 0.24, w: 0.72, tech: 'slide' },
      { offset: b3, beat: 0.85, dur: 0.65, w: 0.84, tech: 'vb' },
      { offset: 0, beat: 2.0, dur: 0.28, w: 0.74, tech: 'hit' },
      { offset: 10, beat: 2.30, dur: 0.30, w: 0.80, tech: 'hit' },
      { offset: 12, beat: 2.65, dur: 1.15, w: 0.90, tech: 'vb' },
    ];
  } else if (kindIdx === 1) {
    // Гилморовский взлёт по трезвучию в 9-ю ступень с певучим вибрато
    label = 'Floyd Scoop';
    const third = isMinor ? 3 : 4;
    phrase = [
      { offset: 0, beat: 0.5, dur: 0.36, w: 0.76, tech: 'swell' },
      { offset: third, beat: 0.88, dur: 0.34, w: 0.80, tech: 'hit' },
      { offset: 7, beat: 1.24, dur: 0.40, w: 0.84, tech: 'hit' },
      { offset: 12, beat: 1.66, dur: 0.55, w: 0.88, tech: 'vb' },
      { offset: 14, beat: 2.30, dur: 1.45, w: 0.92, tech: 'vb' },
    ];
  } else if (kindIdx === 2) {
    // Игривый синкопированный прог-перескок (Camel / Good Earth)
    label = 'Prog Bounce';
    const third = isMinor ? 3 : 4;
    const seventh = isMinor ? 10 : 11;
    phrase = [
      { offset: 7, beat: 0.25, dur: 0.24, w: 0.78, tech: 'hit' },
      { offset: 12, beat: 0.52, dur: 0.24, w: 0.84, tech: 'hit' },
      { offset: 9, beat: 0.82, dur: 0.28, w: 0.76, tech: 'hit' },
      { offset: seventh, beat: 1.35, dur: 0.38, w: 0.86, tech: 'hit' },
      { offset: 7, beat: 1.95, dur: 0.26, w: 0.76, tech: 'hit' },
      { offset: third + 12, beat: 2.30, dur: 1.35, w: 0.90, tech: 'vb' },
    ];
  } else {
    // Лёгкая «шкатулочная» дразнилка в верхнем регистре
    label = 'Starlight Tease';
    const third = isMinor ? 15 : 16;
    phrase = [
      { offset: 19, beat: 0.75, dur: 0.32, w: 0.74, tech: 'hit' },
      { offset: third, beat: 1.10, dur: 0.30, w: 0.78, tech: 'hit' },
      { offset: 14, beat: 1.44, dur: 0.28, w: 0.76, tech: 'hit' },
      { offset: 12, beat: 1.78, dur: 0.52, w: 0.82, tech: 'vb' },
      { offset: isMinor ? 10 : 11, beat: 2.55, dur: 1.10, w: 0.84, tech: 'vb' },
    ];
  }

  const events: FractalEvent[] = phrase.map(n => ({
    type: 'melody',
    note: wrapAmbientNote(root + n.offset, profile),
    time: n.beat,
    duration: n.dur,
    weight: clamp(n.w + tension * 0.06, 0.70, 0.96),
    technique: n.tech,
    dynamics: tension > 0.58 ? 'mf' : 'mp',
    phrasing: 'legato' as Phrasing,
    params: {
      attack: Math.min(profile.melodyAttack, 0.025),
      release: 1.85,
      isAmbientMischief: true,
      mischiefKind: 'mini_solo',
    },
  }));

  return { events, label };
}

/**
 * Превращает короткий фрагмент реального мастерписа / аксиомы Heritage в изящное 1-тактовое камео.
 */
export function adaptMasterpieceCameo(
  rawPhrase: any[],
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number,
  epoch: number,
  trackLabel: string
): { events: FractalEvent[]; label: string } | null {
  if (!Array.isArray(rawPhrase) || rawPhrase.length < 3) return null;

  const sliceLen = Math.min(7, Math.max(4, rawPhrase.length));
  const maxStart = Math.max(0, rawPhrase.length - sliceLen);
  const startIdx = Math.floor(seededRand(seed + epoch, 643) * (maxStart + 1));
  const slice = rawPhrase.slice(startIdx, startIdx + sliceLen).filter(n => n && isFinite(n.t));
  if (slice.length < 3) return null;

  const baseTick = slice[0].t;
  const rawSpanTicks = Math.max(4, (slice[slice.length - 1].t - baseTick) + (slice[slice.length - 1].d || 2));
  const targetSpanBeats = 2.8;
  const scale = targetSpanBeats / (rawSpanTicks * TICK_TO_BEAT);
  const entryOffset = 0.35 + seededRand(seed + epoch, 659) * 0.4;

  const root = chord.rootNote + 12;
  const events: FractalEvent[] = slice.map((n, i) => {
    const relBeat = (n.t - baseTick) * TICK_TO_BEAT * scale;
    const durBeat = Math.max(0.22, Math.min(1.25, (n.d || 2) * TICK_TO_BEAT * scale));
    const degKey = String(n.deg ?? 'R');
    const semitone = typeof n.deg === 'number' ? n.deg : (DEGREE_SEMITONE_FALLBACK[degKey] ?? 0);
    return {
      type: 'melody',
      note: wrapAmbientNote(root + semitone, profile),
      time: clamp(entryOffset + relBeat, 0.1, 3.65),
      duration: i === slice.length - 1 ? Math.max(durBeat, 1.0) : durBeat,
      weight: clamp(0.76 + tension * 0.10 + (i === slice.length - 1 ? 0.06 : 0), 0.70, 0.96),
      technique: (i === slice.length - 1 ? 'vb' : 'hit') as Technique,
      dynamics: tension > 0.58 ? 'mf' : 'mp',
      phrasing: 'legato' as Phrasing,
      params: {
        attack: Math.min(profile.melodyAttack, 0.025),
        release: 1.9,
        isAmbientMischief: true,
        mischiefKind: 'cameo',
      },
    };
  });

  return { events, label: `Cameo: ${trackLabel}` };
}
