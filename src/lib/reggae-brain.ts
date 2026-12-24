/**
 * @fileOverview Reggae Brain V42.6 — "Density Optimization".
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
import { DRUM_KITS } from './assets/drum-kits';
import { ShadowBassist } from './shadow-bassist';

const VARIETY_KICKS = ['drum_kick_reverb', 'drum_kick_pd20', 'drum_kick_pd23', 'drum_kick_quality'];

export class ReggaeBrain {
    private seed: number;
    private mood: Mood;
    private genre: Genre;
    private random: any;
    private useHeritage: boolean;

    private cloudAxioms: any[] = [];
    private activeAnchorId: string | null = null;
    private sessionAnchorId: string | null = null; 
    
    private currentTrackName: string = 'Algorithmic Dub';
    private currentNativeRoot: number | null = null;
    private currentPreferredInstrument: string | null = null;
    
    private currentAxiom: any[] = [];
    private currentAxiomMaxTick: number = 0;
    private currentBassAxiom: any[] = [];
    private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];

    private soloistBusyUntilBar: number = -1;
    private soloistRestingUntilBar: number = -1;
    private state: { lastMutationType: string; lastTension: number };
    private axiomStartEpoch: number = 0;

    private readonly MELODY_CEILING = 71;

    constructor(seed: number = 1337, mood: Mood = 'calm', genre: Genre = 'reggae', useHeritage: boolean = true) {
        this.seed = seed;
        this.mood = mood;
        this.genre = genre || 'reggae';
        this.useHeritage = useHeritage;
        this.random = this.createSeededRandom(seed);
        this.state = { lastMutationType: 'none', lastTension: 0.5 };
        // Инициализация
        this.currentAccompAxioms = [];
        this.currentAxiom = [];
        this.currentBassAxiom = [];
    }

    private createSeededRandom(seed: number) {
        let state = seed;
        const next = () => {
            state = (state * 1664525 + 1013904223) % Math.pow(2, 32);
            return state / Math.pow(2, 32);
        };
        return { next, nextInt: (max: number) => Math.floor(next() * max) };
    }

    private wrapMelody(midi: number): number {
        let v = midi;
        if (!isFinite(v) || isNaN(v)) return 60;
        while (v > this.MELODY_CEILING) v -= 12;
        while (v < 42) v += 12; 
        return v;
    }

    public updateCloudAxioms(axioms: any[], activeAnchorId: string | null, useHeritage: boolean, axiomHistory: string[], selectedCompositionIds?: string[]) {
        const wasEmpty = !this.cloudAxioms || this.cloudAxioms.length === 0;
        this.cloudAxioms = axioms || [];
        this.activeAnchorId = activeAnchorId ?? null;
        this.useHeritage = useHeritage ?? true;
        
        if (this.activeAnchorId === null) this.sessionAnchorId = null;

        if (wasEmpty && this.cloudAxioms.length > 0 && this.useHeritage) {
            this.soloistBusyUntilBar = -1;
        }
    }

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number): number {
        if (totalBars <= 0) return 0;
        const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
        return (Math.abs(epoch - startEpoch) + startOffset) % totalBars;
    }

    private calculateDataResolution(phrase: any[], declaredBars: number): number {
        if (!phrase || phrase.length === 0 || !declaredBars) return TICKS_PER_BAR;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        const rawRes = (maxT + 1) / declaredBars;
        if (rawRes <= 12.5) return 12;
        if (rawRes <= 24.5) return 24;
        return 48;
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): number | undefined {
        this.currentAxiom = []; this.currentBassAxiom = []; this.currentAccompAxioms = [];
        this.currentNativeRoot = null; this.currentPreferredInstrument = null;

        if (!this.useHeritage || !this.cloudAxioms || this.cloudAxioms.length === 0) return undefined;

        const poolToUse = this.cloudAxioms.filter(ax => ax && ax.ignored !== true);
        let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        
        let filteredPool: any[] = [];
        if (effectiveAnchor) {
            filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
        } else {
            filteredPool = poolToUse.filter(ax => {
                const axGenres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map((g: string) => String(g).toLowerCase());
                return axGenres.some((g: string) => ['reggae', 'dub', 'roots', 'ska'].includes(g));
            });
        }

        if (filteredPool.length > 0) {
            let basePool = filteredPool.filter(ax => String(ax.role || '').toLowerCase() === 'melody');
            if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role && String(ax.role).toLowerCase().includes('accomp'));

            if (basePool.length > 0) {
                if (!effectiveAnchor) {
                    const firstChoice = basePool[calculateMusiNum(this.seed, 13, 0, basePool.length)];
                    if (firstChoice) {
                        this.sessionAnchorId = normalizeStr(firstChoice.compositionId);
                        effectiveAnchor = this.sessionAnchorId;
                        filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
                        basePool = filteredPool.filter(ax => String(ax.role || '').toLowerCase() === 'melody' || String(ax.role || '').toLowerCase().includes('accomp'));
                    }
                }

                const maxDonorBars = Math.max(4, ...basePool.map(ax => (ax.barOffset || 0) + (ax.bars || 4)));
                const targetOffset = this.getMosaicIndex(epoch, 0, maxDonorBars);
                const sameOffsetPool = basePool.filter(ax => (ax.barOffset || 0) === targetOffset);
                let selected = sameOffsetPool.length > 0 ? sameOffsetPool[this.random.nextInt(sameOffsetPool.length)] : basePool[0];

                if (selected) {
                    this.currentTrackName = selected.compositionId;
                    this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                    this.currentPreferredInstrument = selected.preferredInstrument || null;

                    const baseBars = selected.bars || 4;
                    const rawPhrase = decompressCompactPhrase(selected.phrase);
                    this.currentAxiom = mergeIdenticalNotes(rawPhrase);

                    const cid = normalizeStr(selected.compositionId);
                    const bassSibling = poolToUse.find(ax => String(ax.role || '').toLowerCase() === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                    if (bassSibling) this.currentBassAxiom = decompressCompactPhrase(bassSibling.phrase);

                    this.currentAccompAxioms = poolToUse.filter(ax => ax.role && (String(ax.role).toLowerCase().includes('accomp') || String(ax.role).toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => ({
                        phrase: decompressCompactPhrase(ax.phrase),
                        role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument
                    }));

                    this.currentAxiomMaxTick = baseBars * this.calculateDataResolution(rawPhrase, baseBars);
                    this.axiomStartEpoch = epoch;
                    this.soloistBusyUntilBar = epoch + 4;
                    return selected.nativeBpm || undefined;
                }
            }
        }

        this.currentTrackName = 'Algorithmic Dub';
        this.soloistBusyUntilBar = epoch + 4;
        return undefined;
    }

    private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
        let notes = [...phrase];
        if (this.state.lastMutationType === 'inversion') notes = invertPhrase(notes);
        else if (this.state.lastMutationType === 'retrograde') notes = retrogradePhrase(notes);
        else if (this.state.lastMutationType === 'jitter') notes = applyRhythmicJitter(notes, seed);
        return notes;
    }

    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;
        this.state.lastTension = tension;

        if (navInfo.isPartTransition) {
            this.soloistBusyUntilBar = epoch;
        }

        if (epoch % 4 === 0) {
            const r = this.random.next();
            if (r < 0.25) this.state.lastMutationType = 'inversion';
            else if (r < 0.5) this.state.lastMutationType = 'retrograde';
            else if (r < 0.75) this.state.lastMutationType = 'jitter';
            else this.state.lastMutationType = 'none';
        }

        const isSoloistFree = epoch >= this.soloistBusyUntilBar;
        if (isSoloistFree && this.soloistRestingUntilBar <= epoch) {
            if (this.random.next() < 0.1 || tension < 0.15) this.soloistRestingUntilBar = epoch + 1; 
        }
        const isSoloistResting = epoch < this.soloistRestingUntilBar;

        let newBpm: number | undefined;
        if (isSoloistFree && !isSoloistResting) {
            newBpm = this.selectNextAxiom(navInfo, dna, epoch);
        }

        const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
        const resChord = { ...currentChord, rootNote: resRoot };
        const events: FractalEvent[] = [];
        const instrumentOverrides: Partial<InstrumentHints> = {};

        if (hints.drums) events.push(...this.renderDynamicReggaeDrums(epoch, tension, DRUM_KITS.reggae.standard));

        const ensembleTotalBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const ensembleAnchor = this.axiomStartEpoch || 0;
        const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, ensembleTotalBars);

        let accompEvents: FractalEvent[] = [];
        // #ЗАЧЕМ: ПЛАН №17.26. Повышение плотности до 65% для лучшего заполнения пространства на мобильных.
        if (!isSoloistResting && this.random.next() <= 0.65) {
            const useMono = this.random.next() < 0.85; 

            this.currentAccompAxioms.forEach(ax => {
                const role = String(ax.role || '').toLowerCase();
                const isPiano = role.includes('piano');
                if (isPiano && this.random.next() > 0.4) return;

                let target: InstrumentPart | null = isPiano ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : (role.includes('harmony') ? 'harmony' : null));
                if (target && (hints as any)[target]) {
                    const layer = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, ensembleAnchor, mosaicBar);
                    
                    if (useMono && layer.length > 1) {
                        const rootOnly = layer.sort((a,b) => a.note - b.note).slice(0, 1);
                        accompEvents.push(...rootOnly);
                    } else {
                        accompEvents.push(...layer);
                    }
                    
                    if (ax.preferredInstrument) instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'reggae');
                }
            });
            if (accompEvents.length === 0 && hints.accompaniment) {
                accompEvents.push(...this.renderJazzDubSkank(epoch, resChord, tension));
            }
        }
        events.push(...accompEvents);

        if (hints.melody && !isSoloistResting) {
            if (this.currentAxiom.length > 0) {
                const m = this.renderHeritageMelody(epoch, resChord, tension, ensembleAnchor, mosaicBar);
                if (this.currentPreferredInstrument) instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'reggae');
                events.push(...m);
            } else {
                events.push(...this.renderGapFiller(epoch, resChord, tension));
            }
        }

        if (hints.bass) {
            const hBass = (this.currentBassAxiom?.length > 0) ? this.renderHeritageBass(epoch, resChord, tension, ensembleAnchor, mosaicBar) : [];
            const gBass = this.renderGenerativeBass(epoch, resChord, tension);
            const finalBass = ShadowBassist.render(accompEvents, hBass, gBass, (n) => this.constrainBassOctave(n));
            events.push(...finalBass);
        }

        events.push(...this.renderAtmosphericEvents(epoch, tension));
        return { events, tension, trackName: this.currentTrackName, instrumentOverrides, activeAxioms: { melody: isSoloistResting ? 'Breath' : this.currentTrackName, ensemble: 'Sibling Link' } };
    }

    private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentAxiom || this.currentAxiom.length === 0) return [];
        
        let phrase = this.applyMutationLogic(this.currentAxiom, tension, this.seed + ensembleAnchor);
        const resolution = this.calculateDataResolution(phrase, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const offset = Math.abs(mosaicBar) * resolution;
        const scaleFactor = TICKS_PER_BAR / resolution;

        const barNotes = phrase.filter(n => n.t >= offset && n.t < offset + resolution);
        const goldenTicks = [0, 3, 6, 9].map(t => t * (resolution / 12));

        return barNotes.map(n => {
            const relativeTick = n.t - offset;
            const isGolden = goldenTicks.some(gt => Math.abs(relativeTick - gt) < 0.1);
            
            let weight = isGolden ? 1.1 : 0.85;
            let durationScale = isGolden ? 2.5 : 1.0;

            return {
                type: 'melody', 
                note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
                time: relativeTick * scaleFactor * TICK_TO_BEAT, 
                duration: n.d * scaleFactor * TICK_TO_BEAT * durationScale, 
                weight, 
                technique: (n.tech === 'vb' || isGolden ? 'vb' : 'pick') as Technique, 
                dynamics: isGolden ? 'f' : 'mf' as Dynamics, 
                phrasing: 'legato' as Phrasing,
                params: { attack: isGolden ? 0.005 : 0.02, release: 3.5 }
            };
        });
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentBassAxiom || this.currentBassAxiom.length === 0) return [];
        let phrase = this.applyMutationLogic(this.currentBassAxiom, tension, this.seed + ensembleAnchor + 5);
        const resolution = this.calculateDataResolution(phrase, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const offset = Math.abs(mosaicBar) * resolution;
        const scaleFactor = TICKS_PER_BAR / resolution;

        return phrase.filter(n => n.t >= offset && n.t < offset + resolution).map(n => ({
            type: 'bass', 
            note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * scaleFactor * TICK_TO_BEAT, 
            duration: n.d * scaleFactor * TICK_TO_BEAT, 
            weight: 1.0,
            technique: 'pulse' as Technique, dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing,
            params: { attack: 0.005 }
        }));
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
        if (!phrase || phrase.length === 0) return [];
        let mutated = this.applyMutationLogic(phrase, tension, this.seed + ensembleAnchor + 10);
        const resolution = this.calculateDataResolution(mutated, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const offset = Math.abs(mosaicBar) * resolution;
        const scaleFactor = TICKS_PER_BAR / resolution;

        const isAccomp = type === 'accompaniment' || type === 'harmony' || type === 'pianoAccompaniment';

        return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => {
            const tickInBar = n.t - offset;
            const isGolden = [0, 3, 6, 9].includes(Math.round(tickInBar * (12/resolution)));

            // #ЗАЧЕМ: Ultra-Sieve (0.80).
            if (isAccomp && !isGolden && this.random.next() < 0.80) return null;

            return {
                type, 
                note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
                time: tickInBar * scaleFactor * TICK_TO_BEAT, 
                duration: n.d * scaleFactor * TICK_TO_BEAT, 
                weight: 0.85,
                technique: (tension > 0.6 ? 'hit' : 'swell') as Technique, 
                dynamics: 'mf' as Dynamics, 
                phrasing: 'legato' as Phrasing,
                params: { attack: 0.1, release: 1.2 }
            };
        }).filter(Boolean) as FractalEvent[];
    }

    private renderDynamicReggaeDrums(epoch: number, tension: number, kit: any): FractalEvent[] {
        const events: FractalEvent[] = [];
        const kickWeight = tension > 0.7 ? 1.4 : 1.15;
        
        if (tension < 0.45) {
            events.push({ type: kit.kick[0], note: 36, time: 6 * TICK_TO_BEAT, duration: 0.1, weight: kickWeight, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing });
            events.push({ type: kit.snare[0], note: 38, time: 6 * TICK_TO_BEAT, duration: 0.1, weight: 1.2, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing });
        } else if (tension < 0.75) {
            [0, 6].forEach(t => events.push({ type: kit.kick[0], note: 36, time: t * TICK_TO_BEAT, duration: 0.1, weight: kickWeight, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing }));
            events.push({ type: kit.snare[0], note: 38, time: 6 * TICK_TO_BEAT, duration: 0.1, weight: 1.2, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing });
        } else {
            [0, 3, 6, 9].forEach(t => events.push({ type: kit.kick[0], note: 36, time: t * TICK_TO_BEAT, duration: 0.1, weight: kickWeight, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing }));
            events.push({ type: kit.snare[0], note: 38, time: 6 * TICK_TO_BEAT, duration: 0.1, weight: 1.2, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing });
        }

        [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].forEach(t => {
            const isOffbeat = (Math.floor(t * 10) % 30 !== 0); 
            events.push({ 
                type: kit.hihat[0], 
                note: 42, 
                time: t * TICK_TO_BEAT, 
                duration: 0.1, 
                weight: isOffbeat ? 0.7 : 0.4, 
                technique: 'hit' as Technique, 
                dynamics: 'p' as Dynamics, 
                phrasing: 'staccato' as Phrasing 
            });
        });

        return events;
    }

    private renderJazzDubSkank(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12;
        const intervals = chord.chordType === 'minor' ? [0, 3, 7, 10] : [0, 4, 7, 11];
        const events: FractalEvent[] = [];
        const useMono = this.random.next() < 0.7; 

        [3, 9].forEach(t => {
            intervals.forEach((i, idx) => {
                if (useMono && idx > 0) return;
                events.push({
                    type: 'accompaniment', note: this.constrainAccompanimentOctave(root + i),
                    time: t * TICK_TO_BEAT, duration: 0.15, weight: 0.95, technique: 'hit' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing
                });
            });
        });
        return events;
    }

    private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12;
        const scale = [0, 3, 5, 7, 10];
        return [0, 6].map(t => ({
            type: 'melody', note: this.wrapMelody(root + scale[calculateMusiNum(epoch + t, 11, this.seed, scale.length)]),
            time: t * TICK_TO_BEAT, duration: 1.5 * TICK_TO_BEAT, weight: 1.1, technique: 'pick' as Technique,
            dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing, params: { attack: 0.01, release: 2.5 }
        }));
    }

    private renderGenerativeBass(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = this.constrainBassOctave(chord.rootNote - 12);
        const scale = [0, 3, 5, 7, 10];
        const patternIdx = calculateMusiNum(epoch, 3, this.seed, 2);
        const notes: any[] = [];
        
        if (patternIdx === 0) {
            notes.push({ t: 1.5, n: root });
            notes.push({ t: 4.5, n: root + scale[1] });
            notes.push({ t: 6, n: root + scale[2] });
            notes.push({ t: 9, n: root });
        } else {
            notes.push({ t: 3, n: root });
            notes.push({ t: 6, n: root + 7 });
            notes.push({ t: 7.5, n: root + 10 });
        }
        
        return notes.map(p => ({
            type: 'bass', note: this.constrainBassOctave(p.n),
            time: p.t * TICK_TO_BEAT, duration: 0.6 * TICK_TO_BEAT, weight: 1.0, 
            technique: 'pulse' as Technique, dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        if (this.random.next() < 0.05) { 
            events.push({ 
              type: 'sparkles', note: 60, time: this.random.next() * 3.5, duration: 4.0, weight: 0.8, technique: 'hit' as Technique, 
              dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing
            });
        }
        return events;
    }

    private phraseBarCount(phrase: any[]): number { 
        if (!phrase || phrase.length === 0) return 4;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        return Math.max(1, Math.floor(maxT / TICKS_PER_BAR) + 1); 
    }
    private constrainBassOctave(n: number): number { 
        let v = n; 
        if (!isFinite(v)) return 36;
        while (v > 47) v -= 12; 
        while (v < 31) v += 12; 
        return v; 
    }
    private constrainAccompanimentOctave(note: number): number { 
        let n = note; 
        if (!isFinite(n)) return 48;
        while (n > 71) n -= 12; 
        while (n < 48) n += 12; 
        return n; 
    }
}
