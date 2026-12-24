/**
 * @fileOverview Psybient Brain V44.5 — "Density Optimization".
 * #ЗАЧЕМ: ПЛАН №17.26. Повышение плотности аккомпанемента для мобильных до 65%.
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
import type { Technique, Dynamics, Phrasing } from '@/types/fractal';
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
import { ShadowBassist } from './shadow-bassist';

const VARIETY_KICKS = ['drum_kick_reverb', 'drum_kick_pd20', 'drum_kick_pd23', 'drum_kick_quality'];

class SeededRNG {
  private state: number;
  constructor(seed: number) { this.state = seed; }
  next(): number {
    this.state = (this.state * 1664525 + 1013904223) % Math.pow(2, 32);
    return this.state / Math.pow(2, 32);
  }
  nextInt(max: number): number { 
      if (max <= 0) return 0;
      return Math.floor(this.next() * max); 
  }
  chance(p: number): boolean { return this.next() < p / 100; }
}

export class PsybientBrain {
    private seed: number;
    private mood: Mood;
    private genre: Genre;
    private random: any;
    private useHeritage: boolean;
    
    public enableSfx: boolean = true;
    public enableSparkles: boolean = true;

    private cloudAxioms: any[] = [];
    private activeAnchorId: string | null = null;
    private sessionAnchorId: string | null = null; 

    private currentTrackName: string = 'Psybient Odyssey';
    private currentNativeRoot: number | null = null;
    private currentPreferredInstrument: string | null = null;
    
    private currentAxiom: any[] = [];
    private currentAxiomMaxTick: number = 0;
    private currentBassAxiom: any[] = [];
    private currentAccompAxioms: any[] = [];

    private soloistBusyUntilBar: number = -1;
    private currentMutationType: string = 'none';
    private sessionAxiomHistory: string[] = [];

    private readonly MELODY_CEILING = 71;

    constructor(seed: number = 1337, mood: Mood = 'dreamy', genre: Genre = 'psybient', useHeritage: boolean = true) {
        this.seed = seed;
        this.mood = mood;
        this.genre = genre || 'psybient';
        this.useHeritage = useHeritage;
        this.random = this.createSeededRandom(seed);
        // Инициализация
        this.currentAxiom = [];
        this.currentBassAxiom = [];
        this.currentAccompAxioms = [];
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
        if (!isFinite(v) || isNaN(v)) return 60;
        while (v > this.MELODY_CEILING) v -= 12;
        while (v < 48) v += 12;
        return v;
    }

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

    private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
        let notes = [...phrase];
        if (this.currentMutationType === 'inversion') notes = invertPhrase(notes);
        else if (this.currentMutationType === 'retrograde') notes = retrogradePhrase(notes);
        else if (this.currentMutationType === 'jitter') notes = applyRhythmicJitter(notes, seed);
        return notes;
    }

    private getMosaicIndex(epoch: number, totalBars: number): number {
        if (totalBars <= 0) return 0;
        const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
        return (Math.abs(epoch - startOffset) + startOffset) % totalBars;
    }

    private phraseBarCount(phrase: any[]): number {
        if (!phrase || phrase.length === 0) return 1;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        return Math.max(1, Math.ceil((maxT + 1) / TICKS_PER_BAR));
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): number | undefined {
        if (!this.useHeritage || this.cloudAxioms.length === 0) return undefined;

        const poolToUse = this.cloudAxioms.filter(ax => ax.ignored !== true);
        let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        
        let filteredPool = effectiveAnchor 
            ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => {
                const axGenres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map(g => String(g).toLowerCase());
                return axGenres.some(g => ['psybient', 'trance', 'downtempo', 'neurospace'].includes(String(g).toLowerCase()));
            });

        if (filteredPool.length > 0) {
            if (!effectiveAnchor) {
                const firstPick = filteredPool[calculateMusiNum(this.seed + epoch, 17, 0, filteredPool.length)];
                if (firstPick) {
                    this.sessionAnchorId = normalizeStr(firstPick.compositionId);
                    effectiveAnchor = this.sessionAnchorId;
                    filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
                }
            }

            let melodyPool = filteredPool.filter(ax => String(ax.role || '').toLowerCase() === 'melody');
            if (melodyPool.length === 0) melodyPool = filteredPool.filter(ax => ax.role && String(ax.role || '').toLowerCase().includes('accomp'));

            if (melodyPool.length > 0) {
                const selected = melodyPool.find(ax => !this.sessionAxiomHistory.includes(ax.id)) || melodyPool[0];

                if (selected) {
                    this.sessionAxiomHistory.push(selected.id);
                    this.currentTrackName = selected.compositionId;
                    this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                    this.currentPreferredInstrument = selected.preferredInstrument || null;

                    const rawPhrase = decompressCompactPhrase(selected.phrase);
                    this.currentAxiom = mergeIdenticalNotes(rawPhrase);
                    const actualBars = this.phraseBarCount(this.currentAxiom);

                    const cid = normalizeStr(selected.compositionId);
                    const bassSibling = poolToUse.find(ax => String(ax.role || '').toLowerCase() === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                    if (bassSibling) this.currentBassAxiom = decompressCompactPhrase(bassSibling.phrase);

                    this.currentAccompAxioms = poolToUse.filter(ax => ax.role && (String(ax.role).toLowerCase().includes('accomp') || String(ax.role).toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => ({
                        phrase: decompressCompactPhrase(ax.phrase),
                        role: ax.role, id: ax.id
                    }));

                    this.currentAxiomMaxTick = actualBars * TICKS_PER_BAR;
                    this.soloistBusyUntilBar = epoch + 4;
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
        const instrumentOverrides: Partial<InstrumentHints> = {};

        if (hints.drums) events.push(...this.renderVariedTranceBeat(epoch, tension));

        const totalTrackBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const ensembleAnchor = this.axiomStartEpoch || 0;
        const mosaicBar = this.getMosaicIndex(epoch, totalTrackBars);

        let accompEvents: FractalEvent[] = [];
        // #ЗАЧЕМ: ПЛАН №17.26. Повышение плотности до 65% для лучшего заполнения пространства на мобильных.
        if (this.random.next() <= 0.65) {
            const useMono = this.random.next() < 0.85; 

            this.currentAccompAxioms.forEach(ax => {
                const role = String(ax.role || '').toLowerCase();
                const isPiano = role.includes('piano');
                if (isPiano && this.random.next() > 0.6) return;

                let target: InstrumentPart | null = isPiano ? 'pianoAccompaniment' : 'accompaniment';
                if (target && (hints as any)[target]) {
                    const layer = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, ensembleAnchor, mosaicBar);
                    
                    if (useMono && layer.length > 1) {
                        const rootOnly = layer.sort((a,b) => a.note - b.note).slice(0, 1);
                        accompEvents.push(...rootOnly);
                    } else {
                        accompEvents.push(...layer);
                    }
                }
            });
        }
        events.push(...accompEvents);

        if (hints.bass) {
            const hBass = this.currentBassAxiom?.length > 0 ? this.renderHeritageLayer(resChord, epoch, this.currentBassAxiom, 'bass', tension, mosaicBar) : [];
            const gBass = this.renderGenerativeBass(resChord);
            const finalBass = ShadowBassist.render(accompEvents, hBass, gBass, (n) => this.constrainBassOctave(n), navInfo, resChord.rootNote, 'psybient');
            events.push(...finalBass);
        }

        if (hints.melody) {
            if (this.currentPreferredInstrument) {
                instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'psybient');
            }
            if (this.currentAxiom?.length > 0) {
                events.push(...this.renderHeritageLayer(resChord, epoch, this.currentAxiom, 'melody', tension, mosaicBar));
            }
        }

        if (hints.harmony) {
            if (calculateMusiNum(epoch, 13, this.seed, 10) < 3) {
                const hTimbre = this.random.next() < 0.5 ? 'guitarChords' : 'violin';
                instrumentOverrides.harmony = hTimbre;
                const harmonyEvents = this.renderDerivativeHarmony(resChord, hTimbre);
                events.push(...harmonyEvents);
            }
        }

        events.push(...this.renderAtmosphericEvents(epoch, tension));

        return { events, tension, trackName: this.currentTrackName, activeAxioms: { ensemble: 'Shadow Psychill' }, instrumentOverrides };
    }

    private renderDerivativeHarmony(chord: GhostChord, timbre: string): FractalEvent[] {
        const note = this.wrapMelody(chord.rootNote + 12);
        return [{
            type: 'harmony',
            note: note,
            time: 0,
            duration: 4.0,
            weight: 0.35,
            technique: 'hit' as Technique,
            dynamics: 'p' as Dynamics,
            phrasing: 'legato' as Phrasing
        }];
    }

    private renderVariedTranceBeat(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        let kickType = 'drum_kick_reso';
        if ((epoch % 16) >= 14) kickType = VARIETY_KICKS[calculateMusiNum(this.seed, 11, epoch, VARIETY_KICKS.length)];
        [0, 3, 6, 9].forEach(t => events.push({ type: kickType as any, note: 36, time: t * TICK_TO_BEAT, duration: 0.2, weight: 1.1, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing }));
        [3, 9].forEach(t => events.push({ type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.2, weight: 1.0, technique: 'hit' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing }));
        
        const subdivisions = [1.5, 4.5, 7.5, 10.5]; 
        subdivisions.forEach(t => {
            if (this.random.next() < 0.3 + (tension * 0.4)) {
                const isTube = this.random.next() > 0.6; 
                const idNum = (calculateMusiNum(epoch + Math.floor(t), 17, this.seed, isTube ? 10 : 15) + 1).toString().padStart(3, '0');
                const type = isTube ? `drum_tube-${idNum}` : `drum_perc-${idNum}`;

                events.push({
                    type: type as any,
                    note: 60,
                    time: t * TICK_TO_BEAT,
                    duration: 0.1,
                    weight: 0.35 + (this.random.next() * 0.25),
                    technique: 'hit' as Technique,
                    dynamics: 'mf' as Dynamics,
                    phrasing: 'staccato' as Phrasing,
                    pan: (this.random.next() * 0.6 - 0.3)
                });
            }
        });

        return events;
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, mosaicBar: number): FractalEvent[] {
        if (!phrase || phrase.length === 0) return [];
        let mutated = this.applyMutationLogic(phrase, tension, this.seed + epoch);
        const localBarCount = this.phraseBarCount(mutated);
        const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;
        
        const isAccomp = type === 'accompaniment' || type === 'harmony' || type === 'pianoAccompaniment';

        return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => {
            const tickInBar = n.t - offset;
            const isGolden = [0, 3, 6, 9].includes(tickInBar);

            // #ЗАЧЕМ: Ultra-Sieve (0.80).
            if (isAccomp && !isGolden && this.random.next() < 0.80) return null;

            return {
                type, note: type === 'bass' ? this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)) : this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
                time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: type === 'bass' ? 0.9 : (type === 'melody' ? 1.1 : 0.45),
                technique: (type === 'melody' ? 'swell' : 'hit') as Technique, dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing,
                params: { attack: (type === 'melody' ? 0.01 : 0.5), release: 1.5 }
            };
        }).filter(Boolean) as FractalEvent[];
    }

    private renderGenerativeBass(chord: GhostChord): FractalEvent[] {
        const root = this.constrainBassOctave(chord.rootNote - 12);
        return [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].map(t => ({
            type: 'bass', note: root, time: t * TICK_TO_BEAT, duration: 0.25, weight: 0.9,
            technique: 'pulse' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
        }));
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        
        if (this.random.next() < 0.40) {
            events.push({
                type: 'sfx' as any, note: 60, time: this.random.next() * 3, duration: 4.0, weight: 1.0, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato',
                params: { rules: { categories: [{ name: 'laser', weight: 0.9 }, { name: 'voice', weight: 0.1 }] } }
            });
        }

        if (epoch % 2 === 0 && this.random.next() < 0.85) {
            events.push({
                type: 'sparkles' as any, note: 60, time: this.random.next() * 3.5, duration: 4.0, weight: 0.8, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato'
            });
        }
        
        return events;
    }

    private constrainBassOctave(n: number): number { 
        let v = n; 
        if (!isFinite(v)) return 36;
        while (v > 45) v -= 12; 
        while (v < 28) v += 12; 
        return v; 
    }
}
