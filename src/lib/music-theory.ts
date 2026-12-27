/**
 * @fileOverview Universal Music Theory Utilities V9.0 — "Heritage Prefix Fix".
 * #ЗАЧЕМ: ПЛАН №5.1. Исправление префикса для Cyber Blues (sb_ вместо fo_).
 */

import type { 
    FractalEvent, 
    Mood, 
    Genre, 
    GhostChord, 
    SuiteDNA, 
    NavigationInfo,
    TensionProfile,
    AxiomVector
} from '@/types/music';
import { getChordNameForBar, getDynastyForMood } from './blues-theory';
import { V2_PRESETS, V1_TO_V2_PRESET_MAP, BASS_PRESET_MAP, UNIFIED_V2_REGISTRY } from './presets-v2';
import { BASS_PRESETS } from './bass-presets';
import { buildArchetypeTensionMap } from './tension-archetypes';

// ───── GLOBAL CHRONOS CONSTANTS ─────
export const TICKS_PER_BAR = 12;
export const BEATS_PER_BAR = 4;
export const TICK_TO_BEAT = BEATS_PER_BAR / TICKS_PER_BAR; // 0.3333...

export const MODE_SEMITONES: Record<string, number[]> = {
    ionian: [0, 2, 4, 5, 7, 9, 11],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    aeolian: [0, 2, 3, 5, 7, 8, 10],
    locrian: [0, 1, 3, 5, 6, 8, 10]
};

export const DEGREE_TO_SEMITONE: Record<string, number> = {
    'R': 0, 'b2': 1, '2': 2, 'b3': 3, '3': 4, '4': 5, '#4': 6, '5': 7,
    'b6': 8, '6': 9, 'b7': 10, '7': 11, 'R+8': 12, '9': 14, '11': 17
};

export const DEGREE_KEYS = Object.keys(DEGREE_TO_SEMITONE);
export const TECHNIQUE_KEYS = ['pick', 'sl', 'h/p', 'bn', 'vb', 'gr', 'ds', 'harm', 'pick', 'hit', 'swell'];

export const SEMITONE_TO_DEGREE: Record<number, string> = {
    0: 'R', 1: 'b2', 2: '2', 3: 'b3', 4: '3', 5: '4', 6: '#4', 7: '5',
    8: 'b6', 9: '6', 10: 'b7', 11: '7', 12: 'R+8', 14: '9', 17: '11'
};

const DYNAMIC_GROUP_ALIASES: Record<string, string> = {
    'leadmorph': 'dynamiclead',
    'guitardynamic': 'dynamiclead',
    'dynamicguitar': 'dynamiclead',
    'hybrid1': 'dynamichybrid1',
    'hybrid2': 'dynamichybrid2',
    'blackshine': 'dynamicblackshine',
    'dynamicrhodes': 'dynamic_piano_dual',
    'shineonmufflead': 'dynamiclead',
    'blackcs80tele': 'dynamichybrid1',
    'telecs80shine': 'dynamichybrid2',
    'blackcs80shine': 'dynamicblackshine'
};

export function findGeneticFillerAxiom(pool: any[], role: string, tension: number, entropy: number = 0): any | null {
    if (!pool || pool.length === 0) return null;
    const rolePool = pool.filter(ax => {
        if (ax.ignored) return false;
        const axRole = (ax.role || '').toLowerCase();
        if (role === 'pianoAccompaniment') return axRole.includes('piano') || axRole.includes('accomp');
        if (role === 'melody') return axRole === 'melody';
        return false;
    });
    if (rolePool.length === 0) return null;
    const candidates = rolePool.map(ax => {
        const noise = (Math.sin(entropy * 543.21) + 1) / 2; 
        return { ax, diff: Math.abs((ax.vector?.t || 0.5) - tension) + (noise * 0.12) };
    });
    candidates.sort((a, b) => a.diff - b.diff);
    const windowSize = Math.min(15, candidates.length);
    const topCandidates = candidates.slice(0, windowSize);
    const pickIdx = Math.abs(Math.floor(entropy)) % windowSize;
    return topCandidates[pickIdx].ax;
}

export function resolveSemanticTimbre(hint: any, tension: number, part: string, genre: Genre = 'ambient'): string {
    const isMelody = part === 'melody';
    const isAccomp = part === 'accompaniment' || part === 'pianoAccompaniment' || part === 'harmony';
    const getMelodyFallback = () => tension < 0.7 ? 'guitar_shineOn' : 'guitar_muffLead';
    const getAccompFallback = () => (genre === 'foundry' || genre === 'cyber_blues') ? (genre === 'cyber_blues' ? 'sb_organ_soft_jazz' : 'foorgansoftjazz') : 'organ_soft_jazz';

    try {
        if (!hint || hint === 'none' || hint === 'melody' || hint === 'accomp') {
            if (isMelody) return getMelodyFallback();
            if (isAccomp) return getAccompFallback();
            return 'synth'; 
        }
        
        let targetHint = hint;
        if (typeof hint === 'object' && !Array.isArray(hint)) {
            if (tension < 0.4) targetHint = hint.low || hint.mid || hint.high;
            else if (tension < 0.75) targetHint = hint.mid || hint.low || hint.high;
            else targetHint = hint.high || hint.mid || hint.low;
        }

        if (!targetHint || targetHint === 'none') {
            if (isMelody) return getMelodyFallback();
            if (isAccomp) return getAccompFallback();
            return 'none';
        }
        
        let clean = normalizeStr(targetHint);
        if (DYNAMIC_GROUP_ALIASES[clean]) clean = DYNAMIC_GROUP_ALIASES[clean];

        if (part === 'bass') {
            const safePool = ['bass_jazz_warm', 'bass_ambient', 'bass_jazz_fretless', 'bass_blues', 'bass_house', 'bass_808', 'cs80', 'telecaster'];
            if (clean === 'dynamicbass') {
                if (tension < 0.35) return 'bass_ambient';
                if (tension < 0.65) return 'bass_jazz_warm';
                if (tension < 0.85) return 'bass_jazz_fretless';
                return 'bass_blues';
            }
            if (safePool.includes(clean)) return clean;
            const mapped = BASS_PRESET_MAP[targetHint] || BASS_PRESET_MAP[clean];
            if (mapped && safePool.includes(mapped)) return mapped;
            return 'bass_blues';
        }

        // #ЗАЧЕМ: ПЛАН №5.1. Корректный префикс для Cyber Blues.
        const prefix = (genre === 'foundry') ? 'fo' : (genre === 'cyber_blues' ? 'sb_' : '');
        
        if (clean === 'dynamicorgan') {
            if (tension < 0.4) return prefix ? (prefix + 'organsoftjazz').replace('__', '_') : 'organ_soft_jazz';
            if (tension < 0.75) return prefix ? (prefix + 'organ').replace('__', '_') : 'organ';
            return prefix ? (prefix + 'organ').replace('__', '_') : 'organ_prog'; 
        }
        if (clean === 'dynamicpad') {
            if (tension < 0.4) return prefix ? (prefix + 'synth').replace('__', '_') : 'synth'; 
            if (tension < 0.75) return prefix ? (prefix + 'synthambientpadlush').replace('__', '_') : 'synth_ambient_pad_lush';
            return prefix ? (prefix + 'synthcavepad').replace('__', '_') : 'synth_cave_pad';
        }
        if (clean === 'dynamiclead') return tension < 0.6 ? 'guitar_shineOn' : 'guitar_muffLead';
        if (clean === 'dynamichybrid1') {
            if (tension < 0.35) return 'blackAcoustic';
            if (tension < 0.7) return 'cs80';
            return 'telecaster';
        }
        if (clean === 'dynamichybrid2') {
            if (tension < 0.35) return 'telecaster';
            if (tension < 0.7) return 'cs80';
            return 'guitar_shineOn';
        }
        if (clean === 'dynamicblackshine') {
            if (tension < 0.35) return 'blackAcoustic';
            if (tension < 0.7) return 'cs80';
            return 'guitar_shineOn';
        }

        const samplers = ['blackacoustic', 'telecaster', 'darktelecaster', 'cs80', 'yamahachords', 'guitarchords'];
        if (samplers.includes(clean)) {
            if (clean === 'blackacoustic') return 'blackAcoustic';
            if (clean === 'yamahachords') return 'yamahaChords';
            if (clean === 'guitarchords') return 'guitarChords';
            return clean;
        }

        const mappedRaw = typeof targetHint === 'string' ? V1_TO_V2_PRESET_MAP[targetHint] : undefined;
        const mappedClean = V1_TO_V2_PRESET_MAP[clean];
        const candidates = [
            prefix + clean,
            ...(typeof targetHint === 'string' ? [prefix + targetHint, targetHint] : []),
            clean,
            ...(mappedRaw ? [mappedRaw] : []),
            ...(mappedClean ? [mappedClean] : []),
            (mappedClean || clean).replace(/_/g, '')
        ];
        for (const cand of candidates) {
            if (cand in UNIFIED_V2_REGISTRY || cand in BASS_PRESETS) return cand;
        }
        
        const prefTargets = prefix ? [prefix + clean, clean] : [clean];
        const regKeys = Object.keys(UNIFIED_V2_REGISTRY);
        for (const t of prefTargets) {
            const matched = regKeys.find(k => normalizeStr(k) === t);
            if (matched) return matched;
        }

        return mappedRaw || mappedClean || 'synth';
    } catch (e) {
        return part === 'bass' ? 'bass_blues' : 'synth'; 
    }
}

export function normalizeStr(s: any): string {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function keyToMidiRoot(key: string | null | undefined): number | null {
    if (!key) return null;
    const noteMap: Record<string, number> = { 'C':0,'C#':1,'Db':1,'D':2,'D#':3,'Eb':3,'E':4,'F':5,'F#':6,'GB':6,'G':7,'G#':8,'Ab':8,'A':9,'A#':10,'Bb':10,'B':11 };
    const rootName = key.match(/^[A-G][#b]?/)?.[0] || 'C';
    const offset = noteMap[rootName] || 0;
    return 48 + offset;
}

export function getWalkingDegree(epoch: number, seed: number): number {
    const steps = [0, 7, 9, 12, 7, 0, 14, 0]; 
    const idx = calculateMusiNum(epoch, 3, seed, steps.length);
    return steps[idx];
}

export function safeSemitoneToDegree(s: number): string {
    const norm = ((s % 12) + 12) % 12;
    const base = SEMITONE_TO_DEGREE[norm] || 'R';
    if (s >= 12 && base === 'R') return 'R+8';
    return base;
}

export function mergeIdenticalNotes(phrase: any[]): any[] {
    if (!phrase || phrase.length <= 1) return phrase || [];
    const sorted = [...phrase].sort((a, b) => a.t - b.t);
    const merged: any[] = [];
    let current = { ...sorted[0] };
    for (let i = 1; i < sorted.length; i++) {
        const next = sorted[i];
        if (next.deg === current.deg && Math.abs(next.t - (current.t + current.d)) < 0.01) {
            current.d += next.d;
        } else {
            merged.push(current);
            current = { ...next };
        }
    }
    merged.push(current);
    return merged;
}

export function decompressCompactPhrase(compact: number[]): any[] {
    const result = [];
    if (!compact) return [];
    for (let i = 0; i < compact.length; i += 4) {
        result.push({
            t: compact[i], d: compact[i+1],
            deg: DEGREE_KEYS[compact[i+2]] || 'R',
            tech: TECHNIQUE_KEYS[compact[i+3]] || 'pick'
        });
    }
    return result;
}

export function invertPhrase(phrase: any[]): any[] {
    if (phrase.length === 0) return phrase;
    return phrase.map(n => {
        const semitone = DEGREE_TO_SEMITONE[n.deg] || 0;
        const invertedSemitone = -semitone;
        return { ...n, deg: safeSemitoneToDegree(invertedSemitone) };
    });
}

export function retrogradePhrase(phrase: any[]): any[] {
    if (phrase.length === 0) return phrase;
    const maxT = Math.max(...phrase.map(n => n.t + n.d));
    return phrase.map(n => ({ ...n, t: maxT - (n.t + n.d) })).sort((a, b) => a.t - b.t);
}

export function applyRhythmicJitter(phrase: any[], seed: number): any[] {
    return phrase.map((n, i) => {
        const jitter = (calculateMusiNum(i, 3, seed, 3) - 1); 
        return { ...n, t: Math.max(0, n.t + jitter) };
    });
}

export function repairLegacyPhrase(compact: number[]): number[] {
    if (!compact || compact.length === 0) return [];
    const isLegacy = compact.length >= 3 && compact[2] > 20;
    if (!isLegacy) return compact;
    const repaired: number[] = [];
    const BASE_C4 = 60;
    for (let i = 0; i < compact.length; i += 4) {
        const t = compact[i]; const d = compact[i+1]; const midi = compact[i+2];
        const semitone = (midi - BASE_C4) % 12;
        const degName = SEMITONE_TO_DEGREE[semitone < 0 ? semitone + 12 : semitone] || 'R';
        const degIdx = DEGREE_KEYS.indexOf(degName);
        const techIdx = TECHNIQUE_KEYS.indexOf('pick');
        repaired.push(t, d, degIdx, techIdx);
    }
    return repaired;
}

export function normalizePhraseGroup(phrases: any[][]): void {
    let minT = Infinity;
    phrases.forEach(p => p.forEach(n => { if (n.t < minT) minT = n.t; }));
    if (minT !== Infinity && minT > 0) {
        phrases.forEach(p => p.forEach(n => { n.t -= minT; }));
    }
}

export function calculateMusiNum(step: number, base: number = 2, start: number = 0, modulo: number = 8): number {
    if (!isFinite(step) || modulo <= 0) return 0;
    let num = Math.abs(Math.floor(step + start));
    let sum = 0;
    while (num > 0) {
        sum += num % base;
        num = Math.floor(num / base);
    }
    return sum % modulo;
}

export function getScaleForMood(mood: Mood, key: number = 60): number[] {
    const root = key % 12;
    let mode = 'aeolian';
    if (mood === 'joyful' || mood === 'epic') mode = 'ionian';
    if (mood === 'enthusiastic' || mood === 'dreamy') mode = 'lydian';
    if (mood === 'melancholic') mode = 'dorian';
    if (mood === 'anxious') mode = 'phrygian';
    if (mood === 'dark' || mood === 'gloomy') mode = 'aeolian';
    const intervals = MODE_SEMITONES[mode] || MODE_SEMITONES.aeolian;
    return intervals.map(i => (root + i) % 12);
}

export function generateTensionMap(seed: number, totalBars: number, mood: Mood, parts?: any[], genre: Genre | string = 'default'): number[] {
    const { map } = buildArchetypeTensionMap(seed, totalBars, mood, genre, parts);
    return map;
}

export function pickWeightedDeterministic<T>(options: { name?: T, value?: T, weight: number }[], seed: number, epoch: number, offset: number): T {
    if (!options || options.length === 0) return null as any;
    const totalWeight = options.reduce((sum, opt) => sum + opt.weight, 0);
    const fractalVal = calculateMusiNum(epoch, 11, seed + offset, 100);
    const target = (fractalVal / 100) * totalWeight;
    let acc = 0;
    for (const opt of options) { acc += opt.weight; if (target <= acc) return (opt.name || opt.value) as T; }
    return (options[options.length - 1].name || options[options.length - 1].value) as T;
}

export function generateMarkovHarmony(totalBars: number, rootNote: number, seed: number, genre: string): GhostChord[] {
    const track: GhostChord[] = [];
    const states = [0, 5, 7, 3, 10];
    let currentBar = 0;
    while (currentBar < totalBars) {
        const dur = [4, 8][calculateMusiNum(currentBar, 3, seed, 2)];
        track.push({ rootNote: rootNote + states[calculateMusiNum(currentBar, 7, seed, states.length)], chordType: 'minor', bar: currentBar, durationBars: Math.min(dur, totalBars - currentBar) });
        currentBar += dur;
    }
    return track;
}

export function generateSuiteDNA(totalBars: number, mood: Mood, initialSeed: number, originalRandom: any, genre: Genre, blueprintParts: any[]): SuiteDNA {
    const key = 40 + calculateMidiRoot(initialSeed);
    const harmonyTrack = generateMarkovHarmony(totalBars, key, initialSeed, genre);
    const baseTempo = 72;
    const tensionMap = generateTensionMap(initialSeed, totalBars, mood, blueprintParts, genre);
    return { harmonyTrack, baseTempo, rhythmicFeel: 'shuffle', bassStyle: 'walking', drumStyle: 'shuffle_A', soloPlanMap: new Map(), tensionMap };
}

function calculateMidiRoot(seed: number): number {
    const notes = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10];
    return notes[seed % notes.length];
}

export function normalizeEventType(event: FractalEvent): Set<string> {
  const t = event.type || 'melody';
  return new Set(Array.isArray(t) ? t : [t]);
}
