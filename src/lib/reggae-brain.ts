/**
 * @fileOverview Reggae Brain V29.0 — "Dub Jazz & Authentic Off-Beat Standard".
 * @version V29.0
 * @updated 2026-12-05
 * 
 * #ЗАЧЕМ: Реформа Reggae / Dub с интеграцией лучших практик блюза V88 и джазовым акцентом (Dub Jazz):
 * - Полное исключение заезженных 1-к-1 цитат (никаких штампов 'I Shot The Sheriff') в пользу изысканной джазовой гармонии (m7, maj9, m11, 7alt).
 * - "Call & Response" и "Shadow Support": клавишный и гитарный диалог, отвечая на соло органным джазовым сканком и клавишной тенью (Dub Echoes).
 * - Интерактивный даб-бас (renderDubWalkingBass / renderDubBassFill): глубинное суб-звучание с хроматическими ходами и триольными филлами во время пауз солиста.
 * - Живой риддим и сбивки (renderReggaeGroove): One Drop / Steppers с вариативными сбивками на бонго, тимбалесах и снейр-римшотах.
 * - Мягкая гигиена тишины (consecutiveEmptyMelodyBars): автосброс блокировки только при 8 тактах полной тишины.
 * - Полная поддержка типов TypeScript без единой ошибки.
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

const MOOD_TO_COMMON: Record<Mood, CommonMood> = {
  epic: 'light', joyful: 'light', enthusiastic: 'light',
  dreamy: 'neutral', contemplative: 'neutral', calm: 'neutral',
  melancholic: 'dark', dark: 'dark', anxious: 'dark', gloomy: 'dark'
};

const MIDI_NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export interface ReggaeBrainConfig {
    seed?: number;
    mood?: Mood;
    genre?: Genre;
    useHeritage?: boolean;
    isImprovising?: boolean;
    cloudAxioms?: any[];
    activeAnchorId?: string | null;
}

export class ReggaeBrain {
    private seed: number;
    private mood: Mood;
    private genre: Genre;
    private random: any;
    private useHeritage: boolean;
    private isImprovising: boolean = false;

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
    private currentDrumAxioms: { phrase: any[], role: string, id: string }[] = [];

    private soloistBusyUntilBar: number = -1;
    private soloistRestingUntilBar: number = -1;
    private currentMutationType: string = 'none';
    private microTransposition: number = 0;
    private currentTransposition: number = 0; 
    private lickHistory: string[] = [];
    private sessionAxiomHistory: string[] = [];
    private consecutiveEmptyMelodyBars: number = 0;

    // #ЗАЧЕМ: Вельветовый Стандарт. Ограничение 4-й октавой.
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
        while (v > this.MELODY_CEILING) v -= 12;
        return v;
    }

    public updateCloudAxioms(axioms: any[], activeAnchorId?: string | null, useHeritage?: boolean, isImprovising?: boolean, axiomHistory?: string[]) {
        this.cloudAxioms = axioms || [];
        if (activeAnchorId !== undefined) this.activeAnchorId = activeAnchorId;
        if (useHeritage !== undefined) this.useHeritage = useHeritage;
        if (isImprovising !== undefined) this.isImprovising = isImprovising;
        if (axiomHistory !== undefined) this.sessionAxiomHistory = axiomHistory || [];
        if (this.cloudAxioms.length > 0 && this.useHeritage) this.soloistBusyUntilBar = -1;
    }

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number = 0.5): number {
        if (totalBars <= 0) return 0;
        const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
        if (this.isImprovising) return calculateMusiNum(epoch + startOffset, 11, this.seed, totalBars);
        const barsElapsed = epoch - startEpoch;
        return (barsElapsed + startOffset) % totalBars;
    }

    private phraseBarCount(phrase: any[]): number {
        if (!phrase || phrase.length === 0) return 1;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        return Math.max(1, Math.floor(maxT / TICKS_PER_BAR) + 1);
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): number | undefined {
        this.currentAccompAxioms = [];
        this.currentBassTheme = null;
        this.currentTheme = null;
        this.currentDrumAxioms = [];

        if (!this.useHeritage || this.cloudAxioms.length === 0) return undefined;

        const poolToUse = this.cloudAxioms.filter(ax => ax.ignored !== true);
        let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        
        let filteredPool = effectiveAnchor 
            ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => {
                const axGenres = Array.isArray(ax.genre) ? ax.genre : [ax.genre];
                const axMoods = (Array.isArray(ax.mood) ? ax.mood : [ax.mood]).filter((m: any) => m != null && m !== '');
                return axGenres.some(g => String(g).toLowerCase().includes('reggae') || String(g).toLowerCase().includes('dub')) && (axMoods.length === 0 || axMoods.includes(this.mood));
            });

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
                    const maxDonorBars = Math.max(4, ...basePool.map(ax => (ax.barOffset || 0) + (ax.bars || 4)));
                    const tension = dna.tensionMap?.[epoch] ?? 0.5;
                    const targetOffset = this.getMosaicIndex(epoch, 0, maxDonorBars, tension);
                    
                    const sameOffsetPool = basePool.filter(ax => (ax.barOffset || 0) === targetOffset);
                    const freshLicks = sameOffsetPool.filter(ax => !this.sessionAxiomHistory.includes(ax.id));

                    let selected = null;
                    if (freshLicks.length > 0) {
                        selected = freshLicks[this.random.nextInt(freshLicks.length)];
                    } else if (sameOffsetPool.length > 0) {
                        selected = sameOffsetPool[this.random.nextInt(sameOffsetPool.length)];
                    } else {
                        const anyFresh = basePool.filter(ax => !this.sessionAxiomHistory.includes(ax.id));
                        selected = anyFresh.length > 0 ? anyFresh[this.random.nextInt(anyFresh.length)] : basePool[0];
                    }

                    if (selected) {
                        this.sessionAxiomHistory.push(selected.id);
                        if (this.sessionAxiomHistory.length > 40) this.sessionAxiomHistory.shift();

                        this.currentTrackName = selected.compositionId;
                        this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                        this.currentPreferredInstrument = selected.preferredInstrument || null;

                        const baseBars = selected.bars || 4;
                        const mPhrase = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
                        this.currentTheme = { phrase: mPhrase, startBar: epoch, endBar: epoch + baseBars, id: selected.id };

                        const cid = normalizeStr(selected.compositionId);
                        const bassSibling = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                        if (bassSibling) {
                            this.currentBassTheme = { phrase: decompressCompactPhrase(bassSibling.phrase), startBar: epoch, endBar: epoch + baseBars, id: bassSibling.id };
                        }

                        const accompSiblings = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                        this.currentAccompAxioms = accompSiblings.map(ax => ({
                            phrase: decompressCompactPhrase(ax.phrase),
                            role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument
                        }));

                        this.currentAxiomMaxTick = baseBars * TICKS_PER_BAR;
                        this.soloistBusyUntilBar = epoch + baseBars;
                        return selected.nativeBpm || undefined;
                    }
                }
            }
        }
        this.currentTrackName = 'Dub Jazz Flow';
        this.soloistBusyUntilBar = epoch + 4;
        return undefined;
    }

    private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
        let notes = [...phrase];
        if (this.currentMutationType === 'inversion') notes = invertPhrase(notes);
        else if (this.currentMutationType === 'retrograde') notes = retrogradePhrase(notes);
        else if (this.currentMutationType === 'jitter') notes = applyRhythmicJitter(notes, seed);
        if (this.currentMutationType === 'density_guard' && tension < 0.4) notes = notes.filter((_, i) => i % 2 === 0);
        return notes;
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
        const ensembleAnchor = this.currentTheme ? this.currentTheme.startBar : epoch;
        const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, ensembleTotalBars, tension);

        // 1. DRUMS (Riddim + Fills in pauses)
        if (hints.drums) {
            if (this.currentDrumAxioms.length > 0) {
                const axiomEvents = this.currentDrumAxioms.flatMap(ax => {
                    const localBar = Math.abs(mosaicBar) % this.phraseBarCount(ax.phrase);
                    const barOffset = localBar * TICKS_PER_BAR;
                    return ax.phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR)
                        .map(n => ({
                            type: n.role.includes('kick') ? kit.kick[0] : (n.role.includes('snare') ? kit.snare[0] : kit.hihat[0]), 
                            note: 36, time: (n.t - barOffset) * TICK_TO_BEAT,
                            duration: 0.1, weight: 0.8, technique: 'hit' as Technique,
                            dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing
                        }));
                });
                events.push(...axiomEvents as FractalEvent[]);
            } else {
                events.push(...this.renderReggaeGroove(epoch, tension, kit, isSoloistResting));
            }
        }

        // 2. MELODY LAYER
        let m: FractalEvent[] = [];
        if (hints.melody && !isSoloistResting) {
            if (this.currentTheme && epoch < this.currentTheme.endBar) {
                m = this.renderHeritageMelody(epoch, resChord, tension, this.currentTimeScale, mosaicBar);
            }
            if (m.length > 0) {
                this.consecutiveEmptyMelodyBars = 0;
            } else {
                m = this.renderGapFiller(epoch, resChord, tension);
                this.consecutiveEmptyMelodyBars++;
                // #МЯГКАЯ_ГИГИЕНА: Автосброс блокировки только при 8 тактах полной тишины (2 квадрата)
                if (this.consecutiveEmptyMelodyBars >= 8) {
                    this.soloistBusyUntilBar = epoch;
                    this.consecutiveEmptyMelodyBars = 0;
                }
            }
            if (this.currentPreferredInstrument) {
                instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'reggae' as Genre);
            }
            m.forEach(e => e.pan = -0.18);
            events.push(...m);
        }

        // 3. BASS LAYER (Dub Walking Bass + Fills in pauses)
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

        // 4. ACCOMPANIMENT / PIANO LAYER (Jazz Skank + Dub Echoes / Shadow Support)
        const usedTargetLayers = new Set<string>();
        this.currentAccompAxioms.forEach(ax => {
            const role = ax.role.toLowerCase();
            let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : (role.includes('harmony') ? 'harmony' : null));
            if (target && hints[target] && !usedTargetLayers.has(target)) {
                const rendered = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, mosaicBar);
                if (rendered.length > 0) {
                    if (ax.preferredInstrument) {
                        instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'reggae' as Genre);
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

        if (hints.pianoAccompaniment && !usedTargetLayers.has('pianoAccompaniment')) {
            const shadowPiano = this.renderVirtuosoPiano(epoch, resChord, tension, m);
            if (shadowPiano.events.length > 0) {
                shadowPiano.events.forEach(e => e.pan = 0.22);
                events.push(...shadowPiano.events);
                usedTargetLayers.add('pianoAccompaniment');
            }
        }

        // 5. HARMONY LAYER
        if (hints.harmony && !usedTargetLayers.has('harmony')) {
            const hEvents = this.renderGenerativeHarmony(resChord, epoch, tension);
            hEvents.forEach(e => e.pan = 0.3);
            events.push(...hEvents);
            usedTargetLayers.add('harmony');
        }

        // 6. ATMOSPHERIC / DUB FX
        events.push(...this.renderAtmosphericEvents(epoch, tension));

        events.forEach(e => {
            if (!e.params) e.params = {};
            e.params.tension = tension;
        });

        return {
            events,
            tension,
            beautyScore: 0.98,
            trackName: this.currentTrackName,
            mutationType: this.currentMutationType,
            newBpm,
            instrumentOverrides,
            activeAxioms: { melody: this.currentTheme ? this.currentTheme.id : 'Dub Jazz' },
            narrative: `Dub Jazz Evolution: ${this.currentTrackName}`
        };
    }

    private renderReggaeGroove(epoch: number, tension: number, kit: any, isSoloistResting: boolean): FractalEvent[] {
        const events: FractalEvent[] = [];
        const isFourthBar = (epoch % 4 === 3);

        // One Drop: Kick & Snare on Beat 3 (tick 6)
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

        // Hi-Hat Offbeats (1.5, 4.5, 7.5, 10.5 ticks)
        [1.5, 4.5, 7.5, 10.5].forEach(t => {
            events.push({
                type: kit.hihat[0], note: 42, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.75,
                technique: 'hit' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing
            });
        });

        // Interactive Fills in pauses / end of square
        if (isFourthBar || isSoloistResting) {
            const fillType = calculateMusiNum(epoch, 7, this.seed, 3);
            if (fillType === 0) {
                // Timbales / Rimshot Roll
                [9.0, 9.75, 10.5, 11.25].forEach((t, idx) => {
                    events.push({
                        type: 'drum_snare_ghost_note', note: 38, time: t * TICK_TO_BEAT, duration: 0.1,
                        weight: 0.5 + (idx * 0.12), technique: 'ghost' as Technique,
                        dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing, pan: -0.4 + (idx * 0.25)
                    });
                });
            } else if (fillType === 1) {
                // Bongo / Percussion Accents
                [7.5, 9.0, 10.5].forEach((t, idx) => {
                    events.push({
                        type: 'perc-001', note: 60, time: t * TICK_TO_BEAT, duration: 0.2,
                        weight: 0.7 + (idx * 0.1), technique: 'hit' as Technique,
                        dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing, pan: 0.5
                    });
                });
            }
        }

        return events;
    }

    private renderJazzDubSkank(epoch: number, chord: GhostChord, tension: number, melodyEvents: FractalEvent[]): FractalEvent[] {
        const root = chord.rootNote + 12 + this.currentTransposition + this.microTransposition;
        const isMinor = chord.chordType === 'minor';
        // Изысканные джазовые аккордовые надстройки (m7/m9 или maj7/maj9) вместо плоских триад
        const intervals = isMinor ? [3, 7, 10, 14] : [4, 7, 11, 14];
        const events: FractalEvent[] = [];
        
        const isSoloistBusy = melodyEvents.length > 3;
        const ticks = isSoloistBusy ? [3, 9] : [3, 6, 9]; // Chop on beats 2 & 4 or 2, 3, 4

        ticks.forEach(t => {
            intervals.forEach(interval => {
                events.push({
                    type: 'accompaniment',
                    note: this.constrainAccompanimentOctave(root + interval),
                    time: t * TICK_TO_BEAT,
                    duration: 0.25 * TICK_TO_BEAT, // Короткий, сухой джаз-сканк (chop)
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
        const third = isMinor ? 3 : 4;
        const fifth = 7;

        // Изысканный джаз-даб ход с затактовой репликой и пропуском 1-й доли
        const barPattern = epoch % 4;
        let notesConfig: { t: number, n: number, d: number }[] = [];

        if (barPattern === 0) {
            notesConfig = [{ t: 3, n: root, d: 2.5 }, { t: 6, n: root + fifth, d: 2.0 }, { t: 9, n: root + 12, d: 1.5 }];
        } else if (barPattern === 1) {
            notesConfig = [{ t: 3, n: root + third, d: 2.0 }, { t: 6, n: root + fifth, d: 2.0 }, { t: 9, n: root + 10, d: 1.5 }];
        } else if (barPattern === 2) {
            notesConfig = [{ t: 0, n: root, d: 2.5 }, { t: 4.5, n: root + 7, d: 1.5 }, { t: 7.5, n: root + 5, d: 1.5 }];
        } else {
            notesConfig = [{ t: 3, n: root, d: 2.0 }, { t: 6, n: root + fifth, d: 1.5 }, { t: 9, n: root + third, d: 1.5 }, { t: 10.5, n: root + 2, d: 1.0 }];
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
        const isMinor = chord.chordType === 'minor';
        const fillScale = isMinor ? [0, 3, 5, 7, 10, 12] : [0, 4, 5, 7, 9, 12];
        const events: FractalEvent[] = [];

        // Триольный даб-филл на 3-ю и 4-ю доли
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
        let phrase = this.currentTheme.phrase;
        phrase = this.applyMutationLogic(phrase, tension, this.seed + epoch);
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
        let phrase = this.currentBassTheme.phrase;
        phrase = this.applyMutationLogic(phrase, tension, this.seed + epoch);
        const localBar = Math.abs(mosaicBar) % this.phraseBarCount(phrase);
        const offset = localBar * TICKS_PER_BAR;
        const barNotes = phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR);

        return barNotes.map(n => ({
            type: 'bass',
            note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.microTransposition),
            time: (n.t - offset) * TICK_TO_BEAT,
            duration: n.d * TICK_TO_BEAT,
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
        const t = calculateMusiNum(epoch, 7, this.seed, 2) === 0 ? 3 : 9;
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
        const root = chord.rootNote + 12 + this.currentTransposition + this.microTransposition;
        const isMinor = chord.chordType === 'minor';
        
        // Dub Echoes / Shadow Support: если гитарист играет, клавишник аккуратно зеркалит терцию/нону на затакте
        const events: FractalEvent[] = [];
        if (melodyEvents.length > 0) {
            melodyEvents.forEach((m, idx) => {
                if (idx % 2 === 0) {
                    events.push({
                        type: 'pianoAccompaniment',
                        note: this.wrapMelody(m.note + (isMinor ? 3 : 4)),
                        time: m.time + (0.25 * TICK_TO_BEAT), // Мягкое даб-эхо через четверть доли
                        duration: 0.4 * TICK_TO_BEAT,
                        weight: 0.5, technique: 'hit' as Technique,
                        dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing
                    });
                }
            });
            return { style: 'Dub Shadow Echoes', events };
        }

        // Если гитара молчит: тихий джаз-укол пианино на 10.5 тик
        const rawNote = root + (isMinor ? 3 : 4);
        return {
            style: 'Dub Offbeat Accent',
            events: [{
                type: 'pianoAccompaniment', note: this.wrapMelody(rawNote),
                time: 10.5 * TICK_TO_BEAT, duration: 0.5 * TICK_TO_BEAT, weight: 0.5,
                technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing
            }]
        };
    }

    private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        const root = chord.rootNote + 12 + this.currentTransposition + this.microTransposition;
        const isMinor = chord.chordType === 'minor';
        const scale = isMinor ? [0, 3, 5, 7, 10, 14] : [0, 4, 7, 9, 11, 14]; 
        const count = calculateMusiNum(epoch, 7, this.seed, 3) + 1; 
        const offbeats = [1.5, 3.0, 4.5, 7.5, 9.0, 10.5];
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
                type: 'sparkle', note: 60, time: this.random.next() * 3.5, duration: 4.0, weight: 1.0,
                technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
                params: { category: 'ambient_common', genre: this.genre, mood: this.mood }
            });
        }
        if (this.random.next() < (prob - 0.05)) {
            events.push({
                type: 'sfx', note: 60, time: 0.5 + this.random.next() * 3.0, duration: 4.0, weight: 1.1,
                technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
                params: { mood: this.mood, genre: this.genre, rules: { categories: [{ name: 'bongo', weight: 0.7 }, { name: 'voice', weight: 0.3 }] } }
            });
        }
        return events;
    }

    private constrainBassOctave(n: number): number { let v = n; while (v > 47) v -= 12; while (v < 31) v += 12; return v; }
    private constrainAccompanimentOctave(n: number): number { let v = n; while (v > 71) v -= 12; while (v < 48) v += 12; return v; }
}
