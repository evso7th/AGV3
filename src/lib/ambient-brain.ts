/**
 * @fileOverview Ambient Brain V127.0 — "Landscape Percussion & Shimmering Sparkles".
 * @version V127.0
 * @updated 2026-12-04
 * 
 * #ЗАЧЕМ: Глубокая реформа атмосферной звуковой картины Ambient (ПЛАН №3508):
 * - Ландшафтная перкуссия (renderLandscapeDrums): внедрены редкие, мягкие кики (sub kick) и прозрачные райды (a-ride1/a-ride2) без танцевальной сетки — строго как гипнотические якоря звукового пространства.
 * - Яркие читаемые Sparkles (renderSonicLandscape): поднята громкость (weight 0.3 -> 0.70..0.85), увеличена плотность каскадных капель (2-4 ноты на такт по лидийскому/пентатоническому ладу) со стерео-панорамой.
 * - Фильтрация SFX (renderAtmosphericEvents): радикально снижен вес категорий робо-голосов ('voice' до 5%), приоритет передан глубоким свипам ('sweep'), суб-текстурам ('sub') и космическим аэродизайнам ('texture').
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
    applyRhythmicJitter,
    safeSemitoneToDegree
} from './music-theory';

const MOOD_TO_COMMON: Record<Mood, CommonMood> = {
  epic: 'light', joyful: 'light', enthusiastic: 'light',
  dreamy: 'neutral', contemplative: 'neutral', calm: 'neutral',
  melancholic: 'dark', dark: 'dark', anxious: 'dark', gloomy: 'dark'
};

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
    
    private currentTheme: any | null = null;
    private currentBassTheme: any | null = null;
    private currentAccompThemes: any[] = [];
    private currentAxiomMaxTick: number = 64;

    private microTransposition: number = 0;
    private sessionAxiomHistory: string[] = [];
    private soloistBusyUntilBar: number = 0;
    private consecutiveEmptyMelodyBars: number = 0;

    private heldNotesState: Map<string, { midi: number, barCount: number }> = new Map();

    constructor(seed: number = 1337, mood: Mood = 'calm', config?: AmbientBrainConfig | any) {
        this.random = this.createSeededRandom(seed);
        this.reseed(seed, mood, config);
    }

    public reseed(seed: number, mood: Mood = 'calm', config?: AmbientBrainConfig | any) {
        this.seed = seed;
        this.mood = mood;
        this.config = (typeof config === 'object' && config !== null) ? config : {};
        if(config && config.genre) this.genre = config.genre;
        this.random = this.createSeededRandom(seed);
        this.sessionAnchorId = null;
        this.sessionAxiomHistory = [];
        this.soloistBusyUntilBar = 0;
        this.consecutiveEmptyMelodyBars = 0;
        this.heldNotesState.clear();
        this.selectNextAxioms(0);
    }

    public updateCloudAxioms(axioms: any[], selectedCompositionIds?: string[], activeAnchorId?: string | null, activeAnchorRoot?: number | null, useHeritage?: boolean, isImprovising?: boolean, axiomHistory?: string[]) {
        if (typeof this.config !== 'object' || this.config === null) {
            this.config = {};
        }
        const wasEmpty = !this.config.cloudAxioms || this.config.cloudAxioms.length === 0;
        this.config.cloudAxioms = axioms;
        this.config.selectedCompositionIds = selectedCompositionIds || [];
        if (activeAnchorId !== undefined) this.config.activeAnchorId = activeAnchorId;
        if (activeAnchorRoot !== undefined) this.config.activeAnchorRoot = activeAnchorRoot;
        if (this.config.activeAnchorId === null) this.sessionAnchorId = null;
        if (useHeritage !== undefined) this.config.useHeritage = useHeritage;
        if (isImprovising !== undefined) this.config.isImprovising = isImprovising;

        if (wasEmpty && this.config.cloudAxioms.length > 0 && this.config.useHeritage) {
            this.soloistBusyUntilBar = -1;
        }
    }

    private createSeededRandom(seed: number) {
        let s = seed;
        return {
            next: () => {
                s = (s * 9301 + 49297) % 233280;
                return s / 233280;
            },
            nextInt: (max: number) => {
                s = (s * 9301 + 49297) % 233280;
                return Math.floor((s / 233280) * max);
            }
        };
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
        const progress = epoch - startEpoch;
        const speed = tension > 0.6 ? 2 : 1; 
        return (progress * speed) % totalBars;
    }

    private selectNextAxioms(epoch: number) {
        if (!this.config.useHeritage || !this.config.cloudAxioms || this.config.cloudAxioms.length === 0) {
            this.currentTheme = null;
            this.currentBassTheme = null;
            this.currentAccompThemes = [];
            return;
        }

        const poolToUse = this.config.cloudAxioms.filter(ax => ax.ignored !== true);
        let effectiveAnchor = this.config.activeAnchorId ? normalizeStr(this.config.activeAnchorId) : this.sessionAnchorId;

        let filteredPool: any[] = [];
        if (effectiveAnchor) {
            filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
        } else {
            filteredPool = poolToUse.filter(ax => {
                const axGenres = Array.isArray(ax.genre) ? ax.genre : [ax.genre];
                const axMoods = (Array.isArray(ax.mood) ? ax.mood : [ax.mood]).filter((m: any) => m != null && m !== '');
                return axGenres.includes('ambient') && (axMoods.length === 0 || axMoods.includes(this.mood));
            });
        }

        if (filteredPool.length === 0) {
            filteredPool = poolToUse.filter(ax => {
                const axGenres = Array.isArray(ax.genre) ? ax.genre : [ax.genre];
                return axGenres.includes('ambient');
            });
        }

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

                if (basePool.length > 0) {
                    const freshLicks = basePool.filter(ax => !this.sessionAxiomHistory.includes(ax.id));
                    let selected = freshLicks.length > 0 ? freshLicks[calculateMusiNum(this.seed + epoch, 11, 0, freshLicks.length)] : basePool[0];

                    if (selected) {
                        this.sessionAxiomHistory.push(selected.id);
                        if (this.sessionAxiomHistory.length > 40) this.sessionAxiomHistory.shift();

                        this.currentTrackName = selected.compositionId;
                        const cid = normalizeStr(selected.compositionId);

                        let phrase = decompressCompactPhrase(selected.phrase);
                        phrase = mergeIdenticalNotes(phrase);

                        // #УМНАЯ_НОРМАЛИЗАЦИЯ: Срез начальной тишины
                        if (phrase.length > 0) {
                            const minTick = Math.min(...phrase.map((n: any) => n.t));
                            const barShift = Math.floor(minTick / TICKS_PER_BAR);
                            if (barShift > 0) {
                                phrase = phrase.map((n: any) => ({ ...n, t: n.t - barShift * TICKS_PER_BAR }));
                            }
                        }
                        this.currentTheme = { ...selected, phrase };

                        const bassSibling = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid);
                        if (bassSibling) {
                            this.currentBassTheme = { ...bassSibling, phrase: decompressCompactPhrase(bassSibling.phrase) };
                        } else {
                            this.currentBassTheme = null;
                        }

                        const accompSiblings = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid);
                        this.currentAccompThemes = accompSiblings.map(ax => ({
                            ...ax, phrase: decompressCompactPhrase(ax.phrase)
                        }));

                        // #УМНАЯ_НОРМАЛИЗАЦИЯ: Честный расчет звучащих тактов
                        const maxNoteTick = phrase.length > 0 ? Math.max(...phrase.map((n: any) => n.t + (n.d || 4))) : 0;
                        const realActiveBars = Math.max(1, Math.ceil(maxNoteTick / TICKS_PER_BAR));
                        const baseBars = Math.min(selected.bars || 4, realActiveBars);

                        this.currentAxiomMaxTick = baseBars * TICKS_PER_BAR;
                        this.soloistBusyUntilBar = epoch + baseBars;
                        this.consecutiveEmptyMelodyBars = 0;
                    }
                }
            }
        }
    }

    private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
        let notes = [...phrase];
        if (this.currentMutationType === 'inversion') notes = invertPhrase(notes);
        else if (this.currentMutationType === 'retrograde') notes = retrogradePhrase(notes);
        else if (this.currentMutationType === 'jitter') notes = applyRhythmicJitter(notes, seed);
        
        if (this.currentMutationType === 'density_guard' && tension < 0.3) {
            notes = notes.filter((_, i) => i % 2 === 0);
        }
        return notes;
    }

    public generateBar(
        epoch: number,
        resChord: GhostChord,
        navInfo: NavigationInfo,
        dna: SuiteDNA,
        hints: InstrumentHints
    ): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.3;
        const isBridge = navInfo.currentPart.id.includes('BRIDGE') || navInfo.currentPart.id.includes('TRANSITION');

        if (navInfo.isPartTransition) {
            this.soloistBusyUntilBar = epoch;
            const shifts = [0, 2, -2, 5, -5];
            this.microTransposition = shifts[calculateMusiNum(epoch, 7, this.seed, shifts.length)];
        }

        if (epoch % 8 === 0) {
            const mutRand = this.random.next();
            if (mutRand < 0.15) this.currentMutationType = 'inversion';
            else if (mutRand < 0.30) this.currentMutationType = 'retrograde';
            else if (mutRand < 0.45) this.currentMutationType = 'jitter';
            else if (mutRand < 0.60) this.currentMutationType = 'density_guard';
            else this.currentMutationType = 'none';
        }

        if (epoch >= this.soloistBusyUntilBar) {
            this.selectNextAxioms(epoch);
        }

        const events: FractalEvent[] = [];
        const usedTargetLayers = new Set<string>();
        const instrumentOverrides: Partial<InstrumentHints> = {};

        const totalBarsInPhrase = Math.max(4, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const mosaicBar = this.getMosaicIndex(epoch, 0, totalBarsInPhrase, tension);

        // 1. BASS LAYER
        let b: FractalEvent[] = [];
        if (this.currentBassTheme) {
            b = this.renderHeritageBass(epoch, resChord, tension, mosaicBar);
        } else {
            b = this.renderPulsatingBass(resChord, epoch, tension);
        }
        events.push(...b.flatMap(e => this.transformToAmbientCascade(e, resChord)));

        // 1.5. LANDSCAPE DRUMS & PERCUSSION
        if (hints.drums) {
            events.push(...this.renderLandscapeDrums(epoch, tension));
        }

        // 2. MELODY LAYER
        let m: FractalEvent[] = [];
        if (this.currentTheme) {
            m = this.renderHeritageMelody(epoch, resChord, tension, mosaicBar);
            if (m.length > 0 && hints.melody && this.currentTheme.preferredInstrument) {
                instrumentOverrides.melody = resolveSemanticTimbre(this.currentTheme.preferredInstrument, tension, 'melody', 'ambient');
                this.consecutiveEmptyMelodyBars = 0;
            } else if (m.length === 0) {
                this.consecutiveEmptyMelodyBars++;
                if (this.consecutiveEmptyMelodyBars >= 2) {
                    this.soloistBusyUntilBar = epoch; // #УМНАЯ_НОРМАЛИЗАЦИЯ: Сброс блокировки при пустых тактах
                    this.consecutiveEmptyMelodyBars = 0;
                }
            }
        } else {
            m = this.renderGapFiller(epoch, resChord, tension);
            this.consecutiveEmptyMelodyBars = 0;
        }
        m.forEach(e => e.pan = -0.2);
        events.push(...m.flatMap(e => this.transformToAmbientCascade(e, resChord)));

        // 3. ACCOMPANIMENT / PIANO LAYER
        if (this.currentAccompThemes.length > 0) {
            this.currentAccompThemes.forEach(ax => {
                const rawRole = ax.role.toLowerCase();
                let target: InstrumentPart = rawRole.includes('piano') ? 'pianoAccompaniment' : 'accompaniment';
                if (!usedTargetLayers.has(target) && hints[target]) {
                    const rendered = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, mosaicBar);
                    if (ax.preferredInstrument) {
                        instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'ambient');
                    }
                    rendered.forEach(e => e.pan = target === 'pianoAccompaniment' ? 0.25 : 0.1);
                    events.push(...rendered.flatMap(e => this.transformToAmbientCascade(e, resChord)));
                    usedTargetLayers.add(target);
                }
            });
        }

        // 4. ATMOSPHERIC PAD LAYER
        const pad = this.renderSidechainedPad(epoch, resChord, tension);
        pad.forEach(e => e.pan = -0.3);
        events.push(...pad.flatMap(e => this.transformToAmbientCascade(e, resChord)));

        // 5. VIRTUOSO PIANO (Anti-Pedal)
        if (hints.pianoAccompaniment && !usedTargetLayers.has('pianoAccompaniment') && tension > 0.4) {
            const pRes = this.renderVirtuosoPiano(epoch, resChord, tension, m);
            if (pRes.events.length > 0) {
                const antiPedalPiano = this.applyAntiPedal('piano', pRes.events, resChord);
                antiPedalPiano.forEach(e => e.pan = 0.3);
                events.push(...antiPedalPiano.flatMap(e => this.transformToAmbientCascade(e, resChord)));
                usedTargetLayers.add('pianoAccompaniment');
            }
        }

        // 6. HARMONY LAYER
        if (hints.harmony && !usedTargetLayers.has('harmony')) {
            const h = this.renderDerivativeHarmony(resChord, epoch, tension);
            h.forEach(e => e.pan = 0.35);
            events.push(...h.flatMap(e => this.transformToAmbientCascade(e, resChord)));
            usedTargetLayers.add('harmony');
        }

        // 7. SONIC LANDSCAPE & ATMOSPHERIC EVENTS
        if (epoch % 2 === 0) {
            events.push(...this.renderSonicLandscape(epoch, tension));
        }
        events.push(...this.renderAtmosphericEvents(epoch, tension));

        events.forEach(e => {
            if (!e.params) e.params = {};
            e.params.tension = tension;
        });

        return {
            events,
            tension,
            beautyScore: 0.95,
            trackName: this.currentTrackName,
            mutationType: this.currentMutationType,
            instrumentOverrides,
            activeAxioms: { melody: this.currentTheme?.id || 'GapFiller', ensemble: 'AMBIENT_SPACE' },
            narrative: `Ambient Evolution: ${this.currentTrackName} [Mut: ${this.currentMutationType.toUpperCase()}]`
        };
    }

    private transformToAmbientCascade(e: FractalEvent, chord: GhostChord): FractalEvent[] {
        const rawType = Array.isArray(e.type) ? e.type[0] : e.type;
        // #СОХРАНЕНИЕ_БАСА: Бас остается монолитным якорем!
        if (rawType === 'bass' || e.duration < 2.2) return [e];

        const isMinor = chord.chordType === 'minor';
        // m9 / m11 (минор) или maj9 / maj13 (мажор)
        const scaleDegrees = isMinor ? [0, 3, 7, 10, 14, 17] : [0, 4, 7, 11, 14, 21];
        const numSteps = Math.min(6, Math.max(3, Math.floor(e.duration / 0.5)));
        const stepDur = e.duration / numSteps;
        const cascadeEvents: FractalEvent[] = [];

        for (let i = 0; i < numSteps; i++) {
            // Волнообразная огибающая громкости (синусоида)
            const waveWeight = e.weight * (0.35 + 0.55 * Math.sin(((i + 1) / (numSteps + 1)) * Math.PI));
            const degreeOffset = scaleDegrees[i % scaleDegrees.length];
            // Стерео-облако: перелив слева направо (pan: -0.45 -> +0.45)
            const panPos = -0.45 + (i / Math.max(1, numSteps - 1)) * 0.90;

            cascadeEvents.push({
                ...e,
                note: this.wrapMelody(e.note + degreeOffset),
                time: e.time + (i * stepDur * 0.85),
                duration: stepDur * 1.6,
                weight: waveWeight,
                pan: panPos,
                technique: 'swell' as Technique,
                phrasing: 'legato' as Phrasing,
                dynamics: 'p' as Dynamics,
                params: {
                    ...e.params,
                    attack: 0.4,
                    release: 2.0,
                    filterSweep: {
                        startHz: 350,
                        peakHz: 1600 + (i / Math.max(1, numSteps - 1)) * 1200
                    }
                }
            });
        }
        return cascadeEvents;
    }

    private rippleLongNote(e: FractalEvent, chord: GhostChord, chunkDurBase: number = 1.5): FractalEvent[] {
        if (e.chordName) return [e]; 
        const rawType = Array.isArray(e.type) ? e.type[0] : e.type;
        // #ОБНОВЛЕНО: В Ambient космические пэды, мелодии, гармонии и дроны НЕ распиливаются!
        // Длинные атмосферные линии и фоновые соло звучат цельно, без навязанной пульсации.
        if (rawType === 'melody' || rawType === 'harmony' || rawType === 'pad' || rawType === 'accompaniment' || rawType === 'bass' || e.duration < 5.0) return [e]; 

        const rippled: FractalEvent[] = [];
        const useLick = this.random.next() < 0.50; 
        
        const numChunks = Math.max(2, Math.ceil(e.duration / chunkDurBase));
        const chunkDur = e.duration / numChunks;
        
        const baseMidi = e.note;
        const isMinor = chord.chordType === 'minor';
        const neighborSemitone = isMinor ? 3 : 2; 

        for (let i = 0; i < numChunks; i++) {
            const jitter = 0.9 + (this.random.next() * 0.2 - 0.1); 
            let note = baseMidi;
            if (useLick && i === 1 && numChunks >= 3) {
                note += neighborSemitone;
            }

            rippled.push({
                ...e,
                note: note,
                time: e.time + (i * chunkDur),
                duration: chunkDur * 1.2, 
                weight: e.weight * jitter,
                technique: (i === 0 ? (e.technique as any) : 'hit') as Technique,
                params: { 
                    ...e.params, 
                    attack: i === 0 ? (e.params?.attack || 0.8) : 0.8, 
                    release: 2.5,
                    filterCutoff: 800 + (this.random.next() * 1200) 
                }
            });
        }
        return rippled;
    }

    private applyAntiPedal(part: string, events: FractalEvent[], chord: GhostChord): FractalEvent[] {
        if (events.length === 0) return events;

        const primary = events.find(e => e.time === 0) || events[0];
        const state = this.heldNotesState.get(part) || { midi: -1, barCount: 0 };

        if (primary.note === state.midi) {
            state.barCount++;
        } else {
            state.midi = primary.note;
            state.barCount = 1;
        }
        this.heldNotesState.set(part, state);

        if (state.barCount >= 3) {
            state.barCount = 0; 
            const strategy = this.random.nextInt(3);

            if (strategy === 0) {
                return []; 
            } else if (strategy === 1) {
                return events.map(e => ({ 
                    ...e, 
                    note: e.note + 7, 
                    params: { ...e.params, narrative: 'Anti-Pedal Jump' } 
                }));
            } else {
                return events.flatMap(e => this.transformToAmbientCascade(e, chord));
            }
        }

        return events;
    }

    private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentTheme) return [];
        const offset = mosaicBar * TICKS_PER_BAR;
        const rawBarNotes = this.currentTheme.phrase.filter((n: any) => n.t >= offset && n.t < offset + TICKS_PER_BAR).map((n: any) => ({ ...n, t: n.t - offset }));
        const barNotes = this.applyMutationLogic(rawBarNotes, tension, this.seed + epoch);
        
        return barNotes.map((n: any) => {
            const isLong = n.d > 3;
            const rawNote = chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.microTransposition;
            return {
                type: 'melody', 
                note: this.wrapMelody(rawNote),
                time: n.t * TICK_TO_BEAT, 
                duration: n.d * TICK_TO_BEAT, 
                weight: isLong ? 0.85 : 0.65,
                technique: (isLong ? 'swell' : 'pick') as Technique, 
                dynamics: 'p', 
                phrasing: n.phrasing || 'legato',
                params: { 
                    attack: n.params?.attack || 1.0, 
                    release: n.params?.release || 3.5 
                }
            };
        });
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentBassTheme) return [];
        const offset = mosaicBar * TICKS_PER_BAR;
        const rawBarNotes = this.currentBassTheme.phrase.filter((n: any) => n.t >= offset && n.t < offset + TICKS_PER_BAR).map((n: any) => ({ ...n, t: n.t - offset }));
        const barNotes = this.applyMutationLogic(rawBarNotes, tension, this.seed + epoch + 1);

        return barNotes.map((n: any) => ({
            type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.microTransposition),
            time: (n.t) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85,
            technique: 'pulse' as Technique, dynamics: 'p', phrasing: 'detached'
        }));
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, mosaicBar: number): FractalEvent[] {
        const offset = mosaicBar * TICKS_PER_BAR;
        const rawBarNotes = phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({ ...n, t: n.t - offset }));
        const barNotes = this.applyMutationLogic(rawBarNotes, tension, this.seed + epoch + 2);

        return barNotes.map((n: any) => {
            const rawNote = chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.microTransposition;
            const finalNote = type === 'pianoAccompaniment' ? this.wrapMelody(rawNote) : this.constrainAccompanimentOctave(rawNote);
            return {
                type, note: finalNote,
                time: (n.t) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.45,
                technique: 'swell' as Technique, dynamics: 'p', phrasing: 'legato',
                params: { 
                    attack: n.params?.attack || 1.2, 
                    release: n.params?.release || 4.5 
                }
            };
        });
    }

    private renderPulsatingBass(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
        const root = this.constrainBassOctave(chord.rootNote - 12 + this.microTransposition);
        return [{
            type: 'bass', note: root, time: 0, duration: 4.0, weight: 0.8,
            technique: 'pulse' as Technique, dynamics: 'p', phrasing: 'legato'
        }];
    }

    private renderSidechainedPad(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12 + this.microTransposition;
        const intervals = chord.chordType === 'minor' ? [0, 3, 7] : [0, 4, 7];
        return intervals.map(interval => ({
            type: 'accompaniment', 
            note: this.constrainAccompanimentOctave(root + interval),
            time: 0, 
            duration: 4.0, 
            weight: 0.5 + (tension * 0.2),
            technique: 'swell' as Technique, 
            dynamics: 'p', 
            phrasing: 'legato',
            params: { attack: 1.5, release: 4.0 }
        }));
    }

    private renderVirtuosoPiano(epoch: number, chord: GhostChord, tension: number, melodyEvents?: FractalEvent[]): { events: FractalEvent[], style: string } {
        const events: FractalEvent[] = [];
        const root = chord.rootNote + 12 + this.microTransposition;
        if (melodyEvents && melodyEvents.length > 0) {
            melodyEvents.forEach((m, i) => {
                if (i % 2 === 0) {
                    events.push({
                        ...m,
                        type: 'pianoAccompaniment',
                        note: this.wrapMelody(m.note + (chord.chordType === 'minor' ? 3 : 4)),
                        weight: 0.45,
                        technique: 'hit' as Technique,
                        phrasing: 'legato'
                    });
                }
            });
            return { events, style: "Ambient Mirror" };
        }
        return { events: [], style: "Silent" };
    }

    private renderDerivativeHarmony(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12 + this.microTransposition;
        const ext = chord.chordType === 'minor' ? 10 : 11; 
        return [{
            type: 'harmony',
            note: this.wrapMelody(root + ext),
            time: 0,
            duration: 4.0,
            weight: 0.35,
            technique: 'swell' as Technique,
            dynamics: 'p',
            phrasing: 'legato',
            params: { attack: 2.0, release: 5.0 }
        }];
    }

    private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        const root = chord.rootNote + 12;
        const scale = [0, 2, 4, 7, 9]; 
        const noteCount = calculateMusiNum(epoch, 5, this.seed, 2) + 1;
        const ticks = [0, 6].slice(0, noteCount);
        ticks.forEach(t => {
            const degIdx = calculateMusiNum(epoch + t, 13, this.seed, scale.length);
            events.push({
                type: 'melody',
                note: this.wrapMelody(root + scale[degIdx] + this.microTransposition),
                time: t * TICK_TO_BEAT,
                duration: 3.5 * TICK_TO_BEAT,
                weight: 0.55,
                technique: 'swell' as Technique,
                dynamics: 'p',
                phrasing: 'legato',
                params: { attack: 1.2, release: 3.5 }
            });
        });
        return events;
    }

    private renderLandscapeDrums(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        
        // 1. Редкий, мягкий, глухой Sub Kick (каждые 4 или 8 тактов)
        if (epoch % 4 === 0 && this.random.next() < 0.65) {
            events.push({
                type: 'drum_kick_reso' as any,
                note: 36,
                time: 0,
                duration: 0.8,
                weight: 0.65 + (tension * 0.15),
                technique: 'hit' as Technique,
                dynamics: 'p' as Dynamics,
                phrasing: 'staccato' as Phrasing,
                params: { attack: 0.05, release: 1.8 }
            });
        }

        // 2. Прозрачный, шелковистый Ride (каждые 2-4 такта)
        if (epoch % 2 === 0 && this.random.next() < 0.55) {
            const rideSample = (epoch % 4 === 0) ? 'a-ride1' : 'a-ride2';
            const tickTime = (this.random.next() < 0.6 ? 0 : 6) * TICK_TO_BEAT;
            events.push({
                type: rideSample as any,
                note: 51,
                time: tickTime,
                duration: 2.5,
                weight: 0.45 + (tension * 0.10),
                pan: 0.25,
                technique: 'hit' as Technique,
                dynamics: 'pp' as Dynamics,
                phrasing: 'legato' as Phrasing,
                params: { attack: 0.1, release: 2.5 }
            });
        }

        // 3. Органическая микро-перкуссия (для поддержки объемного ландшафта)
        if (this.random.next() < 0.30) {
            const percTick = (calculateMusiNum(epoch, 11, this.seed, 4) * 3 + 1.5) * TICK_TO_BEAT;
            const percSample = (epoch % 2 === 0) ? 'perc-001' : 'perc-002';
            events.push({
                type: percSample as any,
                note: 60,
                time: percTick,
                duration: 0.5,
                weight: 0.35,
                pan: -0.3,
                technique: 'hit' as Technique,
                dynamics: 'pp' as Dynamics,
                phrasing: 'staccato' as Phrasing
            });
        }

        return events;
    }

    private renderSonicLandscape(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        // #ОБНОВЛЕНО: Читаемые, яркие каскады Sparkles
        if (this.random.next() < 0.70 + (tension * 0.2)) {
            const dropletScale = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86]; // Пянтитонически-лидийские кристаллы
            const count = calculateMusiNum(epoch, 17, this.seed, 3) + 2; // От 2 до 4 капель на такт
            
            for (let i = 0; i < count; i++) {
                const tick = (i * 2.5 + this.random.next() * 1.2) * TICK_TO_BEAT;
                const note = dropletScale[calculateMusiNum(epoch + i * 3, 23, this.seed, dropletScale.length)];
                const pan = -0.55 + (i / Math.max(1, count - 1)) * 1.10; // Перелив по панораме
                
                events.push({
                    type: 'sparkles' as any,
                    note: note,
                    time: tick,
                    duration: 4.5,
                    weight: 0.72 + (tension * 0.15), // Высокая читаемость!
                    pan: pan,
                    technique: 'hit' as Technique,
                    dynamics: 'mf' as Dynamics,
                    phrasing: 'legato' as Phrasing,
                    params: { 
                        attack: 0.08, 
                        release: 3.2,
                        filterCutoff: 1800 + (this.random.next() * 2400) 
                    }
                });
            }
        }
        return events;
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        // #ОБНОВЛЕНО: Фильтрация SFX — минимизация 'voice', приоритет 'sweep' и 'texture'
        if (epoch % 4 === 0 && this.random.next() < 0.45) {
            events.push({
                type: 'sfx' as any,
                note: 36 + calculateMusiNum(epoch, 13, this.seed, 12),
                time: (this.random.next() * 2) * TICK_TO_BEAT,
                duration: 6.0,
                weight: 0.45,
                technique: 'hit' as Technique,
                dynamics: 'p' as Dynamics,
                phrasing: 'legato' as Phrasing,
                params: {
                    mood: this.mood,
                    genre: this.genre,
                    rules: {
                        categories: [
                            { name: 'sweep', weight: 0.55 },
                            { name: 'texture', weight: 0.30 },
                            { name: 'sub', weight: 0.10 },
                            { name: 'voice', weight: 0.05 } // Радикально снижен вес рокового/вокодерного голоса
                        ]
                    }
                }
            });
        }
        return events;
    }
}
