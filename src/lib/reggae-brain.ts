/**
 * @fileOverview Reggae Brain V30.0 — "Absolute Anchor Lock Protocol".
 * @version V30.0
 * @updated 2026-12-05
 * 
 * #ЗАЧЕМ: Тотальное устранение перескоков между треками (ПЛАН №4560):
 * - Hard Lock: Если трек-донор выбран, поиск новых аксиом ограничен ТОЛЬКО этим треком.
 * - Sequential logic: При выборе следующей фразы приоритет отдается следующему barOffset.
 * - Zero SFX: Полное удаление логики генерации спецэффектов.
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

export class ReggaeBrain {
    private seed: number;
    private mood: Mood;
    private genre: Genre;
    private random: any;
    private useHeritage: boolean;

    private cloudAxioms: any[] = [];
    private activeAnchorId: string | null = null;
    
    // Внутренняя память о "зацепленном" треке
    private sessionAnchorId: string | null = null; 
    private currentTrackName: string = 'Algorithmic';
    private currentNativeRoot: number | null = null;
    private currentPreferredInstrument: string | null = null;
    
    private currentTheme: { phrase: any[], startBar: number, endBar: number, id: string, offset: number } | null = null;
    private currentAxiomMaxTick: number = 0;
    private currentTimeScale: number = 1;
    private currentBassAxiom: any[] = [];
    private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];

    private soloistBusyUntilBar: number = -1;
    private soloistRestingUntilBar: number = -1;
    private currentMutationType: string = 'none';
    private microTransposition: number = 0;
    private currentTransposition: number = 0; 
    private sessionAxiomHistory: string[] = [];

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

    public updateCloudAxioms(axioms: any[], activeAnchorId?: string | null, useHeritage?: boolean, axiomHistory?: string[]) {
        this.cloudAxioms = axioms || [];
        if (activeAnchorId !== undefined) this.activeAnchorId = activeAnchorId;
        if (useHeritage !== undefined) this.useHeritage = useHeritage;
        if (axiomHistory !== undefined) this.sessionAxiomHistory = axiomHistory || [];
        
        // Если принудительно задан якорь в UI - фиксируем его
        if (this.activeAnchorId) {
            this.sessionAnchorId = normalizeStr(this.activeAnchorId);
        }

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

    private phraseBarCount(phrase: any[]): number {
        if (!phrase || phrase.length === 0) return 1;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        return Math.max(1, Math.floor(maxT / TICKS_PER_BAR) + 1);
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): number | undefined {
        if (!this.useHeritage || this.cloudAxioms.length === 0) return undefined;

        const poolToUse = this.cloudAxioms.filter(ax => ax && ax.ignored !== true);
        
        // #ЗАЧЕМ: ПРИНУДИТЕЛЬНЫЙ ХОЛДИНГ. Если уже есть зацепленный трек - ищем только в нем.
        let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        
        let filteredPool = effectiveAnchor 
            ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => {
                const axGenres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map(g => String(g).toLowerCase());
                const axMoods = (Array.isArray(ax.mood) ? ax.mood : [ax.mood]).filter((m: any) => m != null && m !== '');
                const isReggae = axGenres.some(g => g.includes('reggae') || g.includes('dub') || g.includes('roots'));
                return isReggae && (axMoods.length === 0 || axMoods.includes(this.mood));
            });

        // Если ничего не нашли - расширяем поиск, но только если еще не зафиксировали трек
        if (filteredPool.length === 0 && !effectiveAnchor) {
            filteredPool = poolToUse;
        }

        if (filteredPool.length > 0) {
            // Если трек еще не зафиксирован (первый запуск) - выбираем его
            if (!effectiveAnchor) {
                const firstPick = filteredPool[calculateMusiNum(this.seed, 17, 0, filteredPool.length)];
                this.sessionAnchorId = normalizeStr(firstPick.compositionId);
                effectiveAnchor = this.sessionAnchorId;
                filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
            }

            // Ищем мелодию в рамках ЗАФИКСИРОВАННОГО трека
            let melodyPool = filteredPool.filter(ax => ax.role === 'melody');
            if (melodyPool.length === 0) melodyPool = filteredPool.filter(ax => ax.role && ax.role.toLowerCase().includes('accomp'));

            if (melodyPool.length > 0) {
                // Ищем следующую фразу по порядку (offset)
                const lastOffset = this.currentTheme ? this.currentTheme.offset : -1;
                const nextCandidates = melodyPool.filter(ax => (ax.barOffset || 0) > lastOffset).sort((a,b) => a.barOffset - b.barOffset);
                
                let selected = nextCandidates.length > 0 ? nextCandidates[0] : melodyPool[0];

                if (selected) {
                    this.sessionAxiomHistory.push(selected.id);
                    if (this.sessionAxiomHistory.length > 100) this.sessionAxiomHistory.shift();

                    this.currentTrackName = selected.compositionId;
                    this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                    this.currentPreferredInstrument = selected.preferredInstrument || null;

                    const baseBars = selected.bars || 4;
                    const mPhrase = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
                    this.currentTheme = { phrase: mPhrase, startBar: epoch, endBar: epoch + baseBars, id: selected.id, offset: selected.barOffset || 0 };

                    const cid = normalizeStr(selected.compositionId);
                    // Ищем сиблингов (бас и аккомпанемент) строго в том же треке и на том же офсете
                    const bassSibling = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                    this.currentBassAxiom = bassSibling ? decompressCompactPhrase(bassSibling.phrase) : [];

                    this.currentAccompAxioms = poolToUse.filter(ax => ax.role && (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => ({
                        phrase: decompressCompactPhrase(ax.phrase),
                        role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument
                    }));

                    this.currentAxiomMaxTick = baseBars * TICKS_PER_BAR;
                    this.soloistBusyUntilBar = epoch + baseBars;
                    return selected.nativeBpm || undefined;
                }
            }
        }

        this.currentTrackName = 'Generative Dub';
        this.soloistBusyUntilBar = epoch + 4;
        return undefined;
    }

    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;
        this.currentTimeScale = navInfo.currentPart.instrumentRules?.melody?.timeScale || 1;
        const events: FractalEvent[] = [];
        const instrumentOverrides: Partial<InstrumentHints> = {};
        
        if (epoch % 8 === 0) {
            const roll = this.random.next();
            if (roll < 0.2) this.currentMutationType = 'inversion';
            else if (roll < 0.4) this.currentMutationType = 'retrograde';
            else this.currentMutationType = 'none';
        }

        const isSoloistFree = epoch >= this.soloistBusyUntilBar;
        if (isSoloistFree && this.soloistRestingUntilBar <= epoch) {
            if (this.random.next() < 0.1 || tension < 0.1) this.soloistRestingUntilBar = epoch + 1; 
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
        const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, ensembleTotalBars);

        // 1. RIDDIM DRUMS
        if (hints.drums) {
            events.push(...this.renderReggaeGroove(epoch, tension, kit, isSoloistResting));
        }

        // 2. MELODY
        let m: FractalEvent[] = [];
        if (hints.melody && !isSoloistResting && this.currentTheme && epoch < this.currentTheme.endBar) {
            m = this.renderHeritageMelody(epoch, resChord, tension, mosaicBar);
            if (this.currentPreferredInstrument) {
                instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'reggae');
            }
            m.forEach(e => e.pan = -0.15);
            events.push(...m);
        }

        // 3. BASS
        if (hints.bass) {
            let b: FractalEvent[] = [];
            if (this.currentBassAxiom.length > 0) {
                b = this.renderHeritageBass(epoch, resChord, tension, mosaicBar);
            } else {
                b = this.renderGenerativeBass(epoch, resChord, tension);
            }
            events.push(...b);
        }

        // 4. ACCOMPANIMENT
        const usedTargetLayers = new Set<string>();
        const shouldPlayAccomp = this.random.next() <= 0.7;

        if (shouldPlayAccomp) {
            this.currentAccompAxioms.forEach(ax => {
                const role = ax.role.toLowerCase();
                let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : null);
                if (target && hints[target] && !usedTargetLayers.has(target)) {
                    const rendered = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, mosaicBar);
                    if (rendered.length > 0) {
                        if (ax.preferredInstrument) instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'reggae');
                        events.push(...rendered);
                        usedTargetLayers.add(target);
                    }
                }
            });

            if (hints.accompaniment && !usedTargetLayers.has('accompaniment')) {
                events.push(...this.renderJazzDubSkank(epoch, resChord, tension));
                usedTargetLayers.add('accompaniment');
            }
        }

        // 5. FX (NO SFX)
        events.push(...this.renderSparkles(epoch, tension));

        events.forEach(e => { if (!e.params) e.params = {}; e.params.tension = tension; });

        return {
            events, tension, beautyScore: 0.95,
            trackName: this.currentTrackName,
            mutationType: this.currentMutationType,
            newBpm, instrumentOverrides,
            activeAxioms: { melody: this.currentTheme ? this.currentTheme.id : 'Algorithm' },
            narrative: `Riddim Station: ${this.currentTrackName}`
        };
    }

    private renderReggaeGroove(epoch: number, tension: number, kit: any, isSoloistResting: boolean): FractalEvent[] {
        const events: FractalEvent[] = [];
        // One Drop: Kick & Snare on Beat 3 (tick 6)
        events.push({
            type: kit.kick[0], note: 36, time: 6 * TICK_TO_BEAT, duration: 0.2, weight: 1.1,
            technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
        });
        events.push({
            type: kit.snare[0], note: 38, time: 6 * TICK_TO_BEAT, duration: 0.2, weight: 1.1,
            technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
        });
        // Hats on offbeats
        [1.5, 4.5, 7.5, 10.5].forEach(t => {
            events.push({
                type: kit.hihat[0], note: 42, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.7,
                technique: 'hit' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing
            });
        });
        return events;
    }

    private renderJazzDubSkank(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12;
        const isMinor = chord.chordType === 'minor';
        const intervals = isMinor ? [3, 7, 10] : [4, 7, 11];
        const events: FractalEvent[] = [];
        [3, 9].forEach(t => { // Skank on Beats 2 and 4
            intervals.forEach(interval => {
                events.push({
                    type: 'accompaniment', note: this.constrainAccompanimentOctave(root + interval),
                    time: t * TICK_TO_BEAT, duration: 0.2 * TICK_TO_BEAT, weight: 0.6,
                    technique: 'hit' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing
                });
            });
        });
        return events;
    }

    private renderGenerativeBass(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = this.constrainBassOctave(chord.rootNote - 12);
        return [{
            type: 'bass', note: root, time: 3 * TICK_TO_BEAT, duration: 2 * TICK_TO_BEAT, weight: 0.9,
            technique: 'pulse' as Technique, dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing
        }];
    }

    private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentTheme) return [];
        let phrase = this.applyMutationLogic(this.currentTheme.phrase, tension, this.seed + epoch);
        const localBar = Math.abs(mosaicBar) % this.phraseBarCount(phrase);
        const offset = localBar * TICKS_PER_BAR;
        return phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85,
            technique: 'pick' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
        const localBar = Math.abs(mosaicBar) % this.phraseBarCount(this.currentBassAxiom);
        const offset = localBar * TICKS_PER_BAR;
        return this.currentBassAxiom.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9,
            technique: 'pulse' as Technique, dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, mosaicBar: number): FractalEvent[] {
        let mutated = this.applyMutationLogic(phrase, tension, this.seed + epoch + 1);
        const localBar = Math.abs(mosaicBar) % this.phraseBarCount(mutated);
        const offset = localBar * TICKS_PER_BAR;
        return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.5,
            technique: 'swell' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderSparkles(epoch: number, tension: number): FractalEvent[] {
        if (this.random.next() < 0.2) {
            return [{
                type: 'sparkles', note: 60, time: this.random.next() * 3, duration: 4.0, weight: 0.8,
                technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
                params: { category: 'all' }
            }];
        }
        return [];
    }

    private constrainBassOctave(n: number): number { let v = n; while (v > 47) v -= 12; while (v < 31) v += 12; return v; }
    private constrainAccompanimentOctave(n: number): number { let v = n; while (v > 71) v -= 12; while (v < 48) v += 12; return v; }
}
