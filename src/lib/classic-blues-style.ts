/**
 * @fileOverview Classic White Blues Style Module V1.0 (Alvin Lee / Ingvarr King feel).
 * #ЗАЧЕМ: Выделенный легко настраиваемый модуль аранжировки, шаффл-грува и подачи
 *         для настроений calm / joyful / epic / enthusiastic внутри Cafe's Blues.
 *         Опирается на аксиомы наследия (не заменяет их ДНК), не затрагивая
 *         меланхоличное «похмельное утро» (melancholic/winter/dreamy/dark/...).
 */

import type { FractalEvent, GhostChord, InstrumentPart, Mood, Technique } from '@/types/music';
import type { Dynamics, Phrasing } from '@/types/fractal';
import {
  DEGREE_TO_SEMITONE,
  TICKS_PER_BAR,
  TICK_TO_BEAT,
  calculateMusiNum,
} from './music-theory';

export type ClassicBluesMood = 'calm' | 'joyful' | 'epic' | 'enthusiastic';

export const CLASSIC_BLUES_MOODS: readonly ClassicBluesMood[] = [
  'calm',
  'joyful',
  'epic',
  'enthusiastic',
];

export interface ClassicBluesProfile {
  label: string;
  /** Сила триольного шаффл-пульса (0..1) */
  shuffleStrength: number;
  /** Вероятность активности аккомпанемента в такте (0..1) */
  accompPlayChance: number;
  /** Доля отсеиваемых НЕ-опорных нот из аксиом аккомпанемента (меньше = богаче сиблинг) */
  sieveDropChance: number;
  /** Базовая громкость аккордов Telecaster на слое harmony */
  harmonyBaseWeight: number;
  /** Добавлять ли ответный электро-аккорд на 3-ю долю в паузах/кульминациях */
  harmonyAnswerBars: boolean;
  /** Перегруз лид-гитары / выразительность атаки */
  leadDrive: number;
  leadAttack: number;
  /** Вероятность акцентировать длинные/опорные ноты бендом или вибрато */
  bendBias: number;
  /** Запасной тембр лида, если у аксиомы не задан preferredInstrument */
  preferredLead: string;
  /** Стиль генеративного баса, когда у трека-донора нет бас-сиблинга */
  bassStyle: 'walking_shuffle' | 'boogie' | 'driving_boogie';
  bassDrive: number;
  /** Периодичность барабанного брейка (в тактах) */
  drumFillEvery: number;
  hatSkipWeight: number;
  kickWeight: number;
  snareWeight: number;
  /** Шанс добавить короткую быструю триольную пробежку в конце фразы */
  turnaroundRunChance: number;
}

/**
 * Единый пульт настройки «белого блюза» по настроениям.
 * Все ключевые ручки сведены сюда, чтобы крутить звучание на слух.
 */
export const CLASSIC_BLUES_PROFILES: Record<ClassicBluesMood, ClassicBluesProfile> = {
  calm: {
    label: 'Slow White Blues',
    shuffleStrength: 0.55,
    accompPlayChance: 0.85,
    sieveDropChance: 0.25,
    harmonyBaseWeight: 0.62,
    harmonyAnswerBars: false,
    leadDrive: 0.28,
    leadAttack: 0.008,
    bendBias: 0.72,
    preferredLead: 'guitar_shineOn',
    bassStyle: 'walking_shuffle',
    bassDrive: 0.22,
    drumFillEvery: 8,
    hatSkipWeight: 0.26,
    kickWeight: 1.02,
    snareWeight: 0.90,
    turnaroundRunChance: 0.22,
  },
  joyful: {
    label: 'Detroit Shuffle',
    shuffleStrength: 0.85,
    accompPlayChance: 0.92,
    sieveDropChance: 0.18,
    harmonyBaseWeight: 0.68,
    harmonyAnswerBars: true,
    leadDrive: 0.42,
    leadAttack: 0.006,
    bendBias: 0.58,
    preferredLead: 'telecaster',
    bassStyle: 'boogie',
    bassDrive: 0.28,
    drumFillEvery: 4,
    hatSkipWeight: 0.36,
    kickWeight: 1.08,
    snareWeight: 0.98,
    turnaroundRunChance: 0.38,
  },
  epic: {
    label: 'Grand Blues-Rock',
    shuffleStrength: 0.75,
    accompPlayChance: 0.95,
    sieveDropChance: 0.15,
    harmonyBaseWeight: 0.74,
    harmonyAnswerBars: true,
    leadDrive: 0.56,
    leadAttack: 0.005,
    bendBias: 0.65,
    preferredLead: 'guitar_shineOn',
    bassStyle: 'driving_boogie',
    bassDrive: 0.38,
    drumFillEvery: 4,
    hatSkipWeight: 0.38,
    kickWeight: 1.15,
    snareWeight: 1.05,
    turnaroundRunChance: 0.48,
  },
  enthusiastic: {
    label: 'Alvin Lee Drive',
    shuffleStrength: 0.92,
    accompPlayChance: 0.98,
    sieveDropChance: 0.10,
    harmonyBaseWeight: 0.72,
    harmonyAnswerBars: true,
    leadDrive: 0.62,
    leadAttack: 0.004,
    bendBias: 0.60,
    preferredLead: 'guitar_muffLead',
    bassStyle: 'driving_boogie',
    bassDrive: 0.42,
    drumFillEvery: 4,
    hatSkipWeight: 0.42,
    kickWeight: 1.16,
    snareWeight: 1.08,
    turnaroundRunChance: 0.62,
  },
};

const MIDI_NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export function isClassicBluesMood(mood: Mood | string): mood is ClassicBluesMood {
  return (CLASSIC_BLUES_MOODS as readonly string[]).includes(String(mood));
}

export function getClassicBluesProfile(mood: Mood): ClassicBluesProfile | null {
  return isClassicBluesMood(mood) ? CLASSIC_BLUES_PROFILES[mood] : null;
}

/**
 * Бережные мутации для аксиом белого блюза: сохраняем узнаваемость лика,
 * избегая частых агрессивных inversion/retrograde.
 */
export function selectClassicMutation(randVal: number, isImprovising: boolean): string {
  const threshold = isImprovising ? 0.55 : 0.38;
  if (randVal < threshold * 0.55) return 'jitter';
  if (randVal < threshold * 0.78) return 'density_guard';
  if (randVal < threshold) return 'inversion';
  return 'none';
}

/**
 * Триольные шаффл-барабаны на естественной сетке 12 тиков/такт:
 * - опорные доли: 0, 3, 6, 9
 * - триольные «свинг»-ноты: 2, 5, 8, 11
 */
export function renderClassicShuffleDrums(
  epoch: number,
  tension: number,
  isSoloistResting: boolean,
  profile: ClassicBluesProfile,
  rand: () => number
): FractalEvent[] {
  const events: FractalEvent[] = [];

  // Бочка: крепкая основа на 1 и 3 + живой подхват на триольном затакте в драйвовых режимах
  events.push({
    type: 'drum_kick_reso',
    note: 36,
    time: 0,
    duration: 0.12,
    weight: profile.kickWeight,
    technique: 'hit',
    dynamics: 'f',
    phrasing: 'staccato',
  });
  events.push({
    type: 'drum_kick_reso',
    note: 36,
    time: 6 * TICK_TO_BEAT,
    duration: 0.12,
    weight: clamp(profile.kickWeight * 0.92, 0.85, 1.12),
    technique: 'hit',
    dynamics: 'f',
    phrasing: 'staccato',
  });
  if (profile.shuffleStrength >= 0.75 && (tension > 0.55 || rand() < 0.45)) {
    events.push({
      type: 'drum_kick_reso',
      note: 36,
      time: 8 * TICK_TO_BEAT,
      duration: 0.1,
      weight: clamp(profile.kickWeight * 0.72, 0.65, 0.92),
      technique: 'hit',
      dynamics: 'mf',
      phrasing: 'staccato',
    });
  }

  // Малый барабан — чёткий бэкбит на 2 и 4
  [3, 9].forEach(t => {
    events.push({
      type: 'drum_snare',
      note: 38,
      time: t * TICK_TO_BEAT,
      duration: 0.1,
      weight: profile.snareWeight,
      technique: 'hit',
      dynamics: 'f',
      phrasing: 'staccato',
    });
  });

  // Свинговый хэт / райд: четверти + триольные «skip»-удары
  const mainTicks = [0, 3, 6, 9];
  const skipTicks = [2, 5, 8, 11];
  const isCrashBar = epoch % profile.drumFillEvery === 0 && (tension > 0.48 || epoch % 8 === 0);

  mainTicks.forEach(t => {
    const isCrash = t === 0 && isCrashBar;
    events.push({
      type: (isCrash ? 'drum_crash2' : 'drum_25693__walter_odington__hackney-hat-1') as any,
      note: isCrash ? 49 : 42,
      time: t * TICK_TO_BEAT,
      duration: isCrash ? 1.4 : 0.1,
      weight: isCrash ? clamp(0.75 + tension * 0.15, 0.7, 0.92) : clamp(profile.hatSkipWeight * 1.15, 0.3, 0.52),
      technique: 'hit',
    });
  });

  skipTicks.forEach(t => {
    if (rand() <= profile.shuffleStrength) {
      events.push({
        type: 'drum_25693__walter_odington__hackney-hat-1' as any,
        note: 42,
        time: t * TICK_TO_BEAT,
        duration: 0.08,
        weight: profile.hatSkipWeight * (0.85 + rand() * 0.2),
        technique: 'hit',
      });
    }
  });

  // Короткий брейк на развороте квадрата или в паузе солиста
  const isFillBar = epoch % profile.drumFillEvery === profile.drumFillEvery - 1;
  if (isFillBar || isSoloistResting) {
    const toms = ['drum_Sonor_Classix_High_Tom', 'drum_Sonor_Classix_Mid_Tom', 'drum_Sonor_Classix_Low_Tom'];
    const fillTicks = profile.shuffleStrength >= 0.85 ? [8, 9.5, 11] : [9, 10, 11];
    fillTicks.forEach((t, i) => {
      events.push({
        type: toms[i] as any,
        note: 40,
        time: t * TICK_TO_BEAT,
        duration: 0.35,
        weight: clamp(0.72 + i * 0.1, 0.7, 0.96),
        technique: 'hit',
        pan: -0.6 + i * 0.6,
      });
    });
  }

  return events;
}

/**
 * Бас-линия для белого блюза (используется ТОЛЬКО когда у аксиомы нет бас-сиблинга).
 */
export function renderClassicFallbackBass(
  chord: GhostChord,
  epoch: number,
  transposition: number,
  profile: ClassicBluesProfile,
  constrainBass: (n: number) => number
): FractalEvent[] {
  const root = chord.rootNote - 12 + transposition;
  const third = chord.chordType === 'minor' ? 3 : 4;
  const barInCycle = epoch % 4;

  let steps: { t: number; n: number; d: number; w: number }[];
  if (profile.bassStyle === 'walking_shuffle') {
    const walk = [
      [
        { t: 0, n: root, d: 2.6, w: 0.86 },
        { t: 3, n: root + third, d: 2.4, w: 0.74 },
        { t: 6, n: root + 7, d: 2.6, w: 0.82 },
        { t: 9, n: root + 9, d: 2.2, w: 0.74 },
      ],
      [
        { t: 0, n: root + 10, d: 2.5, w: 0.84 },
        { t: 3, n: root + 9, d: 2.4, w: 0.74 },
        { t: 6, n: root + 7, d: 2.6, w: 0.80 },
        { t: 9, n: root + 5, d: 2.2, w: 0.74 },
      ],
    ];
    steps = walk[barInCycle % 2];
  } else if (profile.bassStyle === 'boogie') {
    const boogie = [
      [
        { t: 0, n: root, d: 1.8, w: 0.90 },
        { t: 2, n: root + 7, d: 0.9, w: 0.68 },
        { t: 3, n: root + 9, d: 1.8, w: 0.78 },
        { t: 6, n: root + 10, d: 1.8, w: 0.86 },
        { t: 9, n: root + 9, d: 1.8, w: 0.76 },
      ],
      [
        { t: 0, n: root, d: 1.8, w: 0.90 },
        { t: 3, n: root + third, d: 1.8, w: 0.78 },
        { t: 6, n: root + 7, d: 1.8, w: 0.86 },
        { t: 8, n: root + 9, d: 0.9, w: 0.68 },
        { t: 9, n: root + 10, d: 1.8, w: 0.80 },
      ],
    ];
    steps = boogie[barInCycle % 2];
  } else {
    // driving_boogie (epic / enthusiastic)
    const driving = [
      [
        { t: 0, n: root, d: 1.6, w: 0.94 },
        { t: 2, n: root, d: 0.85, w: 0.72 },
        { t: 3, n: root + 7, d: 1.6, w: 0.86 },
        { t: 5, n: root + 7, d: 0.85, w: 0.68 },
        { t: 6, n: root + 9, d: 1.6, w: 0.88 },
        { t: 8, n: root + 10, d: 0.85, w: 0.72 },
        { t: 9, n: root + 9, d: 1.6, w: 0.82 },
        { t: 11, n: root + 7, d: 0.85, w: 0.68 },
      ],
      [
        { t: 0, n: root, d: 1.6, w: 0.94 },
        { t: 2, n: root + third, d: 0.85, w: 0.72 },
        { t: 3, n: root + 5, d: 1.6, w: 0.84 },
        { t: 6, n: root + 7, d: 1.6, w: 0.90 },
        { t: 8, n: root + 7, d: 0.85, w: 0.70 },
        { t: 9, n: root + 10, d: 1.6, w: 0.86 },
        { t: 11, n: root + 5, d: 0.85, w: 0.68 },
      ],
    ];
    steps = driving[barInCycle % 2];
  }

  return steps.map(s => ({
    type: 'bass',
    note: constrainBass(s.n),
    time: s.t * TICK_TO_BEAT,
    duration: s.d * TICK_TO_BEAT,
    weight: s.w,
    technique: 'pick' as Technique,
    params: { drive: profile.bassDrive },
  }));
}

/**
 * Подгонка родного бас-сиблинга из аксиомы под шаффл-подачу (без изменения нот).
 */
export function articulateClassicHeritageBass(
  events: FractalEvent[],
  profile: ClassicBluesProfile
): FractalEvent[] {
  return events.map(e => ({
    ...e,
    duration: clamp(e.duration * 0.82, 0.2, 1.4),
    weight: clamp((e.weight || 0.85) * (profile.bassStyle === 'driving_boogie' ? 1.08 : 1.0), 0.7, 0.98),
    params: { ...e.params, attack: 0.008, drive: profile.bassDrive },
  }));
}

/**
 * Подача мелодии ИЗ АКСИОМЫ наследия:
 * ноты и ритмический рисунок остаются родными, добавляются острая атака,
 * живые бенды/вибрато на длинных/опорных долях и уместный драйв.
 */
export function renderClassicMelodyFromAxiom(
  epoch: number,
  chord: GhostChord,
  phrase: any[],
  maxTick: number,
  timeScale: number,
  tension: number,
  soloistBusyUntilBar: number,
  transposition: number,
  getMosaicIndex: (epoch: number, startEpoch: number, totalBars: number, tension: number) => number,
  wrapMelody: (n: number) => number,
  profile: ClassicBluesProfile,
  seed: number
): FractalEvent[] {
  const totalBarsInPhrase = Math.max(1, Math.ceil((maxTick * timeScale) / TICKS_PER_BAR));
  const startEpoch = soloistBusyUntilBar - totalBarsInPhrase;
  const mosaicBar = getMosaicIndex(epoch, startEpoch, totalBarsInPhrase, tension);
  const barOffset = mosaicBar * (TICKS_PER_BAR / timeScale);
  const barNotes = phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR / timeScale);
  const goldenTicks = [0, 3, 6, 9];

  const out: FractalEvent[] = barNotes.map((n, idx) => {
    const relativeTick = n.t - barOffset;
    const isGolden = goldenTicks.some(gt => Math.abs(relativeTick - gt) < 0.12);
    const isLong = (n.d || 1) >= 2.5;
    const randBend = calculateMusiNum(epoch + idx + Math.round(relativeTick), 17, seed, 100) / 100;

    let tech: Technique = 'pick';
    if (n.tech === 'bn' || n.tech === 'ds' || n.tech === 'sl') tech = n.tech;
    else if (isLong && randBend < profile.bendBias) tech = 'bn';
    else if (isGolden || n.tech === 'vb') tech = 'vb';

    const weight = isGolden ? clamp(0.92 + tension * 0.06, 0.88, 0.99) : clamp(0.76 + tension * 0.1, 0.72, 0.92);
    const durationScale = isGolden ? 1.25 : 0.95;

    return {
      type: 'melody',
      note: wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + transposition),
      time: relativeTick * TICK_TO_BEAT * timeScale,
      duration: Math.max(0.18, n.d * TICK_TO_BEAT * timeScale * durationScale),
      weight,
      technique: tech,
      phrasing: (n.phrasing || (isLong ? 'legato' : 'staccato')) as Phrasing,
      params: {
        attack: isGolden ? profile.leadAttack : profile.leadAttack + 0.004,
        release: isLong ? 2.2 : 0.9,
        drive: profile.leadDrive,
      },
    };
  });

  // Короткий триольный «выстрел» в стиле Alvin Lee в конце квадрата, если аксиома оставила воздух
  const lastEndBeat = out.reduce((m, e) => Math.max(m, e.time + e.duration), 0);
  const isTurnaround = epoch % 4 === 3;
  if (
    isTurnaround &&
    lastEndBeat < 2.9 &&
    calculateMusiNum(epoch, 29, seed, 100) / 100 < profile.turnaroundRunChance
  ) {
    const scale = [0, 3, 5, 6, 7, 10, 12];
    const root = chord.rootNote + 12 + transposition;
    const runStart = 9;
    [0, 1, 2].forEach(step => {
      const deg = scale[Math.min(scale.length - 1, 2 + step * 2)];
      out.push({
        type: 'melody',
        note: wrapMelody(root + deg),
        time: (runStart + step * 0.66) * TICK_TO_BEAT,
        duration: 0.65 * TICK_TO_BEAT,
        weight: clamp(0.8 + step * 0.05, 0.78, 0.92),
        technique: step === 2 ? 'bn' : 'pick',
        phrasing: 'legato',
        params: { attack: profile.leadAttack, release: 0.8, drive: profile.leadDrive },
      });
    });
  }

  return out;
}

/**
 * Короткая пентатоническая фраза, если в такте нет аксиомной мелодии.
 */
export function renderClassicGapFiller(
  epoch: number,
  chord: GhostChord,
  tension: number,
  transposition: number,
  wrapMelody: (n: number) => number,
  profile: ClassicBluesProfile,
  seed: number
): FractalEvent[] {
  const root = chord.rootNote + 12 + transposition;
  const scale = chord.chordType === 'minor' ? [0, 3, 5, 6, 7, 10] : [0, 3, 4, 5, 7, 9, 10];
  const count = profile.shuffleStrength >= 0.85 ? 4 : 3;
  const slotOptions = profile.shuffleStrength >= 0.8
    ? [0, 2, 5, 6, 8, 9]
    : [0, 3, 6, 9];
  const ticks = slotOptions.slice(0, count);

  return ticks.map((t, i) => {
    const degIdx = calculateMusiNum(epoch + t + i * 3, 11, seed, scale.length);
    const isAccent = t === 0 || t === 6;
    return {
      type: 'melody',
      note: wrapMelody(root + scale[degIdx]),
      time: t * TICK_TO_BEAT,
      duration: (isAccent ? 1.8 : 1.1) * TICK_TO_BEAT,
      weight: clamp((isAccent ? 0.86 : 0.72) + tension * 0.08, 0.68, 0.95),
      technique: (isAccent && tension > 0.35 ? 'bn' : 'pick') as Technique,
      dynamics: (isAccent ? 'f' : 'mf') as Dynamics,
      phrasing: 'legato' as Phrasing,
      params: { attack: profile.leadAttack, release: 1.2, drive: profile.leadDrive },
    };
  });
}

/**
 * Ритмичный органно-гитарный ответ аккомпанемента с учётом РЕАЛЬНЫХ нот солиста.
 */
export function renderClassicConversationalComp(
  epoch: number,
  chord: GhostChord,
  tension: number,
  melodyEvents: FractalEvent[],
  transposition: number,
  constrainAccomp: (n: number) => number,
  profile: ClassicBluesProfile,
  seed: number
): FractalEvent[] {
  const root = chord.rootNote + 12 + transposition;
  const isMinor = chord.chordType === 'minor';
  const intervals = isMinor ? [0, 3, 7, 10] : [0, 4, 7, 10];
  const events: FractalEvent[] = [];
  const isSoloistBusy = melodyEvents.length > 3;

  // Проверяем, на каких четвертях уже играет солист, чтобы отвечать в просветах
  const occupiedBeats = new Set(melodyEvents.map(m => Math.round(m.time)));
  const candidateTicks = isSoloistBusy
    ? [2, 5, 8, 11]
    : [0, 5, 6, 11];

  candidateTicks.forEach(t => {
    const beatPos = Math.round(t * TICK_TO_BEAT);
    const crowded = occupiedBeats.has(beatPos) && isSoloistBusy;
    if (crowded && calculateMusiNum(epoch + t, 13, seed, 10) > 4) return;

    const hitIntervals = isSoloistBusy ? [intervals[0], intervals[2]] : [intervals[0], intervals[1], intervals[2]];
    hitIntervals.forEach(iv => {
      events.push({
        type: 'accompaniment',
        note: constrainAccomp(root + iv),
        time: t * TICK_TO_BEAT,
        duration: (t % 3 === 2 ? 0.65 : 1.45) * TICK_TO_BEAT,
        weight: clamp((t % 3 === 2 ? 0.48 : 0.60) + tension * 0.12, 0.42, 0.76),
        technique: 'hit' as Technique,
        dynamics: (t % 3 === 2 ? 'mf' : 'f') as Dynamics,
        phrasing: (t % 3 === 2 ? 'staccato' : 'legato') as Phrasing,
        params: {
          attack: 0.012,
          release: 0.45,
          drive: clamp(profile.leadDrive * 0.65, 0.15, 0.42),
        },
      });
    });
  });

  return events;
}

/**
 * Ответное пиано с учётом реальной мелодии (не пустого массива!).
 */
export function renderClassicPianoAnswer(
  epoch: number,
  chord: GhostChord,
  tension: number,
  melodyEvents: FractalEvent[],
  wrapMelody: (n: number) => number,
  profile: ClassicBluesProfile
): FractalEvent[] {
  const third = chord.chordType === 'minor' ? 3 : 4;
  const root = chord.rootNote + 12;
  const events: FractalEvent[] = [];

  if (melodyEvents.length === 0) {
    // В паузах солиста пианист даёт короткий живой блюзовый комп/проход.
    const compSlots = profile.shuffleStrength >= 0.75 ? [0, 5, 8] : [0, 6];
    const offsets = [third, 7, 10];
    compSlots.forEach((t, i) => {
      events.push({
        type: 'pianoAccompaniment',
        note: wrapMelody(root + offsets[i % offsets.length]),
        time: t * TICK_TO_BEAT,
        duration: (t % 3 === 2 ? 0.55 : 0.95) * TICK_TO_BEAT,
        weight: clamp(0.62 + tension * 0.12, 0.58, 0.78),
        technique: 'hit' as Technique,
        pan: 0.22,
        params: { attack: 0.008, release: 0.55 },
      });
    });
    return events;
  }

  melodyEvents.forEach((m, i) => {
    if (melodyEvents.length > 3 && i % 2 !== 0) return;
    events.push({
      ...m,
      type: 'pianoAccompaniment',
      note: wrapMelody(m.note + third),
      time: m.time,
      duration: clamp(m.duration * 0.9, 0.25, 1.3),
      weight: clamp(0.60 + tension * 0.14, 0.56, 0.80),
      technique: 'hit' as Technique,
      pan: 0.22,
      params: { attack: 0.008, release: 0.6 },
    });
  });

  // Добавочный синкопированный акцент на затакте шаффла для читаемости пианиста
  if (epoch % 2 === 0 || tension > 0.6) {
    events.push({
      type: 'pianoAccompaniment',
      note: wrapMelody(root + 10),
      time: 8 * TICK_TO_BEAT,
      duration: 0.6 * TICK_TO_BEAT,
      weight: clamp(0.58 + tension * 0.12, 0.54, 0.76),
      technique: 'hit' as Technique,
      pan: 0.24,
      params: { attack: 0.008, release: 0.5 },
    });
  }

  return events;
}

/**
 * Слой harmony для белого блюза: чистые электрические аккорды Telecaster
 * (без подмены на акустическую Yamaha и без нарезки через rippleLongNote).
 */
export function renderClassicHarmony(
  currentChord: GhostChord,
  epoch: number,
  tension: number,
  transposition: number,
  constrainAccomp: (n: number) => number,
  profile: ClassicBluesProfile,
  isChordChange: boolean,
  isPhraseStart: boolean,
  isSoloistResting: boolean
): FractalEvent[] {
  const rootMidi = currentChord.rootNote + transposition;
  const normalizedPc = ((rootMidi % 12) + 12) % 12;
  const note = constrainAccomp(rootMidi + 12);
  const chordName = MIDI_NOTE_NAMES_SHARP[normalizedPc] + (currentChord.chordType === 'minor' ? 'm' : '');

  const mainWeight = clamp(
    profile.harmonyBaseWeight + (isChordChange || isPhraseStart ? 0.08 : 0) + tension * 0.08,
    0.48,
    0.78
  );

  const events: FractalEvent[] = [
    {
      type: 'harmony',
      note,
      time: 0,
      duration: 3.4,
      weight: mainWeight,
      technique: 'hit' as Technique,
      chordName,
      pan: 0.28,
      params: { attack: 0.008 },
    },
  ];

  if (profile.harmonyAnswerBars && (isSoloistResting || tension > 0.72) && epoch % 2 === 1) {
    events.push({
      type: 'harmony',
      note,
      time: 2.0,
      duration: 1.6,
      weight: clamp(mainWeight * 0.85, 0.45, 0.66),
      technique: 'hit' as Technique,
      chordName,
      pan: 0.28,
      params: { attack: 0.008 },
    });
  }

  return events;
}

/**
 * 12-тактовая драматургия (0..11):
 * - 0..7  (1–8):  Walking / Shuffle грув и разговорный аккомпанемент
 * - 8..9  (9–10): Пик напряжения — жёсткий унисон баса и аккомпанемента (+ стоп-тайм на 10-м)
 * - 10..11 (11–12): Turnaround — L-грамматика теневого пианиста
 */
export function getBluesBarIn12(epoch: number): number {
  return ((epoch % 12) + 12) % 12;
}

export function isClassicUnisonPeakBar(barIn12: number, tension: number, mood: Mood): boolean {
  if (mood === 'calm') return (barIn12 === 8 || barIn12 === 9) && tension > 0.78;
  return (barIn12 === 8 || barIn12 === 9) && tension >= 0.56;
}

export function isClassicStopTimeBar(barIn12: number, tension: number, mood: Mood): boolean {
  if (mood === 'calm') return false;
  return (barIn12 === 9 && tension >= 0.56) || (barIn12 === 7 && tension > 0.76);
}

/**
 * Принудительный гейт (стоп-тайм) на 4-й доле: обрубает новые события и
 * укорачивает хвосты, чтобы тишина перед следующей 1-й долей реально работала.
 */
export function applyStopTimeGate(events: FractalEvent[], gateBeat: number = 2.85): FractalEvent[] {
  const gated: FractalEvent[] = [];
  for (const e of events) {
    if (e.time >= gateBeat - 0.01) continue;
    const maxDur = Math.max(0.08, gateBeat - e.time);
    const trimmedDur = Math.min(e.duration, maxDur);
    gated.push({
      ...e,
      duration: trimmedDur,
      params: {
        ...e.params,
        release: Math.min(e.params?.release ?? 0.25, 0.08),
        stopTimeGate: gateBeat,
      },
    });
  }
  return gated;
}

/**
 * Жёсткий унисон баса и аккомпанемента на 9–10 тактах квадрата.
 * Аксиома мелодиста НЕ затирается — удваивается только при отсутствии мелодии
 * или на максимальном пике напряжения (tension > 0.82).
 */
export function renderClassicUnisonLock(
  chord: GhostChord,
  barIn12: number,
  tension: number,
  transposition: number,
  mood: Mood,
  constrainBass: (n: number) => number,
  constrainAccomp: (n: number) => number,
  profile: ClassicBluesProfile
): { bass: FractalEvent[]; accomp: FractalEvent[] } {
  const bassRoot = chord.rootNote - 12 + transposition;
  const accompRoot = chord.rootNote + transposition;
  const useTritone = (mood === 'epic' || mood === 'enthusiastic') && tension > 0.78 && barIn12 === 9;
  const hits = useTritone
    ? [
        { t: 0, iv: 0, d: 2.0 },
        { t: 3, iv: 0, d: 1.8 },
        { t: 6, iv: 6, d: 1.6 }, // краткий тритон b5 на кульминации
      ]
    : [
        { t: 0, iv: 0, d: 2.1 },
        { t: 3, iv: 0, d: 1.8 },
        { t: 6, iv: 7, d: 2.0 }, // классическая квинта
      ];

  const bass: FractalEvent[] = hits.map(h => ({
    type: 'bass',
    note: constrainBass(bassRoot + h.iv),
    time: h.t * TICK_TO_BEAT,
    duration: h.d * TICK_TO_BEAT,
    weight: clamp(0.96 + tension * 0.08, 0.94, 1.08),
    technique: 'pick' as Technique,
    dynamics: 'ff' as Dynamics,
    phrasing: 'staccato' as Phrasing,
    params: { attack: 0.005, release: 0.2, drive: clamp(profile.bassDrive + 0.14, 0.3, 0.45), unisonLock: true },
  }));

  const accomp: FractalEvent[] = [];
  hits.forEach(h => {
    const intervals = useTritone && h.iv === 6 ? [0, 6] : [0, 7, 12];
    intervals.forEach(iv => {
      accomp.push({
        type: 'accompaniment',
        note: constrainAccomp(accompRoot + h.iv + iv),
        time: h.t * TICK_TO_BEAT,
        duration: h.d * TICK_TO_BEAT,
        weight: clamp(0.76 + tension * 0.14, 0.72, 0.92),
        technique: 'hit' as Technique,
        dynamics: 'ff' as Dynamics,
        phrasing: 'staccato' as Phrasing,
        params: { attack: 0.006, release: 0.22, drive: clamp(profile.leadDrive + 0.16, 0.38, 0.74), unisonLock: true },
      });
    });
  });

  return { bass, accomp };
}

type LTurnaroundRule = 'CHROM_DOWN' | 'GRACE_BEND' | 'BOOGIE_OCT' | 'V_APPROACH';

/**
 * Компактная детерминированная L-грамматика теневого пианиста (такты 11–12).
 * Расширяет аксиому T -> одно из 4 классических turnaround-правил по сиду и номеру квадрата,
 * учитывая плотность солиста (чтобы не забивать живой гитарный лик).
 */
export function renderLPianistTurnaround(
  epoch: number,
  chord: GhostChord,
  tension: number,
  transposition: number,
  melodyEvents: FractalEvent[],
  wrapMelody: (n: number) => number,
  profile: ClassicBluesProfile,
  seed: number
): FractalEvent[] {
  const barIn12 = getBluesBarIn12(epoch);
  const cycleIdx = Math.floor(epoch / 12);
  const rules: LTurnaroundRule[] = ['CHROM_DOWN', 'GRACE_BEND', 'BOOGIE_OCT', 'V_APPROACH'];
  const ruleIdx = calculateMusiNum(cycleIdx + (barIn12 === 11 ? 3 : 0), 19, seed, rules.length);
  const rule = rules[ruleIdx];
  const root = chord.rootNote + 12 + transposition;

  let pattern: { t: number; iv: number; d: number; w: number }[];
  if (rule === 'CHROM_DOWN') {
    // Классический нисходящий хроматический ход к доминанте/разрешению
    pattern = barIn12 === 10
      ? [
          { t: 0, iv: 10, d: 1.4, w: 0.74 },
          { t: 3, iv: 9, d: 1.4, w: 0.70 },
          { t: 6, iv: 8, d: 1.4, w: 0.72 },
          { t: 9, iv: 7, d: 1.8, w: 0.78 },
        ]
      : [
          { t: 0, iv: 7, d: 1.2, w: 0.76 },
          { t: 2, iv: 6, d: 0.9, w: 0.68 },
          { t: 4, iv: 5, d: 1.0, w: 0.70 },
          { t: 6, iv: 4, d: 1.0, w: 0.72 },
          { t: 8, iv: 3, d: 0.9, w: 0.74 },
          { t: 10, iv: 7, d: 1.5, w: 0.80 },
        ];
  } else if (rule === 'GRACE_BEND') {
    // Блюзовые форшлаги b3->3, b5->5, b7->R
    pattern = [
      { t: 2.4, iv: 3, d: 0.45, w: 0.64 },
      { t: 3.0, iv: 4, d: 1.5, w: 0.76 },
      { t: 5.4, iv: 6, d: 0.45, w: 0.66 },
      { t: 6.0, iv: 7, d: 1.5, w: 0.78 },
      { t: 8.4, iv: 10, d: 0.45, w: 0.68 },
      { t: 9.0, iv: 12, d: 1.8, w: 0.82 },
    ];
  } else if (rule === 'BOOGIE_OCT') {
    // Октавный буги-разгон перед входом нового квадрата
    pattern = [
      { t: 0, iv: 0, d: 1.1, w: 0.72 },
      { t: 2, iv: 12, d: 0.8, w: 0.68 },
      { t: 4, iv: 9, d: 1.0, w: 0.70 },
      { t: 6, iv: 10, d: 1.1, w: 0.76 },
      { t: 8, iv: 12, d: 0.9, w: 0.72 },
      { t: 10, iv: 7, d: 1.4, w: 0.80 },
    ];
  } else {
    // V_APPROACH: восходящий аккорд V7, толкающий обратно в тонику на 1-м такте
    pattern = [
      { t: 3, iv: 7, d: 1.2, w: 0.72 },
      { t: 6, iv: 10, d: 1.2, w: 0.74 },
      { t: 8, iv: 11, d: 0.9, w: 0.76 },
      { t: 9.5, iv: 14, d: 0.9, w: 0.78 },
      { t: 11, iv: 7, d: 1.0, w: 0.82 },
    ];
  }

  // Если гитарист плотно солирует, оставляем только 2–3 острых акцента (форшлаг/разрешение).
  if (melodyEvents.length >= 4) {
    pattern = pattern.slice(-3);
  }

  return pattern.map(step => ({
    type: 'pianoAccompaniment',
    note: wrapMelody(root + step.iv),
    time: step.t * TICK_TO_BEAT,
    duration: clamp(step.d * TICK_TO_BEAT, 0.16, 1.0),
    weight: clamp(step.w * (0.85 + tension * 0.15) * (profile.shuffleStrength >= 0.75 ? 1.0 : 0.9), 0.56, 0.86),
    technique: 'hit' as Technique,
    pan: 0.24,
    params: { attack: 0.006, release: 0.42, turnaroundRule: rule },
  }));
}
