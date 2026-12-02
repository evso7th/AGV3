/**
 * @fileOverview Trance Brain V38.0 — "Signature Synchronization".
 * #ЗАЧЕМ: Унификация сигнатуры updateCloudAxioms для предотвращения смещения аргументов.
 */
import {
  FractalEvent,
  GhostChord,
  Mood,
  SuiteDNA,
  NavigationInfo,
  InstrumentHints,
  InstrumentPart,
  Technique,
  Genre
} from '@/types/music';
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

export class TranceBrain {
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
  private currentMutationType: string = 'none';
  private microTransposition: number = 0;
  private sessionAxiomHistory: string[] = [];
  private selectedCompositionIds: string[] = [];

  private readonly MELODY_CEILING = 71;

  constructor(seed: number, mood: Mood, genre: Genre, useHeritage: boolean = true) {
    this.seed = seed;
    this.mood = mood;
    this.genre = genre;
    this.useHeritage = useHeritage;
    this.random = this.createSeededRandom(seed);
  }

  private createSeededRandom(seed: number) {
    let state = seed;
    const next = () => {
      state = (state * 1664525 + 1013904223) % 2 ** 32;
      return state / 2 ** 32;
    };
    return { next, nextInt: (max: number) => Math.floor(next() * max) };
  }

  private wrapMelody(midi: number): number {
    let v = midi;
    while (v > this.MELODY_CEILING) v -= 12;
    return v;
  }

  /**
   * #ЗАЧЕМ: Унифицированная сигнатура (PLAN №1283).
   */
  public updateCloudAxioms(
    axioms: any[], 
    activeAnchorId: string | null, 
    useHeritage: boolean, 
    axiomHistory: string[],
    selectedCompositionIds?: string[]
  ) {
    this.cloudAxioms = axioms || [];
    this.activeAnchorId = activeAnchorId ?? null;
    this.useHeritage = useHeritage ?? true;
    this.sessionAxiomHistory = axiomHistory || [];
    this.selectedCompositionIds = selectedCompositionIds || [];
    this.isImprovising = this.selectedCompositionIds.length === 0;

    if (this.cloudAxioms.length > 0 && this.useHeritage) {
      this.soloistBusyUntilBar = -1;
    }
  }

  private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number): number {
    if (totalBars <= 0) return 0;
    const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
    if (this.isImprovising) return calculateMusiNum(epoch + startOffset, 11, this.seed, totalBars);
    const barsElapsed = epoch - startEpoch;
    return (barsElapsed + startOffset) % totalBars;
  }

  public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
    const tension = dna.tensionMap?.[epoch] ?? 0.5;
    this.currentTimeScale = navInfo.currentPart.instrumentRules?.melody?.timeScale || 1;

    if (epoch % 4 === 0) {
      const roll = calculateMusiNum(epoch, 23, this.seed, 100);
      if (roll < 40) this.currentMutationType = 'none';
      else if (roll < 70) this.currentMutationType = 'inversion';
      else this.currentMutationType = 'retrograde';
    }

    if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

    const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
    const resChord = { ...currentChord, rootNote: resRoot };
    const events: FractalEvent[] = [];
    const ensembleAnchor = this.currentTheme ? this.currentTheme.startBar : epoch;

    if (hints.drums) events.push(...this.renderGenerativeDrums(epoch, tension));

    if (hints.bass) {
        let b: FractalEvent[] = [];
        if (this.currentBassTheme && epoch < this.currentBassTheme.endBar) {
            const availableOffsets = Array.from(new Set(this.currentBassTheme.phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
            if (availableOffsets.length > 0) {
                const mosaicIdx = this.getMosaicIndex(epoch, ensembleAnchor, availableOffsets.length, tension);
                b = this.renderHeritageBass(epoch, resChord, tension, availableOffsets[mosaicIdx]);
            }
        }
        if (b.length === 0) b = this.renderRollingBass(resChord, epoch, tension);
        events.push(...b);
    }

    this.currentAccompAxioms.forEach(ax => {
        const role = ax.role.toLowerCase();
        let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : (role.includes('harmony') ? 'harmony' : null));
        if (target && (hints as any)[target]) {
            const availableOffsets = Array.from(new Set(ax.phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
            if (availableOffsets.length > 0) {
                const mosaicIdx = this.getMosaicIndex(epoch, ensembleAnchor, availableOffsets.length, tension);
                events.push(...this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, availableOffsets[mosaicIdx]));
            }
        }
    });

    if (hints.melody) {
        // #ЗАЧЕМ: Melody Imperative — удаляем паузы солиста.
        let m: FractalEvent[] = [];
        if (this.currentTheme && epoch < this.currentTheme.endBar) {
            const availableOffsets = Array.from(new Set(this.currentTheme.phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
            if (availableOffsets.length > 0) {
                const mosaicIdx = this.getMosaicIndex(epoch, ensembleAnchor, availableOffsets.length, tension);
                m = this.renderHeritageMelody(epoch, resChord, tension, availableOffsets[mosaicIdx]);
            }
        }
        if (m.length === 0) m = this.renderGapFiller(epoch, resChord, tension);
        events.push(...m);
    }

    return {
      events, tension, beautyScore: 0.9, trackName: this.currentTrackName, mutationType: this.currentMutationType,
      activeAxioms: { melody: this.currentTheme ? this.currentTheme.id : 'Algorithm' },
      narrative: `Trance Evolution: ${this.currentTrackName}`
    };
  }

  private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
    this.currentTheme = null; this.currentBassTheme = null; this.currentAccompAxioms = [];
    if (!this.useHeritage || this.cloudAxioms.length === 0) return;
    const poolToUse = this.cloudAxioms.filter(ax => ax.ignored !== true);
    let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
    const filteredPool = effectiveAnchor ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
        : poolToUse.filter(ax => {
            const genres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]);
            const matchesGenre = genres.includes('trance') || genres.includes('foundry');
            const manualMatch = this.selectedCompositionIds.length === 0 || this.selectedCompositionIds.includes(ax.compositionId);
            return matchesGenre && manualMatch;
        });

    if (filteredPool.length > 0) {
        const basePool = filteredPool.filter(ax => ax.role === 'melody');
        if (basePool.length > 0) {
            const availableOffsets = Array.from(new Set(basePool.map(ax => ax.barOffset || 0))).sort((a,b) => a-b);
            if (availableOffsets.length > 0) {
                const mosaicIdx = this.getMosaicIndex(epoch, 0, availableOffsets.length, 0.5);
                const targetOffset = availableOffsets[mosaicIdx];
                const sameOffsetPool = basePool.filter(ax => (ax.barOffset || 0) === targetOffset);
                const freshLicks = sameOffsetPool.filter(ax => (ax.barOffset || 0) === targetOffset && !this.sessionAxiomHistory.includes(ax.id));
                const selected = freshLicks.length > 0 ? freshLicks[this.random.nextInt(freshLicks.length)] : basePool[this.random.nextInt(basePool.length)];
                if (selected) {
                    this.currentTrackName = selected.compositionId;
                    this.currentAxiomMaxTick = (selected.bars || 4) * TICKS_PER_BAR;
                    this.currentTheme = { phrase: decompressCompactPhrase(selected.phrase), startBar: epoch, endBar: epoch + (selected.bars || 4), id: selected.id };
                    this.soloistBusyUntilBar = epoch + (selected.bars || 4);
                }
            }
        }
    }
  }

  private renderGenerativeDrums(epoch: number, tension: number): FractalEvent[] {
    const events: FractalEvent[] = [];
    [0, 3, 6, 9].forEach(t => events.push({ type: 'drum_kick_reso', note: 36, time: t * TICK_TO_BEAT, duration: 0.1, weight: 1.1, technique: 'hit', dynamics: 'f', phrasing: 'staccato' }));
    [3, 9].forEach(t => events.push({ type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.9, technique: 'hit', dynamics: 'mf', phrasing: 'staccato' }));
    return events;
  }

  private renderRollingBass(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
    const root = this.constrainBassOctave(chord.rootNote - 12);
    return [1.5, 4.5, 7.5, 10.5].map(t => ({ type: 'bass', note: root, time: t * TICK_TO_BEAT, duration: 1.2 * TICK_TO_BEAT, weight: 0.8, technique: 'pulse', dynamics: 'mf', phrasing: 'legate' }));
  }

  private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, targetOffsetBar: number): FractalEvent[] {
    const offset = targetOffsetBar * TICKS_PER_BAR;
    return this.currentTheme!.phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
        type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
        time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85, technique: 'pick', dynamics: 'mf', phrasing: 'legato'
    }));
  }

  private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, targetOffsetBar: number): FractalEvent[] {
    const offset = targetOffsetBar * TICKS_PER_BAR;
    return this.currentBassTheme!.phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
        type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
        time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'pulse', dynamics: 'mf', phrasing: 'legato'
    }));
  }

  private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, targetOffsetBar: number): FractalEvent[] {
    const offset = targetOffsetBar * TICKS_PER_BAR;
    return phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
        type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
        time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.45, technique: 'swell', dynamics: 'p', phrasing: 'legato'
    }));
  }

  private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
    const scale = [0, 7, 12, 19];
    return [{ type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + scale[this.random.nextInt(scale.length)]), time: 1.5 * TICK_TO_BEAT, duration: 0.5, weight: 0.6, technique: 'pick', dynamics: 'mf', phrasing: 'legato' }];
  }

  private constrainBassOctave(n: number): number { let v = n; while (v > 47) v -= 12; while (v < 31) v += 12; return v; }
  private constrainAccompanimentOctave(n: number): number { let v = n; while (v > 71) v -= 12; while (v < 48) v += 12; return v; }
}
