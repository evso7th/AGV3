
/**
 * @fileOverview Psybient / Neurospace Brain V38.1 — "Master Riddim Protocol".
 * #ЗАЧЕМ: Исправление TypeError (includes) и оптимизация ударных.
 * #ЧТО: ПЛАН №3801. Фикс доступа к ролям в аксиомах и уточнение вероятностей SFX/Sparkles (0.1/0.2).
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

const LANDSCAPE_NAMES = [
  'Nebula Valley', 'Crystal Canopy', 'Quantum Drift', 'Solar Eclipse', 
  'Emerald Oasis', 'Bioluminescent Reef', 'Astral Horizon', 'Cosmic Tides',
  'Ether Sanctuary', 'Prism Dunes'
];

export interface PsybientBrainConfig {
    seed?: number;
    mood?: Mood;
    genre?: Genre;
    useHeritage?: boolean;
    isImprovising?: boolean;
    cloudAxioms?: any[];
    activeAnchorId?: string | null;
    enableSfx?: boolean;
    enableSparkles?: boolean;
}

export class PsybientBrain {
    private seed: number;
    private mood: Mood;
    private genre: Genre;
    private random: { next: () => number; nextInt: (max: number) => number };
    private useHeritage: boolean;
    private isImprovising: boolean = false;
    
    public enableSfx: boolean = true;
    public enableSparkles: boolean = true;

    private cloudAxioms: any[] = [];
    private activeAnchorId: string | null = null;
    private sessionAnchorId: string | null = null; 

    private currentTrackName: string = 'Psybient Odyssey';
    private currentLandscapeName: string = 'Nebula Valley';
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
    private currentTransposition: number = 0; 
    private microTransposition: number = 0;
    private sessionAxiomHistory: string[] = [];
    private selectedCompositionIds: string[] = [];
    private consecutiveEmptyMelodyBars: number = 0;

    private readonly MELODY_CEILING = 71;

    constructor(seed: number = 1337, mood: Mood = 'dreamy', genre: Genre = 'psybient', useHeritage: boolean = true) {
        this.seed = seed;
        this.mood = mood;
        this.genre = genre || 'psybient';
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
        while (v < 55) v += 12;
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
        this.selectedCompositionIds = selectedCompositionIds || [];
        if (activeAnchorId !== undefined) this.activeAnchorId = activeAnchorId;
        if (this.activeAnchorId === null) this.sessionAnchorId = null;
        
        if (this.cloudAxioms.length > 0 && this.useHeritage) {
            this.soloistBusyUntilBar = -1;
        }
    }

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number = 0.5): number {
        if (totalBars <= 0) return 0;
        const localBar = Math.max(0, epoch - startEpoch);
        return localBar % totalBars;
    }

    private phraseBarCount(phrase: any[]): number {
        if (!phrase || phrase.length === 0) return 4;
        const maxT = Math.max(...phrase.map(n => n.t || 0));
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
                const axGenres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map(g => String(g).toLowerCase());
                const axMoods = (Array.isArray(ax.mood) ? ax.mood : [ax.mood]).filter((m: any) => m != null && m !== '');
                return axGenres.some(g => ['psybient', 'trance', 'downtempo', 'neurospace'].includes(g)) && (axMoods.length === 0 || axMoods.includes(this.mood));
            });

        if (filteredPool.length > 0) {
            let basePool = filteredPool.filter(ax => ax.role === 'melody');
            if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role.toLowerCase().includes('accomp'));

            if (basePool.length > 0) {
                if (!effectiveAnchor) {
                    const first = basePool[calculateMusiNum(this.seed + epoch, 13, 0, basePool.length)];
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
                        this.currentLandscapeName = LANDSCAPE_NAMES[calculateMusiNum(epoch + this.seed, 19, 0, LANDSCAPE_NAMES.length)];
                        this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                        this.currentPreferredInstrument = selected.preferredInstrument || null;

                        const baseBars = selected.bars || 4;
                        const mPhrase = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
                        this.currentTheme = { phrase: mPhrase, startBar: epoch, endBar: epoch + baseBars, id: selected.id };

                        const cid = normalizeStr(selected.compositionId);
                        
                        // Sibling Recovery: Bass
                        const bassSibling = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                        if (bassSibling) {
                            this.currentBassTheme = { phrase: decompressCompactPhrase(bassSibling.phrase), startBar: epoch, endBar: epoch + baseBars, id: bassSibling.id };
                        }

                        // Sibling Recovery: Drums
                        const drumSiblings = poolToUse.filter(ax => ax.role.toLowerCase().includes('drums') && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                        this.currentDrumAxioms = drumSiblings.map(ax => ({ phrase: decompressCompactPhrase(ax.phrase), role: ax.role, id: ax.id }));

                        const accompSiblings = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                        this.currentAccompAxioms = accompSiblings.map(ax => ({
                            phrase: decompressCompactPhrase(ax.phrase),
                            role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument
                        }));

                        this.currentAxiomMaxTick = baseBars * TICKS_PER_BAR;
                        this.axiomStartEpoch = epoch;
                        this.soloistBusyUntilBar = epoch + baseBars;
                        return selected.nativeBpm || undefined;
                    }
                }
            }
        }
        this.currentTrackName = 'Neurospace Journey';
        this.currentLandscapeName = LANDSCAPE_NAMES[calculateMusiNum(epoch + this.seed, 19, 0, LANDSCAPE_NAMES.length)];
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

        if (navInfo.isPartTransition) {
            this.soloistBusyUntilBar = epoch;
            if (!this.activeAnchorId) this.sessionAnchorId = null;
            this.currentTransposition = [0, 2, -2, 5, 7, -5][calculateMusiNum(epoch, 23, this.seed, 6)];
            this.microTransposition = 0;
        }

        if (epoch % 4 === 0) {
            const roll = calculateMusiNum(epoch, 23, this.seed, 100);
            if (roll < 45) this.currentMutationType = 'none';
            else if (roll < 65) this.currentMutationType = 'inversion';
            else if (roll < 80) this.currentMutationType = 'retrograde';
            else this.currentMutationType = 'jitter';
        }

        const isSoloistFree = epoch >= this.soloistBusyUntilBar;
        if (isSoloistFree && this.soloistRestingUntilBar <= epoch) {
            if (this.random.next() < 0.15 || tension < 0.2) this.soloistRestingUntilBar = epoch + 1; 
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

        // --- 1. DRUMS Overhaul (Heritage + Varied Generative) ---
        if (hints.drums) {
            if (this.currentDrumAxioms.length > 0) {
                // Play from Heritage Sibling
                const axiomEvents = this.currentDrumAxioms.flatMap(ax => {
                    const localBar = Math.abs(mosaicBar) % this.phraseBarCount(ax.phrase);
                    const barOffset = localBar * TICKS_PER_BAR;
                    // #ЗАЧЕМ: ПЛАН №3801. n - это нота, ax - это аксиома. Роль берем из n.role.
                    return ax.phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR)
                        .map(n => ({
                            type: n.role && n.role.includes('kick') ? 'drum_kick_reso' : (n.role && n.role.includes('snare') ? 'drum_snare' : 'drum_25693__walter_odington__hackney-hat-1'), 
                            note: 36, time: (n.t - barOffset) * TICK_TO_BEAT,
                            duration: 0.1, weight: 0.85, technique: 'hit' as Technique,
                            dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing
                        }));
                });
                events.push(...axiomEvents as FractalEvent[]);
            } else {
                // Play varied Generative Trance Beat with Rock Accents
                events.push(...this.renderVariedTranceBeat(epoch, tension, isSoloistResting, navInfo.isPartTransition));
            }
        }

        if (hints.accompaniment) {
            events.push(...this.renderAmbientPads(epoch, resChord, tension));
            instrumentOverrides.accompaniment = resolveSemanticTimbre('synth_ambient_pad_lush', tension, 'accompaniment', 'psybient' as Genre);
        }

        let m: FractalEvent[] = [];
        if (hints.melody && !isSoloistResting) {
            if (this.currentTheme && epoch < this.currentTheme.endBar) {
                m = this.renderLandscapeMelody(epoch, resChord, tension, this.currentTimeScale, mosaicBar);
            }
            if (m.length === 0) {
                m = this.renderPsybientGapFiller(epoch, resChord, tension);
            }
            if (this.currentPreferredInstrument) {
                instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'psybient' as Genre);
            } else {
                instrumentOverrides.melody = resolveSemanticTimbre('synth', tension, 'melody', 'psybient' as Genre);
            }
            m.forEach(e => e.pan = -0.15);
            events.push(...m);
        }

        if (hints.bass) {
            let b: FractalEvent[] = [];
            if (this.currentBassTheme && epoch < this.currentBassTheme.endBar) {
                b = this.renderHeritageBass(epoch, resChord, tension, mosaicBar);
            } else {
                b = this.renderPsybientSubBass(epoch, resChord, tension);
            }
            events.push(...b);
            instrumentOverrides.bass = resolveSemanticTimbre('bass_ambient_dark', tension, 'bass', 'psybient' as Genre);
        }

        if (hints.harmony) {
            events.push(...this.renderPsyHarmony(epoch, resChord, tension));
        }
        if (hints.pianoAccompaniment) {
            events.push(...this.renderEcoEchoes(epoch, resChord, tension, m));
        }

        events.push(...this.renderAtmosphericEvents(epoch, tension));

        events.forEach(e => {
            if (!e.params) e.params = {};
            e.params.tension = tension;
        });

        return {
            events,
            tension,
            trackName: `${this.currentTrackName} [${this.currentLandscapeName}]`,
            mutationType: this.currentMutationType,
            newBpm,
            instrumentOverrides,
            activeAxioms: { 
                melody: this.currentTheme ? this.currentTheme.id : 'Neurospace Flow',
                drums: this.currentDrumAxioms.length > 0 ? 'Heritage Sibling' : 'Varied Gen'
            },
            narrative: `Psybient Landscape: ${this.currentLandscapeName} (${this.currentTrackName})`
        };
    }

    /**
     * #ЗАЧЕМ: ПЛАН №3800. Вариативный трансовый бит с роковыми акцентами.
     * Использует богатую "кухню" перкуссии и глубокий блюзовый кик.
     */
    private renderVariedTranceBeat(epoch: number, tension: number, isResting: boolean, isTransition: boolean): FractalEvent[] {
        const events: FractalEvent[] = [];
        const patternSeed = calculateMusiNum(epoch, 13, this.seed, 8); // 8 разных паттернов
        
        // 1. KICK (Foundation)
        // Всегда на 1, 3 (база). На высоком напряжении - каждые четверти.
        const kickTicks = (tension > 0.6 || isTransition) ? [0, 3, 6, 9] : [0, 6];
        kickTicks.forEach(t => {
            events.push({
                type: 'drum_kick_reso', note: 36, time: t * TICK_TO_BEAT, duration: 0.2, weight: 1.15,
                technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
            });
        });

        // 2. SNARE (Rock Accents)
        // Плотные акценты на 3 и 9 тиках (2 и 4 доли).
        const snareTicks = [3, 9];
        snareTicks.forEach(t => {
            const isHeavy = tension > 0.5 || isTransition;
            events.push({
                type: isHeavy ? 'drum_snare' : 'drum_snare_ghost_note',
                note: 38, time: t * TICK_TO_BEAT, duration: 0.2, weight: isHeavy ? 1.1 : 0.7,
                technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
            });
        });

        // 3. HI-HATS & PERCUSSION (The Kitchen)
        // 16-е рисунки, меняющиеся каждые 4 такта.
        for (let t = 0; t < 12; t += 1.5) {
            const isOffBeat = (t % 3 !== 0);
            const prob = isOffBeat ? 0.8 : 0.4;
            if (calculateMusiNum(epoch + t, 17, this.seed, 100) < (prob * 100)) {
                // Чередуем разные хэты и перкуссию из "кухни"
                const percIdx = calculateMusiNum(epoch + t, 11, this.seed, 15) + 1;
                const type = isOffBeat ? 'drum_open_hh_top2' : `perc-0${percIdx.toString().padStart(2, '0')}`;
                events.push({
                    type: type as any, note: 42, time: t * TICK_TO_BEAT, duration: 0.1, 
                    weight: isOffBeat ? 0.55 : 0.35, 
                    technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing
                });
            }
        }

        // 4. CRASH & TRANSITIONS
        if (isTransition || (epoch % 16 === 0 && tension > 0.7)) {
            events.push({
                type: 'drum_crash2', note: 49, time: 0, duration: 3.0, weight: 1.2,
                technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
            });
        }

        return events;
    }

    private renderAmbientPads(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12 + this.currentTransposition + this.microTransposition;
        const isMinor = chord.chordType === 'minor';
        const intervals = isMinor ? [0, 3, 7, 10, 14] : [0, 4, 7, 11, 14];
        return intervals.map(interval => ({
            type: 'accompaniment', note: this.constrainAccompanimentOctave(root + interval),
            time: 0, duration: 12.0 * TICK_TO_BEAT, weight: 0.4 + (tension * 0.15),
            technique: 'swell' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
            params: { attack: 1.2, release: 3.5 }
        }));
    }

    private renderPsybientSubBass(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote - 12 + this.currentTransposition + this.microTransposition;
        const isMinor = chord.chordType === 'minor';
        const pattern = [{ t: 0, d: 5.5, n: root }, { t: 6, d: 5.5, n: root + (isMinor ? 3 : 4) }];
        return pattern.map(p => ({
            type: 'bass', note: this.constrainBassOctave(p.n), time: p.t * TICK_TO_BEAT, duration: p.d * TICK_TO_BEAT,
            weight: 0.95, technique: 'pulse' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderLandscapeMelody(epoch: number, chord: GhostChord, tension: number, timeScale: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentTheme) return [];
        let phrase = this.applyMutationLogic(this.currentTheme.phrase, tension, this.seed + epoch);
        const localBar = Math.abs(mosaicBar) % this.phraseBarCount(phrase);
        const offset = localBar * TICKS_PER_BAR;
        const barNotes = phrase.filter(n => n.t >= offset && n.t < offset + (TICKS_PER_BAR / timeScale));
        return barNotes.map(n => ({
            type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.microTransposition),
            time: (n.t - offset) * TICK_TO_BEAT * timeScale, duration: n.d * TICK_TO_BEAT * timeScale * 1.2,
            weight: 0.8, technique: 'swell' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentBassTheme) return [];
        let phrase = this.applyMutationLogic(this.currentBassTheme.phrase, tension, this.seed + epoch);
        const localBar = Math.abs(mosaicBar) % this.phraseBarCount(phrase);
        const offset = localBar * TICKS_PER_BAR;
        const barNotes = phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR);
        return barNotes.map(n => ({
            type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.microTransposition),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9,
            technique: 'pulse' as Technique, dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing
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

    private renderPsyHarmony(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        if (this.random.next() > (0.2 + tension * 0.3)) return [];
        const root = chord.rootNote + 12 + this.currentTransposition + this.microTransposition;
        const isMinor = chord.chordType === 'minor';
        const intervals = isMinor ? [0, 3, 7, 10] : [0, 4, 7, 11];
        return intervals.map(interval => ({
            type: 'harmony', note: this.constrainAccompanimentOctave(root + interval),
            time: 3 * TICK_TO_BEAT, duration: 6.0 * TICK_TO_BEAT, weight: 0.35,
            technique: 'swell' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderEcoEchoes(epoch: number, chord: GhostChord, tension: number, melodyEvents: FractalEvent[]): FractalEvent[] {
        if (this.random.next() > 0.4) return [];
        const isMinor = chord.chordType === 'minor';
        const events: FractalEvent[] = [];
        if (melodyEvents.length > 0) {
            melodyEvents.forEach((m, idx) => {
                if (idx % 2 === 0) {
                    events.push({
                        type: 'pianoAccompaniment', note: this.wrapMelody(m.note + (isMinor ? 3 : 4)),
                        time: m.time + (0.5 * TICK_TO_BEAT), duration: 1.0 * TICK_TO_BEAT,
                        weight: 0.4, technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing
                    });
                }
            });
        }
        return events;
    }

    private renderPsybientGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        const root = chord.rootNote + 12 + this.currentTransposition + this.microTransposition;
        const isMinor = chord.chordType === 'minor';
        const scale = isMinor ? [0, 3, 5, 7, 10, 12, 14] : [0, 4, 7, 9, 11, 12, 14]; 
        const count = calculateMusiNum(epoch, 7, this.seed, 2) + 1; 
        const timings = [1.5, 4.5, 7.5, 10.5];
        for (let i = 0; i < count; i++) {
            const tIdx = calculateMusiNum(epoch + i, 11, this.seed, timings.length);
            events.push({
                type: 'melody', note: this.wrapMelody(root + scale[calculateMusiNum(epoch + i, 13, this.seed, scale.length)]),
                time: timings[tIdx] * TICK_TO_BEAT, duration: 1.5 * TICK_TO_BEAT, 
                weight: 0.65, technique: 'swell' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing
            });
        }
        return events;
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        if (!this.enableSfx && !this.enableSparkles) return events;
        
        // #ЗАЧЕМ: Хирургическая операция. Узаконены вероятности 0.1 и 0.2.
        const sfxProb = 0.1;
        const sparkleProb = 0.2;

        if (this.enableSparkles && this.random.next() < sparkleProb) {
            events.push({
                type: 'sparkle', note: 60, time: this.random.next() * 3.5, duration: 4.0, weight: 0.8,
                technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
                params: { category: 'psybient_space', genre: this.genre, mood: this.mood }
            });
        }
        if (this.enableSfx && this.random.next() < sfxProb) {
            events.push({
                type: 'sfx', note: 60, time: 0.5 + this.random.next() * 3.0, duration: 4.0, weight: 0.9,
                technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
                params: { mood: this.mood, genre: this.genre, rules: { categories: [{ name: 'laser', weight: 0.5 }, { name: 'voice', weight: 0.5 }] } }
            });
        }
        return events;
    }

    private constrainBassOctave(n: number): number { let v = n; while (v > 45) v -= 12; while (v < 28) v += 12; return v; }
    private constrainAccompanimentOctave(n: number): number { let v = n; while (v > 72) n -= 12; while (v < 48) n += 12; return v; }
}
