/**
 * @fileOverview Variable Tension Archetypes V1.0
 * #ЗАЧЕМ: Убирает фиксированную прямую 0.45 в generateTensionMap и придаёт
 *         каждому треку живую, непредсказуемую, но жанрово верную форму напряжения.
 * #ЧТО: 6 нормализованных архетипов + деформация по числовому сиду (сдвиг пика,
 *       коридор [T_min..T_max], плавный шум 16–32 такта, сглаживание по 4-тактам)
 *       + жанровые веса и память анти-повтора между треками сессии.
 */

import type { Genre, Mood } from '@/types/music';

export type TensionArchetypeId =
  | 'bell'
  | 'double_peak'
  | 'plateau'
  | 'slow_burn'
  | 'damped_sine'
  | 'valley';

interface ArchetypeCorridor {
  min: number;
  max: number;
}

const ARCHETYPE_IDS: readonly TensionArchetypeId[] = [
  'bell',
  'double_peak',
  'plateau',
  'slow_burn',
  'damped_sine',
  'valley',
];

const GENRE_ARCHETYPE_WEIGHTS: Record<string, Record<TensionArchetypeId, number>> = {
  cyber_blues: { bell: 0.30, double_peak: 0.16, plateau: 0.10, slow_burn: 0.08, damped_sine: 0.20, valley: 0.16 },
  blues:       { bell: 0.28, double_peak: 0.22, plateau: 0.12, slow_burn: 0.08, damped_sine: 0.22, valley: 0.08 },
  trance:      { bell: 0.22, double_peak: 0.24, plateau: 0.22, slow_burn: 0.10, damped_sine: 0.08, valley: 0.14 },
  psybient:    { bell: 0.14, double_peak: 0.22, plateau: 0.14, slow_burn: 0.26, damped_sine: 0.18, valley: 0.06 },
  ambient:     { bell: 0.16, double_peak: 0.14, plateau: 0.18, slow_burn: 0.30, damped_sine: 0.18, valley: 0.04 },
  foundry:     { bell: 0.22, double_peak: 0.18, plateau: 0.26, slow_burn: 0.08, damped_sine: 0.08, valley: 0.18 },
  reggae:      { bell: 0.20, double_peak: 0.18, plateau: 0.28, slow_burn: 0.10, damped_sine: 0.20, valley: 0.04 },
  default:     { bell: 0.25, double_peak: 0.20, plateau: 0.15, slow_burn: 0.15, damped_sine: 0.15, valley: 0.10 },
};

const lastArchetypeByGenre = new Map<string, TensionArchetypeId>();

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Детерминированный хеш [0..1) из числового seed и соли */
function seededUnit(seed: number, salt: number): number {
  let x = (Math.imul((seed | 0) ^ 0x9e3779b9, 2654435761) + Math.imul(salt | 0, 1597334677)) | 0;
  x = Math.imul(x ^ (x >>> 15), 2246822519);
  x = Math.imul(x ^ (x >>> 13), 3266489917);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/** Плавный 1D-шум (косинусная интерполяция между узлами) */
function smoothNoise1D(bar: number, period: number, seed: number, salt: number): number {
  const safePeriod = Math.max(8, period);
  const pos = bar / safePeriod;
  const i0 = Math.floor(pos);
  const frac = pos - i0;
  const u = (1 - Math.cos(frac * Math.PI)) * 0.5;
  const v0 = seededUnit(seed, i0 * 31 + salt) * 2 - 1;
  const v1 = seededUnit(seed, (i0 + 1) * 31 + salt) * 2 - 1;
  return v0 * (1 - u) + v1 * u;
}

/**
 * Сдвиг центра тяжести (time warping) в диапазоне ±12% длины трека.
 * Возвращает warped phase w ∈ [0..1], сохраняя концы 0 и 1.
 */
function warpPhase(t: number, shift: number): number {
  const x = clamp(t, 0, 1);
  // Степенное преобразование: мягко сдвигает пик влево/вправо без изломов.
  const gamma = Math.pow(2, -shift * 2.2);
  return Math.pow(x, gamma);
}

/** 6 базовых архетипов кривой tension, нормализованных на [0..1] */
export function evaluateArchetype(id: TensionArchetypeId, w: number): number {
  const t = clamp(w, 0, 1);
  switch (id) {
    case 'bell': {
      // Классический «Горб»
      return Math.pow(Math.sin(t * Math.PI), 0.9);
    }
    case 'double_peak': {
      // Два пика с дышащим провалом в середине
      const wave = 0.5 - 0.5 * Math.cos(t * Math.PI * 4);
      const env = Math.sin(t * Math.PI);
      return clamp(0.28 * env + 0.72 * wave * (0.55 + 0.45 * env), 0, 1);
    }
    case 'plateau': {
      // Быстрый выход на рабочий уровень с плавным спадом в конце
      if (t < 0.12) return t / 0.12;
      if (t > 0.88) return Math.max(0.15, (1 - t) / 0.12);
      return 0.78 + 0.08 * Math.sin((t - 0.12) * Math.PI * 6);
    }
    case 'slow_burn': {
      // Поздний рассвет: долгое нарастание, пик к последней трети
      if (t < 0.82) return Math.pow(t / 0.82, 1.65);
      return 1 - ((t - 0.82) / 0.18) * 0.55;
    }
    case 'damped_sine': {
      // 3–4 плавных цикла с мягким затуханием к финалу
      const osc = 0.5 + 0.5 * Math.sin(t * Math.PI * 6 - Math.PI * 0.35);
      const damp = 1 - t * 0.25;
      return clamp(osc * damp, 0, 1);
    }
    case 'valley': {
      // Высокий старт, разрежение в середине, мощный возврат
      const dip = Math.sin(t * Math.PI);
      return clamp(0.92 - 0.68 * Math.pow(dip, 1.2), 0, 1);
    }
  }
}

function resolveCorridor(genre: string, mood: Mood, seed: number): ArchetypeCorridor {
  const g = String(genre || 'default').toLowerCase();
  const jitterMin = (seededUnit(seed, 101) - 0.5) * 0.08;
  const jitterMax = (seededUnit(seed, 202) - 0.5) * 0.08;

  let baseMin = 0.28;
  let baseMax = 0.82;

  if (g === 'cyber_blues') {
    baseMin = 0.38; baseMax = 0.92;
  } else if (g === 'blues') {
    if (mood === 'calm' || mood === 'melancholic' || mood === 'dreamy' || mood === 'contemplative') {
      baseMin = 0.26; baseMax = 0.68;
    } else {
      baseMin = 0.34; baseMax = 0.88;
    }
  } else if (g === 'trance' || g === 'foundry') {
    baseMin = 0.35; baseMax = 0.88;
  } else if (g === 'psybient' || g === 'ambient') {
    baseMin = 0.20; baseMax = 0.76;
  } else if (g === 'reggae') {
    baseMin = 0.30; baseMax = 0.74;
  }

  const min = clamp(baseMin + jitterMin, 0.14, 0.55);
  const max = clamp(baseMax + jitterMax, Math.max(min + 0.22, 0.55), 0.96);
  return { min, max };
}

/**
 * Выбор архетипа с жанровыми весами и анти-повтором двух треков подряд.
 */
export function selectTensionArchetype(
  seed: number,
  genre: string = 'default',
  avoidPrevious: boolean = true
): TensionArchetypeId {
  const g = String(genre || 'default').toLowerCase();
  const weights = GENRE_ARCHETYPE_WEIGHTS[g] || GENRE_ARCHETYPE_WEIGHTS.default;
  const prev = avoidPrevious ? lastArchetypeByGenre.get(g) : undefined;

  const pool = ARCHETYPE_IDS
    .filter(id => id !== prev)
    .map(id => ({ id, weight: weights[id] ?? 0.1 }));

  const total = pool.reduce((sum, item) => sum + item.weight, 0);
  const target = seededUnit(seed, 7331) * total;

  let acc = 0;
  let chosen: TensionArchetypeId = pool[0]?.id || 'bell';
  for (const item of pool) {
    acc += item.weight;
    if (target <= acc) {
      chosen = item.id;
      break;
    }
  }

  if (avoidPrevious) {
    lastArchetypeByGenre.set(g, chosen);
  }
  return chosen;
}

export function getLastTensionArchetype(genre: string): TensionArchetypeId | undefined {
  return lastArchetypeByGenre.get(String(genre || 'default').toLowerCase());
}

/**
 * Генерирует полную кривую tension по тактам с учётом архетипа,
 * сдвига пика, жанрового коридора, плавного 16–32 тактового шума и
 * выравнивания по границам 4-тактовых фраз.
 */
export function buildArchetypeTensionMap(
  seed: number,
  totalBars: number,
  mood: Mood,
  genre: Genre | string = 'default',
  parts?: any[],
  forcedArchetype?: TensionArchetypeId
): { map: number[]; archetype: TensionArchetypeId; corridor: ArchetypeCorridor } {
  const safeTotal = Math.max(4, totalBars | 0);
  const archetype = forcedArchetype || selectTensionArchetype(seed, String(genre), true);
  const corridor = resolveCorridor(String(genre), mood, seed);

  // Сдвиг центра тяжести ±12% от длины трека
  const peakShift = (seededUnit(seed, 303) * 2 - 1) * 0.12;
  // Период плавной волны 16–32 такта и амплитуда ±0.08..0.12
  const noisePeriod = 16 + Math.floor(seededUnit(seed, 404) * 17);
  const noiseAmp = 0.08 + seededUnit(seed, 505) * 0.04;

  // Проверяем, есть ли явный PROLOGUE / INTRO / OUTRO для деликатного входа/выхода
  const raw: number[] = new Array(safeTotal);
  const partMask: string[] = new Array(safeTotal).fill('BODY');
  if (Array.isArray(parts) && parts.length > 0) {
    let cursor = 0;
    for (const part of parts) {
      const dur = Math.max(1, Math.round(((part?.duration?.percent ?? 0) / 100) * safeTotal));
      const pid = String(part?.id || '').toUpperCase();
      for (let i = 0; i < dur && cursor + i < safeTotal; i++) {
        partMask[cursor + i] = pid;
      }
      cursor += dur;
    }
  }

  for (let bar = 0; bar < safeTotal; bar++) {
    const t = safeTotal > 1 ? bar / (safeTotal - 1) : 0;
    const w = warpPhase(t, peakShift);
    const shape = evaluateArchetype(archetype, w);
    const wave = smoothNoise1D(bar, noisePeriod, seed, 91) * noiseAmp;
    let val = corridor.min + shape * (corridor.max - corridor.min) + wave;

    // Для valley оставляем высокий старт даже в INTRO; для остальных чуть смягчаем самый вход/выход.
    const pid = partMask[bar];
    if (archetype !== 'valley' && (pid === 'PROLOGUE' || (pid === 'INTRO' && t < 0.08))) {
      val *= 0.82;
    } else if (pid === 'OUTRO') {
      const outroFade = clamp((1 - t) / 0.14, 0.42, 1.0);
      val = Math.min(val, corridor.min + (corridor.max - corridor.min) * outroFade);
    }

    raw[bar] = clamp(val, 0.12, 0.96);
  }

  // Лёгкое выравнивание по 4-тактовым фразам, чтобы tension не прыгал посреди квадрата.
  const map: number[] = new Array(safeTotal);
  const phraseLen = 4;
  for (let start = 0; start < safeTotal; start += phraseLen) {
    const end = Math.min(safeTotal, start + phraseLen);
    let sum = 0;
    for (let i = start; i < end; i++) sum += raw[i];
    const avg = sum / (end - start);
    for (let i = start; i < end; i++) {
      // 65% среднее по квадрату + 35% живой контур (без ступенек)
      map[i] = clamp(Number((avg * 0.65 + raw[i] * 0.35).toFixed(4)), 0.12, 0.96);
    }
  }

  return { map, archetype, corridor };
}
