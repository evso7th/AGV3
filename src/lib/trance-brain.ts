/**
 * @fileOverview Trance Brain V36.6 — "Texture Restoration".
 * #ЗАЧЕМ: Активация SFX и Sparkles по образу и подобию Dark Foundry.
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
  private microTransposition: number = 0;
  private currentTimeScale: number = 1;
  
  private sessionAxiomHistory: string[] = [];
  private soloistBusyUntilBar: number = -1;
  private consecutiveEmptyMelodyBars: number = 0;

  constructor(seed: number = 1337, mood: Mood = 'calm', genre: Genre = 'psybient', useHeritage: boolean = true) {
    this.seed = seed;
    this.mood = mood;
    this.genre = genre;
    this.useHeritage = useHeritage;
    this.rng = new SeededRNG(seed);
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

  private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number): number {
    if (totalBars <= 0) return 0;
    const progress = Math.abs(epoch - startEpoch);
    return progress % totalBars;
  }

  private phraseBarCount(phrase: any[]): number {
    if (!phrase || phrase.length === 0) return 4;
    const maxT = Math.max(...phrase.map(n => n.t || 0));
    return Math.max(1, Math.floor(maxT / TICKS_PER_BAR) + 1);
  }

  private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
    this.currentAxiom = []; this.currentBassAxiom = []; this.currentAccompAxioms = [];
    
    if (!this.useHeritage) return;
    const pool = this.cloudAxioms.filter(ax => ax.ignored !== true);
    if (pool.length === 0) return;

    let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
    const filteredPool = effectiveAnchor ? pool.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
        : pool.filter(ax => (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).some(g => ['trance', 'psybient', 'neurospace'].includes(String(g).toLowerCase())));

    if (filteredPool.length > 0) {
      if (!effectiveAnchor) {
          const firstChoice = filteredPool[calculateMusiNum(this.seed + epoch, 17, 0, filteredPool.length)];
          this.sessionAnchorId = normalizeStr(firstChoice.compositionId);
          effectiveAnchor = this.sessionAnchorId;
      }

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
    this.state.lastTension = tension;
    const isBridge = navInfo.currentPart.id.includes('BRIDGE') || navInfo.currentPart.id.includes('TRANSITION') || navInfo.currentPart.id.includes('PROLOGUE');

    if (navInfo.isPartTransition) {
      this.soloistBusyUntilBar = epoch;
      this.currentTransposition = [0, 2, -2, 5, 7, -5][calculateMusiNum(epoch, 23, this.seed, 6)];
    }

    const ensembleTotalBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
    const ensembleAnchor = epoch - (epoch % ensembleTotalBars);
    const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, ensembleTotalBars);

    if (hints.bass) {
      const b = this.currentBassAxiom.length > 0 ? this.renderHeritageBass(epoch, resChord, tension, mosaicBar) : this.renderTranceBass(resChord, epoch);
      events.push(...b);
    }
    if (hints.melody) {
      const m = this.currentAxiom.length > 0 ? this.renderHeritageMelody(epoch, resChord, tension, mosaicBar) : this.renderTranceLead(resChord, epoch);
      events.push(...m);
    }

    // #ЗАЧЕМ: Активация атмосферного слоя.
    events.push(...this.renderAtmosphericEvents(epoch, tension));

    return { events, tension, trackName: this.currentTrackName };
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

  private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
    const localBar = Math.abs(mosaicBar) % this.phraseBarCount(this.currentBassAxiom);
    const offset = localBar * TICKS_PER_BAR;
    return this.currentBassAxiom.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
      type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
      time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
    }));
  }

  private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
    const localBar = Math.abs(mosaicBar) % this.phraseBarCount(this.currentAxiom);
    const offset = localBar * TICKS_PER_BAR;
    return this.currentAxiom.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
      type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
      time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85, technique: 'pick' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing
    }));
  }

  private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
      const events: FractalEvent[] = [];
      
      // #ЗАЧЕМ: SFX по образу Dark Foundry (40% шанс).
      if (this.rng.chance(40)) {
          events.push({
              type: 'sfx' as any, note: 60, time: this.rng.next() * 3, duration: 4.0, weight: 1.0, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato',
              params: { rules: { categories: [{ name: 'laser', weight: 0.9 }, { name: 'voice', weight: 0.1 }] } }
          });
      }

      // #ЗАЧЕМ: Sparkles по образу Dark Foundry (85% шанс каждый 2-й такт).
      if (epoch % 2 === 0 && this.rng.chance(85)) {
          events.push({
              type: 'sparkles' as any, note: 60, time: this.rng.next() * 3.5, duration: 4.0, weight: 0.8, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato'
          });
      }
      
      return events;
  }
}
