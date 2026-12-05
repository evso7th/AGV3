/**
 * @fileOverview Trance Brain V36.1 — "Unified Signature Protocol".
 * #ЗАЧЕМ: Исправление рассинхрона аргументов при обновлении из FractalMusicEngine.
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
import {
  DEGREE_TO_SEMITONE,
  decompressCompactPhrase,
  calculateMusiNum,
  normalizeStr,
  invertPhrase,
  retrogradePhrase,
  applyRhythmicJitter,
  mergeIdenticalNotes,
  keyToMidiRoot,
  resolveSemanticTimbre,
  TICKS_PER_BAR,
  TICK_TO_BEAT
} from './music-theory';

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
  private microTransposition: number = 0;
  private currentTimeScale: number = 1;
  
  private sessionAxiomHistory: string[] = [];
  private soloistBusyUntilBar: number = -1;
  private consecutiveEmptyMelodyBars: number = 0;

  constructor(seed: number = 1337, mood: Mood = 'calm', genre: Genre = 'psybient', useHeritage: boolean = true) {
    this.seed = seed;
    this.mood = mood;
    this.genre = genre;
    this.rng = new SeededRNG(seed);
    this.reseed(seed, mood, { useHeritage });
  }

  public reseed(seed: number, mood: Mood = 'calm', config: any = {}) {
    this.seed = seed;
    this.mood = mood;
    this.rng = new SeededRNG(seed);
    this.sessionAnchorId = null;
    this.sessionAxiomHistory = [];
    this.soloistBusyUntilBar = -1;
  }

  /**
   * #ЗАЧЕМ: ПЛАН №1283. Унифицированная сигнатура обновления.
   */
  public updateCloudAxioms(
    axioms: any[], 
    activeAnchorId: string | null, 
    useHeritage: boolean, 
    axiomHistory: string[], 
    selectedCompositionIds?: string[]
  ) {
    this.sessionAxiomHistory = axiomHistory || [];
    if (activeAnchorId !== undefined) this.sessionAnchorId = activeAnchorId;
    if (axioms && axioms.length > 0) {
        this.soloistBusyUntilBar = -1;
    }
  }

  private wrapMelody(midi: number): number {
    let note = midi;
    while (note < 55) note += 12;
    while (note > 86) note -= 12;
    return note;
  }

  private constrainBassOctave(midi: number): number {
    let note = midi;
    while (note < 28) note += 12;
    while (note > 45) note -= 12;
    return note;
  }

  private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number): number {
    if (totalBars <= 0) return 0;
    const progress = Math.abs(epoch - startEpoch);
    return progress % totalBars;
  }

  private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
    this.currentAxiom = []; this.currentBassAxiom = []; this.currentAccompAxioms = [];
    const pool = (dna.cloudAxioms || []).filter(ax => ax.ignored !== true);
    if (pool.length === 0) return;

    let effectiveAnchor = dna.activeAnchorId ? normalizeStr(dna.activeAnchorId) : this.sessionAnchorId;
    const filteredPool = effectiveAnchor ? pool.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
        : pool.filter(ax => (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).some(g => ['trance', 'psybient'].includes(String(g).toLowerCase())));

    if (filteredPool.length > 0) {
      const selected = filteredPool.find(ax => !this.sessionAxiomHistory.includes(ax.id)) || filteredPool[0];
      if (selected) {
        this.sessionAxiomHistory.push(selected.id);
        this.currentTrackName = selected.compositionId;
        this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
        const cid = normalizeStr(selected.compositionId);
        
        this.currentAxiom = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
        const bass = pool.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
        if (bass) this.currentBassAxiom = decompressCompactPhrase(bass.phrase);

        this.currentAccompAxioms = pool.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset)
            .map(ax => ({ phrase: decompressCompactPhrase(ax.phrase), role: ax.role, id: ax.id }));

        this.currentAxiomMaxTick = (selected.bars || 4) * TICKS_PER_BAR;
        this.soloistBusyUntilBar = epoch + (selected.bars || 4);
      }
    }
  }

  public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
    const tension = dna.tensionMap?.[epoch] ?? 0.5;
    if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

    const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
    const resChord = { ...currentChord, rootNote: resRoot };
    const events: FractalEvent[] = [];

    if (hints.bass) {
      const b = this.currentBassAxiom.length > 0 ? this.renderHeritageBass(epoch, resChord, tension) : this.renderTranceBass(resChord, epoch);
      events.push(...b);
    }
    if (hints.melody) {
      const m = this.currentAxiom.length > 0 ? this.renderHeritageMelody(epoch, resChord, tension) : this.renderTranceLead(resChord, epoch);
      events.push(...m);
    }
    return { events, tension, trackName: this.currentTrackName };
  }

  private renderTranceBass(chord: GhostChord, epoch: number): FractalEvent[] {
    const root = this.constrainBassOctave(chord.rootNote - 12);
    return [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].map(t => ({
      type: 'bass', note: root, time: t * TICK_TO_BEAT, duration: 0.25, weight: 0.8, technique: 'hit' as Technique, dynamics: 'f', phrasing: 'staccato'
    }));
  }

  private renderTranceLead(chord: GhostChord, epoch: number): FractalEvent[] {
    const root = chord.rootNote + 12; const scale = [0, 3, 7, 10];
    return [0, 3, 6, 9].map(t => ({
      type: 'melody', note: this.wrapMelody(root + scale[t % 4]), time: t * TICK_TO_BEAT, duration: 0.5, weight: 0.9, technique: 'pick' as Technique, dynamics: 'f', phrasing: 'legato'
    }));
  }

  private renderHeritageBass(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
    const barOffset = (epoch % 4) * TICKS_PER_BAR;
    return this.currentBassAxiom.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR).map(n => ({
      type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
      time: (n.t - barOffset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'hit' as Technique
    }));
  }

  private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
    const barOffset = (epoch % 4) * TICKS_PER_BAR;
    return this.currentAxiom.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR).map(n => ({
      type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
      time: (n.t - barOffset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85, technique: 'pick' as Technique
    }));
  }
}
