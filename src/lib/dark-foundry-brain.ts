/**
 * @fileOverview Dark Foundry Brain V12.0 — "Smart Normalization & Unison Synergy".
 * @version V12.0
 * @updated 2026-12-03
 * 
 * #ЗАЧЕМ: Реформа Dark Trance по образу CyberBlues (Золотой Стандарт V12):
 * - Интеллектуальный адаптивный унисон аккомпанемента и баса (renderUnisonBass / Heritage Bass / Rolling Bass).
 * - Умная нормализация аксиом (срез начальной тишины minTick / barShift, честный расчет realActiveBars).
 * - Предохранитель от «дыр» и молчания (consecutiveEmptyMelodyBars).
 * - Сохранение непрерывности сольных линий в rippleLongNote.
 * - Полная адаптация пресетов под FOUNDRY_PRESETS (Industrial Synths, Organs, Heavy Drives).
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
    private isImprovising: boolean = false;

    private cloudAxioms: any[] = [];
    private activeAnchorId: string | null = null;
    
    private currentTheme: { phrase: any[], startBar: number, endBar: number, id: string } | null = null;
    private currentAxiomMaxTick: number = 0;
    private currentBassTheme: { phrase: any[], startBar: number, endBar: number, id: string } | null = null;
    private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];
    private currentDrumAxioms: { phrase: any[], role: string, id: string }[] = [];
    
    private currentTrackName: string = 'Algorithmic';
    private sessionAnchorId: string | null = null; 
    private currentNativeRoot: number | null = null;
    private soloistBusyUntilBar: number = -1;
    private consecutiveEmptyMelodyBars: number = 0;
    private currentMutationType: string = 'none';
    private microTransposition: number = 0;
    private lickHistory: string[] = [];
    private sessionAxiomHistory: string[] = [];
    
    private lastTextureTime = -999;
    private lastSparkleTime = -999;

    private readonly MELODY_CEILING = 71;
    private readonly GOLDEN_TICKS = [0, 3, 6, 9];

    constructor(seed: number, mood: Mood, genre: Genre, useHeritage: boolean = true) {
        this.seed = seed;
        this.mood = mood;
        this.genre = genre || 'foundry';
        this.useHeritage = useHeritage;
        this.rng = new SeededRNG(seed);
    }

    private isGolden(tick: number): boolean {
        const relT = ((tick % TICKS_PER_BAR) + TICKS_PER_BAR) % TICKS_PER_BAR;
        return this.GOLDEN_TICKS.some(gt => Math.abs(relT - gt) < 0.1);
    }

    private wrapMelody(midi: number): number {
        let v = midi;
        if (!isFinite(v)) return 60;
        while (v > this.MELODY_CEILING) v -= 12;
        return v;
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

    public updateCloudAxioms(axioms: any[], activeAnchorId?: string | null, useHeritage?: boolean, isImprovising?: boolean, axiomHistory?: string[]) {
        this.cloudAxioms = axioms || [];
        if (activeAnchorId !== undefined) this.activeAnchorId = activeAnchorId;
        if (useHeritage !== undefined) this.useHeritage = useHeritage;
        if (isImprovising !== undefined) this.isImprovising = isImprovising;
        if (axiomHistory !== undefined) this.sessionAxiomHistory = axiomHistory;
        if (this.cloudAxioms.length > 0 && this.useHeritage) this.soloistBusyUntilBar = -1;
    }

    private phraseBarCount(phrase: any[]): number {
        if (!phrase || phrase.length === 0) return 1;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        return Math.max(1, Math.floor(maxT / TICKS_PER_BAR) + 1);
    }

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number): number {
        if (totalBars <= 0) return 0;
        const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
        if (this.isImprovising) return calculateMusiNum(epoch + startOffset, 7, this.seed, totalBars);
        const barsElapsed = epoch - startEpoch;
        return Math.abs(barsElapsed + startOffset) % totalBars;
    }

    private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
        let notes = [...phrase];
        if (this.currentMutationType === 'inversion') notes = invertPhrase(notes);
        else if (this.currentMutationType === 'retrograde') notes = retrogradePhrase(notes);
        else if (this.currentMutationType === 'jitter') notes = applyRhythmicJitter(notes, seed);
        return notes;
    }

    private rippleLongNote(e: FractalEvent, chord: GhostChord): FractalEvent[] {
        const rawType = Array.isArray(e.type) ? e.type[0] : e.type;
        // #ОБНОВЛЕНО: Сольные мелодии, гармонии и клавишные не распиливаются
        if (['melody', 'harmony', 'pianoAccompaniment'].includes(rawType)) {
            return [e];
        }

        if (e.duration < 3.5) return [e];
        const rippled: FractalEvent[] = [];
        const isMinor = chord.chordType === 'minor';
        const ripplePool = isMinor ? [0, 3, 7, 8, 10] : [0, 4, 7, 9, 11];
        const numChunks = Math.ceil(e.duration / 1.5);
        const chunkDur = e.duration / numChunks;
        const baseOctaveMidi = Math.floor(e.note / 12) * 12;
        for (let i = 0; i < numChunks; i++) {
          let note: number;
          if (i === 0) {
            note = e.note;
          } else {
            const seedOffset = Math.floor(e.time * 12);
            const idx = calculateMusiNum(seedOffset + i, 13, this.seed, ripplePool.length);
            note = baseOctaveMidi + ripplePool[idx];
          }
          let finalNote = note;
          if (rawType === 'bass') finalNote = this.constrainBassOctave(note);
          else if (rawType === 'melody' || rawType === 'pianoAccompaniment') finalNote = this.wrapMelody(note);
          else finalNote = this.constrainAccompanimentOctave(note);

          rippled.push({
            ...e,
            note: finalNote,
            time: e.time + (i * chunkDur),
            duration: chunkDur * 1.15,
            params: {
              ...e.params,
              attack: i === 0 ? (e.params?.attack || 0.5) : 0.8,
              release: 2.5
            }
          });
        }
        return rippled;
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
        this.currentTheme = null;
        this.currentBassTheme = null;
        this.currentAccompAxioms = [];
        this.currentDrumAxioms = [];

        if (!this.useHeritage || this.cloudAxioms.length === 0) return;

        const poolToUse = this.cloudAxioms.filter(ax => ax.ignored !== true);
        let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        
        let filteredPool = effectiveAnchor 
            ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => {
                const axGenres = Array.isArray(ax.genre) ? ax.genre : [ax.genre];
                return axGenres.some((g: string) => ['trance', 'psybient', 'foundry'].includes(g));
            });

        if (filteredPool.length === 0 && !effectiveAnchor) filteredPool = poolToUse;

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
                        selected = freshLicks[this.rng.nextInt(freshLicks.length)];
                    } else if (sameOffsetPool.length > 0) {
                        selected = sameOffsetPool[this.rng.nextInt(sameOffsetPool.length)];
                    } else {
                        const anyFresh = basePool.filter(ax => !this.sessionAxiomHistory.includes(ax.id));
                        selected = anyFresh.length > 0 ? anyFresh[this.rng.nextInt(anyFresh.length)] : basePool[this.rng.nextInt(basePool.length)];
                    }

                    if (selected) {
                        this.lickHistory.push(selected.id);
                        this.currentTrackName = selected.compositionId;
                        this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                        const cid = normalizeStr(selected.compositionId);
                        
                        let rawPhrase = decompressCompactPhrase(selected.phrase);
                        if (selected.role === 'melody') rawPhrase = mergeIdenticalNotes(rawPhrase);

                        // #УМНАЯ_НОРМАЛИЗАЦИЯ: Срез начальной тишины
                        if (rawPhrase.length > 0) {
                            const minTick = Math.min(...rawPhrase.map((n: any) => n.t));
                            const barShift = Math.floor(minTick / TICKS_PER_BAR);
                            if (barShift > 0) {
                                rawPhrase = rawPhrase.map((n: any) => ({ ...n, t: n.t - barShift * TICKS_PER_BAR }));
                            }
                        }

                        // #УМНАЯ_НОРМАЛИЗАЦИЯ: Честный расчет звучащих тактов
                        const maxNoteTick = rawPhrase.length > 0 ? Math.max(...rawPhrase.map((n: any) => n.t + (n.d || 4))) : 0;
                        const realActiveBars = Math.max(1, Math.ceil(maxNoteTick / TICKS_PER_BAR));
                        const baseBars = Math.min(selected.bars || 4, realActiveBars);

                        const bass = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                        if (bass) {
                            let bassPhrase = decompressCompactPhrase(bass.phrase);
                            if (bassPhrase.length > 0) {
                                const minTick = Math.min(...bassPhrase.map((n: any) => n.t));
                                const barShift = Math.floor(minTick / TICKS_PER_BAR);
                                if (barShift > 0) bassPhrase = bassPhrase.map((n: any) => ({ ...n, t: n.t - barShift * TICKS_PER_BAR }));
                            }
                            this.currentBassTheme = { phrase: bassPhrase, startBar: epoch, endBar: epoch + baseBars, id: bass.id };
                        } else {
                            this.currentBassTheme = null;
                        }

                        this.currentAccompAxioms = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset)
                            .map(ax => ({ phrase: decompressCompactPhrase(ax.phrase), role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument }));

                        const drums = poolToUse.filter(ax => ax.role.toLowerCase().includes('drum') && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                        this.currentDrumAxioms = drums.map(ax => ({ phrase: decompressCompactPhrase(ax.phrase), role: ax.role, id: ax.id }));

                        this.currentAxiomMaxTick = baseBars * TICKS_PER_BAR;
                        this.currentTheme = { phrase: rawPhrase, startBar: epoch, endBar: epoch + baseBars, id: selected.id };
                        this.soloistBusyUntilBar = epoch + baseBars;
                        this.consecutiveEmptyMelodyBars = 0;
                        return;
                    }
                }
            }
        }
        this.currentTrackName = 'Algorithmic';
        this.soloistBusyUntilBar = epoch + 4;
    }

    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;
        const kit = DRUM_KITS.foundry[this.mood as any] || DRUM_KITS.foundry.melancholic;

        if (epoch % 4 === 0) {
            const roll = calculateMusiNum(epoch, 29, this.seed, 100);
            if (roll < 30) this.currentMutationType = 'none';
            else if (roll < 60) this.currentMutationType = 'retrograde';
            else this.currentMutationType = 'jitter';
        }

        if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

        const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
        const resChord = { ...currentChord, rootNote: resRoot };
        
        const events: FractalEvent[] = [];
        const ensembleAnchor = this.currentTheme ? this.currentTheme.startBar : epoch;
        const ensembleTotalBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, ensembleTotalBars, tension);

        let allAccompEvents: FractalEvent[] = [];
        const usedTargetLayers = new Set<string>();
        const instrumentOverrides: Partial<InstrumentHints> = {};
        
        this.currentAccompAxioms.forEach(ax => {
            const role = ax.role.toLowerCase();
            let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('harmony') ? 'harmony' : (role.includes('accomp') ? 'accompaniment' : null));
            if (target && (hints as any)[target] && !usedTargetLayers.has(target)) {
                let renders = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, mosaicBar);
                if (ax.preferredInstrument) {
                    (instrumentOverrides as any)[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'foundry');
                }
                allAccompEvents.push(...renders);
                usedTargetLayers.add(target);
            }
        });
        
        if (hints.accompaniment && !usedTargetLayers.has('accompaniment')) {
            allAccompEvents.push(...this.renderIndustrialPowerPad(epoch, resChord, tension)); 
            usedTargetLayers.add('accompaniment');
        }

        // ───── ИНТЕЛЛЕКТУАЛЬНЫЙ УНИСОН АККОМПАНЕМЕНТА И БАСА ─────
        let bassEvents: FractalEvent[] = [];
        if (hints.bass) {
            if (allAccompEvents.length > 0) {
                // Если есть события аккомпанемента — играем с ними плотный унисон (с адаптацией басовой аксиомы при её наличии)
                bassEvents = this.renderUnisonBass(allAccompEvents, this.currentBassTheme ? this.currentBassTheme.phrase : undefined);
            } else if (this.currentBassTheme && epoch < this.currentBassTheme.endBar) {
                // Если нет аккомпанемента, но есть басовая аксиома в доноре — играем аксиому
                bassEvents = this.renderHeritageBass(epoch, resChord, tension, mosaicBar);
            } else {
                // Если ничего нет — генеративный пульсирующий роллинг-бас
                bassEvents = this.renderRollingBass(epoch, resChord, tension);
            }
        }

        events.push(...allAccompEvents.flatMap(e => this.rippleLongNote(e, resChord)));
        events.push(...bassEvents.flatMap(e => this.rippleLongNote(e, resChord)));

        if (hints.drums) {
            events.push(...this.renderFoundryDrums(epoch, tension, kit));
            if (this.currentDrumAxioms.length > 0) {
                const axiomEvents = this.currentDrumAxioms.flatMap(ax => {
                    const localBar = Math.abs(mosaicBar) % this.phraseBarCount(ax.phrase);
                    const barOffset = localBar * TICKS_PER_BAR;
                    return ax.phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR)
                        .filter(n => n.deg !== 0 && n.deg !== 2) 
                        .map(n => ({
                            type: 'perc-002', note: 60, time: (n.t - barOffset) * TICK_TO_BEAT,
                            duration: 0.1, weight: 0.75, technique: 'hit' as Technique,
                            dynamics: 'f', phrasing: 'legato'
                        }));
                });
                events.push(...axiomEvents as FractalEvent[]);
            }
        }

        if (hints.melody) {
            let melodyEvents: FractalEvent[] = [];
            if (this.currentTheme && epoch < this.currentTheme.endBar) {
                melodyEvents = this.renderHeritageMelody(epoch, resChord, tension, mosaicBar);
            }
            if (melodyEvents.length <= 1) {
                this.consecutiveEmptyMelodyBars++;
                if (this.consecutiveEmptyMelodyBars >= 2) {
                    this.soloistBusyUntilBar = epoch; // #УМНАЯ_НОРМАЛИЗАЦИЯ: Сброс блокировки при пустых тактах
                    this.consecutiveEmptyMelodyBars = 0;
                }
                melodyEvents.push(...this.renderGapFiller(epoch, resChord, tension));
            } else {
                this.consecutiveEmptyMelodyBars = 0;
            }
            events.push(...melodyEvents.flatMap(e => this.rippleLongNote(e, resChord))); 
        }

        events.push(...this.renderAtmosphericEvents(epoch, tension, dna.baseTempo));

        events.forEach(e => { if (!e.params) e.params = {}; e.params.tension = tension; });

        return {
            events, tension, beautyScore: 0.95,
            trackName: this.currentTrackName,
            mutationType: this.currentMutationType,
            instrumentOverrides,
            activeAxioms: { melody: this.currentTheme ? this.currentTheme.id : 'Mincer Protocol', ensemble: 'Unison Monolith' },
            narrative: null
        };
    }

    private splitIntoPulses(startTick: number, totalDurationTicks: number, midi: number, weight: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        const MAX_BASS_DUR = 3; 
        let remaining = totalDurationTicks;
        let currentT = startTick;
        while (remaining > 0) {
            const pulseDur = Math.min(remaining, MAX_BASS_DUR);
            events.push({
                type: 'bass', note: this.constrainBassOctave(midi),
                time: currentT * TICK_TO_BEAT, duration: Math.max(0.1, (pulseDur - 0.2)) * TICK_TO_BEAT,
                weight: weight, technique: 'pulse' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing, params: { drive: 0.8 }
            });
            currentT += MAX_BASS_DUR;
            remaining -= MAX_BASS_DUR;
        }
        return events;
    }

    private renderUnisonBass(accompEvents: FractalEvent[], bassAxiomPhrase?: any[]): FractalEvent[] {
        const bassEvents: FractalEvent[] = [];
        const seenTicks = new Set<number>();
        
        // Построитель атаки баса в унисон с аккомпанементом
        accompEvents.sort((a, b) => a.time - b.time).forEach(ae => {
            if (!seenTicks.has(ae.time)) {
                seenTicks.add(ae.time);
                const startTick = Math.round(ae.time / TICK_TO_BEAT);
                const durTicks = Math.round(ae.duration / TICK_TO_BEAT);
                
                // Если есть аксиома баса, подтягиваем из неё ступени гармонии/акценты при совпадении тайминга
                let targetNote = ae.note - 12;
                if (bassAxiomPhrase && bassAxiomPhrase.length > 0) {
                    const matchedAxiomNote = bassAxiomPhrase.find(n => Math.abs(n.t - startTick) < 2);
                    if (matchedAxiomNote && matchedAxiomNote.deg !== undefined) {
                        targetNote = (ae.note - 12) + (DEGREE_TO_SEMITONE[matchedAxiomNote.deg] || 0);
                    }
                }

                bassEvents.push(...this.splitIntoPulses(startTick, durTicks, targetNote, Math.min(1.2, ae.weight * 1.25)));
            }
        });
        return bassEvents;
    }

    private renderFoundryDrums(epoch: number, tension: number, kit: any): FractalEvent[] {
        const events: FractalEvent[] = [];
        const kickSample = kit.kick[this.rng.nextInt(kit.kick.length)];
        [0, 3, 6, 9].forEach(t => events.push({ 
            type: kickSample as any, note: 36, time: t * TICK_TO_BEAT, duration: 0.1, 
            weight: 1.4, technique: 'hit' as Technique, dynamics: 'f', phrasing: 'staccato' 
        }));
        [3, 9].forEach(t => events.push({ 
            type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, 
            weight: 1.3, technique: 'hit' as Technique, dynamics: 'f', phrasing: 'staccato' 
        }));
        [1.5, 4.5, 7.5, 10.5].forEach(t => {
            if (this.rng.chance(70 + tension * 30)) {
                events.push({
                    type: 'drum_25693__walter_odington__hackney-hat-1', note: 42, 
                    time: t * TICK_TO_BEAT, duration: 0.05, weight: 0.9, technique: 'hit' as Technique, 
                    dynamics: 'f', phrasing: 'legato'
                });
            }
        });
        return events;
    }

    private renderRollingBass(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        const root = this.constrainBassOctave(chord.rootNote - 12);
        [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].forEach(t => {
            events.push({
                type: 'bass', note: root, time: t * TICK_TO_BEAT, duration: 0.8 * TICK_TO_BEAT,
                weight: 0.75, technique: 'pulse' as Technique, dynamics: 'f' as Dynamics, phrasing: 'detached' as Phrasing, params: { drive: 0.4 }
            });
        });
        return events;
    }

    private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        const root = chord.rootNote + 12;
        const scale = [0, 3, 7, 10, 12, 15]; 
        for (let t = 0; t < 12; t += 1.5) {
            if (this.rng.chance(70)) {
                const deg = scale[this.rng.nextInt(scale.length)];
                events.push({
                    type: 'melody', note: this.wrapMelody(root + deg),
                    time: t * TICK_TO_BEAT, duration: 0.4 * TICK_TO_BEAT,
                    weight: this.isGolden(t) ? 1.2 : 0.8,
                    technique: 'pick' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
                });
            }
        }
        return events;
    }

    private renderIndustrialPowerPad(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12;
        const intervals = [0, 7, 12]; 
        const events: FractalEvent[] = [];
        this.GOLDEN_TICKS.forEach(t => {
            intervals.forEach(interval => {
                events.push({
                    type: 'accompaniment', note: this.constrainAccompanimentOctave(root + interval),
                    time: t * TICK_TO_BEAT, duration: 3.2 * TICK_TO_BEAT, weight: 0.75, 
                    technique: 'swell' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing, params: { drive: 0.7 }
                });
            });
        });
        return events;
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentBassTheme) return [];
        let phrase = this.applyMutationLogic(this.currentBassTheme.phrase, tension, this.seed + epoch);
        const localBar = Math.abs(mosaicBar) % this.phraseBarCount(phrase);
        const barOffset = localBar * TICKS_PER_BAR;
        const bassEvents: FractalEvent[] = [];
        phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR)
            .forEach(n => {
                const midi = chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.microTransposition;
                bassEvents.push(...this.splitIntoPulses(n.t - barOffset, n.d, midi, 1.1));
            });
        return bassEvents;
    }

    private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentTheme) return [];
        let phrase = this.applyMutationLogic(this.currentTheme.phrase, tension, this.seed + epoch);
        const localBar = Math.abs(mosaicBar) % this.phraseBarCount(phrase);
        const offset = localBar * TICKS_PER_BAR;
        return phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => {
            const isG = this.isGolden(n.t - offset);
            return {
                type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
                time: (n.t - offset) * TICK_TO_BEAT, duration: (n.d * TICK_TO_BEAT),
                weight: isG ? 1.1 : 0.85, technique: 'pick' as Technique, dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing
            };
        });
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, mosaicBar: number): FractalEvent[] {
        let mutated = this.applyMutationLogic(phrase, tension, this.seed + epoch + 1);
        const localBar = Math.abs(mosaicBar) % this.phraseBarCount(mutated);
        const offset = localBar * TICKS_PER_BAR;
        return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'swell' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing
        }));
    }

    private renderAtmosphericEvents(epoch: number, tension: number, tempo: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        const barDuration = (60 / tempo) * 4;
        const currentTime = epoch * barDuration; 
        
        if (currentTime - this.lastTextureTime >= 4) { 
            if (this.rng.chance(90)) { 
                this.lastTextureTime = currentTime;
                events.push({
                    type: 'sfx', note: 60, time: this.rng.next() * 3, duration: 4.0, weight: 1.2, technique: 'hit' as Technique,
                    dynamics: 'f', phrasing: 'legato',
                    params: { 
                        mood: this.mood, genre: this.genre, 
                        rules: { categories: [{ name: 'laser', weight: 0.6 }, { name: 'voice', weight: 0.4 }] } 
                    }
                });
            }
        }
        return events;
    }
}
