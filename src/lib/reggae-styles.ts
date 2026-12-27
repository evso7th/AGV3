/**
 * @fileOverview Reggae & Dub Style Profiles V1.0
 * #ЗАЧЕМ: Превращает Reggae из однообразного однонотного skank-лупа в живой,
 *         качающий roots / dub / rockers / steppers, где каждое настроение звучит
 *         по-своему, с настоящими аккордами skank, органным bubble и гармонией.
 *
 * Расклад по 5 активным настроениям:
 * - calm        -> Roots One-Drop (Bob Marley / Dennis Brown) — тёплый One-Drop, чистый skank + organ bubble
 * - dreamy      -> Space Dub (King Tubby / Scientist) — широкие паузы, дабовое эхо, тёплые пэды/гитара
 * - joyful      -> Rockers / Rocksteady (Sly & Robbie / Jimmy Cliff) — настоящий мажор, двойной chop, яркие хэты
 * - melancholic -> Midnight Roots (Augustus Pablo / Black Uhuru) — глубокий минор, мелодика с вибрато, скрипка/пэд
 * - dark        -> Heavy Steppers (Aba Shanti-I / Alpha & Omega) — плотный 4x4, snare_off, dub dropout стоп-тайм
 */

import type { FractalEvent, GhostChord, Mood } from '@/types/music';
import type { Dynamics, Phrasing, Technique } from '@/types/fractal';
import { calculateMusiNum, TICK_TO_BEAT, TICKS_PER_BAR } from './music-theory';

export type ReggaeStyleId =
  | 'roots_onedrop'
  | 'space_dub'
  | 'rockers_major'
  | 'midnight_roots'
  | 'heavy_steppers';

export interface ReggaeStyleProfile {
  id: ReggaeStyleId;
  label: string;
  melodyCeiling: number;
  melodyFloor: number;
  accompKeepProb: number;
  accompBarChance: number;
  /** Шанс чистого аккордового skank и органного bubble. */
  skankChance: number;
  doubleSkank: boolean;
  dubEchoSkank: boolean;
  bubbleChance: number;
  harmonyChance: number;
  harmonyWeight: number;
  harmonyTimbres: string[];
  melodyDefaultTimbre: string;
  accompTimbre: string;
  pianoTimbre: string;
  drumStyle: 'onedrop' | 'space_dub' | 'rockers' | 'rubadub' | 'steppers';
  bassStyle: 'roots_warm' | 'dub_sub' | 'rockers_bounce' | 'midnight_minor' | 'steppers_heavy';
  kickSample: string;
  altKickSample: string;
  snareSample: string;
  hatClosedSample: string;
  hatOpenSample: string;
  allowStopTime: boolean;
  stopTimeThreshold: number;
  swingTicks: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const REGGAE_PROFILES: Record<ReggaeStyleId, ReggaeStyleProfile> = {
  roots_onedrop: {
    id: 'roots_onedrop',
    label: 'Roots One-Drop',
    melodyCeiling: 76,
    melodyFloor: 50,
    accompKeepProb: 0.80,
    accompBarChance: 0.92,
    skankChance: 0.96,
    doubleSkank: false,
    dubEchoSkank: false,
    bubbleChance: 0.88,
    harmonyChance: 0.55,
    harmonyWeight: 0.46,
    harmonyTimbres: ['organ_soft_jazz', 'ep_rhodes', 'guitarChords'],
    melodyDefaultTimbre: 'guitar_clean',
    accompTimbre: 'guitar_clean',
    pianoTimbre: 'organ_soft_jazz',
    drumStyle: 'onedrop',
    bassStyle: 'roots_warm',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_soft',
    snareSample: 'drum_snare',
    hatClosedSample: 'drum_25693__walter_odington__hackney-hat-1',
    hatOpenSample: 'drum_open_hh_top2',
    allowStopTime: false,
    stopTimeThreshold: 0.95,
    swingTicks: 0.14,
  },
  space_dub: {
    id: 'space_dub',
    label: 'Space Dub',
    melodyCeiling: 79,
    melodyFloor: 52,
    accompKeepProb: 0.74,
    accompBarChance: 0.86,
    skankChance: 0.88,
    doubleSkank: false,
    dubEchoSkank: true,
    bubbleChance: 0.72,
    harmonyChance: 0.76,
    harmonyWeight: 0.54,
    harmonyTimbres: ['synth_ambient_pad_lush', 'ep_rhodes', 'guitarChords'],
    melodyDefaultTimbre: 'synth',
    accompTimbre: 'guitar_shineOn',
    pianoTimbre: 'ep_rhodes',
    drumStyle: 'space_dub',
    bassStyle: 'dub_sub',
    kickSample: 'drum_kick_soft',
    altKickSample: 'drum_kick_reverb',
    snareSample: 'drum_snare_off',
    hatClosedSample: 'drum_25688__walter_odington__brushed-bell-hat',
    hatOpenSample: 'drum_open_hh_top2',
    allowStopTime: true,
    stopTimeThreshold: 0.72,
    swingTicks: 0.12,
  },
  rockers_major: {
    id: 'rockers_major',
    label: 'Rockers / Rocksteady',
    melodyCeiling: 81,
    melodyFloor: 55,
    accompKeepProb: 0.86,
    accompBarChance: 0.96,
    skankChance: 0.98,
    doubleSkank: true,
    dubEchoSkank: false,
    bubbleChance: 0.92,
    harmonyChance: 0.62,
    harmonyWeight: 0.50,
    harmonyTimbres: ['guitarChords', 'organ_soft_jazz', 'ep_rhodes'],
    melodyDefaultTimbre: 'guitar_clean',
    accompTimbre: 'guitar_clean',
    pianoTimbre: 'organ',
    drumStyle: 'rockers',
    bassStyle: 'rockers_bounce',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_pd20',
    snareSample: 'drum_snare',
    hatClosedSample: 'drum_25693__walter_odington__hackney-hat-1',
    hatOpenSample: 'drum_open_hh_top2',
    allowStopTime: false,
    stopTimeThreshold: 0.95,
    swingTicks: 0.16,
  },
  midnight_roots: {
    id: 'midnight_roots',
    label: 'Midnight Roots Dub',
    melodyCeiling: 77,
    melodyFloor: 50,
    accompKeepProb: 0.78,
    accompBarChance: 0.90,
    skankChance: 0.92,
    doubleSkank: false,
    dubEchoSkank: true,
    bubbleChance: 0.80,
    harmonyChance: 0.72,
    harmonyWeight: 0.56,
    harmonyTimbres: ['violin', 'synth_ambient_pad_lush', 'ep_rhodes'],
    melodyDefaultTimbre: 'guitar_shineOn',
    accompTimbre: 'guitar_clean',
    pianoTimbre: 'organ_soft_jazz',
    drumStyle: 'rubadub',
    bassStyle: 'midnight_minor',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_pd23',
    snareSample: 'drum_snare_off',
    hatClosedSample: 'drum_closed_hi_hat_ghost',
    hatOpenSample: 'drum_open_hh_top2',
    allowStopTime: true,
    stopTimeThreshold: 0.74,
    swingTicks: 0.12,
  },
  heavy_steppers: {
    id: 'heavy_steppers',
    label: 'Heavy Steppers',
    melodyCeiling: 75,
    melodyFloor: 48,
    accompKeepProb: 0.76,
    accompBarChance: 0.92,
    skankChance: 0.94,
    doubleSkank: true,
    dubEchoSkank: true,
    bubbleChance: 0.84,
    harmonyChance: 0.66,
    harmonyWeight: 0.56,
    harmonyTimbres: ['synth_ambient_pad_lush', 'violin', 'synth'],
    melodyDefaultTimbre: 'synth',
    accompTimbre: 'organ',
    pianoTimbre: 'organ_soft_jazz',
    drumStyle: 'steppers',
    bassStyle: 'steppers_heavy',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_foundry_quality',
    snareSample: 'drum_snare_off',
    hatClosedSample: 'drum_25687__walter_odington__blip-hat',
    hatOpenSample: 'drum_open_hh_top2',
    allowStopTime: true,
    stopTimeThreshold: 0.62,
    swingTicks: 0.08,
  },
};

const MIDI_NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function getReggaeStyleProfile(mood: Mood | string): ReggaeStyleProfile {
  const m = String(mood || 'calm').toLowerCase();
  switch (m) {
    case 'calm':
    case 'contemplative':
      return REGGAE_PROFILES.roots_onedrop;
    case 'dreamy':
      return REGGAE_PROFILES.space_dub;
    case 'joyful':
    case 'enthusiastic':
    case 'epic':
      return REGGAE_PROFILES.rockers_major;
    case 'melancholic':
    case 'gloomy':
      return REGGAE_PROFILES.midnight_roots;
    case 'dark':
    case 'anxious':
      return REGGAE_PROFILES.heavy_steppers;
    default:
      return REGGAE_PROFILES.roots_onedrop;
  }
}

export function wrapReggaeNote(midi: number, profile: ReggaeStyleProfile): number {
  let v = midi;
  if (!isFinite(v) || isNaN(v)) return 60;
  while (v > profile.melodyCeiling) v -= 12;
  while (v < profile.melodyFloor) v += 12;
  return v;
}

function seededRand(seed: number, salt: number): number {
  return calculateMusiNum(seed, 41, salt, 1000) / 1000;
}

export function isReggaeStopTimeBar(epoch: number, tension: number, profile: ReggaeStyleProfile): boolean {
  if (!profile.allowStopTime) return false;
  const barIn8 = ((epoch % 8) + 8) % 8;
  // Dub dropout: тишина на 4-й доле перед входом следующего квадрата
  return barIn8 === 7 && tension >= profile.stopTimeThreshold;
}

/**
 * Аутентичные ударные регги:
 * - onedrop   (calm): бочка + малый на 3-й доле (tick 6), расслабленный свинговый хэт
 * - space_dub (dreamy): разреженный One-Drop + мягкие щёточные off-beat хэты + редкий эхо-рим
 * - rockers   (joyful): бодрый 4x4/синкопа с открытым хэтом и живым бэкбитом
 * - rubadub   (melancholic): качающий 1 & 3 + сухой rim/snare_off на 3-й доле
 * - steppers  (dark): тяжёлый 4x4 саундсистемный кик + хрустящий snare_off + острые хэты
 */
export function renderReggaeDrums(
  epoch: number,
  tension: number,
  profile: ReggaeStyleProfile,
  seed: number
): FractalEvent[] {
  const events: FractalEvent[] = [];
  const barIn4 = ((epoch % 4) + 4) % 4;
  const swingBeat = profile.swingTicks * TICK_TO_BEAT;

  const pushKick = (tick: number, weight: number, alt: boolean = false) => {
    events.push({
      type: (alt ? profile.altKickSample : profile.kickSample) as any,
      note: 36,
      time: tick * TICK_TO_BEAT,
      duration: 0.16,
      weight: clamp(weight, 0.72, 1.25),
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
      weight: clamp(weight, 0.35, 1.12),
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
      duration: open ? 0.28 : 0.08,
      weight: clamp(weight, 0.22, 0.85),
      technique: 'hit' as Technique,
      dynamics: open ? 'mf' : 'mp',
      phrasing: 'staccato' as Phrasing,
      pan,
    });
  };

  if (profile.drumStyle === 'onedrop') {
    pushKick(6, 1.12);
    if (tension > 0.62 && barIn4 === 3) pushKick(0, 0.86, true);
    pushSnare(6, 0.92);
    if (tension > 0.55) pushSnare(3, 0.38, 'drum_snare_ghost_note');
    [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].forEach((t, i) => {
      const isOff = i % 2 === 1;
      pushHat(t + (isOff ? swingBeat : 0), isOff ? 0.50 : 0.30, isOff && i === 7 && tension > 0.45, isOff ? 0.22 : -0.22);
    });
  } else if (profile.drumStyle === 'space_dub') {
    pushKick(6, 1.06, barIn4 % 2 === 1);
    pushSnare(6, 0.84);
    // Дуб-эхо от малого (тише на +1.5 / +3 тика)
    if (barIn4 % 2 === 1) {
      pushSnare(7.5, 0.48, 'drum_snare_ghost_note');
      pushSnare(9, 0.30, 'drum_snare_ghost_note');
    }
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => {
      pushHat(t + swingBeat, 0.44, i === 3 && tension > 0.48, i % 2 ? 0.30 : -0.30);
    });
  } else if (profile.drumStyle === 'rockers') {
    [0, 6].forEach(t => pushKick(t, 1.14));
    if (tension > 0.48) pushKick(3, 0.86, true);
    if (barIn4 === 3) pushKick(9, 0.92, true);
    [3, 9].forEach(t => pushSnare(t, 0.88));
    if (tension > 0.65) pushSnare(6, 0.54, 'drum_snare_ghost_note');
    [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].forEach((t, i) => {
      const isOff = i % 2 === 1;
      pushHat(t + (isOff ? swingBeat : 0), isOff ? 0.58 : 0.32, isOff && (i === 3 || i === 7), isOff ? 0.24 : -0.24);
    });
  } else if (profile.drumStyle === 'rubadub') {
    [0, 6].forEach(t => pushKick(t, 1.12));
    pushSnare(6, 0.94);
    if (barIn4 === 3) pushSnare(10.5, 0.50, 'drum_snare_ghost_note');
    [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].forEach((t, i) => {
      const isOff = i % 2 === 1;
      pushHat(t + (isOff ? swingBeat : 0), isOff ? 0.52 : 0.28, isOff && tension > 0.52 && i === 5, isOff ? 0.26 : -0.26);
    });
  } else {
    // Heavy Steppers (dark): железная 4x4 саундсистемная бочка + сухой snare_off
    [0, 3, 6, 9].forEach(t => pushKick(t, t === 0 || t === 6 ? 1.24 : 1.10, t === 9 && barIn4 === 3));
    pushSnare(6, 1.02);
    if (tension > 0.58) pushSnare(9, 0.64, 'drum_snare_ghost_note');
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => pushHat(t + swingBeat, 0.60 + tension * 0.12, true, i % 2 ? 0.28 : -0.28));
    [0, 3, 6, 9].forEach((t, i) => pushHat(t, 0.30, false, i % 2 ? -0.22 : 0.22));
  }

  // Живая ямайская/дабовая перкуссия: перки, тьюбы, коубелл и колокольчики (все из BLUES_KIT_CORE)
  const loadedPerc = ['drum_perc-001', 'drum_perc-002', 'drum_perc-005', 'drum_perc-006', 'drum_perc-009', 'drum_perc-012'];
  const loadedTubes = ['drum_tube-001', 'drum_tube-003', 'drum_tube-004', 'drum_tube-009', 'drum_tube-011', 'drum_tube-014', 'drum_tube-015', 'drum_tube-016', 'drum_tube-019', 'drum_tube-020'];
  const loadedBells = ['drum_cymbal_bell1', 'drum_cymbal_bell2', 'drum_cowbell'];

  const pushPerc = (sample: string, tick: number, weight: number, pan: number) => {
    events.push({
      type: sample as any,
      note: 60,
      time: tick * TICK_TO_BEAT,
      duration: 0.14,
      weight: clamp(weight, 0.28, 0.82),
      technique: 'hit' as Technique,
      dynamics: weight > 0.55 ? 'mf' : 'mp',
      phrasing: 'staccato' as Phrasing,
      pan,
    });
  };

  if (profile.drumStyle === 'onedrop') {
    // Roots One-Drop: тёплая перекличка perc + tube на слабых долях + мягкий cowbell раз в 2 такта
    const p1 = loadedPerc[calculateMusiNum(epoch, 19, seed, loadedPerc.length)];
    const t1 = loadedTubes[calculateMusiNum(epoch + 1, 23, seed, loadedTubes.length)];
    pushPerc(p1, 4.5 + swingBeat * 0.5, 0.54 + tension * 0.12, -0.38);
    if (seededRand(seed + epoch, 61) < 0.72) {
      pushPerc(t1, 10.5 + swingBeat * 0.5, 0.48 + tension * 0.14, 0.42);
    }
    if (barIn4 % 2 === 1 && seededRand(seed + epoch, 67) < 0.65) {
      pushPerc('drum_cowbell', barIn4 === 3 ? 7.5 : 1.5, 0.46 + tension * 0.10, 0.28);
    }
  } else if (profile.drumStyle === 'space_dub') {
    // Space Dub: эхо-тьюбы и стеклянные колокольчики в просторном хвосте
    const t1 = loadedTubes[calculateMusiNum(epoch, 17, seed, loadedTubes.length)];
    const t2 = loadedTubes[calculateMusiNum(epoch + 3, 29, seed, loadedTubes.length)];
    pushPerc(t1, 1.5, 0.56, -0.46);
    pushPerc(t2, 3.75, 0.36, 0.46); // даб-эхо
    if (barIn4 % 2 === 1) {
      pushPerc(loadedBells[calculateMusiNum(epoch, 31, seed, 2)], 9.75, 0.44 + tension * 0.12, 0.35);
    }
    if (seededRand(seed + epoch, 71) < 0.6) {
      pushPerc(loadedPerc[calculateMusiNum(epoch + 2, 13, seed, loadedPerc.length)], 10.5, 0.44, -0.32);
    }
  } else if (profile.drumStyle === 'rockers') {
    // Rockers: заводной cowbell + бодрая перекличка perc и тьюбов
    const p1 = loadedPerc[calculateMusiNum(epoch, 19, seed, loadedPerc.length)];
    const p2 = loadedPerc[calculateMusiNum(epoch + 1, 29, seed, loadedPerc.length)];
    [1.5, 7.5].forEach((tick, i) => pushPerc(i === 0 ? p1 : p2, tick + swingBeat * 0.5, 0.56 + tension * 0.12, i === 0 ? -0.35 : 0.35));
    [4.5, 10.5].forEach((tick, i) => {
      if (seededRand(seed + epoch, 83 + i) < 0.72) {
        pushPerc(i === 1 && barIn4 === 3 ? 'drum_cowbell' : loadedTubes[calculateMusiNum(epoch + i, 37, seed, loadedTubes.length)], tick, 0.52 + tension * 0.14, i === 0 ? 0.30 : -0.30);
      }
    });
  } else if (profile.drumStyle === 'rubadub') {
    // Midnight Roots: глубокие тьюбы + деликатный cymbal_bell
    const t1 = loadedTubes[calculateMusiNum(epoch, 23, seed, loadedTubes.length)];
    pushPerc(t1, 4.5, 0.54 + tension * 0.12, -0.42);
    if (seededRand(seed + epoch, 89) < 0.72) {
      pushPerc(loadedPerc[calculateMusiNum(epoch, 17, seed, loadedPerc.length)], 10.5, 0.50, 0.40);
    }
    if (barIn4 === 2 || barIn4 === 3) {
      pushPerc(barIn4 === 3 ? 'drum_cymbal_bell2' : 'drum_cymbal_bell1', 1.5, 0.42 + tension * 0.12, 0.32);
    }
  } else {
    // Heavy Steppers: жёсткий саундсистемный cowbell/bell + пробивной tube на off-beat
    const bell = barIn4 % 2 === 0 ? 'drum_cowbell' : loadedBells[calculateMusiNum(epoch, 17, seed, 2)];
    [1.5, 7.5].forEach((tick, i) => pushPerc(i === 0 ? bell : loadedTubes[calculateMusiNum(epoch, 29, seed, loadedTubes.length)], tick, 0.60 + tension * 0.14, i === 0 ? -0.36 : 0.36));
    if (seededRand(seed + epoch, 97) < 0.78) {
      pushPerc(loadedPerc[calculateMusiNum(epoch + 1, 13, seed, loadedPerc.length)], 10.5, 0.56, 0.42);
    }
    if (tension > 0.55) {
      pushPerc(loadedTubes[calculateMusiNum(epoch + 3, 41, seed, loadedTubes.length)], 4.5, 0.50, -0.42);
    }
  }

  return events;
}

/**
 * Аутентичные 3–4-нотные skank-аккорды на гитаре/органе (НИКАКОГО схлопывания в 1 ноту!).
 * Поддерживает двойной chop (rockers/steppers) и пунктирное дуб-эхо (space_dub/midnight/steppers).
 */
export function renderReggaeSkank(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: ReggaeStyleProfile,
  seed: number
): FractalEvent[] {
  if (seededRand(seed + epoch, 151) > profile.skankChance) return [];

  const root = chord.rootNote + 12;
  const third = chord.chordType === 'minor' ? 3 : 4;
  const fifth = 7;
  const seventh = chord.chordType === 'minor' ? 10 : 11;
  const voicing = [0, third, fifth, ...(tension > 0.58 ? [seventh] : [])];

  const baseBeats = [3, 9];
  const events: FractalEvent[] = [];

  baseBeats.forEach(beatTick => {
    const hits: { t: number; scale: number; echo: number }[] = [{ t: beatTick, scale: 1.0, echo: 0 }];
    if (profile.doubleSkank && (tension > 0.38 || beatTick === 9)) {
      hits.push({ t: beatTick + 0.75, scale: 0.74, echo: 0 });
    }
    if (profile.dubEchoSkank && beatTick === 9) {
      hits.push({ t: 11.25, scale: 0.52, echo: 1 });
    } else if (profile.dubEchoSkank && beatTick === 3 && epoch % 2 === 1) {
      hits.push({ t: 5.25, scale: 0.54, echo: 1 });
    }

    hits.forEach(h => {
      if (h.t >= TICKS_PER_BAR - 0.1) return;
      voicing.forEach((iv, idx) => {
        events.push({
          type: 'accompaniment',
          note: wrapReggaeNote(root + iv, profile),
          time: h.t * TICK_TO_BEAT + idx * 0.008, // микро-стрем гитарного удара
          duration: (h.echo > 0 ? 0.32 : 0.20) * TICK_TO_BEAT,
          weight: clamp((0.68 + tension * 0.12) * h.scale, 0.28, 0.88),
          technique: 'hit' as Technique,
          dynamics: h.echo > 0 ? 'p' : 'mf',
          phrasing: 'staccato' as Phrasing,
          pan: h.echo > 0 ? 0.32 : -0.22,
          params: {
            attack: 0.006,
            release: h.echo > 0 ? 0.35 : 0.14,
            isReggaeSkank: true,
            echoTap: h.echo,
          },
        });
      });
    });
  });

  return events;
}

/**
 * Органный «bubble» — классическая перекличка органа на 16-х вокруг skank-долей.
 */
export function renderOrganBubble(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: ReggaeStyleProfile,
  seed: number
): FractalEvent[] {
  if (seededRand(seed + epoch, 193) > profile.bubbleChance) return [];

  const root = chord.rootNote + 12;
  const third = chord.chordType === 'minor' ? 3 : 4;
  const bubbleSlots = profile.drumStyle === 'space_dub'
    ? [1.5, 7.5]
    : [1.5, 4.5, 7.5, 10.5];
  const events: FractalEvent[] = [];

  bubbleSlots.forEach((t, i) => {
    const chordSlice = i % 2 === 0 ? [0, third] : [third, 7];
    chordSlice.forEach(iv => {
      events.push({
        type: 'pianoAccompaniment',
        note: wrapReggaeNote(root + iv, profile),
        time: t * TICK_TO_BEAT,
        duration: 0.24 * TICK_TO_BEAT,
        weight: clamp(0.46 + (i % 2 === 0 ? 0.06 : 0) + tension * 0.10, 0.34, 0.72),
        technique: 'hit' as Technique,
        dynamics: 'mp',
        phrasing: 'staccato' as Phrasing,
        pan: i % 2 === 0 ? 0.25 : -0.25,
        params: { attack: 0.01, release: 0.16, isOrganBubble: true },
      });
    });
  });

  return events;
}

/**
 * Живая бас-линия регги с реальным учётом мажора/минора (chord.chordType).
 */
export function renderReggaeBass(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: ReggaeStyleProfile,
  constrainBass: (n: number) => number,
  seed: number
): FractalEvent[] {
  const root = chord.rootNote - 12;
  const isMinor = chord.chordType === 'minor';
  const third = isMinor ? 3 : 4;
  const fifth = 7;
  const seventh = isMinor ? 10 : 11;
  const barIn4 = ((epoch % 4) + 4) % 4;
  const variant = calculateMusiNum(epoch, 7, seed, 2);

  let steps: { t: number; iv: number; d: number; w: number }[];

  if (profile.bassStyle === 'rockers_bounce') {
    // Яркий мажорный/минорный Rockers бас
    steps = variant === 0
      ? [
          { t: 0, iv: 0, d: 1.4, w: 1.04 },
          { t: 3, iv: third, d: 1.1, w: 0.90 },
          { t: 4.5, iv: fifth, d: 1.1, w: 0.96 },
          { t: 6, iv: 0, d: 1.4, w: 1.00 },
          { t: 9, iv: fifth, d: 1.1, w: 0.94 },
          { t: 10.5, iv: seventh, d: 1.0, w: 0.92 },
        ]
      : [
          { t: 0, iv: 0, d: 1.3, w: 1.04 },
          { t: 1.5, iv: 0, d: 0.8, w: 0.82 },
          { t: 3, iv: fifth, d: 1.2, w: 0.94 },
          { t: 6, iv: third, d: 1.3, w: 0.98 },
          { t: 7.5, iv: fifth, d: 0.9, w: 0.88 },
          { t: 9, iv: 12, d: 1.1, w: 0.96 },
        ];
  } else if (profile.bassStyle === 'steppers_heavy') {
    // Давящий саундсистемный бас с редким тритоном ♭5 в конце фразы
    steps = [
      { t: 0, iv: 0, d: 2.2, w: 1.12 },
      { t: 4.5, iv: 0, d: 1.0, w: 0.90 },
      { t: 6, iv: barIn4 === 3 && tension > 0.65 ? 6 : fifth, d: 1.8, w: 1.04 },
      { t: 9, iv: third, d: 1.2, w: 0.94 },
      { t: 10.5, iv: seventh, d: 1.0, w: 0.92 },
    ];
  } else if (profile.bassStyle === 'dub_sub') {
    // Глубокий просторный Space Dub саб
    steps = [
      { t: 0, iv: 0, d: 2.6, w: 1.06 },
      { t: 6, iv: variant === 0 ? fifth : third, d: 2.0, w: 0.96 },
      { t: 10.5, iv: seventh, d: 1.1, w: 0.84 },
    ];
  } else if (profile.bassStyle === 'midnight_minor') {
    // Певучий минорный roots-бас с хроматическим подходом
    steps = [
      { t: 1.5, iv: 0, d: 1.4, w: 1.02 },
      { t: 4.5, iv: third, d: 1.1, w: 0.92 },
      { t: 6, iv: 5, d: 1.4, w: 0.98 },
      { t: 9, iv: fifth, d: 1.2, w: 0.94 },
      { t: 10.5, iv: barIn4 === 3 ? 6 : seventh, d: 1.0, w: 0.90 },
    ];
  } else {
    // roots_warm (calm One-Drop)
    steps = variant === 0
      ? [
          { t: 1.5, iv: 0, d: 1.6, w: 1.02 },
          { t: 4.5, iv: third, d: 1.2, w: 0.90 },
          { t: 6, iv: fifth, d: 1.8, w: 0.96 },
          { t: 9, iv: 0, d: 1.4, w: 0.94 },
        ]
      : [
          { t: 0, iv: 0, d: 1.8, w: 1.02 },
          { t: 3, iv: third, d: 1.3, w: 0.90 },
          { t: 6, iv: fifth, d: 1.6, w: 0.96 },
          { t: 9, iv: seventh, d: 1.3, w: 0.92 },
        ];
  }

  return steps.map(s => ({
    type: 'bass',
    note: constrainBass(root + s.iv),
    time: s.t * TICK_TO_BEAT,
    duration: s.d * TICK_TO_BEAT,
    weight: clamp(s.w * (0.9 + tension * 0.1), 0.72, 1.14),
    technique: 'pulse' as Technique,
    dynamics: 'f' as Dynamics,
    phrasing: 'legato' as Phrasing,
    params: { attack: 0.015, release: 0.35, reggaeBassStyle: profile.bassStyle },
  }));
}

/**
 * Мелодия-фолбэк с правильной гаммой (мажор/минор по chord.chordType!).
 */
export function renderReggaeFallbackMelody(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: ReggaeStyleProfile,
  seed: number
): FractalEvent[] {
  const root = chord.rootNote + 12;
  const scale = chord.chordType === 'minor'
    ? [0, 3, 5, 7, 10, 12]
    : [0, 2, 4, 7, 9, 12];
  const slots = profile.drumStyle === 'space_dub' ? [0, 7.5] : [0, 4.5, 6, 9];
  const count = Math.min(slots.length, tension < 0.35 ? 2 : (tension > 0.65 ? 4 : 3));

  const events: FractalEvent[] = [];
  for (let i = 0; i < count; i++) {
    const idx = calculateMusiNum(epoch * 2 + i, 17, seed, scale.length);
    const t = slots[i];
    events.push({
      type: 'melody',
      note: wrapReggaeNote(root + scale[idx], profile),
      time: t * TICK_TO_BEAT,
      duration: (i === count - 1 ? 2.4 : 1.6) * TICK_TO_BEAT,
      weight: clamp(0.80 + tension * 0.14, 0.74, 0.98),
      technique: (i === 0 ? 'vb' : 'pick') as Technique,
      dynamics: 'mf' as Dynamics,
      phrasing: 'legato' as Phrasing,
      params: { attack: 0.012, release: 1.8 },
    });
  }
  return events;
}

/**
 * Слой harmony для регги/даба: тёплый орган/родес, гитарные аккорды (Telecaster/Yamaha),
 * минорные скрипки Midnight Roots или космические пэды Space Dub.
 */
export function renderReggaeHarmony(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: ReggaeStyleProfile,
  seed: number
): { events: FractalEvent[]; timbre: string } | null {
  if (seededRand(seed + epoch, 389) > profile.harmonyChance) return null;

  const timbreIdx = calculateMusiNum(Math.floor(epoch / 4), 23, seed, profile.harmonyTimbres.length);
  const timbre = profile.harmonyTimbres[timbreIdx];
  const root = chord.rootNote + 12;
  const isMinor = chord.chordType === 'minor';
  const normalizedPc = ((chord.rootNote % 12) + 12) % 12;
  const chordName = MIDI_NOTE_NAMES_SHARP[normalizedPc] + (isMinor ? 'm' : '');

  if (timbre === 'guitarChords' || timbre === 'telecasterChords' || timbre === 'yamahaChords') {
    return {
      timbre,
      events: [
        {
          type: 'harmony',
          note: wrapReggaeNote(root, profile),
          time: 3 * TICK_TO_BEAT,
          duration: 1.4,
          weight: clamp(profile.harmonyWeight + tension * 0.10, 0.36, 0.72),
          technique: 'hit' as Technique,
          dynamics: 'mf',
          phrasing: 'staccato' as Phrasing,
          chordName,
          pan: 0.28,
          params: { attack: 0.008 },
        },
      ],
    };
  }

  const intervals = [0, isMinor ? 3 : 4, 7, ...(tension > 0.5 ? [isMinor ? 10 : 11] : [])];
  return {
    timbre,
    events: intervals.map((iv, i) => ({
      type: 'harmony',
      note: wrapReggaeNote(root + iv, profile),
      time: i * 0.08,
      duration: 3.6,
      weight: clamp(profile.harmonyWeight + tension * 0.08 - i * 0.04, 0.34, 0.72),
      technique: 'swell' as Technique,
      dynamics: 'p',
      phrasing: 'legato' as Phrasing,
      params: { attack: timbre === 'violin' ? 0.45 : 0.28, release: 1.9, reggaeHarmony: true },
    })),
  };
}
