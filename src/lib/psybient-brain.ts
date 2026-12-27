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
import {
    getPsybientStyleProfile,
    wrapPsybientNote,
    renderPsybientDrums,
    renderPsybientBass,
    renderDubChordStabs,
    renderPsybientArpeggio,
    renderPsybientFallbackMelody,
    renderPsybientHarmony,
    type PsybientStyleProfile,
} from './psybient-styles';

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

    private wrapMelody(midi: number, profile?: PsybientStyleProfile): number {
        return wrapPsybientNote(midi, profile || getPsybientStyleProfile(this.mood));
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
        const profile = getPsybientStyleProfile(this.mood);
        if (epoch >= this.soloistBusyUntilBar) {
            this.selectNextAxiom(navInfo, dna, epoch);
            // Мягкая ротация мутаций из пула стиля вместо вечного 'none'
            const mutIdx = calculateMusiNum(Math.floor(epoch / 8), 23, this.seed, profile.mutationPool.length);
            this.currentMutationType = profile.mutationPool[mutIdx];
        }

        // Следуем за реальной аккордовой сеткой (не замораживаем на одном currentNativeRoot).
        const resChord = { ...currentChord };
        const events: FractalEvent[] = [];
        const instrumentOverrides: Partial<InstrumentHints> = {};

        if (hints.drums) events.push(...renderPsybientDrums(epoch, tension, profile, this.seed));

        const totalTrackBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const mosaicBar = this.getMosaicIndex(epoch, totalTrackBars);

        let accompEvents: FractalEvent[] = [];
        let pianoHeritageCount = 0;

        if (this.random.next() <= profile.accompBarChance) {
            const useMono = this.random.next() < profile.monoCollapseChance;

            this.currentAccompAxioms.forEach(ax => {
                const role = String(ax.role || '').toLowerCase();
                const isPiano = role.includes('piano');
                if (isPiano && this.random.next() > 0.85) return;

                let target: InstrumentPart | null = isPiano ? 'pianoAccompaniment' : 'accompaniment';
                if (target && (hints as any)[target]) {
                    const layer = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, mosaicBar, profile);

                    if (useMono && layer.length > 1) {
                        const rootOnly = layer.sort((a, b) => a.note - b.note).slice(0, 1);
                        accompEvents.push(...rootOnly);
                    } else {
                        accompEvents.push(...layer);
                    }
                    if (isPiano) pianoHeritageCount += layer.length;
                }
            });
        }

        // Дабовые аккорд-стэбы с псевдо-дилеем (сердце Deepchord / Fluxion / Claro / Zero Cult)
        if (hints.accompaniment) {
            const existingAccomp = accompEvents.filter(e => e.type === 'accompaniment').length;
            if (existingAccomp < 3 || profile.dubStabChance >= 0.7) {
                accompEvents.push(...renderDubChordStabs(epoch, resChord, tension, profile, this.seed));
            }
        }

        // Пространственное арпеджио в pianoAccompaniment, если аксиома не перегружает слой
        if (hints.pianoAccompaniment && pianoHeritageCount < 3) {
            accompEvents.push(...renderPsybientArpeggio(epoch, resChord, tension, profile, this.seed));
        }

        events.push(...accompEvents);

        if (hints.bass) {
            const hBass = this.currentBassAxiom?.length > 0
                ? this.renderHeritageLayer(resChord, epoch, this.currentBassAxiom, 'bass', tension, mosaicBar, profile)
                : [];
            const gBass = renderPsybientBass(epoch, resChord, tension, profile, (n) => this.constrainBassOctave(n));
            const finalBass = ShadowBassist.render(accompEvents, hBass, gBass, (n) => this.constrainBassOctave(n), navInfo, resChord.rootNote, 'psybient');
            events.push(...finalBass);
        }

        if (hints.melody) {
            const rawMelodyTimbre = this.currentPreferredInstrument
                || (tension > 0.68 ? profile.melodyPeakTimbre : profile.melodyDefaultTimbre);
            instrumentOverrides.melody = resolveSemanticTimbre(rawMelodyTimbre, tension, 'melody', 'psybient');

            const melodyEvents = this.currentAxiom?.length > 0
                ? this.renderHeritageLayer(resChord, epoch, this.currentAxiom, 'melody', tension, mosaicBar, profile)
                : [];

            if (melodyEvents.length > 0) {
                events.push(...melodyEvents);
            } else {
                events.push(...renderPsybientFallbackMelody(epoch, resChord, tension, profile, this.seed));
            }
        }

        if (hints.harmony) {
            const harmonyRes = renderPsybientHarmony(epoch, resChord, tension, profile, this.seed);
            if (harmonyRes) {
                instrumentOverrides.harmony = harmonyRes.timbre;
                events.push(...harmonyRes.events);
            }
        }

        events.push(...this.renderAtmosphericEvents(epoch, tension));

        return {
            events,
            tension,
            trackName: this.currentTrackName,
            activeAxioms: { ensemble: profile.label },
            instrumentOverrides
        };
    }

    private renderHeritageLayer(
        chord: GhostChord,
        epoch: number,
        phrase: any[],
        type: InstrumentPart,
        tension: number,
        mosaicBar: number,
        profile?: PsybientStyleProfile
    ): FractalEvent[] {
        if (!phrase || phrase.length === 0) return [];
        const p = profile || getPsybientStyleProfile(this.mood);
        let mutated = this.applyMutationLogic(phrase, tension, this.seed + epoch);
        const localBarCount = this.phraseBarCount(mutated);
        const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;

        const isAccomp = type === 'accompaniment' || type === 'harmony' || type === 'pianoAccompaniment';
        const isMelody = type === 'melody';

        return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => {
            const tickInBar = n.t - offset;
            const isGolden = [0, 3, 6, 9].includes(tickInBar);

            // Бережно сохраняем синкопы аксиом (вместо старого отсева 80% нот).
            if (isAccomp && !isGolden && this.random.next() > p.accompKeepProb) return null;

            const semitone = DEGREE_TO_SEMITONE[n.deg] || 0;
            const note = type === 'bass'
                ? this.constrainBassOctave(chord.rootNote - 12 + semitone)
                : this.wrapMelody(chord.rootNote + 12 + semitone, p);

            return {
                type,
                note,
                time: tickInBar * TICK_TO_BEAT,
                duration: Math.max(0.18, n.d * TICK_TO_BEAT),
                weight: type === 'bass' ? 0.94 : (isMelody ? (0.86 + tension * 0.14) : 0.56),
                technique: (n.tech || (isMelody ? 'swell' : 'hit')) as Technique,
                dynamics: (isMelody && tension > 0.6 ? 'f' : 'mf') as Dynamics,
                phrasing: (n.phrasing || 'legato') as Phrasing,
                params: {
                    attack: isMelody ? p.melodyAttack : 0.03,
                    release: isMelody ? p.melodyRelease : 1.1,
                }
            };
        }).filter(Boolean) as FractalEvent[];
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        
        if (this.random.next() < 0.42) {
            events.push({
                type: 'sfx' as any, note: 60, time: this.random.next() * 3, duration: 4.0, weight: 0.9, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato',
                params: { rules: { categories: [
                    { name: 'texture', weight: 0.34 },
                    { name: 'glass', weight: 0.26 },
                    { name: 'laser', weight: 0.22 },
                    { name: 'bongo', weight: 0.10 },
                    { name: 'wood', weight: 0.05 },
                    { name: 'voice', weight: 0.03 }
                ] } }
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
