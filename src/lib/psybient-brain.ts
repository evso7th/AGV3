/**
 * @fileOverview Psybient / Neurospace Brain V39.1 — "Atmospheric Parity Fix".
 * #ЗАЧЕМ: Исправление рассинхрона аргументов и восстановление атмосферы.
 */

import type {
    FractalEvent,
    GhostChord,
    Mood,
    SuiteDNA,
    NavigationInfo,
    InstrumentHints,
    InstrumentPart,
    Genre
} from '@/types/music';
import type { CommonMood, Dynamics, Phrasing, Technique } from '@/types/fractal';
import {
    calculateMusiNum,
    DEGREE_TO_SEMITONE,
    decompressCompactPhrase,
    resolveSemanticTimbre,
    mergeIdenticalNotes,
    keyToMidiRoot,
    normalizeStr,
    TICKS_PER_BAR,
    TICK_TO_BEAT,
    invertPhrase,
    retrogradePhrase,
    applyRhythmicJitter
} from './music-theory';

const LANDSCAPE_NAMES = [
  'Nebula Valley', 'Crystal Canopy', 'Quantum Drift', 'Solar Eclipse', 
  'Emerald Oasis', 'Bioluminescent Reef', 'Astral Horizon', 'Cosmic Tides',
  'Ether Sanctuary', 'Prism Dunes'
];

export class PsybientBrain {
    private seed: number;
    private mood: Mood;
    private genre: Genre;
    private random: any;
    private useHeritage: boolean;
    private isImprovising: boolean = false;
    
    public enableSfx: boolean = true;
    public enableSparkles: boolean = true;

    private cloudAxioms: any[] = [];
    private activeAnchorId: string | null = null;
    private sessionAnchorId: string | null = null; 

    private currentTrackName: string = 'Psybient Odyssey';
    private currentLandscapeName: string = 'Nebula Valley';
    private currentNativeRoot: number | null = null;
    private currentPreferredInstrument: string | null = null;
    
    private currentTheme: { phrase: any[], startBar: number, endBar: number, id: string, bars: number } | null = null;
    private currentAxiomMaxTick: number = 0;
    private currentBassTheme: { phrase: any[], startBar: number, endBar: number, id: string, bars: number } | null = null;
    private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];
    private currentDrumAxioms: { phrase: any[], role: string, id: string }[] = [];

    private soloistBusyUntilBar: number = -1;
    private soloistRestingUntilBar: number = -1;
    private currentMutationType: string = 'none';
    private currentTransposition: number = 0; 
    private microTransposition: number = 0;
    private sessionAxiomHistory: string[] = [];
    private axiomStartEpoch: number = 0;

    private readonly MELODY_CEILING = 71;

    constructor(seed: number = 1337, mood: Mood = 'dreamy', genre: Genre = 'psybient', useHeritage: boolean = true) {
        this.seed = seed;
        this.mood = mood;
        this.genre = genre || 'psybient';
        this.useHeritage = useHeritage;
        this.random = this.createSeededRandom(seed);
    }

    private createSeededRandom(seed: number) {
        let state = seed;
        const next = () => {
            state = (state * 1664525 + 1013904223) % Math.pow(2, 32);
            return state / Math.pow(2, 32);
        };
        const nextInt = (max: number) => {
            if (max <= 0) return 0;
            return Math.floor(next() * max);
        };
        return { next, nextInt };
    }

    private wrapMelody(midi: number): number {
        let v = midi;
        while (v > this.MELODY_CEILING) v -= 12;
        while (v < 55) v += 12;
        return v;
    }

    /**
     * #ЗАЧЕМ: ПЛАН №1283. Унифицированная сигнатура обновления.
     */
    public updateCloudAxioms(
        axioms: any[], 
        activeAnchorId: string | null, 
        useHeritage: boolean, 
        axiomHistory: string[], 
        selectedCompositionIds?: string[]
    ) {
        this.cloudAxioms = axioms || [];
        this.useHeritage = useHeritage ?? true;
        this.sessionAxiomHistory = axiomHistory || [];
        if (activeAnchorId !== undefined) this.activeAnchorId = activeAnchorId;
        if (this.activeAnchorId === null) this.sessionAnchorId = null;
        
        if (this.cloudAxioms.length > 0 && this.useHeritage) {
            this.soloistBusyUntilBar = -1;
        }
    }

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number = 0.5): number {
        if (totalBars <= 0) return 0;
        return (epoch - startEpoch) % totalBars;
    }

    private phraseBarCount(phrase: any[]): number {
        if (!phrase || phrase.length === 0) return 1;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        return Math.max(1, Math.floor(maxT / TICKS_PER_BAR) + 1);
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): number | undefined {
        this.currentAccompAxioms = [];
        this.currentBassTheme = null;
        this.currentTheme = null;
        this.currentDrumAxioms = [];

        if (!this.useHeritage || this.cloudAxioms.length === 0) return undefined;

        const poolToUse = this.cloudAxioms.filter(ax => ax.ignored !== true);
        let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        
        let filteredPool = effectiveAnchor 
            ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => {
                const axGenres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map(g => String(g).toLowerCase());
                return axGenres.some(g => ['psybient', 'trance', 'downtempo', 'neurospace'].includes(g));
            });

        if (filteredPool.length > 0) {
            let basePool = filteredPool.filter(ax => ax.role === 'melody');
            if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role && ax.role.toLowerCase().includes('accomp'));

            if (basePool.length > 0) {
                if (!effectiveAnchor) {
                    const first = basePool[calculateMusiNum(this.seed + epoch, 13, 0, basePool.length)];
                    if (first) {
                        this.sessionAnchorId = normalizeStr(first.compositionId);
                        effectiveAnchor = this.sessionAnchorId;
                    }
                }

                const selected = filteredPool.find(ax => !this.sessionAxiomHistory.includes(ax.id)) || filteredPool[0];

                if (selected) {
                    this.sessionAxiomHistory.push(selected.id);
                    this.currentTrackName = selected.compositionId;
                    this.currentLandscapeName = LANDSCAPE_NAMES[calculateMusiNum(epoch + this.seed, 19, 0, LANDSCAPE_NAMES.length)];
                    this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                    this.currentPreferredInstrument = selected.preferredInstrument || null;

                    const baseBars = selected.bars || 4;
                    const mPhrase = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
                    this.currentTheme = { phrase: mPhrase, startBar: epoch, endBar: epoch + baseBars, id: selected.id, bars: baseBars };

                    const cid = normalizeStr(selected.compositionId);
                    const bassSibling = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                    if (bassSibling) {
                        this.currentBassTheme = { phrase: decompressCompactPhrase(bassSibling.phrase), startBar: epoch, endBar: epoch + baseBars, id: bassSibling.id, bars: baseBars };
                    }

                    this.currentAccompAxioms = poolToUse.filter(ax => ax.role && (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset)
                        .map(ax => ({ phrase: decompressCompactPhrase(ax.phrase), role: ax.role, id: ax.id }));

                    this.axiomStartEpoch = epoch;
                    this.soloistBusyUntilBar = epoch + baseBars;
                    return selected.nativeBpm || undefined;
                }
            }
        }
        this.currentTrackName = 'Neurospace Journey';
        this.soloistBusyUntilBar = epoch + 4;
        return undefined;
    }

    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;
        if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

        const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
        const resChord = { ...currentChord, rootNote: resRoot };
        const events: FractalEvent[] = [];

        if (hints.drums) events.push(...this.renderVariedTranceBeat(epoch, tension));

        if (hints.melody && this.currentTheme) {
            const localBar = (epoch - this.currentTheme.startBar) % this.currentTheme.bars;
            const barOffset = localBar * TICKS_PER_BAR;
            const m = this.currentTheme.phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR).map(n => ({
                type: 'melody', note: this.wrapMelody(resChord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
                time: (n.t - barOffset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85, 
                technique: 'swell' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing
            }));
            events.push(...m as FractalEvent[]);
        }

        if (hints.bass) {
            const root = this.constrainBassOctave(resChord.rootNote - 12);
            [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].forEach(t => {
                events.push({
                    type: 'bass', note: root, time: t * TICK_TO_BEAT, duration: 0.25, weight: 0.9,
                    technique: 'pulse' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
                });
            });
        }

        events.push(...this.renderAtmosphericEvents(epoch, tension));

        return { events, tension, trackName: this.currentTrackName };
    }

    private renderVariedTranceBeat(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        [0, 3, 6, 9].forEach(t => {
            events.push({
                type: 'drum_kick_reso', note: 36, time: t * TICK_TO_BEAT, duration: 0.2, weight: 1.1,
                technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
            });
        });
        [3, 9].forEach(t => {
            events.push({
                type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.2, weight: 1.0,
                technique: 'hit' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing
            });
        });
        return events;
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        // #ЗАЧЕМ: Уточненные вероятности и тип 'sparkles'
        if (this.random.next() < 0.25) {
            events.push({
                type: 'sparkles', note: 60, time: 0, duration: 4.0, weight: 0.8,
                technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
                params: { category: 'light', genre: 'psybient', mood: this.mood }
            });
        }
        if (this.random.next() < 0.12) {
            events.push({
                type: 'sfx', note: 60, time: 1.0, duration: 4.0, weight: 0.9,
                technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
                params: { mood: this.mood, genre: 'foundry' }
            });
        }
        return events;
    }

    private constrainBassOctave(n: number): number { let v = n; while (v > 45) v -= 12; while (v < 28) v += 12; return v; }
    private constrainAccompanimentOctave(n: number): number { let v = n; while (v > 72) n -= 12; while (v < 48) n += 12; return v; }
}
