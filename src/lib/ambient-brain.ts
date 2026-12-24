/**
 * @fileOverview Ambient Brain V135.5 — "Orchestra Diet Protocol v2".
 * #ЗАЧЕМ: Реализация ПЛАНА №2.99. Deep Gating & Mono Sieve.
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
import { ShadowBassist } from './shadow-bassist';

export interface AmbientBrainConfig {
    activeAnchorId?: string | null;
    useHeritage?: boolean;
    cloudAxioms?: any[];
    selectedCompositionIds?: string[];
    activeAnchorRoot?: number | null;
    isImprovising?: boolean;
}

export class AmbientBrain {
    private seed: number = 0;
    private mood: Mood = 'calm';
    private genre: Genre = 'ambient';
    private config: AmbientBrainConfig = {};
    private random: { next: () => number; nextInt: (max: number) => number; };

    private sessionAnchorId: string | null = null;
    private currentTrackName: string = 'Space Odyssey';
    private currentMutationType: string = 'none';
    
    private currentMelodyAxiom: { phrase: any[], id: string, bars: number, preferredInstrument?: string } | null = null;
    private currentBassAxiom: { phrase: any[], id: string } | null = null;
    private currentAccompAxioms: any[] = [];
    private currentAxiomMaxTick: number = 64;

    private microTransposition: number = 0;
    private sessionAxiomHistory: string[] = [];
    private soloistBusyUntilBar: number = 0;
    private activeHarmonyInstrument: 'violin' | 'guitarChords' = 'guitarChords';
    private axiomStartEpoch: number = 0;

    constructor(seed: number = 1337, mood: Mood = 'calm', genre: Genre = 'ambient', useHeritage: boolean = true) {
        this.random = this.createSeededRandom(seed);
        this.seed = seed;
        this.mood = mood;
        this.genre = genre;
        this.config = { useHeritage, cloudAxioms: [], selectedCompositionIds: [] };
        // Принудительная инициализация массивов для предотвращения TypeError: forEach of undefined
        this.currentAccompAxioms = [];
        this.currentAxiom = [];
    }

    private createSeededRandom(seed: number) {
        let s = seed;
        return {
            next: () => { s = (s * 9301 + 49297) % 233280; return s / 233280; },
            nextInt: (max: number) => { s = (s * 9301 + 49297) % 233280; return Math.floor((s / 233280) * max); }
        };
    }

    public updateCloudAxioms(axioms: any[], activeAnchorId: string | null, useHeritage: boolean, axiomHistory: string[], selectedCompositionIds?: string[]) {
        this.config.cloudAxioms = axioms || [];
        this.config.activeAnchorId = activeAnchorId ?? null;
        this.config.useHeritage = useHeritage ?? true;
        this.sessionAxiomHistory = axiomHistory || [];
        this.config.selectedCompositionIds = selectedCompositionIds || [];
        if (this.config.activeAnchorId === null) this.sessionAnchorId = null;
        if (this.config.cloudAxioms.length > 0 && this.config.useHeritage) this.soloistBusyUntilBar = -1;
    }

    private wrapMelody(midi: number): number {
        let note = midi;
        if (!isFinite(note)) return 60;
        while (note < 48) note += 12;
        while (note > 84) note -= 12;
        return note;
    }

    private constrainBassOctave(midi: number): number {
        let note = midi;
        if (!isFinite(note)) return 36;
        while (note < 28) note += 12;
        while (note > 48) note -= 12;
        return note;
    }

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number): number {
        if (totalBars <= 0) return 0;
        const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
        return (Math.abs(epoch - startEpoch) + startOffset) % totalBars;
    }

    private phraseBarCount(phrase: any[]): number { 
        if (!phrase || phrase.length === 0) return 4;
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

    private selectNextAxioms(epoch: number) {
        if (!this.config.useHeritage || !this.config.cloudAxioms || this.config.cloudAxioms.length === 0) return;
        
        this.currentMelodyAxiom = null;
        this.currentBassAxiom = null;
        this.currentAccompAxioms = [];

        const poolToUse = this.config.cloudAxioms.filter(ax => ax && ax.ignored !== true);
        let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        
        let filteredPool = effectiveAnchor ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).includes('ambient'));

        if (filteredPool.length > 0) {
            let basePool = filteredPool.filter(ax => ax.role === 'melody');
            if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role && ax.role.toLowerCase().includes('accomp'));
            
            if (basePool.length > 0) {
                if (!effectiveAnchor) {
                    const firstChoice = basePool[calculateMusiNum(this.seed, 17, 0, basePool.length)];
                    if (firstChoice) {
                        this.sessionAnchorId = normalizeStr(firstChoice.compositionId);
                        effectiveAnchor = this.sessionAnchorId;
                        filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
                    }
                }
                const selected = filteredPool.find(ax => !this.sessionAxiomHistory.includes(ax.id)) || filteredPool[0];
                if (selected) {
                    this.sessionAxiomHistory.push(selected.id);
                    this.currentTrackName = selected.compositionId;
                    const cid = normalizeStr(selected.compositionId);
                    
                    const mPhrase = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
                    this.currentMelodyAxiom = { ...selected, phrase: mPhrase };
                    const actualBars = selected.bars || this.phraseBarCount(mPhrase);
                    
                    const bass = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                    this.currentBassAxiom = bass ? { ...bass, phrase: decompressCompactPhrase(bass.phrase), id: bass.id } : null;
                    
                    this.currentAccompAxioms = poolToUse.filter(ax => (ax.role && (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano'))) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset)
                        .map(ax => ({ ...ax, phrase: decompressCompactPhrase(ax.phrase) }));
                    
                    this.currentAxiomMaxTick = actualBars * TICKS_PER_BAR;
                    this.axiomStartEpoch = epoch;
                    this.soloistBusyUntilBar = epoch + 4; 
                }
            }
        }
    }

    public generateBar(epoch: number, resChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.3;
        if (epoch >= this.soloistBusyUntilBar) this.selectNextAxioms(epoch);

        if (epoch % 4 === 0) {
            const r = this.random.next();
            if (r < 0.2) this.currentMutationType = 'inversion';
            else if (r < 0.4) this.currentMutationType = 'retrograde';
            else if (r < 0.6) this.currentMutationType = 'jitter';
            else this.currentMutationType = 'none';
        }

        const events: FractalEvent[] = [];
        const instrumentOverrides: Partial<InstrumentHints> = {};

        const ensembleTotalBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const ensembleAnchor = this.axiomStartEpoch || 0;
        const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, ensembleTotalBars);

        let accompEvents: FractalEvent[] = [];
        // #ЗАЧЕМ: ПЛАН №2.99. Deep Gating (0.35) — аккомпанемент играет реже.
        if (this.random.next() <= 0.35) {
            const useMono = this.random.next() < 0.85; 

            this.currentAccompAxioms.forEach(ax => {
                const role = String(ax.role || '').toLowerCase();
                if (role.includes('piano') && this.random.next() > 0.4) return;

                let target: InstrumentPart = role.includes('piano') ? 'pianoAccompaniment' : 'accompaniment';
                if (hints[target]) {
                    const layer = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, ensembleAnchor, mosaicBar);
                    
                    if (useMono && layer.length > 1) {
                        const rootOnly = layer.sort((a,b) => a.note - b.note).slice(0, 1);
                        accompEvents.push(...rootOnly);
                    } else {
                        accompEvents.push(...layer);
                    }

                    if (ax.preferredInstrument) instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'ambient');
                }
            });
        }
        events.push(...accompEvents);

        if (hints.bass) {
            const hBass = this.currentBassAxiom ? this.renderHeritageLayer(resChord, epoch, this.currentBassAxiom.phrase, 'bass', tension, ensembleAnchor, mosaicBar) : [];
            const gBass = this.renderPulsatingBass(resChord);
            const finalBass = ShadowBassist.render(accompEvents, hBass, gBass, (n) => this.constrainBassOctave(n), navInfo, resChord.rootNote, 'ambient');
            events.push(...finalBass);
        }

        if (hints.melody && this.currentMelodyAxiom) {
            if (this.currentMelodyAxiom.preferredInstrument) {
                instrumentOverrides.melody = resolveSemanticTimbre(this.currentMelodyAxiom.preferredInstrument, tension, 'melody', 'ambient');
            }
            events.push(...this.renderHeritageLayer(resChord, epoch, this.currentMelodyAxiom.phrase, 'melody', tension, ensembleAnchor, mosaicBar));
        }

        if (hints.harmony) {
            if (calculateMusiNum(epoch, 13, this.seed, 10) < 3) {
                this.activeHarmonyInstrument = this.random.next() < 0.5 ? 'guitarChords' : 'violin';
                instrumentOverrides.harmony = this.activeHarmonyInstrument;
                const hEvents = this.renderDerivativeHarmony(resChord, epoch, this.activeHarmonyInstrument);
                events.push(...hEvents);
            }
        }

        events.push(...this.renderGenerativePercussion(epoch, tension));
        events.push(...this.renderAtmosphericEvents(epoch, tension));

        return { events, tension, trackName: this.currentTrackName, instrumentOverrides, activeAxioms: { ensemble: 'Shadow Ambient' } };
    }

    private renderGenerativePercussion(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        const percCount = calculateMusiNum(epoch, 7, this.seed, 3) + 1; 
        for (let i = 0; i < percCount; i++) {
            if (this.random.next() < 0.35 + (tension * 0.25)) {
                const isTube = this.random.next() > 0.5;
                const idNum = (calculateMusiNum(epoch + i, 13, this.seed, isTube ? 10 : 15) + 1).toString().padStart(3, '0');
                const type = isTube ? `drum_tube-${idNum}` : `drum_perc-${idNum}`;

                events.push({
                    type: type as any,
                    note: 60,
                    time: this.random.next() * 4,
                    duration: 0.1,
                    weight: 0.2 + (this.random.next() * 0.2),
                    technique: 'hit' as Technique,
                    dynamics: 'p' as Dynamics,
                    phrasing: 'staccato' as Phrasing,
                    pan: (this.random.next() * 2 - 1)
                });
            }
        }
        return events;
    }

    private renderDerivativeHarmony(currentChord: GhostChord, epoch: number, timbre: 'violin' | 'guitarChords'): FractalEvent[] {
        const note = this.constrainAccompanimentOctave(currentChord.rootNote + 12);
        return [{
            type: 'harmony', note: note, time: 0, duration: 4.0, weight: 0.35, technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing
        }];
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
        let mutated = this.applyMutationLogic(phrase, tension, this.seed + ensembleAnchor);
        const localBarCount = this.phraseBarCount(mutated);
        const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;
        
        const isAccomp = type === 'accompaniment' || type === 'harmony' || type === 'pianoAccompaniment';

        return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => {
            const tickInBar = n.t - offset;
            const isGolden = [0, 3, 6, 9].includes(tickInBar);

            // #ЗАЧЕМ: ПЛАН №2.99. Ultra-Sieve (0.80) — аккомпанемент только на сильных долях.
            if (isAccomp && !isGolden && this.random.next() < 0.80) return null;

            return {
                type, note: type === 'bass' ? this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)) : this.constrainAccompanimentOctave(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
                time: tickInBar * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85,
                technique: (type === 'melody' ? 'pick' : 'swell') as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
                params: { attack: (type === 'melody' ? 0.01 : 0.5), release: 2.5 }
            };
        }).filter(Boolean) as FractalEvent[];
    }

    private renderPulsatingBass(chord: GhostChord): FractalEvent[] {
        return [{ type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12), time: 0, duration: 4.0, weight: 0.7, technique: 'swell' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing }];
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        if (this.random.next() < 0.08) {
            events.push({
                type: 'sfx' as any, note: 60, time: this.random.next() * 3, duration: 5.0, weight: 0.4, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato',
                params: { rules: { categories: [{ name: 'sweep', weight: 0.6 }, { name: 'texture', weight: 0.39 }, { name: 'voice', weight: 0.01 }] } }
            });
        }
        if (this.random.next() < 0.25) {
            const sparkleCount = calculateMusiNum(epoch, 17, this.seed, 3) + 3;
            for (let i = 0; i < sparkleCount; i++) {
                events.push({
                    type: 'sparkles' as any, note: 60 + i, time: i * 0.8, duration: 3.0, weight: 0.75, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato'
                });
            }
        }
        return events;
    }

    private constrainAccompanimentOctave(n: number): number { 
        let v = n; 
        if (!isFinite(v)) return 60;
        while (v > 71) v -= 12; 
        while (v < 48) v += 12; 
        return v; 
    }
}
