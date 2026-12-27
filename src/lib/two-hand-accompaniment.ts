/**
 * @fileOverview Two-Hand Accompaniment Engine V1.0 (Pilot: Cyber Blues).
 * #ЗАЧЕМ: Добавляет "левую руку" (унисон с басом, неспешные пассажи, арпеджио, ответы),
 *         не изменяя основную партию правой руки из аксиомы и удерживая минимум голосов.
 */

import type { FractalEvent, GhostChord, InstrumentPart } from '@/types/music';

export interface TwoHandContext {
  genre: string;
  mood?: string;
  epoch: number;
  seed: number;
  tension: number;
  chord: GhostChord;
  bassEvents: FractalEvent[];
  rightHandEvents: FractalEvent[];
  isSoloistResting?: boolean;
  melodyNoteCount?: number;
  target?: InstrumentPart;
  maxNotes?: number;
  constrainNote?: (note: number) => number;
}

const LEFT_HAND_MIN_MIDI = 40; // E2 — выше басового гула
const LEFT_HAND_MAX_MIDI = 62; // D4 — ниже основной мелодии

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const pseudoRand = (seed: number, epoch: number, salt: number): number => {
  let x = (Math.imul(seed | 0, 374761393) + Math.imul(epoch | 0, 668265263) + Math.imul(salt | 0, 2147483647)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};

const defaultConstrainLeftHand = (midi: number): number => {
  let n = Math.round(midi);
  while (n < LEFT_HAND_MIN_MIDI) n += 12;
  while (n > LEFT_HAND_MAX_MIDI) n -= 12;
  return n;
};

const eventKey = (time: number, note: number): string =>
  `${Math.round(time * 20)}:${Math.round(note)}`;

const buildOccupiedSet = (events: FractalEvent[]): Set<string> => {
  const occupied = new Set<string>();
  for (const e of events) {
    occupied.add(eventKey(e.time, e.note));
  }
  return occupied;
};

const buildOccupiedTimes = (events: FractalEvent[]): Set<number> => {
  const times = new Set<number>();
  for (const e of events) {
    times.add(Math.round(e.time * 4)); // сетка 1/4 доли
  }
  return times;
};

const isDownbeat = (time: number): boolean => {
  const mod = Math.abs(time - Math.round(time));
  return mod < 0.08;
};

/**
 * Генерирует партию "левой руки" для одного такта.
 * Правая рука (аксиома) остаётся нетронутой.
 */
export function generateLeftHandLayer(ctx: TwoHandContext): FractalEvent[] {
  const g = String(ctx.genre || 'ambient').toLowerCase();
  const target: InstrumentPart = ctx.target ?? 'accompaniment';
  const constrain = ctx.constrainNote ?? defaultConstrainLeftHand;
  const maxNotes = clamp(ctx.maxNotes ?? 4, 1, 6);
  const tension = clamp(ctx.tension ?? 0.5, 0, 1);
  const occupied = buildOccupiedSet(ctx.rightHandEvents);

  // "Дыхание": на совсем низком напряжении и не в паузе солиста иногда пропускаем такт
  if (tension < 0.2 && !ctx.isSoloistResting && ctx.epoch % 4 === 3) {
    return [];
  }

  let candidates: FractalEvent[] = [];

  const isDarkTrance = g === 'trance' && String(ctx.mood || '').toLowerCase() === 'dark';

  if (g === 'cyber_blues' || g === 'blues' || isDarkTrance) {
    candidates = buildBluesLeftHand(ctx, target, constrain, maxNotes, tension);
  } else if (g === 'ambient' || g === 'psybient') {
    candidates = buildAmbientArpLeftHand(ctx, target, constrain, Math.min(maxNotes, 3), tension);
  } else if (g === 'reggae') {
    candidates = buildReggaeBubbleLeftHand(ctx, target, constrain, Math.min(maxNotes, 2), tension);
  } else if (g === 'trance' || g === 'foundry') {
    candidates = buildOstinatoLeftHand(ctx, target, constrain, Math.min(maxNotes, 4), tension);
  }

  // Дедупликация против правой руки + жёсткий лимит нот на такт
  const result: FractalEvent[] = [];
  const selfSeen = new Set<string>();
  for (const ev of candidates.sort((a, b) => a.time - b.time)) {
    const key = eventKey(ev.time, ev.note);
    if (occupied.has(key) || selfSeen.has(key)) continue;
    selfSeen.add(key);
    result.push(ev);
    if (result.length >= maxNotes) break;
  }

  return result;
}

/**
 * Cyber Blues / Blues:
 * - Основной режим: унисон левой руки с басовым риффом на октаву выше (+12), мягче по весу.
 * - Контрастный режим (пауза солиста / разреженный такт): короткий блюзовый проигрыш-ответ.
 */
function buildBluesLeftHand(
  ctx: TwoHandContext,
  target: InstrumentPart,
  constrain: (n: number) => number,
  maxNotes: number,
  tension: number
): FractalEvent[] {
  const { bassEvents, epoch, seed, chord, isSoloistResting, melodyNoteCount = 0 } = ctx;
  const shouldPlayAnswer =
    (isSoloistResting || melodyNoteCount <= 1) &&
    (bassEvents.length === 0 || epoch % 2 === 1);

  // Режим 1: неспешный блюзовый ответ/проигрыш в паузах
  if (shouldPlayAnswer) {
    const scale = chord.chordType === 'minor' ? [0, 3, 5, 6, 7, 10] : [0, 3, 4, 5, 7, 10];
    const baseRoot = chord.rootNote - 12;
    const count = pseudoRand(seed, epoch, 11) > 0.45 ? 3 : 2;
    const ascending = pseudoRand(seed, epoch, 23) >= 0.5;
    const stepTimes = count === 3 ? [1.5, 2.5, 3.25] : [2.0, 3.0];
    const indices = ascending ? [0, 2, 4] : [4, 2, 0];

    return stepTimes.slice(0, count).map((time, i) => ({
      type: target,
      note: defaultConstrainLeftHand(constrain(baseRoot + scale[indices[i % indices.length]])),
      time,
      duration: 0.75,
      weight: clamp(0.38 + tension * 0.14, 0.3, 0.58),
      technique: 'pick',
      dynamics: 'p',
      phrasing: 'legato',
      pan: -0.22,
      params: { attack: 0.03, release: 0.7, drive: 0.35, hand: 'left', handRole: 'answer' }
    }));
  }

  // Режим 2: унисон левой руки с басовой партией на октаву выше
  if (bassEvents.length === 0) return [];

  const uniqueBass: FractalEvent[] = [];
  const seenTimes = new Set<number>();
  const prioritized = [...bassEvents].sort((a, b) => {
    const da = isDownbeat(a.time) ? 0 : 1;
    const db = isDownbeat(b.time) ? 0 : 1;
    if (da !== db) return da - db;
    return (b.weight || 0) - (a.weight || 0);
  });

  for (const b of prioritized) {
    const slot = Math.round(b.time * 8);
    if (seenTimes.has(slot)) continue;
    seenTimes.add(slot);
    uniqueBass.push(b);
    if (uniqueBass.length >= maxNotes) break;
  }

  const isCyberBlues = String(ctx.genre || '').toLowerCase() === 'cyber_blues';
  const unisonDrive = isCyberBlues
    ? clamp(0.55 + tension * 0.17, 0.5, 0.74)
    : clamp(0.38 + tension * 0.18, 0.3, 0.6);
  const weightScale = isCyberBlues ? 0.72 : 0.58;
  const weightCap = isCyberBlues ? 0.76 : 0.62;
  const unisonAttack = isCyberBlues ? 0.008 : 0.015;

  return uniqueBass
    .sort((a, b) => a.time - b.time)
    .map(b => ({
      type: target,
      note: defaultConstrainLeftHand(b.note + 12),
      time: b.time,
      duration: clamp((b.duration || 0.4) * 0.85, 0.2, 1.4),
      weight: clamp((b.weight || 0.8) * weightScale, 0.28, weightCap),
      technique: 'pick',
      dynamics: 'mf',
      phrasing: 'staccato',
      pan: -0.25,
      params: { attack: unisonAttack, release: 0.35, drive: unisonDrive, hand: 'left', handRole: 'unison' }
    }));
}

/**
 * Ambient / Psybient: редкие неспешные арпеджио на свободных долях (готово к подключению).
 */
function buildAmbientArpLeftHand(
  ctx: TwoHandContext,
  target: InstrumentPart,
  constrain: (n: number) => number,
  maxNotes: number,
  tension: number
): FractalEvent[] {
  const occupiedTimes = buildOccupiedTimes(ctx.rightHandEvents);
  const intervals = ctx.chord.chordType === 'minor' ? [0, 3, 7, 10] : [0, 4, 7, 11];
  const candidateTimes = [0.5, 1.5, 2.5, 3.25].filter(t => !occupiedTimes.has(Math.round(t * 4)));
  const count = Math.min(maxNotes, candidateTimes.length, tension > 0.5 ? 3 : 2);
  const baseRoot = ctx.chord.rootNote - 12;

  return candidateTimes.slice(0, count).map((time, i) => ({
    type: target,
    note: defaultConstrainLeftHand(constrain(baseRoot + intervals[(i + ctx.epoch) % intervals.length])),
    time,
    duration: 1.4,
    weight: clamp(0.3 + tension * 0.14, 0.25, 0.5),
    technique: 'swell',
    dynamics: 'p',
    phrasing: 'legato',
    pan: -0.25,
    params: { attack: 0.18, release: 1.4, hand: 'left', handRole: 'arp' }
  }));
}

/**
 * Reggae: скупая ответная поддержка на слабых долях (готово к подключению).
 */
function buildReggaeBubbleLeftHand(
  ctx: TwoHandContext,
  target: InstrumentPart,
  constrain: (n: number) => number,
  maxNotes: number,
  tension: number
): FractalEvent[] {
  const third = ctx.chord.chordType === 'minor' ? 3 : 4;
  const slots = [
    { time: 1.5, offset: third },
    { time: 3.5, offset: 7 }
  ];
  const baseRoot = ctx.chord.rootNote - 12;

  return slots.slice(0, maxNotes).map(s => ({
    type: target,
    note: defaultConstrainLeftHand(constrain(baseRoot + s.offset)),
    time: s.time,
    duration: 0.3,
    weight: clamp(0.36 + tension * 0.12, 0.28, 0.52),
    technique: 'hit',
    dynamics: 'mf',
    phrasing: 'staccato',
    pan: -0.22,
    params: { attack: 0.01, release: 0.22, hand: 'left', handRole: 'bubble' }
  }));
}

/**
 * Trance / Foundry: октавно-квинтовая остинато-подложка от баса (готово к подключению).
 */
function buildOstinatoLeftHand(
  ctx: TwoHandContext,
  target: InstrumentPart,
  constrain: (n: number) => number,
  maxNotes: number,
  tension: number
): FractalEvent[] {
  const baseRoot = ctx.bassEvents[0] ? ctx.bassEvents[0].note + 12 : ctx.chord.rootNote - 12;
  const slots = [0, 1, 2, 3];
  const offsets = [0, 7, 12, 7];

  return slots.slice(0, maxNotes).map((time, i) => ({
    type: target,
    note: defaultConstrainLeftHand(constrain(baseRoot + offsets[i % offsets.length])),
    time,
    duration: 0.45,
    weight: clamp(0.38 + tension * 0.18, 0.3, 0.6),
    technique: 'pulse',
    dynamics: 'mf',
    phrasing: 'staccato',
    pan: -0.2,
    params: { attack: 0.01, release: 0.3, hand: 'left', handRole: 'ostinato' }
  }));
}
