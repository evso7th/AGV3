/**
 * @fileOverview Ambient Brain V127.7 — "Atmospheric Balance Tuning".
 * #ЗАЧЕМ: Разрежение SFX, минимизация голосов и усиление Sparkles.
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
    
    private currentTheme: { phrase: any[], id: string, bars: number, preferredInstrument?: string } | null = null;
    private currentBassTheme: { phrase: any[], id: string } | null = null;
    private currentAccompThemes: any[] = [];
    private currentAxiomMaxTick: number = 64;

    private microTransposition: number = 0;
    private sessionAxiomHistory: string[] = [];
    private soloistBusyUntilBar: number = 0;
    private consecutiveEmptyMelodyBars: number = 0;

    constructor(seed: number = 1337, mood: Mood = 'calm', genre: Genre = 'ambient', useHeritage: boolean = true) {
        this.random = this.createSeededRandom(seed);
        this.seed = seed;
        this.mood = mood;
        this.genre = genre;
        this.config = { useHeritage, cloudAxioms: [], selectedCompositionIds: [] };
    }

    private createSeededRandom(seed: number) {
        let s = seed;
        return {
            next: () => { s = (s * 9301 + 49297) % 233280; return s / 233280; },
            nextInt: (max: number) => { s = (s * 9301 + 49297) % 233280; return Math.floor((s / 233280) * max); }
        };
    }

    public updateCloudAxioms(
        axioms: any[], 
        activeAnchorId: string | null, 
        useHeritage: boolean, 
        axiomHistory: string[], 
        selectedCompositionIds?: string[]
    ) {
        const wasEmpty = !this.config.cloudAxioms || this.config.cloudAxioms.length === 0;
        this.config.cloudAxioms = axioms || [];
        this.config.activeAnchorId = activeAnchorId ?? null;
        this.config.useHeritage = useHeritage ?? true;
        this.sessionAxiomHistory = axiomHistory || [];
        this.config.selectedCompositionIds = selectedCompositionIds || [];

        if (this.config.activeAnchorId === null) this.sessionAnchorId = null;
        if (wasEmpty && this.config.cloudAxioms.length > 0 && this.config.useHeritage) {
            this.soloistBusyUntilBar = -1;
        }
    }

    private wrapMelody(midi: number): number {
        let note = midi;
        while (note < 48) note += 12;
        while (note > 84) note -= 12;
        return note;
    }

    private constrainBassOctave(midi: number): number {
        let note = midi;
        while (note < 28) note += 12;
        while (note > 48) note -= 12;
        return note;
    }

    private constrainAccompanimentOctave(midi: number): number {
        let note = midi;
        while (note < 48) note += 12;
        while (note > 72) note -= 12;
        return note;
    }

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number): number {
        if (totalBars <= 0) return 0;
        const progress = Math.abs(epoch - startEpoch);
        const speed = tension > 0.6 ? 2 : 1; 
        return (progress * speed) % totalBars;
    }

    private selectNextAxioms(epoch: number) {
        if (!this.config.useHeritage || !this.config.cloudAxioms || this.config.cloudAxioms.length === 0) {
            this.currentTheme = null; this.currentBassTheme = null; this.currentAccompThemes = []; return;
        }
        const poolToUse = this.config.cloudAxioms.filter(ax => ax.ignored !== true);
        let effectiveAnchor = this.config.activeAnchorId ? normalizeStr(this.config.activeAnchorId) : this.sessionAnchorId;

        let filteredPool = effectiveAnchor ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).includes('ambient'));

        if (filteredPool.length > 0) {
            let basePool = filteredPool.filter(ax => ax.role === 'melody');
            if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role.toLowerCase().includes('accomp'));

            if (basePool.length > 0) {
                if (!effectiveAnchor) {
                    const firstChoice = basePool[calculateMusiNum(this.seed, 17, 0, basePool.length)];
                    if (firstChoice) {
                        this.sessionAnchorId = normalizeStr(firstChoice.compositionId);
                        effectiveAnchor = this.sessionAnchorId;
                        filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
                        basePool = filteredPool.filter(ax => ax.role === 'melody' || ax.role.toLowerCase().includes('accomp'));
                    }
                }
                const freshLicks = basePool.filter(ax => !this.sessionAxiomHistory.includes(ax.id));
                let selected = freshLicks.length > 0 ? freshLicks[calculateMusiNum(this.seed + epoch, 11, 0, freshLicks.length)] : basePool[0];
                if (selected) {
                    this.sessionAxiomHistory.push(selected.id);
                    this.currentTrackName = selected.compositionId;
                    const cid = normalizeStr(selected.compositionId);
                    let phrase = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
                    this.currentTheme = { ...selected, phrase };

                    const bassSibling = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid);
                    if (bassSibling) this.currentBassTheme = { ...bassSibling, phrase: decompressCompactPhrase(bassSibling.phrase) };

                    this.currentAccompThemes = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid)
                        .map(ax => ({ ...ax, phrase: decompressCompactPhrase(ax.phrase) }));

                    this.currentAxiomMaxTick = (selected.bars || 4) * TICKS_PER_BAR;
                    this.soloistBusyUntilBar = epoch + (selected.bars || 4);
                }
            }
        }
    }

    private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
        let notes = [...phrase];
        if (this.currentMutationType === 'inversion') notes = invertPhrase(notes);
        else if (this.currentMutationType === 'retrograde') notes = retrogradePhrase(notes);
        else if (this.currentMutationType === 'jitter') notes = applyRhythmicJitter(notes, seed);
        return notes;
    }

    public generateBar(epoch: number, resChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.3;
        if (navInfo.isPartTransition) {
            this.soloistBusyUntilBar = epoch;
            this.microTransposition = [0, 2, -2, 5, -5][calculateMusiNum(epoch, 7, this.seed, 5)];
        }
        if (epoch % 8 === 0) {
            const roll = this.random.next();
            if (roll < 0.15) this.currentMutationType = 'inversion';
            else if (roll < 0.30) this.currentMutationType = 'retrograde';
            else this.currentMutationType = 'none';
        }
        if (epoch >= this.soloistBusyUntilBar) this.selectNextAxioms(epoch);

        const events: FractalEvent[] = [];
        const usedTargetLayers = new Set<string>();
        const instrumentOverrides: Partial<InstrumentHints> = {};

        const totalBarsInPhrase = Math.max(4, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const mosaicBar = this.getMosaicIndex(epoch, 0, totalBarsInPhrase, tension);

        if (this.currentBassTheme) {
            events.push(...this.renderHeritageBass(epoch, resChord, tension, mosaicBar).flatMap(e => this.transformToAmbientCascade(e, resChord)));
        } else {
            events.push(...this.renderPulsatingBass(resChord, epoch, tension).flatMap(e => this.transformToAmbientCascade(e, resChord)));
        }

        if (hints.drums) events.push(...this.renderLandscapeDrums(epoch, tension));

        if (this.currentTheme) {
            const m = this.renderHeritageMelody(epoch, resChord, tension, mosaicBar);
            if (m.length > 0 && hints.melody && this.currentTheme.preferredInstrument) {
                instrumentOverrides.melody = resolveSemanticTimbre(this.currentTheme.preferredInstrument, tension, 'melody', 'ambient');
            }
            events.push(...m.flatMap(e => this.transformToAmbientCascade(e, resChord)));
        } else {
            events.push(...this.renderGapFiller(epoch, resChord, tension).flatMap(e => this.transformToAmbientCascade(e, resChord)));
        }

        const shouldPlayAccomp = this.random.next() <= 0.7;
        if (shouldPlayAccomp) {
            this.currentAccompThemes.forEach(ax => {
                const role = ax.role.toLowerCase();
                let target: InstrumentPart = role.includes('piano') ? 'pianoAccompaniment' : 'accompaniment';
                if (!usedTargetLayers.has(target) && (hints as any)[target]) {
                    events.push(...this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, mosaicBar).flatMap(e => this.transformToAmbientCascade(e, resChord)));
                    usedTargetLayers.add(target);
                }
            });
        }

        if (epoch % 2 === 0) events.push(...this.renderSonicLandscape(epoch, tension));
        events.push(...this.renderAtmosphericEvents(epoch, tension));

        events.forEach(e => { if (!e.params) e.params = {}; e.params.tension = tension; });
        return { events, tension, trackName: this.currentTrackName, instrumentOverrides };
    }

    private transformToAmbientCascade(e: FractalEvent, chord: GhostChord): FractalEvent[] {
        const rawType = Array.isArray(e.type) ? e.type[0] : e.type;
        if (rawType === 'bass' || e.duration < 2.2) return [e];
        const numSteps = Math.min(6, Math.max(3, Math.floor(e.duration / 0.5)));
        const stepDur = e.duration / numSteps;
        const cascadeEvents: FractalEvent[] = [];
        for (let i = 0; i < numSteps; i++) {
            cascadeEvents.push({
                ...e, note: this.wrapMelody(e.note + (i % 2 === 0 ? 0 : 7)),
                time: e.time + (i * stepDur * 0.85), duration: stepDur * 1.6,
                weight: e.weight * 0.7, pan: -0.45 + (i / Math.max(1, numSteps - 1)) * 0.90,
                technique: 'swell' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
                params: { ...e.params, attack: 0.4, release: 2.0 }
            });
        }
        return cascadeEvents;
    }

    private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentTheme) return [];
        const offset = mosaicBar * TICKS_PER_BAR;
        const barNotes = this.applyMutationLogic(this.currentTheme.phrase.filter((n: any) => n.t >= offset && n.t < offset + TICKS_PER_BAR).map((n: any) => ({ ...n, t: n.t - offset })), tension, this.seed + epoch);
        return barNotes.map((n: any) => ({
            type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.microTransposition),
            time: n.t * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.75, technique: 'swell' as Technique,
            dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing,
            params: { attack: 1.0, release: 3.5 }
        }));
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
        const offset = mosaicBar * TICKS_PER_BAR;
        return this.currentBassTheme!.phrase.filter((n: any) => n.t >= offset && n.t < offset + TICKS_PER_BAR).map((n: any) => ({
            type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.microTransposition),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85, technique: 'pulse' as Technique,
            dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
        }));
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, mosaicBar: number): FractalEvent[] {
        const offset = mosaicBar * TICKS_PER_BAR;
        return phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type, note: this.constrainAccompanimentOctave(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.microTransposition),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.45, technique: 'swell' as Technique,
            dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderPulsatingBass(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
        return [{ type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12), time: 0, duration: 4.0, weight: 0.8, technique: 'pulse' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing }];
    }

    private renderLandscapeDrums(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        if (epoch % 4 === 0 && this.random.next() < 0.65) events.push({ type: 'drum_kick_reso' as any, note: 36, time: 0, duration: 0.8, weight: 0.7, technique: 'hit' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing });
        if (epoch % 2 === 0 && this.random.next() < 0.55) events.push({ type: 'a-ride1' as any, note: 51, time: 0, duration: 2.5, weight: 0.5, technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing });
        return events;
    }

    private renderSonicLandscape(epoch: number, tension: number): FractalEvent[] {
        const dropletScale = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86];
        // #ЗАЧЕМ: ПЛАН №4107. Усиление плотности спарклов (было +2).
        const count = calculateMusiNum(epoch, 17, this.seed, 3) + 3;
        return Array.from({ length: count }).map((_, i) => ({
            type: 'sparkles' as any, note: dropletScale[calculateMusiNum(epoch + i, 23, this.seed, dropletScale.length)],
            time: i * 2.5 * TICK_TO_BEAT, duration: 4.5, weight: 0.75, pan: -0.5 + (i/count), technique: 'hit' as Technique,
            dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        // #ЗАЧЕМ: ПЛАН №1167. Разрежение SFX и минимизация голосов (вероятность 0.25, вес voice 0.01).
        if (epoch % 4 === 0 && this.random.next() < 0.25) return [{
            type: 'sfx' as any, note: 60, time: 0, duration: 6.0, weight: 0.45, technique: 'hit' as Technique,
            dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
            params: { rules: { categories: [{ name: 'sweep', weight: 0.55 }, { name: 'texture', weight: 0.44 }, { name: 'voice', weight: 0.01 }] } }
        }];
        return [];
    }

    private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        return [{ type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + this.microTransposition), time: 0, duration: 3.5 * TICK_TO_BEAT, weight: 0.55, technique: 'swell' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing }];
    }
}
