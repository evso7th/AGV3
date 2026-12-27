/**
 * @fileOverview Trance Brain V39.5 — "Density Optimization".
 * #ЗАЧЕМ: ПЛАН №17.26. Повышение плотности аккомпанемента для мобильных до 65%.
 */

import type {
  FractalEvent,
  GhostChord,
  InstrumentHints,
  Mood,
  SuiteDNA,
  NavigationInfo,
  InstrumentPart,
  Genre
} from '@/types/music';
import type { Technique, Dynamics, Phrasing } from '@/types/fractal';
import { generateLeftHandLayer } from './two-hand-accompaniment';
import {
  DEGREE_TO_SEMITONE,
  decompressCompactPhrase,
  calculateMusiNum,
  normalizeStr,
  repairLegacyPhrase,
  invertPhrase,
  retrogradePhrase,
  applyRhythmicJitter,
  mergeIdenticalNotes,
  keyToMidiRoot,
  resolveSemanticTimbre,
  TICKS_PER_BAR,
  TICK_TO_BEAT
} from './music-theory';
import { ShadowBassist } from './shadow-bassist';

class SeededRNG {
  private state: number;
  constructor(seed: number) { this.state = seed % 2147483647; if (this.state <= 0) this.state += 2147483646; }
  next(): number {
    this.state = (this.state * 16807) % 2147483647;
    return (this.state - 1) / 2147483646;
  }
  nextInt(max: number): number {
    if (max <= 0) return 0;
    return Math.floor(this.next() * max);
  }
  chance(p: number): boolean { return this.next() < p / 100; }
}

export class TranceBrain {
  private seed: number = 0;
  private mood: Mood = 'calm';
  private genre: Genre = 'psybient';
  private rng: SeededRNG;

  private useHeritage: boolean = true;
  private cloudAxioms: any[] = [];
  private activeAnchorId: string | null = null;
  private sessionAnchorId: string | null = null;

  private currentTrackName: string = 'Trance State';
  private currentMutationType: string = 'none';

  private currentAxiom: any[] = [];
  private currentBassAxiom: any[] = [];
  private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];
  private currentAxiomMaxTick: number = 64;
  private currentNativeRoot: number | null = null;
  private currentPreferredInstrument: string | null = null;

  private currentTransposition: number = 0;
  private sessionAxiomHistory: string[] = [];
  private soloistBusyUntilBar: number = -1;
  private axiomStartEpoch: number = 0;

  private readonly MELODY_CEILING = 71;

  constructor(seed: number = 1337, mood: Mood = 'calm', genre: Genre = 'psybient', useHeritage: boolean = true) {
    this.seed = seed;
    this.mood = mood;
    this.genre = genre;
    this.useHeritage = useHeritage;
    this.rng = new SeededRNG(seed);
    // Инициализация
    this.currentAxiom = [];
    this.currentBassAxiom = [];
    this.currentAccompAxioms = [];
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

  private wrapMelody(midi: number): number {
    let note = midi;
    if (!isFinite(note)) return 60;
    while (note < 55) note += 12;
    while (note > 86) note -= 12;
    return note;
  }

  private constrainBassOctave(midi: number): number {
    let note = midi;
    if (!isFinite(note)) return 36;
    while (note < 28) note += 12;
    while (note > 45) note -= 12;
    return note;
  }

  private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number): number {
    if (totalBars <= 0) return 0;
    const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
    return (Math.abs(epoch - startEpoch) + startOffset) % totalBars;
  }

  private phraseBarCount(phrase: any[]): number {
    if (!phrase || phrase.length === 0) return 4;
    const maxT = Math.max(...phrase.map(n => n.t || 0));
    return Math.max(1, Math.ceil((maxT + 1) / TICKS_PER_BAR));
  }

  private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
      let notes = [...phrase];
      if (this.currentMutationType === 'inversion') notes = invertPhrase(notes);
      else if (this.currentMutationType === 'retrograde') notes = retrogradePhrase(notes);
      else if (this.currentMutationType === 'jitter') notes = applyRhythmicJitter(notes, seed);
      return notes;
  }

  private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
    if (!this.useHeritage) return;
    const pool = this.cloudAxioms.filter(ax => ax && ax.ignored !== true);
    if (pool.length === 0) return;

    let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
    const filteredPool = effectiveAnchor ? pool.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
        : pool.filter(ax => (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).some(g => ['trance', 'psybient', 'neurospace'].includes(String(g).toLowerCase())));

    if (filteredPool.length > 0) {
      if (!effectiveAnchor) {
          const firstChoice = filteredPool[calculateMusiNum(this.seed + epoch, 17, 0, filteredPool.length)];
          if (firstChoice) {
              this.sessionAnchorId = normalizeStr(firstChoice.compositionId);
              effectiveAnchor = this.sessionAnchorId;
          }
      }

      const selected = filteredPool.find(ax => !this.sessionAxiomHistory.includes(ax.id)) || filteredPool[0];
      if (selected) {
        this.sessionAxiomHistory.push(selected.id);
        this.currentTrackName = selected.compositionId;
        this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
        this.currentPreferredInstrument = selected.preferredInstrument || null;
        const cid = normalizeStr(selected.compositionId);
        
        this.currentAxiom = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
        const actualBars = this.phraseBarCount(this.currentAxiom);

        const bass = pool.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
        if (bass) this.currentBassAxiom = decompressCompactPhrase(bass.phrase);

        this.currentAccompAxioms = pool.filter(ax => ax.role && (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset)
            .map(ax => ({ phrase: decompressCompactPhrase(ax.phrase), role: ax.role, id: ax.id }));

        this.currentAxiomMaxTick = actualBars * TICKS_PER_BAR;
        this.axiomStartEpoch = epoch;
        this.soloistBusyUntilBar = epoch + 4;
      }
    }
  }

  public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
    const tension = dna.tensionMap?.[epoch] ?? 0.5;

    if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

    if (navInfo.isPartTransition) {
      this.soloistBusyUntilBar = epoch;
      this.currentTransposition = [0, 2, -2, 5, 7, -5][calculateMusiNum(epoch, 23, this.seed, 6)];
    }

    if (epoch % 4 === 0) {
        const r = this.rng.next();
        if (r < 0.25) this.currentMutationType = 'inversion';
        else if (r < 0.5) this.currentMutationType = 'retrograde';
        else if (r < 0.75) this.currentMutationType = 'jitter';
        else this.currentMutationType = 'none';
    }

    const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
    const resChord = { ...currentChord, rootNote: resRoot };
    const events: FractalEvent[] = [];
    const instrumentOverrides: Partial<InstrumentHints> = {};

    const totalTrackBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
    const ensembleAnchor = this.axiomStartEpoch || 0;
    const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, totalTrackBars);

    let accompEvents: FractalEvent[] = [];
    // #ЗАЧЕМ: ПЛАН №17.26. Повышение плотности до 65% для лучшего заполнения пространства на мобильных.
    if (this.rng.next() <= 0.65) {
        const useMono = this.rng.next() < 0.8; 

        this.currentAccompAxioms.forEach(ax => {
            const role = String(ax.role || '').toLowerCase();
            const isPiano = role.includes('piano');
            if (isPiano && this.rng.next() > 0.6) return;

            let target: InstrumentPart | null = isPiano ? 'pianoAccompaniment' : 'accompaniment';
            if (target && hints[target]) {
                const layer = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, ensembleAnchor, mosaicBar);
                
                if (useMono && layer.length > 1) {
                    const rootOnly = layer.sort((a,b) => a.note - b.note).slice(0, 1);
                    accompEvents.push(...rootOnly);
                } else {
                    accompEvents.push(...layer);
                }
            }
        });
    }
    events.push(...accompEvents);

    let finalBass: FractalEvent[] = [];
    if (hints.bass) {
      const b = this.currentBassAxiom.length > 0 ? this.renderHeritageBass(epoch, resChord, tension, ensembleAnchor, mosaicBar) : this.renderTranceBass(resChord, epoch);
      finalBass = ShadowBassist.render(accompEvents, b, [], (n) => this.constrainBassOctave(n), navInfo, resChord.rootNote, 'trance');
      events.push(...finalBass);
    }

    let melodyEvents: FractalEvent[] = [];
    if (hints.melody) {
      if (this.currentPreferredInstrument) {
          instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'trance');
      }
      melodyEvents = this.currentAxiom.length > 0 ? this.renderHeritageMelody(epoch, resChord, tension, ensembleAnchor, mosaicBar) : this.renderTranceLead(resChord, epoch);
      events.push(...melodyEvents);
    }

    if (this.mood === 'dark' && hints.accompaniment) {
      const leftHandEvents = generateLeftHandLayer({
        genre: 'trance',
        mood: this.mood,
        epoch,
        seed: this.seed,
        tension,
        chord: resChord,
        bassEvents: finalBass,
        rightHandEvents: accompEvents,
        melodyNoteCount: melodyEvents.length,
        target: 'accompaniment',
        maxNotes: 4
      });
      events.push(...leftHandEvents);
    }

    events.push(...this.renderAtmosphericEvents(epoch, tension));

    return { events, tension, trackName: this.currentTrackName, instrumentOverrides, activeAxioms: { ensemble: 'Shadow Trance' } };
  }

  private renderTranceBass(chord: GhostChord, epoch: number): FractalEvent[] {
    const root = this.constrainBassOctave(chord.rootNote - 12);
    return [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].map(t => ({
      type: 'bass', note: root, time: t * TICK_TO_BEAT, duration: 0.25, weight: 0.8, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
    }));
  }

  private renderTranceLead(chord: GhostChord, epoch: number): FractalEvent[] {
    const root = chord.rootNote + 12; const scale = [0, 3, 7, 10];
    return [0, 3, 6, 9].map(t => ({
      type: 'melody', note: this.wrapMelody(root + scale[t % 4]), time: t * TICK_TO_BEAT, duration: 0.5, weight: 0.9, technique: 'pick' as Technique, dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing
    }));
  }

  private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
    let mutated = this.applyMutationLogic(this.currentBassAxiom, tension, this.seed + ensembleAnchor + 5);
    const localBarCount = this.phraseBarCount(mutated);
    const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;
    return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
      type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
      time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
    }));
  }

  private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
    let mutated = this.applyMutationLogic(this.currentAxiom, tension, this.seed + ensembleAnchor);
    const localBarCount = this.phraseBarCount(mutated);
    const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;
    return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
      type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
      time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85, technique: 'pick' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing
    }));
  }

  private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
    let mutated = this.applyMutationLogic(phrase, tension, this.seed + ensembleAnchor + 10);
    const localBarCount = this.phraseBarCount(mutated);
    const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;
    
    const isAccomp = type === 'accompaniment' || type === 'harmony' || type === 'pianoAccompaniment';

    return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => {
        const tickInBar = n.t - offset;
        const isGolden = [0, 3, 6, 9].includes(tickInBar);

        // #ЗАЧЕМ: Ultra-Sieve (0.80).
        if (isAccomp && !isGolden && this.rng.next() < 0.80) return null;

        return {
            type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: tickInBar * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.7, technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing
        };
    }).filter(Boolean) as FractalEvent[];
  }

  private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
      const events: FractalEvent[] = [];
      if (this.rng.chance(40)) {
          events.push({
              type: 'sfx' as any, note: 60, time: this.rng.next() * 3, duration: 4.0, weight: 0.9, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato',
              params: { rules: { categories: [
                  { name: 'laser', weight: 0.36 },
                  { name: 'texture', weight: 0.26 },
                  { name: 'glass', weight: 0.18 },
                  { name: 'metal', weight: 0.17 },
                  { name: 'voice', weight: 0.03 }
              ] } }
          });
      }
      if (epoch % 2 === 0 && this.rng.chance(85)) {
          events.push({
              type: 'sparkles' as any, note: 60, time: this.rng.next() * 3.5, duration: 4.0, weight: 0.8, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato'
          });
      }
      
      const subdivisions = [1.5, 4.5, 7.5, 10.5];
      const percPool = ['drum_perc-001', 'drum_perc-002', 'drum_perc-005', 'drum_perc-006', 'drum_perc-009', 'drum_perc-012'];
      const tubePool = ['drum_tube-001', 'drum_tube-003', 'drum_tube-004', 'drum_tube-009', 'drum_tube-011', 'drum_tube-014', 'drum_tube-015', 'drum_tube-016', 'drum_tube-019', 'drum_tube-020'];
      subdivisions.forEach(t => {
          if (this.rng.chance(30 + (tension * 30))) {
              const isTube = this.rng.next() > 0.60;
              const pool = isTube ? tubePool : percPool;
              const type = pool[calculateMusiNum(epoch + Math.floor(t), 17, this.seed, pool.length)];

              events.push({
                  type: type as any,
                  note: 60,
                  time: t * TICK_TO_BEAT,
                  duration: 0.1,
                  weight: 0.3 + (this.rng.next() * 0.2),
                  technique: 'hit' as Technique,
                  dynamics: 'mf' as Dynamics,
                  phrasing: 'staccato' as Phrasing,
                  pan: (this.rng.next() * 0.6 - 0.3)
              });
          }
      });

      return events;
  }
}
