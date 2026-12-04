/**
 * @fileOverview Universal Music Theory Utilities V8.8 — "Descriptive Resolver Engine".
 * #ЗАЧЕМ: ПЛАН №4520. Поддержка резолвинга по описательным именам (Shine on / Muff и т.д.).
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

/**
 * #ЗАЧЕМ: Таблица соответствий между любыми именами и логикой.
 * #ЧТО: Сюда попадают старые ключи и человекочитаемые описания из UI.
 */
const DYNAMIC_GROUP_ALIASES: Record<string, string> = {
    // Legacy Technical Keys
    'leadmorph': 'dynamiclead',
    'guitardynamic': 'dynamiclead',
    'dynamicguitar': 'dynamiclead',
    'hybrid1': 'dynamichybrid1',
    'hybrid2': 'dynamichybrid2',
    'blackshine': 'dynamicblackshine',
    'dynamicrhodes': 'dynamic_piano_dual',
    
    // UI Labels (Normalized versions of "SHINE ON / MUFF LEAD" etc.)
    'shineonmufflead': 'dynamiclead',
    'blackcs80tele': 'dynamichybrid1',
    'telecs80shine': 'dynamichybrid2',
    'blackcs80shine': 'dynamicblackshine'
};

/** 
 * #ЗАЧЕМ: Поиск резонансного филлера с защитой от "зацикливания".
 */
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
        return {
            ax,
            diff: Math.abs((ax.vector?.t || 0.5) - tension) + (noise * 0.12)
        };
    });

    candidates.sort((a, b) => a.diff - b.diff);
    const windowSize = Math.min(15, candidates.length);
    const topCandidates = candidates.slice(0, windowSize);
    const pickIdx = Math.abs(Math.floor(entropy)) % windowSize;
    return topCandidates[pickIdx].ax;
}

/**
 * #ЗАЧЕМ: Центральный резолвер тембров.
 * #ЧТО: Входная строка проходит через нормализацию и таблицу алиасов.
 */
export function resolveSemanticTimbre(hint: any, tension: number, part: string, genre: Genre = 'ambient'): string {
    const isMelody = part === 'melody';
    const isAccomp = part === 'accompaniment' || part === 'pianoAccompaniment' || part === 'harmony';

    const getMelodyFallback = () => tension < 0.7 ? 'guitar_shineOn' : 'guitar_muffLead';
    const getAccompFallback = () => tension < 0.7 ? 'organ_soft_jazz' : 'sb_organ_prog';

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
        
        // 1. Применяем таблицу алиасов (старые имена -> новые ключи)
        if (DYNAMIC_GROUP_ALIASES[clean]) {
            clean = DYNAMIC_GROUP_ALIASES[clean];
        }

        // 2. ───── BASS DYNAMICS ─────
        if (part === 'bass') {
            const safePool = ['bass_jazz_warm', 'bass_ambient', 'bass_jazz_fretless', 'bass_blues', 'bass_house', 'bass_808'];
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

        const prefix = (genre === 'foundry' || genre === 'cyber_blues') ? 'fo' : '';
        
        // 3. ───── ORGAN & PAD DYNAMICS ─────
        if (clean === 'dynamicorgan') {
            if (tension < 0.4) return prefix ? 'foorgan' : 'sb_organ_prog';
            if (tension < 0.75) return prefix ? 'foorgansoftjazz' : 'organ_soft_jazz';
            return prefix ? 'foorgan' : 'organ'; 
        }
        if (clean === 'dynamicpad') {
            if (tension < 0.4) return prefix ? 'fosynth' : 'synth'; 
            if (tension < 0.75) return prefix ? 'fosynthambientpadlush' : 'synth_ambient_pad_lush';
            return prefix ? 'fosynthcavepad' : 'synth_cave_pad';
        }

        // 4. ───── GUITAR DYNAMICS ─────
        if (clean === 'dynamiclead') {
            return tension < 0.6 ? 'guitar_shineOn' : 'guitar_muffLead';
        }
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

        // 5. Поиск в реестрах пресетов
        const candidates = [
            prefix + clean,
            clean,
            (V1_TO_V2_PRESET_MAP[clean] || clean).replace(/_/g, '')
        ];

        for (const cand of candidates) {
            if (cand in UNIFIED_V2_REGISTRY || cand in BASS_PRESETS) return cand;
        }

        if (isMelody) return getMelodyFallback();
        if (isAccomp) return getAccompFallback();

        return V1_TO_V2_PRESET_MAP[targetHint] || V1_TO_V2_PRESET_MAP[clean] || 'synth';
    } catch (e) {
        if (isMelody) return getMelodyFallback();
        if (isAccomp) return getAccompFallback();
        return part === 'bass' ? 'bass_blues' : 'synth'; 
    }
}

export function normalizeStr(s: any): string {
    // #ЗАЧЕМ: Удаляет иконки, пробелы и спецсимволы. "⚡ BLACK / CS80 / TELE" -> "blackcs80tele"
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

const MOOD_TENSION_FRAME: Record<string, { volatility: number; bias: number }> = {
    calm:          { volatility: 0.05, bias: -0.05 },
    dreamy:        { volatility: 0.06, bias: -0.03 },
    melancholic:   { volatility: 0.08, bias: -0.02 },
    contemplative: { volatility: 0.08, bias:  0.00 },
    neutral:       { volatility: 0.08, bias:  0.00 },
    gloomy:        { volatility: 0.09, bias: -0.03 },
    joyful:        { volatility: 0.12, bias:  0.04 },
    dark:          { volatility: 0.13, bias:  0.00 },
    enthusiastic:  { volatility: 0.13, bias:  0.06 },
    epic:          { volatility: 0.14, bias:  0.06 },
    anxious:       { volatility: 0.15, bias:  0.03 },
};

export function generateTensionMap(seed: number, totalBars: number, mood: Mood, parts?: any[]): number[] {
    const map: number[] = [];
    const getJitter = (bar: number) => (calculateMusiNum(bar, 7, seed, 10) / 100) - 0.05;

    const frame = MOOD_TENSION_FRAME[mood] || { volatility: 0.08, bias: 0.0 };
    const freq1 = 1.5 + (calculateMusiNum(seed, 31, 0, 100) / 100) * 2.0;
    const phase1 = (calculateMusiNum(seed, 37, 0, 100) / 100) * Math.PI * 2;
    const freq2 = 0.5 + (calculateMusiNum(seed, 41, 0, 100) / 100) * 1.5;
    const phase2 = (calculateMusiNum(seed, 43, 0, 100) / 100) * Math.PI * 2;
    const ampSplit = 0.6 + (calculateMusiNum(seed, 47, 0, 40) / 100);
    const swellAt = (gp: number) => {
        const s1 = Math.sin(gp * Math.PI * 2 * freq1 + phase1);
        const s2 = Math.sin(gp * Math.PI * 2 * freq2 + phase2);
        return frame.volatility * (ampSplit * s1 + (1 - ampSplit) * s2);
    };

    const structureWeight = (partId: string) =>
        (partId === 'INTRO' || partId === 'PROLOGUE' || partId === 'OUTRO') ? 0.4 : 1.0;

    let accumulatedBars = 0;
    parts?.forEach(part => {
        const partDuration = Math.round((part.duration.percent / 100) * totalBars);
        const sw = structureWeight(part.id);
        for (let i = 0; i < partDuration; i++) {
            const progress = i / (partDuration || 1);
            let tension: number;
            if (part.id === 'INTRO' || part.id === 'PROLOGUE') tension = 0.25 + (progress * 0.1);
            else if (part.id.startsWith('MAIN') || part.id.startsWith('THE_')) tension = 0.35 + 0.5 * Math.sin(progress * Math.PI);
            else if (part.id === 'OUTRO') tension = 0.3 * (1 - progress * 0.6);
            else if (part.id.includes('BRIDGE')) tension = 0.45;
            else tension = 0.4;
            const globalProgress = (accumulatedBars + i) / (totalBars || 1);
            const unique = (swellAt(globalProgress) + frame.bias) * sw;
            map.push(Math.max(0.1, Math.min(0.95, tension + unique + getJitter(accumulatedBars + i))));
        }
        accumulatedBars += partDuration;
    });
    while(map.length < totalBars) {
        const progress = map.length / totalBars;
        const base = 0.4 + 0.3 * Math.sin(progress * Math.PI);
        const unique = swellAt(progress) + frame.bias;
        map.push(Math.max(0.1, Math.min(0.95, base + unique + getJitter(map.length))));
    }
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
    const matrix = GENRE_HARMONY_MATRICES[genre] || GENRE_HARMONY_MATRICES.ambient;
    const states = GENRE_STATES[genre] || GENRE_STATES.ambient;
    let currentBar = 0;
    let currentStateIdx = 0;
    while (currentBar < totalBars) {
        const durPool = [2, 4, 8];
        const dur = durPool[calculateMusiNum(currentBar, 3, seed, 3)];
        track.push({
            rootNote: rootNote + (states[currentStateIdx] || 0),
            chordType: 'minor',
            bar: currentBar,
            durationBars: Math.min(dur, totalBars - currentBar)
        });
        const rand = (calculateMusiNum(currentBar, 13, seed, 100)) / 100;
        let acc = 0;
        const currentMatrixRow = matrix[currentStateIdx] || matrix[0];
        for (let i = 0; i < currentMatrixRow.length; i++) {
            acc += currentMatrixRow[i];
            if (rand <= acc) { currentStateIdx = i; break; }
        }
        currentBar += dur;
    }
    return track;
}

export function generateSuiteDNA(
    totalBars: number, 
    mood: Mood, 
    initialSeed: number, 
    originalRandom: any, 
    genre: Genre, 
    blueprintParts: any[], 
    ancestor?: any, 
    sessionHistory?: string[],
    bpmConfig?: { base: number, range: [number, number], modifier: number },
    masterpieces?: any[],
    cloudAxioms?: any[], 
    activeAnchorId?: string | null,
    activeAnchorRoot?: number | null
): SuiteDNA {
    let finalSeed = initialSeed;
    if (masterpieces && masterpieces.length > 0) {
        const parent1 = masterpieces[calculateMusiNum(initialSeed, 7, 0, masterpieces.length)];
        const parent2 = masterpieces[calculateMusiNum(initialSeed, 11, 5, masterpieces.length)];
        finalSeed = (parent1.seed & 0xAAAA) | (parent2.seed & 0x5555);
    } else if (ancestor && typeof ancestor.seed === 'number') {
        finalSeed = (initialSeed & 0x55555555) | (ancestor.seed & 0xAAAAAAAA);
    }

    const key = 40 + calculateMusiNum(finalSeed, 19, 0, 12); 
    const harmonyTrack = generateMarkovHarmony(totalBars, key, finalSeed, genre);

    let inheritedBpm: number | null = null;
    if (cloudAxioms && cloudAxioms.length > 0) {
        const norm = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        if (activeAnchorId) {
            const target = norm(activeAnchorId);
            const anchorAxiom = cloudAxioms.find(ax => norm(ax.compositionId) === target && ax.nativeBpm);
            if (anchorAxiom) inheritedBpm = anchorAxiom.nativeBpm;
        } else {
            const leaders = cloudAxioms.filter(ax => (ax.role === 'melody' || ax.role === 'bass') && ax.nativeBpm);
            if (leaders.length > 0) {
                const picked = leaders[calculateMusiNum(finalSeed, 29, 0, leaders.length)];
                inheritedBpm = picked.nativeBpm;
            }
        }
    }

    let baseTempo = 72;
    if (inheritedBpm) {
        baseTempo = inheritedBpm;
    } else if (bpmConfig) {
        const [min, max] = bpmConfig.range;
        const deterministicOffset = (calculateMusiNum(finalSeed, 23, 0, 100) / 100) * (max - min);
        baseTempo = Math.round((min + deterministicOffset) * bpmConfig.modifier);
    } else {
        const moodTempos: Record<string, number> = {
            melancholic: 64, dark: 60, anxious: 88, joyful: 100, enthusiastic: 110, calm: 54, dreamy: 58, contemplative: 72, epic: 105
        };
        baseTempo = moodTempos[mood] || 72;
    }

    const tensionMap = generateTensionMap(finalSeed, totalBars, mood, blueprintParts);

    return {
        harmonyTrack, baseTempo, rhythmicFeel: 'shuffle', bassStyle: 'walking',
        drumStyle: 'shuffle_A', soloPlanMap: new Map(), tensionMap, 
        dynasty: genre === 'blues' ? getDynastyForMood(mood, initialSeed) : undefined,
        cloudAxioms, activeAnchorId,
        activeAnchorRoot: activeAnchorRoot || null 
    };
}

export function createHarmonyAxiom(chord: GhostChord, mood: Mood, genre: Genre, random: any, epoch: number): FractalEvent[] {
    const isMinor = chord.chordType === 'minor';
    const root = chord.rootNote;
    const notes = [root, root + (isMinor ? 3 : 4), root + 7];
    return notes.map((note, i) => ({
        type: 'accompaniment', note: note + 12, time: i * 0.1, duration: 4.0, 
        weight: 0.5, technique: 'swell', dynamics: 'p', phrasing: 'legato',
        chordName: chord.chordType === 'minor' ? 'Am' : 'E', params: { barCount: epoch }
    }));
}

export const GENRE_HARMONY_MATRICES: Record<string, number[][]> = {
    psybient: [
        [0.6, 0.1, 0.1, 0.1, 0.1], 
        [0.2, 0.5, 0.2, 0.1, 0.0], 
        [0.3, 0.1, 0.5, 0.1, 0.0], 
        [0.2, 0.1, 0.1, 0.5, 0.1], 
        [0.4, 0.0, 0.1, 0.1, 0.4]  
    ],
    ambient: [
        [0.7, 0.1, 0.05, 0.05, 0.05, 0.05], 
        [0.3, 0.5, 0.1, 0.0, 0.1, 0.0],     
        [0.4, 0.1, 0.4, 0.0, 0.0, 0.1],     
        [0.2, 0.2, 0.1, 0.4, 0.1, 0.0],     
        [0.3, 0.1, 0.0, 0.1, 0.5, 0.0],     
        [0.4, 0.0, 0.1, 0.0, 0.0, 0.5]      
    ],
    blues: [
        [0.6, 0.3, 0.1], 
        [0.4, 0.4, 0.2], 
        [0.5, 0.2, 0.3]  
    ]
};

export const GENRE_STATES: Record<string, number[]> = {
    psybient: [0, 3, 5, 8, 10],
    ambient: [0, 5, 7, 9, 3, 10],
    blues: [0, 5, 7]
};

export function normalizeEventType(event: FractalEvent): Set<string> {
  const t = event.type || 'melody';
  return new Set(Array.isArray(t) ? t : [t]);
}
