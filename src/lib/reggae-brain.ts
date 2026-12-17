/**
 * @fileOverview Reggae Brain V38.2 — "Elastic Resolution & Mutation Protocol".
 * #ЗАЧЕМ: Поддержка аксиом с высоким разрешением и активация мутаций.
 * #ЧТО: Ре-маппинг в 12/8 и исправление регистра ролей.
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
    
    private currentTheme: { phrase: any[], startBar: number, endBar: number, id: string, offset: number, resolution: number } | null = null;
    private currentAxiomMaxTick: number = 0;
    private currentBassAxiom: any[] = [];
    private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];

    private soloistBusyUntilBar: number = -1;
    private soloistRestingUntilBar: number = -1;
    private currentMutationType: string = 'none';

    private readonly MELODY_CEILING = 71;

    constructor(seed: number = 1337, mood: Mood = 'calm', genre: Genre = 'reggae', useHeritage: boolean = true) {
        this.seed = seed;
        this.mood = mood;
        this.genre = genre || 'reggae';
        this.useHeritage = useHeritage;
        this.random = this.createSeededRandom(seed);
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
        if (isNaN(v)) return 60;
        while (v > this.MELODY_CEILING) v -= 12;
        while (v < 42) v += 12; 
        return v;
    }

    public updateCloudAxioms(axioms: any[], activeAnchorId?: string | null, useHeritage?: boolean, axiomHistory?: string[]) {
        this.cloudAxioms = axioms || [];
        if (activeAnchorId) {
            this.sessionAnchorId = normalizeStr(activeAnchorId);
            this.activeAnchorId = activeAnchorId;
        }
        if (useHeritage !== undefined) this.useHeritage = useHeritage;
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

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number): number {
        if (totalBars <= 0) return 0;
        return (epoch - startEpoch) % totalBars;
    }

    private calculateDataResolution(phrase: any[], declaredBars: number): number {
        if (!phrase || phrase.length === 0 || !declaredBars) return TICKS_PER_BAR;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        
        const rawRes = (maxT + 1) / declaredBars;
        if (rawRes <= 12.5) return 12;
        if (rawRes <= 24.5) return 24;
        if (rawRes <= 48.5) return 48;
        if (rawRes <= 96.5) return 96;
        return Math.round(rawRes);
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): number | undefined {
        if (!this.useHeritage || this.cloudAxioms.length === 0) return undefined;

        const poolToUse = this.cloudAxioms.filter(ax => ax && ax.ignored !== true);
        let effectiveAnchor = this.sessionAnchorId || (this.activeAnchorId ? normalizeStr(this.activeAnchorId) : null);
        
        let filteredPool = effectiveAnchor 
            ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => {
                const axGenres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map((g: string) => String(g).toLowerCase());
                return axGenres.some((g: string) => ['reggae', 'dub', 'roots', 'ska'].includes(g));
            });

        if (filteredPool.length === 0 && !effectiveAnchor) filteredPool = poolToUse;

        if (filteredPool.length > 0) {
            if (!effectiveAnchor) {
                const firstPick = filteredPool[calculateMusiNum(this.seed, 17, 0, filteredPool.length)];
                if (firstPick) {
                    this.sessionAnchorId = normalizeStr(firstPick.compositionId);
                    effectiveAnchor = this.sessionAnchorId;
                    filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
                }
            }

            // Case-insensitive role check
            let melodyPool = filteredPool.filter(ax => String(ax.role).toLowerCase() === 'melody');
            if (melodyPool.length === 0) melodyPool = filteredPool.filter(ax => ax.role && String(ax.role).toLowerCase().includes('accomp'));

            if (melodyPool.length > 0) {
                const lastOffset = this.currentTheme ? this.currentTheme.offset : -1;
                const nextCandidates = melodyPool.filter(ax => (ax.barOffset || 0) > lastOffset).sort((a,b) => a.barOffset - b.barOffset);
                let selected = nextCandidates.length > 0 ? nextCandidates[0] : melodyPool[0];

                if (selected) {
                    this.currentTrackName = selected.compositionId;
                    this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                    this.currentPreferredInstrument = selected.preferredInstrument || null;

                    const baseBars = selected.bars || 4;
                    const rawPhrase = decompressCompactPhrase(selected.phrase);
                    const resolution = this.calculateDataResolution(rawPhrase, baseBars);
                    
                    this.currentTheme = { 
                        phrase: mergeIdenticalNotes(rawPhrase), 
                        startBar: epoch, 
                        endBar: epoch + baseBars, 
                        id: selected.id, 
                        offset: selected.barOffset || 0,
                        resolution: resolution
                    };

                    const cid = normalizeStr(selected.compositionId);
                    const bassSibling = poolToUse.find(ax => String(ax.role).toLowerCase() === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                    this.currentBassAxiom = bassSibling ? decompressCompactPhrase(bassSibling.phrase) : [];

                    this.currentAccompAxioms = poolToUse.filter(ax => ax.role && (String(ax.role).toLowerCase().includes('accomp') || String(ax.role).toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => ({
                        phrase: decompressCompactPhrase(ax.phrase),
                        role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument
                    }));

                    this.currentAxiomMaxTick = baseBars * resolution;
                    this.soloistBusyUntilBar = epoch + baseBars;
                    return selected.nativeBpm || undefined;
                }
            }
        }

        this.currentTrackName = 'Algorithmic Dub';
        this.soloistBusyUntilBar = epoch + 4;
        return undefined;
    }

    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;
        if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

        // --- MUTATION UPDATE ---
        if (epoch % 4 === 0) {
            const r = this.random.next();
            if (r < 0.2) this.currentMutationType = 'inversion';
            else if (r < 0.4) this.currentMutationType = 'retrograde';
            else if (r < 0.5) this.currentMutationType = 'jitter';
            else this.currentMutationType = 'none';
        }

        const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
        const resChord = { ...currentChord, rootNote: resRoot };
        const events: FractalEvent[] = [];
        const instrumentOverrides: Partial<InstrumentHints> = {};

        const ensembleTotalBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / (this.currentTheme?.resolution || TICKS_PER_BAR)));
        const ensembleAnchor = this.currentTheme ? this.currentTheme.startBar : epoch;
        const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, ensembleTotalBars);

        if (hints.drums) events.push(...this.renderDynamicReggaeDrums(epoch, tension, DRUM_KITS.reggae.standard));

        let accompEvents: FractalEvent[] = [];
        if (this.random.next() <= 0.75) {
            this.currentAccompAxioms.forEach(ax => {
                const role = String(ax.role).toLowerCase();
                const isPiano = role.includes('piano');
                if (isPiano && this.random.next() > 0.4) return; // Плотность пианино 0.4

                let target: InstrumentPart | null = isPiano ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : (role.includes('harmony') ? 'harmony' : null));
                if (target && (hints as any)[target]) {
                    const rendered = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, ensembleAnchor, mosaicBar);
                    if (rendered.length > 0) {
                        accompEvents.push(...rendered);
                        if (ax.preferredInstrument) instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'reggae');
                    }
                }
            });

            if (accompEvents.length === 0 && hints.accompaniment) {
                accompEvents.push(...this.renderJazzDubSkank(epoch, resChord, tension));
            }
        }
        events.push(...accompEvents);

        if (hints.melody) {
            if (this.currentTheme && epoch < this.currentTheme.endBar) {
                const m = this.renderHeritageMelody(epoch, resChord, tension, ensembleAnchor, mosaicBar);
                if (this.currentPreferredInstrument) instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'reggae');
                events.push(...m);
            } else {
                events.push(...this.renderGapFiller(epoch, resChord, tension));
            }
        }

        if (hints.bass) {
            const hBass = this.currentBassAxiom.length > 0 ? this.renderHeritageBass(epoch, resChord, tension, ensembleAnchor, mosaicBar) : [];
            const gBass = this.renderGenerativeBass(epoch, resChord, tension);
            const finalBass = ShadowBassist.render(accompEvents, hBass, gBass, (n) => this.constrainBassOctave(n));
            events.push(...finalBass);
        }

        events.push(...this.renderAtmosphericEvents(epoch, tension));
        return { events, tension, trackName: this.currentTrackName, instrumentOverrides, activeAxioms: { ensemble: 'Shadow Riddim' } };
    }

    private renderDynamicReggaeDrums(epoch: number, tension: number, kit: any): FractalEvent[] {
        const events: FractalEvent[] = [];
        const kickWeight = tension > 0.7 ? 1.4 : 1.15;
        
        if (tension < 0.4) {
            events.push({ type: kit.kick[0], note: 36, time: 6 * TICK_TO_BEAT, duration: 0.1, weight: kickWeight, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing });
        } else if (tension < 0.7) {
            [0, 6].forEach(t => events.push({ type: kit.kick[0], note: 36, time: t * TICK_TO_BEAT, duration: 0.1, weight: kickWeight, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing }));
        } else {
            [0, 3, 6, 9].forEach(t => events.push({ type: kit.kick[0], note: 36, time: t * TICK_TO_BEAT, duration: 0.1, weight: kickWeight * 1.2, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing }));
        }

        [6].forEach(t => events.push({ type: kit.snare[0], note: 38, time: t * TICK_TO_BEAT, duration: 0.1, weight: 1.1, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing }));
        if (tension > 0.6 && epoch % 2 === 0) {
            events.push({ type: kit.snare[0], note: 38, time: 0, duration: 0.1, weight: 0.8, technique: 'hit' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing });
        }

        [1.5, 4.5, 7.5, 10.5].forEach(t => {
            events.push({ type: kit.hihat[0], note: 42, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.7, technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing });
        });

        return events;
    }

    private renderJazzDubSkank(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12;
        const intervals = chord.chordType === 'minor' ? [0, 3, 7, 10] : [0, 4, 7, 11];
        const events: FractalEvent[] = [];
        [3, 9].forEach(t => {
            intervals.forEach(i => events.push({
                type: 'accompaniment', note: this.constrainAccompanimentOctave(root + i),
                time: t * TICK_TO_BEAT, duration: 0.15, weight: 0.95, technique: 'hit' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing
            }));
        });
        return events;
    }

    private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentTheme) return [];
        const resolution = this.currentTheme.resolution;
        let phrase = this.applyMutationLogic(this.currentTheme.phrase, tension, this.seed + ensembleAnchor);
        
        const offset = Math.abs(mosaicBar) * resolution;
        const scaleFactor = TICKS_PER_BAR / resolution;

        return phrase.filter(n => n.t >= offset && n.t < offset + resolution).map(n => ({
            type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * scaleFactor * TICK_TO_BEAT, 
            duration: n.d * scaleFactor * TICK_TO_BEAT * 1.5, 
            weight: 1.15, 
            technique: (n.tech === 'bn' || n.tech === 'vb' ? 'vb' : 'pick') as Technique, 
            dynamics: 'f' as Dynamics, 
            phrasing: 'legato' as Phrasing,
            params: { attack: 0.005, release: 3.5 }
        }));
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentTheme || !this.currentBassAxiom) return [];
        const resolution = this.currentTheme.resolution;
        let phrase = this.applyMutationLogic(this.currentBassAxiom, tension, this.seed + ensembleAnchor + 5);
        
        const offset = Math.abs(mosaicBar) * resolution;
        const scaleFactor = TICKS_PER_BAR / resolution;

        return phrase.filter(n => n.t >= offset && n.t < offset + resolution).map(n => ({
            type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * scaleFactor * TICK_TO_BEAT, 
            duration: n.d * scaleFactor * TICK_TO_BEAT, 
            weight: 1.0,
            technique: 'pulse' as Technique, dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentTheme) return [];
        const resolution = this.currentTheme.resolution;
        let mutated = this.applyMutationLogic(phrase, tension, this.seed + ensembleAnchor + 10);
        
        const offset = Math.abs(mosaicBar) * resolution;
        const scaleFactor = TICKS_PER_BAR / resolution;

        return mutated.filter(n => n.t >= offset && n.t < offset + resolution).map(n => ({
            type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * scaleFactor * TICK_TO_BEAT, 
            duration: n.d * scaleFactor * TICK_TO_BEAT, 
            weight: 0.85,
            technique: (tension > 0.6 ? 'hit' : 'swell') as Technique, 
            dynamics: 'mf' as Dynamics, 
            phrasing: 'legato' as Phrasing,
            params: { attack: 0.1, release: 1.2 }
        }));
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
        return [{ type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12), time: 6 * TICK_TO_BEAT, duration: 0.5, weight: 0.9, technique: 'pulse' as Technique, dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing }];
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        if (this.random.next() < 0.15) {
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
        if (isNaN(v)) return 36;
        while (v > 47) v -= 12; 
        while (v < 31) v += 12; 
        return v; 
    }
    private constrainAccompanimentOctave(n: number): number { 
        let v = n; 
        if (isNaN(v)) return 48;
        while (v > 71) v -= 12; 
        while (v < 48) v += 12; 
        return v; 
    }
}
