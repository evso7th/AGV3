/**
 * @fileOverview Ambient Brain V125.0 — "Strict Narrative Protocol".
 * #ЗАЧЕМ: ПЛАН №1290. Sequential Flow и ликвидация пропусков тактов.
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
import {
    calculateMusiNum,
    DEGREE_TO_SEMITONE,
    decompressCompactPhrase,
    mergeIdenticalNotes,
    keyToMidiRoot,
    resolveSemanticTimbre,
    TICKS_PER_BAR,
    TICK_TO_BEAT,
    normalizeStr,
    invertPhrase,
    retrogradePhrase,
    applyRhythmicJitter
} from './music-theory';

export class AmbientBrain {
    private seed: number;
    private mood: Mood;
    private genre: Genre;
    private random: any;
    private useHeritage: boolean;
    private isImprovising: boolean = false;

    private soloistBusyUntilBar: number = -1;
    private axiomStartEpoch: number = 0;

    private currentTheme: { phrase: any[], startBar: number, endBar: number, id: string, offsets: number[] } | null = null;
    private currentBassTheme: { phrase: any[], startBar: number, endBar: number, id: string, offsets: number[] } | null = null;
    private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string, offsets: number[] }[] = [];
    
    private currentTrackName: string = 'Algorithmic';
    private sessionAnchorId: string | null = null; 
    private currentNativeRoot: number | null = null;
    private currentPreferredInstrument: string | null = null;
    private currentMutationType: string = 'none';

    private sessionAxiomHistory: string[] = []; 
    private selectedCompositionIds: string[] = [];

    private readonly MELODY_CEILING = 71;
    private cloudAxioms: any[] = [];
    private activeAnchorId: string | null = null;

    constructor(seed: number, mood: Mood, genre: Genre, useHeritage: boolean = true) {
        this.seed = seed;
        this.mood = mood;
        this.genre = genre;
        this.useHeritage = useHeritage;
        this.random = this.createSeededRandom(seed);
    }

    private createSeededRandom(seed: number) {
        let state = seed;
        const next = () => { state = (state * 1664525 + 1013904223) % 2 ** 32; return state / 2 ** 32; };
        return { next, nextInt: (max: number) => Math.floor(next() * max) };
    }

    private wrapMelody(midi: number): number {
        let v = midi;
        while (v > this.MELODY_CEILING) v -= 12;
        return v;
    }

    public updateCloudAxioms(axioms: any[], activeAnchorId: string | null, useHeritage: boolean, axiomHistory: string[], selectedCompositionIds?: string[]) {
        this.cloudAxioms = axioms || [];
        this.activeAnchorId = activeAnchorId ?? null;
        this.useHeritage = useHeritage ?? true;
        this.sessionAxiomHistory = axiomHistory || [];
        this.selectedCompositionIds = selectedCompositionIds || [];
        this.isImprovising = this.selectedCompositionIds.length === 0;
        if (this.cloudAxioms.length > 0 && this.useHeritage) this.soloistBusyUntilBar = -1;
    }

    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;
        if (epoch % 4 === 0) {
            const roll = calculateMusiNum(epoch, 23, this.seed, 100);
            if (roll < 40) this.currentMutationType = 'none';
            else if (roll < 70) this.currentMutationType = 'inversion';
            else this.currentMutationType = 'retrograde';
        }

        if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

        const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
        const resChord = { ...currentChord, rootNote: resRoot };
        const events: FractalEvent[] = [];
        
        if (hints.bass) {
            let b: FractalEvent[] = [];
            if (this.currentBassTheme && this.currentBassTheme.offsets.length > 0) {
                const idx = (epoch - this.axiomStartEpoch) % this.currentBassTheme.offsets.length;
                b = this.renderHeritageBass(epoch, resChord, tension, this.currentBassTheme.offsets[idx]);
            }
            if (b.length === 0) b = this.renderPulsatingBass(resChord, epoch, tension);
            events.push(...b.flatMap(e => this.rippleLongNote(e, resChord)));
        }

        if (hints.melody) {
            let m: FractalEvent[] = []; 
            if (this.currentTheme && this.currentTheme.offsets.length > 0) {
                const idx = (epoch - this.axiomStartEpoch) % this.currentTheme.offsets.length;
                m = this.renderHeritageMelody(epoch, resChord, tension, this.currentTheme.offsets[idx]);
            }
            // #ЗАЧЕМ: Heritage Priority.
            if (m.length === 0) m = this.renderGapFiller(epoch, resChord, tension);
            events.push(...m.flatMap(e => this.rippleLongNote(e, resChord)));
        }

        this.currentAccompAxioms.forEach(ax => {
            const role = ax.role.toLowerCase();
            let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : null);
            if (target && (hints as any)[target] && ax.offsets.length > 0) {
                const idx = (epoch - this.axiomStartEpoch) % ax.offsets.length;
                events.push(...this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, ax.offsets[idx]).flatMap(e => this.rippleLongNote(e, resChord)));
            }
        });

        if (hints.accompaniment && !events.some(e => e.type === 'accompaniment')) {
            events.push(...this.renderSidechainedPad(epoch, resChord, tension).flatMap(e => this.rippleLongNote(e, resChord)));
        }

        return { events, tension, trackName: this.currentTrackName, beautyScore: 0.9 };
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
        this.currentTheme = null; this.currentBassTheme = null; this.currentAccompAxioms = [];
        if (!this.useHeritage || this.cloudAxioms.length === 0) return;
        const poolToUse = this.cloudAxioms.filter(ax => ax.ignored !== true);
        let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        const filteredPool = effectiveAnchor ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).includes(this.genre));

        if (filteredPool.length > 0) {
            const basePool = filteredPool.filter(ax => ax.role === 'melody');
            if (basePool.length > 0) {
                const selected = basePool[this.random.nextInt(basePool.length)];
                if (selected) {
                    this.currentTrackName = selected.compositionId;
                    this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                    const findOffsets = (phrase: any[]) => Array.from(new Set(phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
                    const cid = normalizeStr(selected.compositionId);
                    
                    const bass = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                    if (bass) {
                        const p = decompressCompactPhrase(bass.phrase);
                        this.currentBassTheme = { phrase: p, startBar: epoch, endBar: epoch + (selected.bars || 4), id: bass.id, offsets: findOffsets(p) };
                    }
                    this.currentAccompAxioms = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => {
                        const p = decompressCompactPhrase(ax.phrase);
                        return { phrase: p, role: ax.role, id: ax.id, offsets: findOffsets(p) };
                    });
                    const mPhrase = decompressCompactPhrase(selected.phrase);
                    this.currentTheme = { phrase: mPhrase, startBar: epoch, endBar: epoch + (selected.bars || 4), id: selected.id, offsets: findOffsets(mPhrase) };
                    this.axiomStartEpoch = epoch;
                    this.soloistBusyUntilBar = epoch + (selected.bars || 4);
                }
            }
        }
    }

    private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, targetOffsetBar: number): FractalEvent[] {
        const offset = targetOffsetBar * TICKS_PER_BAR;
        return this.currentTheme!.phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85, technique: 'swell', dynamics: 'p', phrasing: 'legato'
        }));
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, targetOffsetBar: number): FractalEvent[] {
        const offset = targetOffsetBar * TICKS_PER_BAR;
        return this.currentBassTheme!.phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85, technique: 'pulse', dynamics: 'mf', phrasing: 'detached'
        }));
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, targetOffsetBar: number): FractalEvent[] {
        const offset = targetOffsetBar * TICKS_PER_BAR;
        return phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.45, technique: 'swell', dynamics: 'p', phrasing: 'legato'
        }));
    }

    private renderPulsatingBass(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
        return [{ type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12), time: 0, duration: 4.0, weight: 0.8, technique: 'pulse', dynamics: 'mf', phrasing: 'detached' }];
    }

    private renderSidechainedPad(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const intervals = chord.chordType === 'minor' ? [0, 3, 7] : [0, 4, 7];
        return intervals.map((interval) => ({
            type: 'accompaniment', note: this.constrainAccompanimentOctave(chord.rootNote + 12 + interval),
            time: 0, duration: 4.0, weight: 0.5, technique: 'swell', dynamics: 'p', phrasing: 'legato'
        }));
    }

    private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const scale = [0, 2, 3, 5, 7, 10, 12];
        return [{ type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + scale[this.random.nextInt(scale.length)]), time: 3 * TICK_TO_BEAT, duration: 2.5, weight: 0.65, technique: 'swell', dynamics: 'p', phrasing: 'legato' }];
    }

    private rippleLongNote(e: FractalEvent, chord: GhostChord): FractalEvent[] {
        const rawType = Array.isArray(e.type) ? e.type[0] : e.type;
        if (['melody', 'harmony', 'pianoAccompaniment'].includes(rawType)) return [e];
        if (e.duration < 3.5) return [e];
        const rippled: FractalEvent[] = [];
        const isMinor = chord.chordType === 'minor';
        const ripplePool = isMinor ? [0, 3, 7, 8, 10] : [0, 4, 7, 9, 11];
        const numChunks = Math.ceil(e.duration / 1.5);
        const chunkDur = e.duration / numChunks;
        const baseOctaveMidi = Math.floor(e.note / 12) * 12;
        for (let i = 0; i < numChunks; i++) {
          let note = i === 0 ? e.note : baseOctaveMidi + ripplePool[calculateMusiNum(i, 13, this.seed, ripplePool.length)];
          rippled.push({ ...e, note, time: e.time + (i * chunkDur), duration: chunkDur * 1.15, params: { ...e.params, attack: i === 0 ? (e.params?.attack || 0.5) : 0.8, release: 2.5 } });
        }
        return rippled;
    }

    private constrainBassOctave(n: number): number { let v = n; while (v > 47) v -= 12; while (v < 31) v += 12; return v; }
    private constrainAccompanimentOctave(n: number): number { let v = n; while (v > 83) v -= 12; while (v < 48) v += 12; return v; }
}