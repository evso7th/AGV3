/**
 * @fileOverview Psybient / Neurospace Style Profiles V1.0
 * #ЗАЧЕМ: Превращает Нейроспейс из плоского «эмбиента с бочкой» в живой, грувовый
 *         и мелодичный псайбиент/даб-техно, где каждое настроение звучит по-своему.
 *
 * Расклад по 5 активным настроениям:
 * - dreamy      -> Carbon Based Lifeforms / Suduaya (парящие арпеджио, мягкий даб-пульс)
 * - melancholic -> Zero Cult (глубокий мелодичный минор, прог-даб, поющие фразы)
 * - calm        -> Deepchord / Echospace / Fluxion (аналоговый даб-техно, хвостатые стэбы, саб)
 * - joyful      -> Claro Intelecto (собранный детройт-даб-грув, романтичная синт-мелодика)
 * - dark        -> Kalya Scintilla + Monolake (тяжёлый саб/half-time + кристальные полиритмы)
 */

import type { FractalEvent, GhostChord, Mood } from '@/types/music';
import type { Dynamics, Phrasing, Technique } from '@/types/fractal';
import { calculateMusiNum, DEGREE_TO_SEMITONE, TICK_TO_BEAT, TICKS_PER_BAR } from './music-theory';

export type PsybientStyleId = 'cbl_suduaya' | 'zero_cult' | 'deepchord_fluxion' | 'claro_detroit' | 'kalya_monolake';

export interface PsybientStyleProfile {
  id: PsybientStyleId;
  label: string;
  /** Потолок мелодии (MIDI), чтобы «парящие» линии не резались на B4. */
  melodyCeiling: number;
  melodyFloor: number;
  /** Насколько бережно сохраняем ноты аксиом аккомпанемента (1 - доля отсеивания). */
  accompKeepProb: number;
  /** Вероятность, что такт аккомпанемента вообще активен. */
  accompBarChance: number;
  /** Вероятность схлопнуть аккорд в одну ноту (было жёсткие 0.85). */
  monoCollapseChance: number;
  /** Вероятность активации harmony-слоя в такте. */
  harmonyChance: number;
  harmonyWeight: number;
  harmonyTimbres: string[];
  melodyDefaultTimbre: string;
  melodyPeakTimbre: string;
  melodyAttack: number;
  melodyRelease: number;
  bassStyle: 'dub_pulse' | 'melodic_prog' | 'deep_sub' | 'detroit_bounce' | 'kalya_sub';
  drumStyle: 'soft_dub' | 'prog_dub' | 'dub_techno' | 'detroit_dub' | 'kalya_monolake';
  kickSample: string;
  altKickSample: string;
  hatClosedSample: string;
  hatOpenSample: string;
  dubStabChance: number;
  arpDensity: number;
  mutationPool: ('none' | 'inversion' | 'jitter')[];
  swingTicks: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const STYLE_PROFILES: Record<PsybientStyleId, PsybientStyleProfile> = {
  cbl_suduaya: {
    id: 'cbl_suduaya',
    label: 'CBL / Suduaya',
    melodyCeiling: 81, // A5 — кристальный воздух
    melodyFloor: 55,
    accompKeepProb: 0.78,
    accompBarChance: 0.90,
    monoCollapseChance: 0.20,
    harmonyChance: 0.65,
    harmonyWeight: 0.56,
    harmonyTimbres: ['synth_ambient_pad_lush', 'synth', 'ep_rhodes'],
    melodyDefaultTimbre: 'synth',
    melodyPeakTimbre: 'guitar_shineOn',
    melodyAttack: 0.04,
    melodyRelease: 1.9,
    bassStyle: 'dub_pulse',
    drumStyle: 'soft_dub',
    kickSample: 'drum_kick_soft',
    altKickSample: 'drum_kick_reverb',
    hatClosedSample: 'drum_25693__walter_odington__hackney-hat-1',
    hatOpenSample: 'drum_open_hh_top2',
    dubStabChance: 0.55,
    arpDensity: 0.80,
    mutationPool: ['none', 'none', 'jitter'],
    swingTicks: 0.08,
  },
  zero_cult: {
    id: 'zero_cult',
    label: 'Zero Cult',
    melodyCeiling: 79, // G5 — выразительный мелодический верх
    melodyFloor: 52,
    accompKeepProb: 0.72,
    accompBarChance: 0.88,
    monoCollapseChance: 0.25,
    harmonyChance: 0.72,
    harmonyWeight: 0.60,
    harmonyTimbres: ['synth_ambient_pad_lush', 'violin', 'synth'],
    melodyDefaultTimbre: 'guitar_shineOn',
    melodyPeakTimbre: 'guitar_shineOn',
    melodyAttack: 0.02,
    melodyRelease: 2.2,
    bassStyle: 'melodic_prog',
    drumStyle: 'prog_dub',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_pd20',
    hatClosedSample: 'drum_closed_hi_hat_ghost',
    hatOpenSample: 'drum_open_hh_top2',
    dubStabChance: 0.62,
    arpDensity: 0.65,
    mutationPool: ['none', 'inversion', 'none'],
    swingTicks: 0.04,
  },
  deepchord_fluxion: {
    id: 'deepchord_fluxion',
    label: 'Deepchord / Fluxion',
    melodyCeiling: 76, // E5 — тёплая аналоговая середина
    melodyFloor: 50,
    accompKeepProb: 0.66,
    accompBarChance: 0.86,
    monoCollapseChance: 0.18,
    harmonyChance: 0.82,
    harmonyWeight: 0.62,
    harmonyTimbres: ['synth_ambient_pad_lush', 'organ_soft_jazz', 'ep_rhodes'],
    melodyDefaultTimbre: 'ep_rhodes',
    melodyPeakTimbre: 'synth',
    melodyAttack: 0.08,
    melodyRelease: 2.4,
    bassStyle: 'deep_sub',
    drumStyle: 'dub_techno',
    kickSample: 'drum_kick_soft',
    altKickSample: 'drum_kick_reso',
    hatClosedSample: 'drum_25688__walter_odington__brushed-bell-hat',
    hatOpenSample: 'drum_open_hh_top2',
    dubStabChance: 0.85,
    arpDensity: 0.45,
    mutationPool: ['none', 'none', 'jitter'],
    swingTicks: 0.10,
  },
  claro_detroit: {
    id: 'claro_detroit',
    label: 'Claro Intelecto',
    melodyCeiling: 81, // A5 — романтичные детройт-темы
    melodyFloor: 55,
    accompKeepProb: 0.80,
    accompBarChance: 0.92,
    monoCollapseChance: 0.15,
    harmonyChance: 0.70,
    harmonyWeight: 0.58,
    harmonyTimbres: ['ep_rhodes', 'synth', 'synth_ambient_pad_lush'],
    melodyDefaultTimbre: 'synth',
    melodyPeakTimbre: 'ep_rhodes',
    melodyAttack: 0.015,
    melodyRelease: 1.4,
    bassStyle: 'detroit_bounce',
    drumStyle: 'detroit_dub',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_pd23',
    hatClosedSample: 'drum_25693__walter_odington__hackney-hat-1',
    hatOpenSample: 'drum_open_hh_top2',
    dubStabChance: 0.72,
    arpDensity: 0.72,
    mutationPool: ['none', 'jitter', 'inversion'],
    swingTicks: 0.12,
  },
  kalya_monolake: {
    id: 'kalya_monolake',
    label: 'Kalya Scintilla / Monolake',
    melodyCeiling: 77, // F5 — кинематографичная глубина без визга
    melodyFloor: 48,
    accompKeepProb: 0.68,
    accompBarChance: 0.82,
    monoCollapseChance: 0.30,
    harmonyChance: 0.68,
    harmonyWeight: 0.64,
    harmonyTimbres: ['violin', 'synth_ambient_pad_lush', 'synth'],
    melodyDefaultTimbre: 'synth',
    melodyPeakTimbre: 'guitar_muffLead',
    melodyAttack: 0.015,
    melodyRelease: 1.7,
    bassStyle: 'kalya_sub',
    drumStyle: 'kalya_monolake',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_quality',
    hatClosedSample: 'drum_25687__walter_odington__blip-hat',
    hatOpenSample: 'drum_25688__walter_odington__brushed-bell-hat',
    dubStabChance: 0.58,
    arpDensity: 0.55,
    mutationPool: ['none', 'inversion', 'jitter'],
    swingTicks: 0.05,
  },
};

export function getPsybientStyleProfile(mood: Mood | string): PsybientStyleProfile {
  const m = String(mood || 'dreamy').toLowerCase();
  switch (m) {
    case 'dreamy':
      return STYLE_PROFILES.cbl_suduaya;
    case 'melancholic':
    case 'gloomy':
      return STYLE_PROFILES.zero_cult;
    case 'calm':
    case 'contemplative':
      return STYLE_PROFILES.deepchord_fluxion;
    case 'joyful':
    case 'enthusiastic':
      return STYLE_PROFILES.claro_detroit;
    case 'dark':
    case 'anxious':
    case 'epic':
      return STYLE_PROFILES.kalya_monolake;
    default:
      return STYLE_PROFILES.cbl_suduaya;
  }
}

export function wrapPsybientNote(midi: number, profile: PsybientStyleProfile): number {
  let v = midi;
  if (!isFinite(v) || isNaN(v)) return 60;
  while (v > profile.melodyCeiling) v -= 12;
  while (v < profile.melodyFloor) v += 12;
  return v;
}

function seededRand(seed: number, salt: number): number {
  return calculateMusiNum(seed, 31, salt, 1000) / 1000;
}

/**
 * Ударные по стилю настроения:
 * - soft_dub (CBL / Suduaya): мягкая 4x4 бочка + дышащие off-beat хэты + триольные переклички
 * - prog_dub (Zero Cult): пульсирующая бочка, синкопированный clap/snare, мягкий райд/хэт
 * - dub_techno (Deepchord / Fluxion): гипнотическая приглушённая бочка + щёточный хэт на слабых долях
 * - detroit_dub (Claro Intelecto): упругая бочка, свинг-хэт на 16-х, острый off-beat акцент
 * - kalya_monolake (Dark): при низком tension — кристальный полиритм (3+3+2 / blip-hat),
 *                          при высоком — тяжёлый half-time стомп Kalya Scintilla.
 */
export function renderPsybientDrums(
  epoch: number,
  tension: number,
  profile: PsybientStyleProfile,
  seed: number
): FractalEvent[] {
  const events: FractalEvent[] = [];
  const barIn4 = ((epoch % 4) + 4) % 4;
  const barIn8 = ((epoch % 8) + 8) % 8;
  const swingBeat = profile.swingTicks * TICK_TO_BEAT;

  const pushKick = (tick: number, weight: number, sample?: string) => {
    const useAlt = (epoch % 16 >= 14) && tick >= 6;
    events.push({
      type: (sample || (useAlt ? profile.altKickSample : profile.kickSample)) as any,
      note: 36,
      time: tick * TICK_TO_BEAT,
      duration: 0.22,
      weight: clamp(weight, 0.55, 1.15),
      technique: 'hit' as Technique,
      dynamics: weight > 0.9 ? 'f' : 'mf',
      phrasing: 'staccato' as Phrasing,
      params: { drumStyle: profile.drumStyle },
    });
  };

  const pushSnare = (tick: number, weight: number, sample: string = 'drum_snare') => {
    events.push({
      type: sample as any,
      note: 38,
      time: tick * TICK_TO_BEAT,
      duration: 0.16,
      weight: clamp(weight, 0.25, 0.98),
      technique: 'hit' as Technique,
      dynamics: weight > 0.7 ? 'f' : 'mp',
      phrasing: 'staccato' as Phrasing,
    });
  };

  const pushHat = (tick: number, weight: number, open: boolean = false, pan: number = 0) => {
    events.push({
      type: (open ? profile.hatOpenSample : profile.hatClosedSample) as any,
      note: open ? 46 : 42,
      time: tick * TICK_TO_BEAT,
      duration: open ? 0.35 : 0.08,
      weight: clamp(weight, 0.18, 0.85),
      technique: 'hit' as Technique,
      dynamics: open ? 'mf' : 'mp',
      phrasing: 'staccato' as Phrasing,
      pan,
    });
  };

  if (profile.drumStyle === 'soft_dub') {
    // CBL / Suduaya: мягкая бочка + воздушные хэты + дабовый ghost-клик
    const kickTicks = tension < 0.35 ? [0, 6] : [0, 3, 6, 9];
    kickTicks.forEach(t => pushKick(t, t === 0 ? 0.92 : 0.80));
    if (tension > 0.32) pushSnare(barIn4 === 3 ? 9 : 6, 0.46 + tension * 0.18);
    // off-beat дышащие хэты
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => pushHat(t + (i % 2 ? swingBeat : 0), 0.40 + tension * 0.16, i === 3 && tension > 0.55, i % 2 ? 0.22 : -0.22));
    // тонкая сетка 16-х на пиках
    if (tension > 0.52) {
      [0.75, 3.75, 6.75, 9.75].forEach((t, i) => {
        if (seededRand(seed + epoch, 10 + i) < 0.65) pushHat(t, 0.24, false, i % 2 ? -0.35 : 0.35);
      });
    }
  } else if (profile.drumStyle === 'prog_dub') {
    // Zero Cult: глубокий прогрессив-даб
    [0, 3, 6, 9].forEach(t => pushKick(t, t === 0 || t === 6 ? 1.0 : 0.88));
    [3, 9].forEach(t => pushSnare(t, 0.58 + tension * 0.22));
    if (barIn4 === 3 && tension > 0.45) pushSnare(10.5, 0.42);
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => pushHat(t, 0.48 + tension * 0.16, tension > 0.62 && i % 2 === 1, i % 2 ? 0.25 : -0.25));
    [0, 3, 6, 9].forEach((t, i) => {
      if (tension > 0.40) pushHat(t, 0.22, false, i % 2 ? -0.18 : 0.18);
    });
  } else if (profile.drumStyle === 'dub_techno') {
    // Deepchord / Fluxion: гипнотический тёплый даб-техно
    [0, 3, 6, 9].forEach(t => pushKick(t, t === 0 ? 0.90 : 0.82));
    // очень деликатный снейр/рим только для дыхания
    if (tension > 0.42) pushSnare(9, 0.32 + tension * 0.12);
    // off-beat щёточный хэт с лёгким свингом
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => {
      pushHat(t + swingBeat, 0.38 + tension * 0.14, i === 1 && tension > 0.50, i % 2 ? 0.3 : -0.3);
    });
    // редкие мерцающие 16-е штрихи (аналоговый шум/дыхание)
    [2.25, 5.25, 8.25, 11.25].forEach((t, i) => {
      if (seededRand(seed + epoch, 40 + i) < 0.42 + tension * 0.25) {
        pushHat(t, 0.22, false, (i % 2 === 0 ? -0.45 : 0.45));
      }
    });
  } else if (profile.drumStyle === 'detroit_dub') {
    // Claro Intelecto: упругий детройт-техно грув с романтичным покачиванием
    [0, 3, 6, 9].forEach(t => pushKick(t, t === 0 || t === 6 ? 1.04 : 0.92));
    if (barIn4 === 3 && tension > 0.5) pushKick(10.5, 0.72);
    [3, 9].forEach(t => pushSnare(t, 0.68 + tension * 0.2));
    // классический плотный детройт-хэт: 8-е + свинг-открытые на слабых
    [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].forEach((t, i) => {
      const isOff = i % 2 === 1;
      pushHat(t + (isOff ? swingBeat : 0), isOff ? 0.56 + tension * 0.14 : 0.30, isOff && (tension > 0.42 || i === 3 || i === 7), isOff ? 0.22 : -0.18);
    });
  } else {
    // kalya_monolake: при низком/среднем tension — сухой полиритм Monolake;
    // на пиках tension — тяжёлый half-time стомп Kalya Scintilla.
    const isHeavyHalfTime = tension >= 0.58;
    if (isHeavyHalfTime) {
      [0, 7.5].forEach(t => pushKick(t, 1.12));
      if (barIn4 % 2 === 1) pushKick(10.5, 0.85);
      pushSnare(6, 0.88);
      if (tension > 0.72 && barIn8 === 7) pushSnare(10.5, 0.52);
    } else {
      // Полиритмический каркас 3+3+2 (в 12-тиковой сетке: 0, 4.5, 9)
      [0, 4.5, 9].forEach(t => pushKick(t, t === 0 ? 0.98 : 0.84));
      pushSnare(6, 0.50 + tension * 0.2);
    }
    // Кристальные микро-полиритмы Monolake (5-шаговая петля поверх 4/4)
    const polyTicks = [0, 2.4, 4.8, 7.2, 9.6];
    polyTicks.forEach((t, i) => {
      pushHat(t, 0.34 + (i % 2 === 0 ? 0.12 : 0) + tension * 0.12, false, (i % 2 === 0 ? -0.45 : 0.45));
    });
    // Открытый щёточный акцент в конце фразы
    if (barIn4 >= 2) pushHat(10.5, 0.44, true, 0.32);
  }

  // Пространственные микро-перкуссии (tube / perc / колокольчики из BLUES_KIT_CORE) — в грув и по панораме!
  const loadedPerc = ['drum_perc-001', 'drum_perc-002', 'drum_perc-005', 'drum_perc-006', 'drum_perc-009', 'drum_perc-012'];
  const loadedTubes = ['drum_tube-001', 'drum_tube-003', 'drum_tube-004', 'drum_tube-009', 'drum_tube-011', 'drum_tube-014', 'drum_tube-015', 'drum_tube-016', 'drum_tube-019', 'drum_tube-020'];
  const percSlots = profile.drumStyle === 'kalya_monolake'
    ? [1.5, 3.6, 6.9, 8.4, 11.1]
    : [1.5, 4.5, 7.5, 10.5];
  percSlots.forEach((t, i) => {
    if (seededRand(seed + epoch, 70 + i) < 0.48 + tension * 0.34) {
      const rType = seededRand(seed + epoch, 90 + i);
      let sampleName: string;
      if (rType > 0.84) {
        sampleName = i % 2 === 0 ? 'drum_cymbal_bell1' : 'drum_cymbal_bell2';
      } else if (rType > 0.44) {
        sampleName = loadedTubes[calculateMusiNum(epoch + i, 17, seed, loadedTubes.length)];
      } else {
        sampleName = loadedPerc[calculateMusiNum(epoch + i, 23, seed, loadedPerc.length)];
      }
      events.push({
        type: sampleName as any,
        note: 60,
        time: t * TICK_TO_BEAT,
        duration: 0.14,
        weight: 0.46 + seededRand(seed + epoch, 110 + i) * 0.24,
        technique: 'hit' as Technique,
        dynamics: 'mp' as Dynamics,
        phrasing: 'staccato' as Phrasing,
        pan: (i % 2 === 0 ? -0.5 : 0.5),
      });
    }
  });

  // Редкий кристальный акцент bell/cowbell для пространственной глубины
  if (barIn4 === 3 && seededRand(seed + epoch, 131) < 0.65) {
    const bellSample = profile.drumStyle === 'detroit_dub' ? 'drum_cowbell' : (barIn8 >= 4 ? 'drum_cymbal_bell2' : 'drum_cymbal_bell1');
    events.push({
      type: bellSample as any,
      note: 60,
      time: 9.75 * TICK_TO_BEAT,
      duration: 0.20,
      weight: 0.48 + tension * 0.12,
      technique: 'hit' as Technique,
      dynamics: 'mp' as Dynamics,
      phrasing: 'staccato' as Phrasing,
      pan: barIn8 >= 4 ? 0.42 : -0.42,
    });
  }

  return events;
}

/**
 * Живая бас-линия для каждого настроения (следует за chord.rootNote и chord.chordType).
 */
export function renderPsybientBass(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: PsybientStyleProfile,
  constrainBass: (n: number) => number
): FractalEvent[] {
  const root = chord.rootNote - 12;
  const third = chord.chordType === 'minor' ? 3 : 4;
  const fifth = 7;
  const seventh = chord.chordType === 'minor' ? 10 : 11;
  const barIn4 = ((epoch % 4) + 4) % 4;

  let steps: { t: number; iv: number; d: number; w: number; tech?: Technique }[];

  if (profile.bassStyle === 'dub_pulse') {
    // CBL / Suduaya: мягкий «дышащий» даб-пульс на слабых долях + октава
    steps = barIn4 % 2 === 0
      ? [
          { t: 0, iv: 0, d: 1.9, w: 0.96, tech: 'swell' },
          { t: 4.5, iv: 0, d: 1.2, w: 0.80, tech: 'pulse' },
          { t: 6, iv: fifth, d: 1.8, w: 0.88, tech: 'pulse' },
          { t: 10.5, iv: seventh, d: 1.1, w: 0.76, tech: 'pulse' },
        ]
      : [
          { t: 0, iv: 0, d: 1.8, w: 0.96, tech: 'swell' },
          { t: 3, iv: third, d: 1.4, w: 0.82, tech: 'pulse' },
          { t: 6, iv: 12, d: 1.2, w: 0.84, tech: 'pulse' },
          { t: 9, iv: fifth, d: 1.8, w: 0.86, tech: 'pulse' },
        ];
  } else if (profile.bassStyle === 'melodic_prog') {
    // Zero Cult: глубокий мелодичный прог-даб с движением по ступеням
    steps = barIn4 === 3
      ? [
          { t: 0, iv: 0, d: 1.4, w: 0.98, tech: 'pulse' },
          { t: 1.5, iv: 0, d: 0.8, w: 0.72, tech: 'pulse' },
          { t: 3, iv: seventh, d: 1.4, w: 0.86, tech: 'pulse' },
          { t: 6, iv: fifth, d: 1.5, w: 0.90, tech: 'pulse' },
          { t: 9, iv: third, d: 1.8, w: 0.86, tech: 'swell' },
        ]
      : [
          { t: 0, iv: 0, d: 1.3, w: 0.98, tech: 'pulse' },
          { t: 1.5, iv: 12, d: 0.8, w: 0.74, tech: 'pulse' },
          { t: 4.5, iv: fifth, d: 1.1, w: 0.84, tech: 'pulse' },
          { t: 6, iv: 0, d: 1.4, w: 0.92, tech: 'pulse' },
          { t: 9, iv: tension > 0.5 ? seventh : third, d: 1.6, w: 0.86, tech: 'pulse' },
        ];
  } else if (profile.bassStyle === 'deep_sub') {
    // Deepchord / Fluxion: длинный, обволакивающий даб-саб с паузами для хвостов аккордов
    steps = [
      { t: 0, iv: 0, d: 2.8, w: 0.96, tech: 'swell' },
      { t: 4.5, iv: 0, d: 1.2, w: 0.74, tech: 'swell' },
      { t: 6, iv: barIn4 % 2 === 1 ? fifth : 0, d: 2.4, w: 0.88, tech: 'swell' },
      { t: 10.5, iv: seventh, d: 1.1, w: 0.72, tech: 'swell' },
    ];
  } else if (profile.bassStyle === 'detroit_bounce') {
    // Claro Intelecto: упругий детройтский бас-грув
    steps = [
      { t: 0, iv: 0, d: 1.1, w: 1.0, tech: 'pulse' },
      { t: 1.5, iv: 12, d: 0.75, w: 0.80, tech: 'pulse' },
      { t: 3, iv: fifth, d: 1.1, w: 0.88, tech: 'pulse' },
      { t: 4.5, iv: 0, d: 0.75, w: 0.78, tech: 'pulse' },
      { t: 6, iv: third, d: 1.1, w: 0.90, tech: 'pulse' },
      { t: 7.5, iv: 12, d: 0.75, w: 0.82, tech: 'pulse' },
      { t: 9, iv: seventh, d: 1.2, w: 0.92, tech: 'pulse' },
      { t: 10.5, iv: fifth, d: 0.8, w: 0.80, tech: 'pulse' },
    ];
  } else {
    // Kalya Scintilla / Monolake: глубокий мистический саб + синкопированные толчки
    steps = tension >= 0.58
      ? [
          { t: 0, iv: 0, d: 2.6, w: 1.08, tech: 'swell' },
          { t: 4.5, iv: 0, d: 1.0, w: 0.84, tech: 'pulse' },
          { t: 7.5, iv: 6, d: 1.5, w: 0.94, tech: 'pulse' }, // мистический тритон на пике
          { t: 10.5, iv: fifth, d: 1.1, w: 0.90, tech: 'pulse' },
        ]
      : [
          { t: 0, iv: 0, d: 2.1, w: 1.0, tech: 'swell' },
          { t: 4.5, iv: fifth, d: 1.3, w: 0.82, tech: 'pulse' },
          { t: 9, iv: third, d: 1.6, w: 0.86, tech: 'pulse' },
        ];
  }

  return steps.map(s => ({
    type: 'bass',
    note: constrainBass(root + s.iv),
    time: s.t * TICK_TO_BEAT,
    duration: s.d * TICK_TO_BEAT,
    weight: clamp(s.w * (0.9 + tension * 0.1), 0.65, 1.12),
    technique: (s.tech || 'pulse') as Technique,
    dynamics: (s.w >= 0.95 ? 'f' : 'mf') as Dynamics,
    phrasing: (s.tech === 'swell' ? 'legato' : 'staccato') as Phrasing,
    params: {
      attack: s.tech === 'swell' ? 0.04 : 0.01,
      release: s.tech === 'swell' ? 0.8 : 0.25,
      psybientBassStyle: profile.bassStyle,
    },
  }));
}

/**
 * Дабовые аккорд-стэбы с «эхом» (псевдо-дилей в событии) — сердце Deepchord / Fluxion /
 * Claro Intelecto / Zero Cult. Идут в `accompaniment`, чтобы не конфликтовать с пэдами в `harmony`.
 */
export function renderDubChordStabs(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: PsybientStyleProfile,
  seed: number
): FractalEvent[] {
  if (seededRand(seed + epoch, 211) > profile.dubStabChance) return [];

  const root = chord.rootNote + 12;
  const intervals = chord.chordType === 'minor' ? [0, 3, 7, 10] : [0, 4, 7, 11];
  const events: FractalEvent[] = [];

  // Главный дабовый стэб на слабой доле (1.5 или 4.5 тика) + затухающие повторы через 2.25/4.5 тика (dotted 8th delay!)
  const anchorTick = profile.drumStyle === 'dub_techno'
    ? ((epoch % 2 === 0) ? 1.5 : 4.5)
    : ((epoch % 2 === 0) ? 1.5 : 7.5);
  const echoes = profile.drumStyle === 'dub_techno' ? [0, 2.25, 4.5] : [0, 2.25];

  echoes.forEach((delay, echoIdx) => {
    const t = anchorTick + delay;
    if (t >= TICKS_PER_BAR - 0.5) return;
    const decay = Math.pow(0.62, echoIdx);
    const voicing = echoIdx === 0 ? intervals : intervals.slice(0, 3);
    voicing.forEach(iv => {
      events.push({
        type: 'accompaniment',
        note: wrapPsybientNote(root + iv, profile),
        time: t * TICK_TO_BEAT,
        duration: (echoIdx === 0 ? 0.85 : 0.7) * TICK_TO_BEAT,
        weight: clamp((0.50 + tension * 0.14) * decay, 0.22, 0.72),
        technique: 'hit' as Technique,
        dynamics: echoIdx === 0 ? 'mf' : 'p',
        phrasing: 'legato' as Phrasing,
        pan: echoIdx % 2 === 0 ? -0.28 : 0.34,
        params: {
          attack: 0.018,
          release: 0.9 + echoIdx * 0.35,
          isDubStab: true,
          echoTap: echoIdx,
        },
      });
    });
  });

  return events;
}

/**
 * Пространственное арпеджио (Carbon Based Lifeforms / Suduaya / Claro Intelecto / Monolake)
 * — работает поверх аккомпанемента или когда в аксиоме мало нот.
 */
export function renderPsybientArpeggio(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: PsybientStyleProfile,
  seed: number
): FractalEvent[] {
  if (seededRand(seed + epoch, 307) > profile.arpDensity) return [];
  const root = chord.rootNote + 12;
  const scale = chord.chordType === 'minor' ? [0, 3, 7, 10, 12, 14] : [0, 4, 7, 11, 12, 14];
  const slots = profile.drumStyle === 'kalya_monolake'
    ? [0, 2.4, 4.8, 7.2, 9.6]
    : [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5];
  const count = Math.max(2, Math.round(slots.length * clamp(0.35 + tension * 0.55, 0.35, 0.9)));

  const events: FractalEvent[] = [];
  for (let i = 0; i < count; i++) {
    const t = slots[(i + (epoch % 2)) % slots.length];
    const deg = scale[(i + epoch + calculateMusiNum(epoch, 19, seed, 3)) % scale.length];
    events.push({
      type: 'pianoAccompaniment',
      note: wrapPsybientNote(root + deg, profile),
      time: t * TICK_TO_BEAT,
      duration: (profile.drumStyle === 'kalya_monolake' ? 0.55 : 0.9) * TICK_TO_BEAT,
      weight: clamp(0.42 + (i % 2 === 0 ? 0.08 : 0) + tension * 0.12, 0.32, 0.70),
      technique: 'hit' as Technique,
      dynamics: 'mp' as Dynamics,
      phrasing: 'legato' as Phrasing,
      pan: i % 2 === 0 ? -0.32 : 0.32,
      params: {
        attack: profile.drumStyle === 'kalya_monolake' ? 0.008 : 0.02,
        release: profile.drumStyle === 'dub_techno' ? 1.4 : 0.95,
        isPsybientArp: true,
      },
    });
  }
  return events;
}

/**
 * Поющая мелодия-фолбэк, когда в аксиоме нет мелодии (или она пустая в данном такте).
 */
export function renderPsybientFallbackMelody(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: PsybientStyleProfile,
  seed: number
): FractalEvent[] {
  const root = chord.rootNote + 12;
  const scale = chord.chordType === 'minor' ? [0, 3, 5, 7, 10, 12, 15] : [0, 2, 4, 7, 9, 11, 14];
  const noteCount = tension < 0.35 ? 2 : (tension > 0.68 ? 4 : 3);
  const slotSet = [0, 4.5, 6, 9];

  const events: FractalEvent[] = [];
  for (let i = 0; i < noteCount; i++) {
    const idx = calculateMusiNum(epoch * 3 + i, 23, seed, scale.length);
    const t = slotSet[i % slotSet.length];
    const durTicks = i === noteCount - 1 ? 3.2 : 2.2;
    events.push({
      type: 'melody',
      note: wrapPsybientNote(root + scale[idx], profile),
      time: t * TICK_TO_BEAT,
      duration: durTicks * TICK_TO_BEAT,
      weight: clamp(0.74 + tension * 0.16, 0.70, 0.95),
      technique: 'swell' as Technique,
      dynamics: tension > 0.6 ? 'mf' : 'mp',
      phrasing: 'legato' as Phrasing,
      params: {
        attack: profile.melodyAttack,
        release: profile.melodyRelease,
      },
    });
  }
  return events;
}

/**
 * Гармонический слой (богатые пэды Deepchord/Fluxion, оркестровая скрипка Kalya/Zero Cult,
 * мягкое родес-дыхание Claro Intelecto).
 */
export function renderPsybientHarmony(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: PsybientStyleProfile,
  seed: number
): { events: FractalEvent[]; timbre: string } | null {
  if (seededRand(seed + epoch, 401) > profile.harmonyChance) return null;

  const timbreIdx = calculateMusiNum(Math.floor(epoch / 4), 29, seed, profile.harmonyTimbres.length);
  const timbre = profile.harmonyTimbres[timbreIdx];
  const root = chord.rootNote + 12;
  const third = chord.chordType === 'minor' ? 3 : 4;
  const seventh = chord.chordType === 'minor' ? 10 : 11;

  // На тёплых пэдах и скрипках даём длинный интервал/тризвучие; в dark на пике добавляем напряжение.
  const intervals = (profile.id === 'kalya_monolake' && tension > 0.70)
    ? [0, 3, 6]
    : [0, third, 7, ...(tension > 0.45 ? [seventh] : [])];

  const events: FractalEvent[] = intervals.map((iv, i) => ({
    type: 'harmony',
    note: wrapPsybientNote(root + iv, profile),
    time: i === 0 ? 0 : 0.12 * i,
    duration: 3.85,
    weight: clamp(profile.harmonyWeight + tension * 0.10 - i * 0.04, 0.36, 0.76),
    technique: 'swell' as Technique,
    dynamics: tension > 0.65 ? 'mf' : 'p',
    phrasing: 'legato' as Phrasing,
    params: {
      attack: timbre === 'violin' ? 0.55 : 0.35,
      release: 2.2,
      psybientHarmony: true,
    },
  }));

  return { events, timbre };
}
