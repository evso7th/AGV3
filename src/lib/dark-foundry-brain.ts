/**
 * @fileOverview Dark Foundry Brain V15.4 — "Industrial Monolith Edition".
 * #ЗАЧЕМ: Трансформация Dark Trance в тяжелый индустриальный звук (Black Sabbath logic).
 * #ЧТО: Монолитный унисон баса и пэдов, усиленные барабаны и 65% плотность.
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

const VARIETY_KICKS = ['drum_foundry_pd_27', 'drum_foundry_standard', 'drum_foundry_quality'];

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

export class DarkFoundryBrain {
    private seed: number;
    private mood: Mood;
    private genre: Genre;
    private rng: SeededRNG;
    private useHeritage: boolean;

    private cloudAxioms: any[] = [];
    private activeAnchorId: string | null = null;
    private sessionAnchorId: string | null = null; 
    
    private currentTheme: { phrase: any[], id: string } | null = null;
    private currentAxiomMaxTick: number = 0;
    private currentBassTheme: { phrase: any[], id: string } | null = null;
    private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];
    
    private currentTrackName: string = 'Foundry Pulse';
    private currentNativeRoot: number | null = null;
    private currentPreferredInstrument: string | null = null;
    private soloistBusyUntilBar: number = -1;
    private sessionAxiomHistory: string[] = [];
    
    private readonly MELODY_CEILING = 71;

    constructor(seed: number, mood: Mood, genre: Genre, useHeritage: boolean = true) {
        this.seed = seed;
        this.mood = mood;
        this.genre = genre || 'foundry';
        this.useHeritage = useHeritage;
        this.rng = new SeededRNG(seed);
        this.currentAccompAxioms = [];
        this.currentAxiomMaxTick = 0;
    }

    public updateCloudAxioms(axioms: any[], activeAnchorId?: string | null, useHeritage?: boolean, axiomHistory?: string[]) {
        this.cloudAxioms = axioms || [];
        if (activeAnchorId !== undefined) this.activeAnchorId = activeAnchorId;
        if (useHeritage !== undefined) this.useHeritage = useHeritage;
        if (axiomHistory !== undefined) this.sessionAxiomHistory = axiomHistory || [];
        if (this.cloudAxioms.length > 0 && this.useHeritage) this.soloistBusyUntilBar = -1;
    }

    private wrapMelody(midi: number): number {
        let v = midi;
        if (!isFinite(v) || isNaN(v)) return 60;
        while (v > this.MELODY_CEILING) v -= 12;
        return v;
    }

    private getMosaicIndex(epoch: number, totalBars: number): number {
        if (totalBars <= 0) return 0;
        const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
        return (epoch + startOffset) % totalBars;
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
        if (!this.useHeritage || this.cloudAxioms.length === 0) return;

        const poolToUse = this.cloudAxioms.filter(ax => ax && ax.ignored !== true);
        let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        
        let filteredPool = effectiveAnchor 
            ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => {
                const axGenres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map(g => String(g).toLowerCase());
                return axGenres.some(g => ['foundry', 'trance', 'industrial'].includes(g));
            });

        if (filteredPool.length > 0) {
            let basePool = filteredPool.filter(ax => String(ax.role || '').toLowerCase() === 'melody');
            if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role && String(ax.role || '').toLowerCase().includes('accomp'));

            if (basePool.length > 0) {
                if (!effectiveAnchor) {
                    const first = basePool[calculateMusiNum(this.seed, 13, 0, basePool.length)];
                    this.sessionAnchorId = normalizeStr(first.compositionId);
                    effectiveAnchor = this.sessionAnchorId;
                    filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
                }

                const selected = filteredPool.find(ax => !this.sessionAxiomHistory.includes(ax.id)) || filteredPool[0];

                if (selected) {
                    this.sessionAxiomHistory.push(selected.id);
                    this.currentTrackName = selected.compositionId;
                    this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                    this.currentPreferredInstrument = selected.preferredInstrument || null;
                    
                    const cid = normalizeStr(selected.compositionId);
                    const mPhrase = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
                    this.currentTheme = { phrase: mPhrase, id: selected.id };

                    const actualBars = this.phraseBarCount(mPhrase);
                    
                    const bass = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                    if (bass) this.currentBassTheme = { phrase: decompressCompactPhrase(bass.phrase), id: bass.id };

                    this.currentAccompAxioms = poolToUse.filter(ax => ax.role && (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => ({
                        phrase: decompressCompactPhrase(ax.phrase), role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument
                    }));

                    this.currentAxiomMaxTick = actualBars * TICKS_PER_BAR;
                    this.soloistBusyUntilBar = epoch + 4; 
                }
            }
        }
    }

    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;
        if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

        const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
        const resChord = { ...currentChord, rootNote: resRoot };
        const events: FractalEvent[] = [];
        const instrumentOverrides: Partial<InstrumentHints> = {};

        const totalTrackBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const mosaicBar = this.getMosaicIndex(epoch, totalTrackBars);

        if (hints.drums) events.push(...this.renderFoundryDrums(epoch, tension));

        let accompEvents: FractalEvent[] = [];
        // #ЗАЧЕМ: ПЛАН №17.26. Повышение плотности до 65% для лучшего заполнения пространства на мобильных.
        if (this.rng.next() <= 0.65) {
            this.currentAccompAxioms.forEach(ax => {
                const role = String(ax.role || '').toLowerCase();
                let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : null);
                if (target && (hints as any)[target]) {
                    const layer = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, mosaicBar);
                    accompEvents.push(...layer);
                    if (ax.preferredInstrument) instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'foundry');
                }
            });
            // #ЗАЧЕМ: "Монолитный" авто-аккомпанемент, если нет наследия.
            if (accompEvents.length === 0 && hints.accompaniment) {
                accompEvents.push(...this.renderMonolithPad(epoch, resChord, tension));
            }
        }
        events.push(...accompEvents);

        if (hints.bass) {
            const hBass = this.currentBassTheme ? this.renderHeritageBass(epoch, resChord, tension, mosaicBar) : [];
            const gBass = this.renderRollingBass(epoch, resChord, tension);
            // #ЗАЧЕМ: Принудительная синхронизация баса и ударных через ShadowBassist.
            const finalBass = ShadowBassist.render(accompEvents, hBass, gBass, (n) => this.constrainBassOctave(n));
            events.push(...finalBass);
        }

        if (hints.melody) {
            if (this.currentPreferredInstrument) {
                instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'foundry');
            }
            if (this.currentTheme) {
                events.push(...this.renderHeritageMelody(epoch, resChord, tension, mosaicBar));
            }
        }

        events.push(...this.renderAtmosphericEvents(epoch, tension));

        return { events, tension, trackName: this.currentTrackName, instrumentOverrides, activeAxioms: { ensemble: 'Monolith Foundry' } };
    }

    private renderFoundryDrums(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        // Тяжелый кик на каждый удар (Straight 4/4)
        [0, 3, 6, 9].forEach(t => events.push({ 
            type: 'drum_foundry_quality', note: 36, time: t * TICK_TO_BEAT, duration: 0.1, 
            weight: 1.25, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing 
        }));
        
        // Мощный малый на 3-ю долю (Half-time feel) или 2 и 4.
        const snareTicks = tension > 0.7 ? [3, 9] : [6];
        snareTicks.forEach(t => events.push({ 
            type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, 
            weight: 1.15, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing 
        }));
        
        return events;
    }

    private renderRollingBass(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = this.constrainBassOctave(chord.rootNote - 12);
        // Непрерывный "роллинг" 16-ми для создания стены
        return [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].map(t => ({
            type: 'bass', note: root, time: t * TICK_TO_BEAT, duration: 0.2, weight: 0.95, technique: 'pulse' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing, params: { drive: 0.7 }
        }));
    }

    private renderMonolithPad(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        const root = chord.rootNote + 12;
        // Пауэр-аккорды на шине аккомпанемента в унисон с басом
        [0, 6].forEach(t => {
            [0, 7, 12].forEach(interval => {
                events.push({
                    type: 'accompaniment', note: this.wrapMelody(root + interval),
                    time: t * TICK_TO_BEAT, duration: 2.8, weight: 0.6, technique: 'swell' as Technique, params: { attack: 0.2, drive: 0.4 }
                });
            });
        });
        return events;
    }

    private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentTheme) return [];
        const localBarCount = this.phraseBarCount(this.currentTheme.phrase);
        const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;
        return this.currentTheme.phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 1.0, technique: 'pick' as Technique, dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentBassTheme) return [];
        const localBarCount = this.phraseBarCount(this.currentBassTheme.phrase);
        const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;
        return this.currentBassTheme.phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 1.0, technique: 'pulse' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
        }));
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, mosaicBar: number): FractalEvent[] {
        if (!phrase || phrase.length === 0) return [];
        const localBarCount = this.phraseBarCount(phrase);
        const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;
        
        return phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => {
            const tickInBar = n.t - offset;
            const isGolden = [0, 3, 6, 9].includes(tickInBar);

            // #ЗАЧЕМ: Ультра-сито для индустриальной четкости (0.75).
            if (!isGolden && tension > 0.8 && this.rng.next() < 0.75) return null;

            return {
                type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
                time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.75, technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing
            };
        }).filter(Boolean) as FractalEvent[];
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        // #ЗАЧЕМ: ПЛАН №4402. Повышение вероятностей для Foundry.
        if (this.rng.chance(55)) { // Повышено с 40
            events.push({
                type: 'sfx' as any, note: 60, time: this.rng.next() * 3, duration: 4.0, weight: 1.0, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato',
                params: { rules: { categories: [{ name: 'laser', weight: 0.8 }, { name: 'voice', weight: 0.2 }] } }
            });
        }
        if (this.rng.chance(85)) { // Повышено с 70
            events.push({
                type: 'sparkles' as any, note: 60, time: this.rng.next() * 3.5, duration: 4.0, weight: 0.8, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato'
            });
        }
        return events;
    }

    private phraseBarCount(phrase: any[]): number { 
        if (!phrase || phrase.length === 0) return 4;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        return Math.max(1, Math.ceil((maxT + 1) / TICKS_PER_BAR)); 
    }

    private constrainBassOctave(n: number): number { 
        let v = n; 
        if (!isFinite(v) || isNaN(v)) return 36;
        while (v > 47) v -= 12; 
        while (v < 31) v += 12; 
        return v; 
    }
}
