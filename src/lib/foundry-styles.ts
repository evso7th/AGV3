/**
 * @fileOverview Dark Trance / Foundry Style Profiles V1.0
 * #ЗАЧЕМ: Переводит Dark Trance (`foundry`) из однообразного индустриального лупа
 *         в живой, тяжёлый и мелодичный дарк-прогрессив / тех-транс с настоящим
 *         унисоном баса и аккомпанемента, хай-хэтами, стоп-таймом и развитой мелодикой.
 *
 * Расклад по 5 активным настроениям:
 * - dark        -> Kromagon / X-Dream «Radio» / The Delta (жёсткие унисонные риффы, ♭2/♭5, стоп-тайм на пиках)
 * - calm        -> Sensient / Grouch (тягучий минималистичный Zenonesque с землистым низом и паузами)
 * - melancholic -> Zen Mechanics / Daniel Lesden (глубокий космический дарк-прог, кинематографичная гармония)
 * - dreamy      -> Ryanosaurus (тяжёлый Zenon-низ + много трансовых арпеджио и гармоний)
 * - joyful      -> Egorythmia / Merkaba (шаманский псай-прог, мощный роллинг-бас, яркая мелодическая линия)
 */

import type { FractalEvent, GhostChord, Mood } from '@/types/music';
import type { Dynamics, Phrasing, Technique } from '@/types/fractal';
import { calculateMusiNum, TICK_TO_BEAT, TICKS_PER_BAR } from './music-theory';

export type FoundryStyleId =
  | 'kromagon_delta'
  | 'sensient_grouch'
  | 'zen_lesden'
  | 'ryanosaurus'
  | 'egorythmia_merkaba';

export interface FoundryStyleProfile {
  id: FoundryStyleId;
  label: string;
  melodyCeiling: number;
  melodyFloor: number;
  /** Доля сохраняемых синкоп из аксиом аккомпанемента (убираем старое сито 0.75 на пиках). */
  accompKeepProb: number;
  accompBarChance: number;
  /** Порог напряжения, с которого включается жёсткий унисон-замок бас + аккомпанемент. */
  unisonThreshold: number;
  /** Использовать ли стоп-тайм (паузу на 4-й доле) на кульминационных тактах квадрата. */
  allowStopTime: boolean;
  stopTimeThreshold: number;
  /** Частота/сила слоя harmony (только проверенные V2_PRESETS + violin). */
  harmonyChance: number;
  harmonyWeight: number;
  harmonyTimbres: string[];
  /** Тембры Foundry (fo*) для мелодии и аккомпанемента. */
  melodyDefaultTimbre: string;
  melodyPeakTimbre: string;
  accompUnisonTimbre: string;
  melodyAttack: number;
  melodyRelease: number;
  bassDrive: number;
  unisonAccompDrive: number;
  drumStyle: 'industrial_tech' | 'zenon_minimal' | 'dark_prog' | 'cosmic_zenon' | 'shaman_psyprog';
  bassStyle: 'rolling_riff' | 'zenon_elastic' | 'melodic_drive' | 'heavy_zenon' | 'rolling_psyprog';
  kickSample: string;
  altKickSample: string;
  snareSample: string;
  hatClosedSample: string;
  hatOpenSample: string;
  arpChance: number;
  arpDensity: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const FOUNDRY_PROFILES: Record<FoundryStyleId, FoundryStyleProfile> = {
  kromagon_delta: {
    id: 'kromagon_delta',
    label: 'Kromagon / X-Dream / The Delta',
    melodyCeiling: 76, // E5 — агрессивный пробивной верх без визга
    melodyFloor: 48,
    accompKeepProb: 0.80,
    accompBarChance: 0.94,
    unisonThreshold: 0.45, // жёсткий унисон почти постоянно на среднем/высоком tension
    allowStopTime: true,
    stopTimeThreshold: 0.66,
    harmonyChance: 0.62,
    harmonyWeight: 0.56,
    harmonyTimbres: ['synth_ambient_pad_lush', 'violin', 'synth'],
    melodyDefaultTimbre: 'fosynth',
    melodyPeakTimbre: 'foguitar_muffLead',
    accompUnisonTimbre: 'foguitar_muffLead',
    melodyAttack: 0.008,
    melodyRelease: 1.1,
    bassDrive: 0.44, // в instrument-factory мягко ограничится до безопасного 0.45
    unisonAccompDrive: 0.72,
    drumStyle: 'industrial_tech',
    bassStyle: 'rolling_riff',
    kickSample: 'drum_foundry_quality',
    altKickSample: 'drum_foundry_pd_27',
    snareSample: 'drum_snare_off',
    hatClosedSample: 'drum_25678__walter_odington__avalanche-hat',
    hatOpenSample: 'drum_open_hh_top2',
    arpChance: 0.42,
    arpDensity: 0.50,
  },
  sensient_grouch: {
    id: 'sensient_grouch',
    label: 'Sensient / Grouch',
    melodyCeiling: 74, // D5 — тёмный, землистый Zenon
    melodyFloor: 47,
    accompKeepProb: 0.72,
    accompBarChance: 0.84,
    unisonThreshold: 0.62,
    allowStopTime: true,
    stopTimeThreshold: 0.78,
    harmonyChance: 0.55,
    harmonyWeight: 0.50,
    harmonyTimbres: ['synth_ambient_pad_lush', 'ep_rhodes', 'synth'],
    melodyDefaultTimbre: 'fosynth',
    melodyPeakTimbre: 'fosynthcavepad',
    accompUnisonTimbre: 'foorgan',
    melodyAttack: 0.025,
    melodyRelease: 1.5,
    bassDrive: 0.36,
    unisonAccompDrive: 0.56,
    drumStyle: 'zenon_minimal',
    bassStyle: 'zenon_elastic',
    kickSample: 'drum_foundry_standard',
    altKickSample: 'drum_deep_tech_kick',
    snareSample: 'drum_snare',
    hatClosedSample: 'drum_25687__walter_odington__blip-hat',
    hatOpenSample: 'drum_25688__walter_odington__brushed-bell-hat',
    arpChance: 0.38,
    arpDensity: 0.42,
  },
  zen_lesden: {
    id: 'zen_lesden',
    label: 'Zen Mechanics / Daniel Lesden',
    melodyCeiling: 81, // A5 — широкие космические мелодии
    melodyFloor: 52,
    accompKeepProb: 0.82,
    accompBarChance: 0.92,
    unisonThreshold: 0.58,
    allowStopTime: true,
    stopTimeThreshold: 0.76,
    harmonyChance: 0.78,
    harmonyWeight: 0.64,
    harmonyTimbres: ['synth_ambient_pad_lush', 'violin', 'synth'],
    melodyDefaultTimbre: 'foguitarshineon',
    melodyPeakTimbre: 'fosynth',
    accompUnisonTimbre: 'fosynthcavepad',
    melodyAttack: 0.015,
    melodyRelease: 2.0,
    bassDrive: 0.38,
    unisonAccompDrive: 0.62,
    drumStyle: 'dark_prog',
    bassStyle: 'melodic_drive',
    kickSample: 'drum_foundry_quality',
    altKickSample: 'drum_foundry_standard',
    snareSample: 'drum_snare',
    hatClosedSample: 'drum_closed_hi_hat_ghost',
    hatOpenSample: 'drum_open_hh_top2',
    arpChance: 0.68,
    arpDensity: 0.65,
  },
  ryanosaurus: {
    id: 'ryanosaurus',
    label: 'Ryanosaurus',
    melodyCeiling: 81, // A5 — яркие трансовые арпы и верх
    melodyFloor: 52,
    accompKeepProb: 0.84,
    accompBarChance: 0.92,
    unisonThreshold: 0.60,
    allowStopTime: false,
    stopTimeThreshold: 0.95,
    harmonyChance: 0.76,
    harmonyWeight: 0.60,
    harmonyTimbres: ['synth_ambient_pad_lush', 'synth', 'ep_rhodes'],
    melodyDefaultTimbre: 'fosynth',
    melodyPeakTimbre: 'foguitarshineon',
    accompUnisonTimbre: 'foorgan',
    melodyAttack: 0.012,
    melodyRelease: 1.8,
    bassDrive: 0.38,
    unisonAccompDrive: 0.58,
    drumStyle: 'cosmic_zenon',
    bassStyle: 'heavy_zenon',
    kickSample: 'drum_foundry_pd_27',
    altKickSample: 'drum_foundry_quality',
    snareSample: 'drum_snare',
    hatClosedSample: 'drum_25693__walter_odington__hackney-hat-1',
    hatOpenSample: 'drum_open_hh_top2',
    arpChance: 0.88,
    arpDensity: 0.78,
  },
  egorythmia_merkaba: {
    id: 'egorythmia_merkaba',
    label: 'Egorythmia / Merkaba',
    melodyCeiling: 79, // G5 — мощная чёткая тема
    melodyFloor: 52,
    accompKeepProb: 0.82,
    accompBarChance: 0.94,
    unisonThreshold: 0.52,
    allowStopTime: true,
    stopTimeThreshold: 0.74,
    harmonyChance: 0.70,
    harmonyWeight: 0.58,
    harmonyTimbres: ['synth', 'ep_rhodes', 'synth_ambient_pad_lush'],
    melodyDefaultTimbre: 'fosynth',
    melodyPeakTimbre: 'foguitar_muffLead',
    accompUnisonTimbre: 'foorgan',
    melodyAttack: 0.010,
    melodyRelease: 1.4,
    bassDrive: 0.42,
    unisonAccompDrive: 0.66,
    drumStyle: 'shaman_psyprog',
    bassStyle: 'rolling_psyprog',
    kickSample: 'drum_foundry_quality',
    altKickSample: 'drum_foundry_standard',
    snareSample: 'drum_snare',
    hatClosedSample: 'drum_25693__walter_odington__hackney-hat-1',
    hatOpenSample: 'drum_open_hh_top2',
    arpChance: 0.74,
    arpDensity: 0.70,
  },
};

export function getFoundryStyleProfile(mood: Mood | string): FoundryStyleProfile {
  const m = String(mood || 'dark').toLowerCase();
  switch (m) {
    case 'dark':
    case 'anxious':
      return FOUNDRY_PROFILES.kromagon_delta;
    case 'calm':
    case 'contemplative':
      return FOUNDRY_PROFILES.sensient_grouch;
    case 'melancholic':
    case 'gloomy':
      return FOUNDRY_PROFILES.zen_lesden;
    case 'dreamy':
      return FOUNDRY_PROFILES.ryanosaurus;
    case 'joyful':
    case 'enthusiastic':
    case 'epic':
      return FOUNDRY_PROFILES.egorythmia_merkaba;
    default:
      return FOUNDRY_PROFILES.kromagon_delta;
  }
}

export function wrapFoundryNote(midi: number, profile: FoundryStyleProfile): number {
  let v = midi;
  if (!isFinite(v) || isNaN(v)) return 60;
  while (v > profile.melodyCeiling) v -= 12;
  while (v < profile.melodyFloor) v += 12;
  return v;
}

function seededRand(seed: number, salt: number): number {
  return calculateMusiNum(seed, 37, salt, 1000) / 1000;
}

export function isFoundryStopTimeBar(epoch: number, tension: number, profile: FoundryStyleProfile): boolean {
  if (!profile.allowStopTime) return false;
  const barIn8 = ((epoch % 8) + 8) % 8;
  // Перед входом следующего 8-тактового квадрата (или на пике 4-го такта при очень высоком tension)
  return (barIn8 === 7 && tension >= profile.stopTimeThreshold)
    || (barIn8 === 3 && tension >= profile.stopTimeThreshold + 0.14);
}

/**
 * Ударные Dark Trance (`foundry`):
 * настоящие хэты (закрытые + открытые на слабых), металлические трубки и разные кики.
 */
export function renderFoundryStyledDrums(
  epoch: number,
  tension: number,
  profile: FoundryStyleProfile,
  seed: number
): FractalEvent[] {
  const events: FractalEvent[] = [];
  const barIn4 = ((epoch % 4) + 4) % 4;
  const barIn8 = ((epoch % 8) + 8) % 8;

  const pushKick = (tick: number, weight: number, alt: boolean = false) => {
    events.push({
      type: (alt ? profile.altKickSample : profile.kickSample) as any,
      note: 36,
      time: tick * TICK_TO_BEAT,
      duration: 0.14,
      weight: clamp(weight, 0.72, 1.28),
      technique: 'hit' as Technique,
      dynamics: 'f',
      phrasing: 'staccato' as Phrasing,
      params: { drumStyle: profile.drumStyle },
    });
  };

  const pushSnare = (tick: number, weight: number, sample?: string) => {
    events.push({
      type: (sample || profile.snareSample) as any,
      note: 38,
      time: tick * TICK_TO_BEAT,
      duration: 0.12,
      weight: clamp(weight, 0.35, 1.15),
      technique: 'hit' as Technique,
      dynamics: weight > 0.8 ? 'f' : 'mf',
      phrasing: 'staccato' as Phrasing,
    });
  };

  const pushHat = (tick: number, weight: number, open: boolean = false, pan: number = 0) => {
    events.push({
      type: (open ? profile.hatOpenSample : profile.hatClosedSample) as any,
      note: open ? 46 : 42,
      time: tick * TICK_TO_BEAT,
      duration: open ? 0.30 : 0.07,
      weight: clamp(weight, 0.22, 0.90),
      technique: 'hit' as Technique,
      dynamics: open ? 'f' : 'mp',
      phrasing: 'staccato' as Phrasing,
      pan,
    });
  };

  const isTransitionKick = barIn8 === 7;

  if (profile.drumStyle === 'industrial_tech') {
    // Kromagon / X-Dream / The Delta: железная 4x4 + жёсткие 16-е хэты + металлический rim/tube
    [0, 3, 6, 9].forEach(t => pushKick(t, t === 0 || t === 6 ? 1.26 : 1.14, isTransitionKick && t >= 6));
    if (tension >= 0.72 && barIn4 === 3) pushKick(10.5, 0.92, true);
    const snareTicks = tension > 0.55 ? [3, 9] : [6];
    snareTicks.forEach(t => pushSnare(t, 0.95 + tension * 0.16));
    // плотная сетка хэтов: острый открытый off-beat + механические 16-е
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => pushHat(t, 0.68 + tension * 0.14, true, i % 2 ? 0.26 : -0.26));
    [0.75, 2.25, 3.75, 5.25, 6.75, 8.25, 9.75, 11.25].forEach((t, i) => {
      if (tension > 0.42 || i % 2 === 0) pushHat(t, 0.30 + (i % 2 === 0 ? 0.08 : 0), false, i % 2 ? -0.35 : 0.35);
    });
    // индустриальный металлический удар (irontube / metal-tube)
    if (barIn4 % 2 === 1 && seededRand(seed + epoch, 19) < 0.75) {
      events.push({
        type: (barIn8 >= 4 ? 'drum_tube-009' : 'drum_tube-003') as any,
        note: 60,
        time: 7.5 * TICK_TO_BEAT,
        duration: 0.22,
        weight: 0.58 + tension * 0.18,
        technique: 'hit' as Technique,
        dynamics: 'mf',
        phrasing: 'staccato' as Phrasing,
        pan: barIn4 === 1 ? -0.45 : 0.45,
      });
    }
  } else if (profile.drumStyle === 'zenon_minimal') {
    // Sensient / Grouch: тягучий, минималистичный, но очень плотный Zenon
    [0, 3, 6, 9].forEach(t => pushKick(t, t === 0 ? 1.18 : 1.06, isTransitionKick && t === 9));
    pushSnare(tension > 0.6 ? 9 : 6, 0.68 + tension * 0.16);
    if (barIn4 === 3) pushSnare(10.5, 0.48, 'drum_snare_ghost_note');
    // хирургический blip-хэт с паузами
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => pushHat(t, 0.46 + tension * 0.12, i === 3 && tension > 0.52, i % 2 ? 0.35 : -0.35));
    [2.25, 5.25, 8.25].forEach((t, i) => {
      if (seededRand(seed + epoch, 31 + i) < 0.55) pushHat(t, 0.28, false, (i % 2 ? -0.4 : 0.4));
    });
  } else if (profile.drumStyle === 'dark_prog') {
    // Zen Mechanics / Daniel Lesden: широкий кинематографичный дарк-прогрессив
    [0, 3, 6, 9].forEach(t => pushKick(t, t === 0 || t === 6 ? 1.20 : 1.10, isTransitionKick && t >= 6));
    [3, 9].forEach(t => pushSnare(t, 0.78 + tension * 0.16));
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => pushHat(t, 0.58 + tension * 0.14, true, i % 2 ? 0.28 : -0.28));
    [0.75, 3.75, 6.75, 9.75].forEach((t, i) => {
      if (tension > 0.38) pushHat(t, 0.28, false, i % 2 ? -0.25 : 0.25);
    });
  } else if (profile.drumStyle === 'cosmic_zenon') {
    // Ryanosaurus: качающий Zenon + воздушный трансовый драйв
    [0, 3, 6, 9].forEach(t => pushKick(t, t === 0 ? 1.18 : 1.08, isTransitionKick && t >= 6));
    if (barIn4 === 2 && tension > 0.55) pushKick(10.5, 0.80, true);
    [3, 9].forEach(t => pushSnare(t, 0.72 + tension * 0.16));
    [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].forEach((t, i) => {
      const isOff = i % 2 === 1;
      pushHat(t, isOff ? 0.56 + tension * 0.14 : 0.28, isOff && (tension > 0.40 || i === 3 || i === 7), isOff ? 0.24 : -0.24);
    });
  } else {
    // Egorythmia / Merkaba: мощный псай-прог и шаманский кач
    [0, 3, 6, 9].forEach(t => pushKick(t, t === 0 || t === 6 ? 1.22 : 1.12, isTransitionKick && t >= 6));
    [3, 9].forEach(t => pushSnare(t, 0.84 + tension * 0.16));
    if (barIn4 === 3 && tension > 0.48) pushSnare(11, 0.62);
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => pushHat(t, 0.64 + tension * 0.14, true, i % 2 ? 0.28 : -0.28));
    [0.75, 2.25, 3.75, 5.25, 6.75, 8.25, 9.75, 11.25].forEach((t, i) => {
      if (i % 2 === 0 || tension > 0.52) pushHat(t, 0.30, false, i % 2 ? -0.32 : 0.32);
    });
  }

  // Металлическая/индустриальная перкуссия: трубки, перки, колокольчики и cowbell (все из BLUES_KIT_CORE)
  const loadedPerc = ['drum_perc-001', 'drum_perc-002', 'drum_perc-005', 'drum_perc-006', 'drum_perc-009', 'drum_perc-012'];
  const loadedTubes = ['drum_tube-003', 'drum_tube-009', 'drum_tube-011', 'drum_tube-014', 'drum_tube-015', 'drum_tube-016', 'drum_tube-019', 'drum_tube-001', 'drum_tube-004'];
  const percSlots = profile.drumStyle === 'zenon_minimal'
    ? [2.25, 7.5, 10.5]
    : [1.5, 4.5, 7.5, 10.5];

  percSlots.forEach((t, i) => {
    const prob = profile.drumStyle === 'zenon_minimal' ? (0.42 + tension * 0.28) : (0.50 + tension * 0.30);
    if (seededRand(seed + epoch, 140 + i) < prob) {
      const pickRoll = seededRand(seed + epoch, 160 + i);
      let sampleName: string;
      if (pickRoll > 0.80) {
        sampleName = profile.drumStyle === 'industrial_tech' || profile.drumStyle === 'shaman_psyprog'
          ? (i % 2 === 0 ? 'drum_cowbell' : 'drum_cymbal_bell1')
          : (i % 2 === 0 ? 'drum_cymbal_bell1' : 'drum_cymbal_bell2');
      } else if (pickRoll > 0.38) {
        sampleName = loadedTubes[calculateMusiNum(epoch + i, 19, seed, loadedTubes.length)];
      } else {
        sampleName = loadedPerc[calculateMusiNum(epoch + i, 23, seed, loadedPerc.length)];
      }
      events.push({
        type: sampleName as any,
        note: 60,
        time: t * TICK_TO_BEAT,
        duration: 0.16,
        weight: clamp(0.48 + tension * 0.18 + (i % 2 === 1 ? 0.06 : 0), 0.40, 0.78),
        technique: 'hit' as Technique,
        dynamics: 'mf',
        phrasing: 'staccato' as Phrasing,
        pan: i % 2 === 0 ? -0.45 : 0.45,
      });
    }
  });

  return events;
}

/**
 * Тяжёлый унисонный рифф (бас + аккомпанемент вместе!) —
 * фишка Kromagon / X-Dream / The Delta / Egorythmia / пиков Zenon.
 */
export function renderFoundryUnisonRiff(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: FoundryStyleProfile,
  constrainBass: (n: number) => number,
  seed: number
): { bass: FractalEvent[]; accomp: FractalEvent[] } {
  const bassRoot = chord.rootNote - 12;
  const accompRoot = chord.rootNote;
  const barIn4 = ((epoch % 4) + 4) % 4;
  const useDarkChromatic = profile.id === 'kromagon_delta' && tension >= 0.72;
  const useOctaveFifth = profile.id !== 'sensient_grouch';

  // Выбираем рисунок риффа (чередуется по 4-тактам, на пиках dark добавляются ♭2 и тритон ♭5).
  let pattern: { t: number; iv: number; d: number; w: number }[];
  if (useDarkChromatic) {
    pattern = barIn4 % 2 === 0
      ? [
          { t: 0, iv: 0, d: 1.3, w: 1.12 },
          { t: 1.5, iv: 0, d: 0.9, w: 0.96 },
          { t: 3, iv: 1, d: 1.2, w: 1.04 },   // фригийская ♭2 (метал / The Delta)
          { t: 4.5, iv: 0, d: 0.9, w: 0.98 },
          { t: 6, iv: 6, d: 1.4, w: 1.14 },   // тритон ♭5
          { t: 7.5, iv: 0, d: 0.9, w: 0.96 },
          { t: 9, iv: 0, d: 1.1, w: 1.08 },
          { t: 10.5, iv: 7, d: 0.9, w: 1.02 },
        ]
      : [
          { t: 0, iv: 0, d: 1.8, w: 1.14 },
          { t: 3, iv: 6, d: 1.2, w: 1.08 },
          { t: 4.5, iv: 5, d: 0.9, w: 0.98 },
          { t: 6, iv: 0, d: 1.4, w: 1.10 },
          { t: 8.25, iv: 1, d: 0.85, w: 1.02 },
          { t: 9.75, iv: 0, d: 1.0, w: 1.08 },
        ];
  } else if (profile.id === 'sensient_grouch') {
    // Zenon минималистичный синкопированный грув-замок
    pattern = [
      { t: 0, iv: 0, d: 1.6, w: 1.06 },
      { t: 4.5, iv: 0, d: 1.1, w: 0.96 },
      { t: 6, iv: 3, d: 1.3, w: 1.02 },
      { t: 9, iv: 7, d: 1.2, w: 1.04 },
      { t: 10.5, iv: 0, d: 0.9, w: 0.94 },
    ];
  } else {
    // Мелодичный тяжёлый трансовый унисон (Egorythmia / Merkaba / Zen Mechanics / Ryanosaurus)
    const third = chord.chordType === 'minor' ? 3 : 4;
    const fifth = 7;
    const seventh = chord.chordType === 'minor' ? 10 : 11;
    const variant = calculateMusiNum(Math.floor(epoch / 4), 17, seed, 2);
    pattern = variant === 0
      ? [
          { t: 0, iv: 0, d: 1.3, w: 1.08 },
          { t: 1.5, iv: 0, d: 0.9, w: 0.92 },
          { t: 4.5, iv: third, d: 1.0, w: 0.96 },
          { t: 6, iv: 0, d: 1.3, w: 1.06 },
          { t: 7.5, iv: fifth, d: 0.9, w: 0.96 },
          { t: 9, iv: seventh, d: 1.1, w: 1.02 },
          { t: 10.5, iv: fifth, d: 0.9, w: 0.94 },
        ]
      : [
          { t: 0, iv: 0, d: 1.2, w: 1.10 },
          { t: 3, iv: 12, d: 1.0, w: 0.96 },
          { t: 4.5, iv: fifth, d: 0.9, w: 0.94 },
          { t: 6, iv: 0, d: 1.2, w: 1.08 },
          { t: 8.25, iv: third, d: 0.85, w: 0.96 },
          { t: 9.75, iv: fifth, d: 1.0, w: 1.02 },
        ];
  }

  const bass: FractalEvent[] = pattern.map(p => ({
    type: 'bass',
    note: constrainBass(bassRoot + p.iv),
    time: p.t * TICK_TO_BEAT,
    duration: p.d * TICK_TO_BEAT * 0.72,
    weight: clamp(p.w, 0.82, 1.14),
    technique: 'pulse' as Technique,
    dynamics: 'ff' as Dynamics,
    phrasing: 'staccato' as Phrasing,
    params: {
      attack: 0.006,
      release: 0.16,
      drive: profile.bassDrive,
      unisonLock: true,
      tritone: p.iv === 6,
      phrygianFlat2: p.iv === 1,
    },
  }));

  const accomp: FractalEvent[] = [];
  pattern.forEach(p => {
    const intervals = p.iv === 6
      ? [0, 6]
      : (useOctaveFifth ? [0, 7, 12] : [0, 12]);
    intervals.forEach((iv, idx) => {
      accomp.push({
        type: 'accompaniment',
        note: wrapFoundryNote(accompRoot + p.iv + iv, profile),
        time: p.t * TICK_TO_BEAT,
        duration: p.d * TICK_TO_BEAT * 0.68,
        weight: clamp((0.68 + tension * 0.16) * (idx === 0 ? 1.0 : 0.82), 0.45, 0.92),
        technique: 'hit' as Technique,
        dynamics: 'f' as Dynamics,
        phrasing: 'staccato' as Phrasing,
        params: {
          attack: 0.006,
          release: 0.18,
          drive: profile.unisonAccompDrive,
          unisonLock: true,
          tritone: p.iv === 6,
        },
      });
    });
  });

  return { bass, accomp };
}

/**
 * Бас вне унисонного замка (роллинг/офф-бит Zenon/Psy-Prog с реальным движением по ступеням).
 */
export function renderFoundryBass(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: FoundryStyleProfile,
  constrainBass: (n: number) => number
): FractalEvent[] {
  const root = chord.rootNote - 12;
  const third = chord.chordType === 'minor' ? 3 : 4;
  const fifth = 7;
  const seventh = chord.chordType === 'minor' ? 10 : 11;
  const barIn4 = ((epoch % 4) + 4) % 4;

  let steps: { t: number; iv: number; d: number; w: number }[];
  if (profile.bassStyle === 'zenon_elastic') {
    steps = [
      { t: 0, iv: 0, d: 1.5, w: 1.02 },
      { t: 4.5, iv: 0, d: 0.95, w: 0.86 },
      { t: 6, iv: third, d: 1.2, w: 0.94 },
      { t: 9, iv: fifth, d: 1.1, w: 0.96 },
      { t: 10.5, iv: barIn4 === 3 ? seventh : 0, d: 0.85, w: 0.84 },
    ];
  } else if (profile.bassStyle === 'rolling_psyprog' || profile.bassStyle === 'rolling_riff') {
    // Классический тяжёлый роллинг-псай-прог (с паузой на самом кике 0/3/6/9 или плотный K-B-B-B)
    steps = [
      { t: 0.75, iv: 0, d: 0.6, w: 0.90 },
      { t: 1.5, iv: 0, d: 0.65, w: 0.98 },
      { t: 2.25, iv: 12, d: 0.55, w: 0.84 },
      { t: 3.75, iv: 0, d: 0.6, w: 0.90 },
      { t: 4.5, iv: fifth, d: 0.65, w: 0.96 },
      { t: 5.25, iv: 0, d: 0.55, w: 0.84 },
      { t: 6.75, iv: 0, d: 0.6, w: 0.90 },
      { t: 7.5, iv: third, d: 0.65, w: 0.98 },
      { t: 8.25, iv: 0, d: 0.55, w: 0.84 },
      { t: 9.75, iv: 0, d: 0.6, w: 0.92 },
      { t: 10.5, iv: seventh, d: 0.65, w: 1.00 },
      { t: 11.25, iv: fifth, d: 0.55, w: 0.86 },
    ];
  } else {
    // melodic_drive / heavy_zenon
    steps = [
      { t: 0, iv: 0, d: 1.1, w: 1.00 },
      { t: 1.5, iv: 12, d: 0.7, w: 0.88 },
      { t: 3.75, iv: 0, d: 0.6, w: 0.84 },
      { t: 4.5, iv: fifth, d: 0.8, w: 0.94 },
      { t: 6, iv: 0, d: 1.1, w: 0.98 },
      { t: 7.5, iv: third, d: 0.8, w: 0.92 },
      { t: 9.75, iv: seventh, d: 0.7, w: 0.92 },
      { t: 10.5, iv: fifth, d: 0.7, w: 0.88 },
    ];
  }

  return steps.map(s => ({
    type: 'bass',
    note: constrainBass(root + s.iv),
    time: s.t * TICK_TO_BEAT,
    duration: s.d * TICK_TO_BEAT,
    weight: clamp(s.w * (0.9 + tension * 0.1), 0.72, 1.10),
    technique: 'pulse' as Technique,
    dynamics: 'f' as Dynamics,
    phrasing: 'staccato' as Phrasing,
    params: { attack: 0.008, release: 0.18, drive: profile.bassDrive },
  }));
}

/**
 * Трансовое арпеджио (особенно богато у Ryanosaurus, Egorythmia/Merkaba, Zen Mechanics/Daniel Lesden).
 */
export function renderFoundryArpeggio(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: FoundryStyleProfile,
  seed: number
): FractalEvent[] {
  if (seededRand(seed + epoch, 313) > profile.arpChance) return [];
  const root = chord.rootNote + 12;
  const scale = chord.chordType === 'minor' ? [0, 3, 7, 10, 12, 15] : [0, 4, 7, 11, 12, 14];
  const slots = [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5];
  const count = Math.max(3, Math.round(slots.length * clamp(profile.arpDensity * (0.65 + tension * 0.45), 0.35, 1.0)));

  const events: FractalEvent[] = [];
  for (let i = 0; i < count; i++) {
    const t = slots[i];
    const deg = scale[(i + epoch + calculateMusiNum(epoch, 11, seed, 3)) % scale.length];
    events.push({
      type: 'pianoAccompaniment',
      note: wrapFoundryNote(root + deg, profile),
      time: t * TICK_TO_BEAT,
      duration: 0.65 * TICK_TO_BEAT,
      weight: clamp(0.44 + (i % 2 === 0 ? 0.08 : 0) + tension * 0.12, 0.34, 0.74),
      technique: 'hit' as Technique,
      dynamics: 'mp' as Dynamics,
      phrasing: 'staccato' as Phrasing,
      pan: i % 2 === 0 ? -0.34 : 0.34,
      params: { attack: 0.01, release: 0.65, isFoundryArp: true },
    });
  }
  return events;
}

/**
 * Трансовая мелодическая линия-фолбэк, когда в такте нет аксиомы мелодии.
 */
export function renderFoundryFallbackMelody(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: FoundryStyleProfile,
  seed: number
): FractalEvent[] {
  const root = chord.rootNote + 12;
  const scale = profile.id === 'kromagon_delta'
    ? [0, 1, 3, 6, 7, 10, 12] // фригийско-локрийский окрас для X-Dream / Kromagon
    : (chord.chordType === 'minor' ? [0, 3, 5, 7, 10, 12, 15] : [0, 2, 4, 7, 9, 11, 14]);
  const noteCount = tension < 0.4 ? 3 : 4;
  const slots = [0, 3, 6, 9];

  const events: FractalEvent[] = [];
  for (let i = 0; i < noteCount; i++) {
    const idx = calculateMusiNum(epoch * 3 + i * 2, 29, seed, scale.length);
    const t = slots[i % slots.length] + (i % 2 === 1 && tension > 0.6 ? 1.5 : 0);
    if (t >= TICKS_PER_BAR - 0.5) continue;
    events.push({
      type: 'melody',
      note: wrapFoundryNote(root + scale[idx], profile),
      time: t * TICK_TO_BEAT,
      duration: (i === noteCount - 1 ? 2.6 : 1.9) * TICK_TO_BEAT,
      weight: clamp(0.84 + tension * 0.14, 0.78, 1.02),
      technique: (tension > 0.6 ? 'pick' : 'swell') as Technique,
      dynamics: tension > 0.65 ? 'f' : 'mf',
      phrasing: 'legato' as Phrasing,
      params: { attack: profile.melodyAttack, release: profile.melodyRelease },
    });
  }
  return events;
}

/**
 * Гармонический слой для Дарк-транса (тёмные пэды, кинематографичная скрипка Zen Mechanics/Daniel Lesden).
 */
export function renderFoundryHarmony(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: FoundryStyleProfile,
  seed: number
): { events: FractalEvent[]; timbre: string } | null {
  if (seededRand(seed + epoch, 431) > profile.harmonyChance) return null;

  const timbreIdx = calculateMusiNum(Math.floor(epoch / 4), 23, seed, profile.harmonyTimbres.length);
  const timbre = profile.harmonyTimbres[timbreIdx];
  const root = chord.rootNote + 12;
  const third = chord.chordType === 'minor' ? 3 : 4;
  const intervals = (profile.id === 'kromagon_delta' && tension > 0.68)
    ? [0, 6, 7]
    : [0, third, 7, ...(tension > 0.5 ? [10] : [])];

  const events: FractalEvent[] = intervals.map((iv, i) => ({
    type: 'harmony',
    note: wrapFoundryNote(root + iv, profile),
    time: i * 0.08,
    duration: 3.7,
    weight: clamp(profile.harmonyWeight + tension * 0.10 - i * 0.04, 0.36, 0.78),
    technique: 'swell' as Technique,
    dynamics: tension > 0.65 ? 'mf' : 'p',
    phrasing: 'legato' as Phrasing,
    params: {
      attack: timbre === 'violin' ? 0.45 : 0.25,
      release: 1.8,
      foundryHarmony: true,
    },
  }));

  return { events, timbre };
}
