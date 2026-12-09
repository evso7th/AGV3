/**
 * @fileOverview Reggae Brain V32.0 — "Absolute Heritage Recovery".
 * #ЗАЧЕМ: Восстановление связи с Наследием и устранение прыжков по трекам.
 * #ЧТО: Либерализация фильтров поиска донора, фиксация Якоря, удаление SFX.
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
import { DRUM_KITS } from './assets/drum-kits';

const MIDI_NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export class ReggaeBrain {
    private seed: number;
    private mood: Mood;
    private genre: Genre;
    private random: any;
    private useHeritage: boolean;

    private cloudAxioms: any[] = [];
    private activeAnchorId: string | null = null;
    
    private sessionAnchorId: string | null = null; 
    private currentTrackName: string = 'Algorithmic';
    private currentNativeRoot: number | null = null;
    private currentPreferredInstrument: string | null = null;
    
    private currentTheme: { phrase: any[], startBar: number, endBar: number, id: string } | null = null;
    private currentAxiomMaxTick: number = 0;
    private currentTimeScale: number = 1;
    private currentBassTheme: { phrase: any[], startBar: number, endBar: number, id: string } | null = null;
    private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];

    private soloistBusyUntilBar: number = -1;
    private soloistRestingUntilBar: number = -1;
    private currentMutationType: string = 'none';
    private microTransposition: number = 0;
    private sessionAxiomHistory: string[] = [];
    private axiomStartEpoch: number = 0;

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
        const nextInt = (max: number) => {
            if (max <= 0) return 0;
            return Math.floor(next() * max);
        };
        return { next, nextInt };
    }

    private wrapMelody(midi: number): number {
        let v = midi;
        if (!isFinite(v)) return 60;
        while (v > this.MELODY_CEILING) v -= 12;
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
        
        // #ЗАЧЕМ: ПЛАН №3100. Фиксация Якоря. 
        // Мы НЕ сбрасываем sessionAnchorId, если он уже зацеплен.
        if (activeAnchorId) {
            this.activeAnchorId = activeAnchorId;
            this.sessionAnchorId = normalizeStr(activeAnchorId);
        }
        
        if (this.cloudAxioms.length > 0 && this.useHeritage) {
            this.soloistBusyUntilBar = -1;
        }
    }

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number): number {
        if (totalBars <= 0 || isFinite(totalBars) === false) return 0;
        // #ЗАЧЕМ: 100% Линейная навигация.
        const barsElapsed = epoch - startEpoch;
        return Math.max(0, barsElapsed) % totalBars;
    }

    private phraseBarCount(phrase: any[]): number {
        if (!phrase || phrase.length === 0) return 1;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        return Math.max(1, Math.floor(maxT / TICKS_PER_BAR) + 1);
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): number | undefined {
        if (!this.useHeritage || this.cloudAxioms.length === 0) return undefined;

        const poolToUse = this.cloudAxioms.filter(ax => ax && ax.ignored !== true);
        
        // 1. Поиск Якоря
        let effectiveAnchor = (this.activeAnchorId) ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        
        if (!effectiveAnchor) {
             // #ЗАЧЕМ: Расширенный фильтр для Регги.
             const reggaeKeywords = ['reggae', 'dub', 'roots', 'ska', 'jamaica'];
             const matchingTracks = poolToUse.filter(ax => {
                const genres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map(g => String(g).toLowerCase());
                const compId = String(ax.compositionId || '').toLowerCase();
                const tags = (Array.isArray(ax.tags) ? ax.tags : [ax.tags]).map(t => String(t).toLowerCase());
                
                return genres.some(g => reggaeKeywords.some(k => g.includes(k))) || 
                       reggaeKeywords.some(k => compId.includes(k)) ||
                       tags.some(t => reggaeKeywords.some(k => t.includes(k)));
             });

             if (matchingTracks.length > 0) {
                 const first = matchingTracks[calculateMusiNum(this.seed, 13, 0, matchingTracks.length)];
                 this.sessionAnchorId = normalizeStr(first.compositionId);
                 effectiveAnchor = this.sessionAnchorId;
             } else {
                 // Fallback: берем любой доступный трек, чтобы не играть голый алгоритмик
                 const anyTrack = poolToUse[calculateMusiNum(this.seed, 17, 0, poolToUse.length)];
                 if (anyTrack) {
                     this.sessionAnchorId = normalizeStr(anyTrack.compositionId);
                     effectiveAnchor = this.sessionAnchorId;
                 }
             }
        }

        // 2. Сбор ансамбля из зафиксированного донора
        let filteredPool = effectiveAnchor 
            ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : [];

        if (filteredPool.length > 0) {
            let basePool = filteredPool.filter(ax => ax.role === 'melody');
            if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role && ax.role.toLowerCase().includes('accomp'));

            if (basePool.length > 0) {
                // В линейном режиме берем по очереди
                const freshLicks = basePool.filter(ax => !this.sessionAxiomHistory.includes(ax.id));
                let selected = freshLicks.length > 0 ? freshLicks[0] : basePool[0];

                if (selected) {
                    this.sessionAxiomHistory.push(selected.id);
                    if (this.sessionAxiomHistory.length > 50) this.sessionAxiomHistory.shift();

                    this.currentTrackName = selected.compositionId;
                    this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                    this.currentPreferredInstrument = selected.preferredInstrument || null;

                    const baseBars = selected.bars || 4;
                    const mPhrase = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
                    this.currentTheme = { phrase: mPhrase, startBar: epoch, endBar: epoch + baseBars, id: selected.id };

                    const bassSibling = filteredPool.find(ax => ax.role === 'bass' && ax.barOffset === selected.barOffset);
                    if (bassSibling) {
                        this.currentBassTheme = { phrase: decompressCompactPhrase(bassSibling.phrase), startBar: epoch, endBar: epoch + baseBars, id: bassSibling.id };
                    }

                    this.currentAccompAxioms = filteredPool.filter(ax => ax.role && (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && ax.barOffset === selected.barOffset)
                        .map(ax => ({
                            phrase: decompressCompactPhrase(ax.phrase),
                            role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument
                        }));

                    this.currentAxiomMaxTick = baseBars * TICKS_PER_BAR;
                    this.soloistBusyUntilBar = epoch + baseBars;
                    this.axiomStartEpoch = epoch;
                    return selected.nativeBpm || undefined;
                }
            }
        }
        
        this.currentTrackName = 'Algorithmic Roots';
        this.soloistBusyUntilBar = epoch + 4;
        return undefined;
    }

    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;
        this.currentTimeScale = navInfo.currentPart.instrumentRules?.melody?.timeScale || 1;
        const events: FractalEvent[] = [];
        const instrumentOverrides: Partial<InstrumentHints> = {};
        
        if (epoch % 4 === 0) {
            const roll = calculateMusiNum(epoch, 23, this.seed, 100);
            if (roll < 40) this.currentMutationType = 'none';
            else if (roll < 65) this.currentMutationType = 'inversion';
            else if (roll < 85) this.currentMutationType = 'retrograde';
            else this.currentMutationType = 'jitter';
        }

        const isSoloistFree = epoch >= this.soloistBusyUntilBar;
        if (isSoloistFree && this.soloistRestingUntilBar <= epoch) {
            if (this.random.next() < 0.12 || tension < 0.15) this.soloistRestingUntilBar = epoch + 1; 
        }
        const isSoloistResting = epoch < this.soloistRestingUntilBar;

        let newBpm: number | undefined;
        if (isSoloistFree && !isSoloistResting) {
            newBpm = this.selectNextAxiom(navInfo, dna, epoch);
        }

        const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
        const resChord = { ...currentChord, rootNote: resRoot };
        const kit = DRUM_KITS.reggae.standard;

        const ensembleTotalBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const ensembleAnchor = this.axiomStartEpoch || 0;
        const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, ensembleTotalBars);

        if (hints.drums) {
            events.push(...this.renderReggaeGroove(epoch, tension, kit, isSoloistResting));
        }

        let m: FractalEvent[] = [];
        if (hints.melody && !isSoloistResting) {
            if (this.currentTheme && epoch < this.currentTheme.endBar) {
                m = this.renderHeritageMelody(epoch, resChord, tension, this.currentTimeScale, mosaicBar);
            }
            if (m.length === 0) {
                m = this.renderGapFiller(epoch, resChord, tension);
            }
            if (this.currentPreferredInstrument) {
                instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'reggae');
            }
            m.forEach(e => e.pan = -0.18);
            events.push(...m);
        }

        const isMelodySilentInBar = (m.length === 0);
        if (hints.bass) {
            let b: FractalEvent[] = [];
            if (this.currentBassTheme && epoch < this.currentBassTheme.endBar) {
                b = this.renderHeritageBass(epoch, resChord, tension, mosaicBar);
            } else {
                b = this.renderGenerativeBass(epoch, resChord, tension);
            }
            if (isMelodySilentInBar && (epoch % 2 === 1)) {
                b.push(...this.renderDubBassFill(resChord, tension));
            }
            events.push(...b);
        }

        const usedTargetLayers = new Set<string>();
        // #ЗАЧЕМ: ПЛАН №4202. Плотность аккомпанемента 0.7.
        const shouldPlayAccomp = this.random.next() <= 0.7;

        if (shouldPlayAccomp) {
            this.currentAccompAxioms.forEach(ax => {
                const role = ax.role.toLowerCase();
                let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : (role.includes('harmony') ? 'harmony' : null));
                if (target && (hints as any)[target] && !usedTargetLayers.has(target)) {
                    const rendered = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, mosaicBar);
                    if (rendered.length > 0) {
                        if (ax.preferredInstrument) {
                            instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'reggae');
                        }
                        events.push(...rendered);
                        usedTargetLayers.add(target);
                    }
                }
            });

            if (hints.accompaniment && !usedTargetLayers.has('accompaniment')) {
                const skankAcc = this.renderJazzDubSkank(epoch, resChord, tension, m);
                skankAcc.forEach(e => e.pan = 0.12);
                events.push(...skankAcc);
                usedTargetLayers.add('accompaniment');
            }
        }

        if (hints.pianoAccompaniment && !usedTargetLayers.has('pianoAccompaniment')) {
            const shadowPiano = this.renderVirtuosoPiano(epoch, resChord, tension, m);
            if (shadowPiano.events.length > 0) {
                shadowPiano.events.forEach(e => e.pan = 0.22);
                events.push(...shadowPiano.events);
                usedTargetLayers.add('pianoAccompaniment');
            }
        }

        if (hints.harmony && !usedTargetLayers.has('harmony')) {
            const hEvents = this.renderGenerativeHarmony(resChord, epoch, tension);
            hEvents.forEach(e => e.pan = 0.3);
            events.push(...hEvents);
            usedTargetLayers.add('harmony');
        }

        events.push(...this.renderAtmosphericEvents(epoch, tension));

        events.forEach(e => {
            if (!e.params) e.params = {};
            e.params.tension = tension;
        });

        return {
            events: events.filter(e => isFinite(e.time) && isFinite(e.duration) && isFinite(e.note)),
            tension,
            beautyScore: 0.98,
            trackName: this.currentTrackName,
            mutationType: this.currentMutationType,
            newBpm,
            instrumentOverrides,
            activeAxioms: { melody: this.currentTheme ? this.currentTheme.id : 'Dub Jazz' },
            narrative: `Reggae Session: ${this.currentTrackName}`
        };
    }

    private renderReggaeGroove(epoch: number, tension: number, kit: any, isSoloistResting: boolean): FractalEvent[] {
        const events: FractalEvent[] = [];
        const isFourthBar = (epoch % 4 === 3);

        events.push({
            type: kit.kick[0], note: 36, time: 6 * TICK_TO_BEAT, duration: 0.2, weight: 1.1,
            technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
        });
        events.push({
            type: kit.snare[0], note: 38, time: 6 * TICK_TO_BEAT, duration: 0.2, weight: 1.15,
            technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
        });

        if (tension > 0.6) {
            events.push({
                type: kit.kick[0], note: 36, time: 0, duration: 0.2, weight: 0.9,
                technique: 'hit' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing
            });
        }

        [1.5, 4.5, 7.5, 10.5].forEach(t => {
            events.push({
                type: kit.hihat[0], note: 42, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.35,
                technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing
            });
        });

        if (isFourthBar || isSoloistResting) {
            [9.0, 10.5].forEach((t, idx) => {
                const sample = idx === 0 ? 'perc-007' : 'perc-010';
                events.push({
                    type: sample as any, note: 58, time: t * TICK_TO_BEAT, duration: 0.25,
                    weight: 0.6, technique: 'hit' as Technique,
                    dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing, pan: 0.2
                });
            });
        }

        return events;
    }

    private renderJazzDubSkank(epoch: number, chord: GhostChord, tension: number, melodyEvents: FractalEvent[]): FractalEvent[] {
        const root = chord.rootNote + 12 + this.currentTransposition + this.microTransposition;
        const isMinor = chord.chordType === 'minor';
        const intervals = isMinor ? [3, 7, 10, 14] : [4, 7, 11, 14];
        const events: FractalEvent[] = [];
        
        const isSoloistBusy = melodyEvents.length > 3;
        const ticks = isSoloistBusy ? [3, 9] : [3, 6, 9]; 

        ticks.forEach(t => {
            intervals.forEach(interval => {
                events.push({
                    type: 'accompaniment',
                    note: this.constrainAccompanimentOctave(root + interval),
                    time: t * TICK_TO_BEAT,
                    duration: 0.25 * TICK_TO_BEAT, 
                    weight: 0.65 + (tension * 0.15),
                    technique: 'hit' as Technique,
                    dynamics: 'mf' as Dynamics,
                    phrasing: 'staccato' as Phrasing,
                    chordName: MIDI_NOTE_NAMES[root % 12] + (isMinor ? 'm9' : 'maj9')
                });
            });
        });

        return events;
    }

    private renderGenerativeBass(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = this.constrainBassOctave(chord.rootNote - 12 + this.currentTransposition + this.microTransposition);
        const isMinor = chord.chordType === 'minor';
        const fifth = 7;

        const barPattern = epoch % 4;
        let notesConfig: { t: number, n: number, d: number }[] = [];

        if (barPattern === 0) {
            notesConfig = [{ t: 3, n: root, d: 2.5 }, { t: 6, n: root + fifth, d: 2.0 }, { t: 9, n: root + 12, d: 1.5 }];
        } else if (barPattern === 1) {
            notesConfig = [{ t: 3, n: root + (isMinor ? 3 : 4), d: 2.0 }, { t: 6, n: root + fifth, d: 2.0 }, { t: 9, n: root + 10, d: 1.5 }];
        } else {
            notesConfig = [{ t: 3, n: root, d: 2.0 }, { t: 6, n: root + fifth, d: 1.5 }, { t: 9, n: root + 12, d: 1.5 }];
        }

        return notesConfig.map(p => ({
            type: 'bass',
            note: this.constrainBassOctave(p.n),
            time: p.t * TICK_TO_BEAT,
            duration: p.d * TICK_TO_BEAT,
            weight: 0.95,
            technique: 'pulse' as Technique,
            dynamics: 'f' as Dynamics,
            phrasing: 'legato' as Phrasing
        }));
    }

    private renderDubBassFill(chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote - 12 + this.currentTransposition + this.microTransposition;
        const fillScale = chord.chordType === 'minor' ? [0, 3, 5, 7, 10, 12] : [0, 4, 5, 7, 9, 12];
        const events: FractalEvent[] = [];

        [7.5, 9.0, 10.5].forEach((t, i) => {
            events.push({
                type: 'bass',
                note: this.constrainBassOctave(root + fillScale[(i + 2) % fillScale.length]),
                time: t * TICK_TO_BEAT,
                duration: 1.2 * TICK_TO_BEAT,
                weight: 0.85,
                technique: 'pulse' as Technique,
                dynamics: 'mf' as Dynamics,
                phrasing: 'legato' as Phrasing
            });
        });

        return events;
    }

    private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, timeScale: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentTheme) return [];
        let phrase = this.applyMutationLogic(this.currentTheme.phrase, tension, this.seed + epoch);
        const localBar = Math.abs(mosaicBar) % this.phraseBarCount(phrase);
        const offset = localBar * TICKS_PER_BAR;
        const barNotes = phrase.filter(n => n.t >= offset && n.t < offset + (TICKS_PER_BAR / timeScale));

        return barNotes.map(n => ({
            type: 'melody',
            note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.microTransposition),
            time: (n.t - offset) * TICK_TO_BEAT * timeScale,
            duration: n.d * TICK_TO_BEAT * timeScale,
            weight: 0.85, technique: 'pick' as Technique,
            dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentBassTheme) return [];
        let phrase = this.applyMutationLogic(this.currentBassTheme.phrase, tension, this.seed + epoch);
        const localBar = Math.abs(mosaicBar) % this.phraseBarCount(phrase);
        const offset = localBar * TICKS_PER_BAR;
        const barNotes = phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR);

        return barNotes.map(n => ({
            type: 'bass',
            note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT,
            weight: 0.9, technique: 'pulse' as Technique,
            dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, mosaicBar: number): FractalEvent[] {
        let mutated = this.applyMutationLogic(phrase, tension, this.seed + epoch + 1);
        const localBar = Math.abs(mosaicBar) % this.phraseBarCount(mutated);
        const offset = localBar * TICKS_PER_BAR;
        return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.microTransposition),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.45,
            technique: 'swell' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderGenerativeHarmony(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
        if (this.random.next() > (0.1 + tension * 0.4)) return [];
        const t = (epoch % 2 === 0) ? 3 : 9;
        const root = chord.rootNote + 12 + this.currentTransposition + this.microTransposition;
        const isMinor = chord.chordType === 'minor';
        const intervals = isMinor ? [0, 3, 7, 10] : [0, 4, 7, 11];
        return intervals.map(interval => ({
            type: 'harmony', note: this.constrainAccompanimentOctave(root + interval),
            time: t * TICK_TO_BEAT, duration: 0.4 * TICK_TO_BEAT, weight: 0.35,
            technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing,
            chordName: MIDI_NOTE_NAMES[root % 12] + (isMinor ? 'm7' : 'maj7')
        }));
    }

    private renderVirtuosoPiano(epoch: number, chord: GhostChord, tension: number, melodyEvents: FractalEvent[]): { events: FractalEvent[], style: string } {
        if (this.random.next() > 0.35) return { events: [], style: 'none' };
        const isMinor = chord.chordType === 'minor';
        
        const events: FractalEvent[] = [];
        if (melodyEvents.length > 0) {
            melodyEvents.forEach((m, idx) => {
                if (idx % 2 === 0) {
                    events.push({
                        type: 'pianoAccompaniment',
                        note: this.wrapMelody(m.note + (isMinor ? 3 : 4)),
                        time: m.time + (0.25 * TICK_TO_BEAT), 
                        duration: 0.4 * TICK_TO_BEAT,
                        weight: 0.5, technique: 'hit' as Technique,
                        dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing
                    });
                }
            });
            return { style: 'Dub Echoes', events };
        }
        return { style: 'none', events: [] };
    }

    private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        const root = chord.rootNote + 12 + this.currentTransposition + this.microTransposition;
        const scale = chord.chordType === 'minor' ? [0, 3, 5, 7, 10] : [0, 4, 7, 9, 11]; 
        const offbeats = [1.5, 3.0, 4.5, 7.5, 9.0, 10.5];
        const count = calculateMusiNum(epoch, 7, this.seed, 3) + 1; 

        for (let i = 0; i < count; i++) {
            const tIdx = calculateMusiNum(epoch + i, 11, this.seed, offbeats.length);
            events.push({
                type: 'melody', note: this.wrapMelody(root + scale[calculateMusiNum(epoch + i, 13, this.seed, scale.length)]),
                time: offbeats[tIdx] * TICK_TO_BEAT, duration: 0.5 * TICK_TO_BEAT, 
                weight: 0.6 + (tension * 0.2), technique: 'pick' as Technique,
                dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing
            });
        }
        return events;
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        const prob = 0.22 + (tension * 0.15);
        if (this.random.next() < prob) {
            events.push({
                type: 'sparkles', note: 60, time: this.random.next() * 3.5, duration: 4.0, weight: 1.0,
                technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
                params: { category: 'ambient_common' }
            });
        }
        // #ЗАЧЕМ: SFX ЗАПРЕЩЕН В РЕГГИ. Блок генерации удален.
        return events;
    }

    private constrainBassOctave(n: number): number { let v = n; while (v > 47) v -= 12; while (v < 31) v += 12; return v; }
    private constrainAccompanimentOctave(n: number): number { let v = n; while (n > 71) n -= 12; while (n < 48) n += 12; return v; }
}
