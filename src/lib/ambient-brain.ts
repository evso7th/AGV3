/**
 * @fileOverview Ambient Brain V124.0 — "Signature Synchronization".
 * #ЗАЧЕМ: Унификация сигнатуры updateCloudAxioms для предотвращения смещения аргументов.
 */

import type {
    FractalEvent,
    GhostChord,
    Mood,
    SuiteDNA,
    NavigationInfo,
    InstrumentHints,
    InstrumentPart,
    Genre,
    CommonMood,
    Technique,
    Dynamics,
    Phrasing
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
    applyRhythmicJitter,
    safeSemitoneToDegree
} from './music-theory';
import { DRUM_KITS } from './assets/drum-kits';

export class AmbientBrain {
    private seed: number;
    private mood: Mood;
    private genre: Genre;
    private random: any;
    private useHeritage: boolean;
    private isImprovising: boolean = false;

    private soloistBusyUntilBar: number = -1;
    private currentTheme: { phrase: any[], startBar: number, endBar: number, id: string } | null = null;
    private currentAxiomMaxTick: number = 0;
    private currentBassTheme: { phrase: any[], startBar: number, endBar: number, id: string } | null = null;
    private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];
    
    private currentTrackName: string = 'Algorithmic';
    private sessionAnchorId: string | null = null; 
    private currentNativeRoot: number | null = null;
    private currentPreferredInstrument: string | null = null;
    private currentMutationType: string = 'none';
    private microTransposition: number = 0;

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
        const next = () => {
            state = (state * 1664525 + 1013904223) % 2 ** 32;
            return state / 2 ** 32;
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
        return v;
    }

    /**
     * #ЗАЧЕМ: Унифицированная сигнатура (PLAN №1283).
     */
    public updateCloudAxioms(
        axioms: any[], 
        activeAnchorId: string | null, 
        useHeritage: boolean, 
        axiomHistory: string[],
        selectedCompositionIds?: string[]
    ) {
        this.cloudAxioms = axioms || [];
        this.activeAnchorId = activeAnchorId ?? null;
        this.useHeritage = useHeritage ?? true;
        this.sessionAxiomHistory = axiomHistory || [];
        this.selectedCompositionIds = selectedCompositionIds || [];
        this.isImprovising = this.selectedCompositionIds.length === 0;

        if (this.cloudAxioms.length > 0 && this.useHeritage) {
            this.soloistBusyUntilBar = -1;
        }
    }

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number): number {
        if (totalBars <= 0) return 0;
        const startOffset = calculateMusiNum(this.seed, 13, Math.floor(tension * 100), totalBars);
        if (this.isImprovising) {
            return calculateMusiNum(epoch + startOffset, 11, this.seed, totalBars);
        }
        const barsElapsed = epoch - startEpoch;
        return (barsElapsed + startOffset) % totalBars;
    }

    private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
        let notes = [...phrase];
        if (this.currentMutationType === 'inversion') notes = invertPhrase(notes);
        else if (this.currentMutationType === 'retrograde') notes = retrogradePhrase(notes);
        else if (this.currentMutationType === 'jitter') notes = applyRhythmicJitter(notes, seed);
        return notes;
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
          let note: number;
          if (i === 0) note = e.note;
          else {
            const seedOffset = Math.floor(e.time * 12);
            const idx = calculateMusiNum(seedOffset + i, 13, this.seed, ripplePool.length);
            note = baseOctaveMidi + ripplePool[idx];
          }
          rippled.push({
            ...e, note, time: e.time + (i * chunkDur), duration: chunkDur * 1.15,
            params: { ...e.params, attack: i === 0 ? (e.params?.attack || 0.5) : 0.8, release: 2.5 }
          });
        }
        return rippled;
    }

    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;

        if (epoch % 4 === 0) {
            const roll = calculateMusiNum(epoch, 23, this.seed, 100);
            if (roll < 40) this.currentMutationType = 'none';
            else if (roll < 55) this.currentMutationType = 'inversion';
            else if (roll < 70) this.currentMutationType = 'retrograde';
            else this.currentMutationType = 'jitter';
        }

        if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

        const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
        const resChord = { ...currentChord, rootNote: resRoot };
        const events: FractalEvent[] = [];
        const instrumentOverrides: Partial<InstrumentHints> = {};
        
        const ensembleAnchor = this.currentTheme ? this.currentTheme.startBar : epoch;

        if (hints.bass) {
            let b: FractalEvent[] = [];
            if (this.currentBassTheme && epoch < this.currentBassTheme.endBar) {
                const availableOffsets = Array.from(new Set(this.currentBassTheme.phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
                if (availableOffsets.length > 0) {
                    const mosaicIdx = this.getMosaicIndex(epoch, ensembleAnchor, availableOffsets.length, tension);
                    b = this.renderHeritageBass(epoch, resChord, tension, availableOffsets[mosaicIdx]);
                }
            }
            if (b.length === 0) b = this.renderPulsatingBass(resChord, epoch, tension);
            events.push(...b.flatMap(e => this.rippleLongNote(e, resChord)));
        }

        if (hints.melody) {
            let m: FractalEvent[] = []; 
            if (this.currentTheme && epoch < this.currentTheme.endBar) {
                const availableOffsets = Array.from(new Set(this.currentTheme.phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
                if (availableOffsets.length > 0) {
                    const mosaicIdx = this.getMosaicIndex(epoch, ensembleAnchor, availableOffsets.length, tension);
                    m = this.renderHeritageMelody(epoch, resChord, tension, availableOffsets[mosaicIdx]);
                }
            }
            if (m.length === 0) m = this.renderGapFiller(epoch, resChord, tension);
            events.push(...m.flatMap(e => this.rippleLongNote(e, resChord)));
            if (this.currentPreferredInstrument) instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'ambient');
        }

        const usedTargetLayers = new Set<string>();
        this.currentAccompAxioms.forEach(ax => {
            const role = ax.role.toLowerCase();
            let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : (role.includes('harmony') ? 'harmony' : null));
            if (target && (hints as any)[target] && !usedTargetLayers.has(target)) {
                const availableOffsets = Array.from(new Set(ax.phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
                if (availableOffsets.length > 0) {
                    const mosaicIdx = this.getMosaicIndex(epoch, ensembleAnchor, availableOffsets.length, tension);
                    let rendered = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, availableOffsets[mosaicIdx]);
                    events.push(...rendered.flatMap(e => this.rippleLongNote(e, resChord)));
                    usedTargetLayers.add(target);
                }
            }
        });

        if (hints.accompaniment && !usedTargetLayers.has('accompaniment')) {
            let pad = this.renderSidechainedPad(epoch, resChord, tension);
            events.push(...pad.flatMap(e => this.rippleLongNote(e, resChord)));
        }

        events.push(...this.renderAtmosphericEvents(epoch, tension));

        return {
            events, tension, beautyScore: 0.9, trackName: this.currentTrackName, mutationType: this.currentMutationType, instrumentOverrides,
            activeAxioms: { melody: this.currentTheme ? this.currentTheme.id : 'Algorithm' },
            narrative: `Ambient Evolution: ${this.currentTrackName}`
        };
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
        this.currentTheme = null; this.currentBassTheme = null; this.currentAccompAxioms = [];
        if (!this.useHeritage || this.cloudAxioms.length === 0) return;
        const poolToUse = this.cloudAxioms.filter(ax => ax.ignored !== true);
        let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        const filteredPool = effectiveAnchor ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => {
                const genres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]);
                const matchesGenre = genres.includes(this.genre);
                const matchesManual = this.selectedCompositionIds.length === 0 || this.selectedCompositionIds.includes(ax.compositionId);
                return matchesGenre && matchesManual;
            });

        if (filteredPool.length > 0) {
            const basePool = filteredPool.filter(ax => ax.role === 'melody');
            if (basePool.length > 0) {
                const availableOffsets = Array.from(new Set(basePool.map(ax => ax.barOffset || 0))).sort((a,b) => a-b);
                if (availableOffsets.length > 0) {
                    const mosaicIdx = this.getMosaicIndex(epoch, 0, availableOffsets.length, 0.5);
                    const targetOffset = availableOffsets[mosaicIdx];
                    const sameOffsetPool = basePool.filter(ax => (ax.barOffset || 0) === targetOffset);
                    const freshLicks = sameOffsetPool.filter(ax => !this.sessionAxiomHistory.includes(ax.id));
                    const selected = freshLicks.length > 0 ? freshLicks[this.random.nextInt(freshLicks.length)] : basePool[this.random.nextInt(basePool.length)];
                    if (selected) {
                        this.currentTrackName = selected.compositionId;
                        this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                        const cid = normalizeStr(selected.compositionId);
                        const bass = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                        if (bass) this.currentBassTheme = { phrase: decompressCompactPhrase(bass.phrase), startBar: epoch, endBar: epoch + (selected.bars || 4), id: bass.id };
                        this.currentAccompAxioms = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => ({ phrase: decompressCompactPhrase(ax.phrase), role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument }));
                        this.currentTheme = { phrase: decompressCompactPhrase(selected.phrase), startBar: epoch, endBar: epoch + (selected.bars || 4), id: selected.id };
                        this.soloistBusyUntilBar = epoch + (selected.bars || 4);
                    }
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

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        if (this.random.next() < 0.25) {
            events.push({
                type: 'sparkle', note: 60, time: this.random.next() * 3.5, duration: 4.0, weight: 1.0,
                technique: 'hit', dynamics: 'p', phrasing: 'legato',
                params: { category: 'ambient_common', genre: this.genre, mood: this.mood }
            });
        }
        return events;
    }

    private constrainBassOctave(n: number): number { let v = n; while (v > 47) v -= 12; while (v < 31) v += 12; return v; }
    private constrainAccompanimentOctave(n: number): number { let v = n; while (v > 83) v -= 12; while (v < 48) v += 12; return v; }
}
