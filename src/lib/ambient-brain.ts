/**
 * @fileOverview Ambient Brain V122.0 — "Absolute Continuity".
 * #ЗАЧЕМ: ПЛАН №1282. Исключение пауз в наследии через Density-Aware Offset Mapping.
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

const MOOD_TO_COMMON: Record<Mood, CommonMood> = {
  epic: 'light', joyful: 'light', enthusiastic: 'light',
  dreamy: 'neutral', contemplative: 'neutral', calm: 'neutral',
  melancholic: 'dark', dark: 'dark', anxious: 'dark', gloomy: 'dark'
};

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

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

    private heldNotesState: Map<string, { midi: number, barCount: number }> = new Map();
    private sessionAxiomHistory: string[] = []; 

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
        return v;
    }

    public updateCloudAxioms(axioms: any[], activeAnchorId?: string | null, useHeritage?: boolean, isImprovising?: boolean, axiomHistory?: string[]) {
        this.cloudAxioms = axioms || [];
        if (activeAnchorId !== undefined) this.activeAnchorId = activeAnchorId;
        if (useHeritage !== undefined) this.useHeritage = useHeritage;
        if (this.isImprovising !== undefined) this.isImprovising = isImprovising;
        if (axiomHistory !== undefined) this.sessionAxiomHistory = axiomHistory;
        if (this.cloudAxioms.length > 0 && this.useHeritage) this.soloistBusyUntilBar = -1;
    }

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number): number {
        if (totalBars <= 0) return 0;
        const startOffset = calculateMusiNum(this.seed, 13, Math.floor(tension * 100), totalBars);
        if (this.isImprovising) {
            return calculateMusiNum(epoch + startOffset + (this.seed % 7), 17, this.seed ^ epoch, totalBars);
        }
        const barsElapsed = epoch - startEpoch;
        return Math.abs(barsElapsed + startOffset) % totalBars;
    }

    private phraseBarCount(phrase: any[]): number {
        if (!phrase || phrase.length === 0) return 1;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        return Math.max(1, Math.floor(maxT / TICKS_PER_BAR) + 1);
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
        if (['melody', 'harmony', 'pianoAccompaniment'].includes(rawType)) {
            return [e];
        }

        if (e.duration < 3.5) return [e];
        const rippled: FractalEvent[] = [];
        const isMinor = chord.chordType === 'minor';
        const ripplePool = isMinor ? [0, 3, 7, 8, 10] : [0, 4, 7, 9, 11];
        const numChunks = Math.ceil(e.duration / 1.5);
        const chunkDur = e.duration / numChunks;
        const baseOctaveMidi = Math.floor(e.note / 12) * 12;
        for (let i = 0; i < numChunks; i++) {
          let note: number;
          if (i === 0) {
            note = e.note;
          } else {
            const seedOffset = Math.floor(e.time * 12);
            const idx = calculateMusiNum(seedOffset + i, 13, this.seed, ripplePool.length);
            note = baseOctaveMidi + ripplePool[idx];
          }
          rippled.push({
            ...e,
            note: note,
            time: e.time + (i * chunkDur),
            duration: chunkDur * 1.15,
            params: {
              ...e.params,
              attack: i === 0 ? (e.params?.attack || 0.5) : 0.8,
              release: 2.5
            }
          });
        }
        return rippled;
    }

    public generateBar(
        epoch: number,
        currentChord: GhostChord,
        navInfo: NavigationInfo,
        dna: SuiteDNA,
        hints: InstrumentHints
    ): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;

        if (epoch % 4 === 0) {
            const roll = calculateMusiNum(epoch, 23, this.seed, 100);
            if (roll < 20) this.currentMutationType = 'none';
            else if (roll < 40) { this.currentMutationType = 'transpose'; this.microTransposition = [-2, 2, 5, -5][this.random.nextInt(4)]; }
            else if (roll < 55) this.currentMutationType = 'inversion';
            else if (roll < 70) this.currentMutationType = 'retrograde';
            else this.currentMutationType = 'jitter';
        }

        if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

        const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
        const resChord = { ...currentChord, rootNote: resRoot };
        const events: FractalEvent[] = [];
        const instrumentOverrides: Partial<InstrumentHints> = {};
        
        const layerAxioms: Record<string, string> = {
            melody: 'none', bass: 'none', drums: 'none', accompaniment: 'none', harmony: 'none', piano: 'none'
        };

        // 1. Bass
        if (hints.bass) {
            const ensembleAnchor = this.currentTheme ? this.currentTheme.startBar : epoch;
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
            layerAxioms.bass = this.currentBassTheme ? this.currentBassTheme.id : 'Algorithm Pulse';
        }

        // 2. Melody
        let m: FractalEvent[] = []; 
        if (hints.melody) {
            if (this.currentTheme && epoch < this.currentTheme.endBar) {
                const availableOffsets = Array.from(new Set(this.currentTheme.phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
                if (availableOffsets.length > 0) {
                    const startEpoch = this.currentTheme.startBar;
                    const mosaicIdx = this.getMosaicIndex(epoch, startEpoch, availableOffsets.length, tension);
                    m = this.renderHeritageMelody(epoch, resChord, tension, availableOffsets[mosaicIdx]);
                    if (m.length > 0) layerAxioms.melody = this.currentTheme.id;
                }
            }
            if (m.length === 0) m = this.renderGapFiller(epoch, resChord, tension);
            
            events.push(...m.flatMap(e => this.rippleLongNote(e, resChord)));
            if (this.currentPreferredInstrument) instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'ambient');
        }

        // 3. Accompaniment & Piano
        const usedTargetLayers = new Set<string>();
        this.currentAccompAxioms.forEach(ax => {
            const role = ax.role.toLowerCase();
            let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : (role.includes('harmony') ? 'harmony' : null));
            if (target && (hints as any)[target] && !usedTargetLayers.has(target)) {
                const availableOffsets = Array.from(new Set(ax.phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
                if (availableOffsets.length > 0) {
                    const mosaicIdx = this.getMosaicIndex(epoch, epoch - (epoch % 16), availableOffsets.length, tension);
                    let rendered = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, availableOffsets[mosaicIdx]);
                    events.push(...rendered.flatMap(e => this.rippleLongNote(e, resChord)));
                    usedTargetLayers.add(target);
                    layerAxioms[target === 'pianoAccompaniment' ? 'piano' : (target === 'harmony' ? 'harmony' : 'accompaniment')] = ax.id;
                }
            }
        });

        if (hints.accompaniment && !usedTargetLayers.has('accompaniment')) {
            let pad = this.renderSidechainedPad(epoch, resChord, tension);
            events.push(...pad.flatMap(e => this.rippleLongNote(e, resChord)));
        }

        // 4. Atmospheric Events (SFX & Sparkles)
        events.push(...this.renderAtmosphericEvents(epoch, tension));

        return {
            events, tension, beautyScore: 0.9,
            trackName: this.currentTrackName,
            mutationType: this.currentMutationType,
            instrumentOverrides,
            activeAxioms: layerAxioms,
            narrative: `Ambient Evolution: ${this.currentTrackName}`
        };
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        const commonProb = 0.25 + (tension * 0.15); 

        if (this.random.next() < commonProb) {
            const category = this.random.next() < 0.6 ? (tension < 0.5 ? 'light' : 'ambient_common') : 'electro';
            events.push({
                type: 'sparkle',
                note: 60,
                time: this.random.next() * 3.5, 
                duration: 4.0,
                weight: 0.9,
                technique: 'hit',
                dynamics: 'p',
                phrasing: 'legato',
                params: { 
                    category, 
                    genre: this.genre,
                    mood: this.mood
                }
            });
        }

        if (this.random.next() < (commonProb - 0.1)) {
            const rules = {
                categories: [
                    { name: 'voice', weight: 0.5 },
                    { name: 'laser', weight: 0.3 },
                    { name: 'bongo', weight: 0.2 }
                ]
            };
            events.push({
                type: 'sfx',
                note: 60,
                time: 0.5 + this.random.next() * 3.0,
                duration: 4.0,
                weight: 0.9,
                technique: 'hit',
                dynamics: 'p',
                phrasing: 'legato',
                params: { 
                    mood: this.mood, 
                    genre: this.genre,
                    rules
                }
            });
        }
        return events;
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
        this.currentTheme = null;
        this.currentBassTheme = null;
        this.currentAccompAxioms = [];
        this.currentNativeRoot = null;
        this.currentPreferredInstrument = null;

        if (!this.useHeritage || this.cloudAxioms.length === 0) return;

        const poolToUse = this.cloudAxioms.filter(ax => ax.ignored !== true);
        let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        
        let filteredPool = effectiveAnchor 
            ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => {
                const genres = Array.isArray(ax.genre) ? ax.genre : [ax.genre];
                const tension = dna.tensionMap?.[epoch] ?? 0.5;
                if (tension < 0.7) {
                    return genres.includes(this.genre);
                }
                return genres.includes(this.genre) || genres.includes('rock') || genres.includes('blues');
            });

        if (filteredPool.length === 0 && !effectiveAnchor) filteredPool = poolToUse;

        if (filteredPool.length > 0) {
            let basePool = filteredPool.filter(ax => ax.role === 'melody');
            if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role.toLowerCase().includes('accomp'));

            if (basePool.length > 0) {
                if (!effectiveAnchor) {
                    const first = basePool[calculateMusiNum(this.seed, 13, 0, basePool.length)];
                    if (first) {
                        this.sessionAnchorId = normalizeStr(first.compositionId);
                        effectiveAnchor = this.sessionAnchorId;
                        filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
                        basePool = filteredPool.filter(ax => ax.role === 'melody' || ax.role.toLowerCase().includes('accomp'));
                    }
                }

                if (basePool.length > 0) {
                    // #ЗАЧЕМ: ПЛАН №1282. " swiss cheese" fix.
                    const availableOffsets = Array.from(new Set(basePool.map(ax => ax.barOffset || 0))).sort((a,b) => a-b);
                    
                    if (availableOffsets.length > 0) {
                        const tension = dna.tensionMap?.[epoch] ?? 0.5;
                        const mosaicIdx = this.getMosaicIndex(epoch, 0, availableOffsets.length, tension);
                        const targetOffset = availableOffsets[mosaicIdx];
                        
                        const sameOffsetPool = basePool.filter(ax => (ax.barOffset || 0) === targetOffset);
                        const freshLicks = sameOffsetPool.filter(ax => !this.sessionAxiomHistory.includes(ax.id));
                        
                        let selected = null;
                        if (freshLicks.length > 0) {
                            selected = freshLicks[this.random.nextInt(freshLicks.length)];
                        } else if (sameOffsetPool.length > 0) {
                            selected = sameOffsetPool[this.random.nextInt(sameOffsetPool.length)];
                        } else {
                            const anyFresh = basePool.filter(ax => !this.sessionAxiomHistory.includes(ax.id));
                            selected = anyFresh.length > 0 ? anyFresh[this.random.nextInt(anyFresh.length)] : basePool[this.random.nextInt(basePool.length)];
                        }

                        if (selected) {
                            this.currentTrackName = selected.compositionId;
                            this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                            this.currentPreferredInstrument = selected.preferredInstrument || null;
                            const cid = normalizeStr(selected.compositionId);
                            
                            const bassSibling = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                            if (bassSibling) {
                                this.currentBassTheme = { phrase: decompressCompactPhrase(bassSibling.phrase), startBar: epoch, endBar: epoch + (selected.bars || 4), id: bassSibling.id };
                            }

                            this.currentAccompAxioms = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano') || ax.role.toLowerCase().includes('harmony')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => ({ 
                                phrase: decompressCompactPhrase(ax.phrase), role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument 
                            }));

                            const baseBars = selected.bars || 4;
                            this.currentAxiomMaxTick = baseBars * TICKS_PER_BAR;
                            this.currentTheme = { phrase: mergeIdenticalNotes(decompressCompactPhrase(selected.phrase)), startBar: epoch, endBar: epoch + baseBars, id: selected.id };
                            this.soloistBusyUntilBar = epoch + baseBars;
                        }
                    }
                }
            }
        } else {
            this.currentTrackName = 'Algorithmic';
            this.soloistBusyUntilBar = epoch + 4;
        }
    }

    private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, targetOffsetBar: number): FractalEvent[] {
        if (!this.currentTheme) return [];
        const offset = targetOffsetBar * TICKS_PER_BAR;
        const rawBarNotes = this.currentTheme.phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({ ...n, t: n.t - offset }));
        const barNotes = this.applyMutationLogic(rawBarNotes, tension, this.seed + epoch);
        return barNotes.map(n => ({
            type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: n.t * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85, technique: 'swell',
            dynamics: 'p', phrasing: 'legato'
        }));
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, targetOffsetBar: number): FractalEvent[] {
        if (!this.currentBassTheme) return [];
        const offset = targetOffsetBar * TICKS_PER_BAR;
        const rawBarNotes = this.currentBassTheme.phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({ ...n, t: n.t - offset }));
        const barNotes = this.applyMutationLogic(rawBarNotes, tension, this.seed + epoch + 1);
        return barNotes.map(n => ({
            type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85, technique: 'pulse',
            dynamics: 'mf', phrasing: 'detached'
        }));
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, targetOffsetBar: number): FractalEvent[] {
        const offset = targetOffsetBar * TICKS_PER_BAR;
        const rawBarNotes = phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({ ...n, t: n.t - offset }));
        const barNotes = this.applyMutationLogic(rawBarNotes, tension, this.seed + epoch + 2);
        return barNotes.map(n => ({
            type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.45, technique: 'swell',
            dynamics: 'p', phrasing: 'legato'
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
        return [{
            type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + scale[this.random.nextInt(scale.length)]),
            time: 3 * TICK_TO_BEAT, duration: 2.5, weight: 0.65, technique: 'swell', dynamics: 'p', phrasing: 'legato'
        }];
    }

    private constrainBassOctave(n: number): number { let v = n; while (v > 47) v -= 12; while (v < 31) v += 12; return v; }
    private constrainAccompanimentOctave(n: number): number { let v = n; while (v > 83) v -= 12; while (v < 48) v += 12; return v; }
}
