/**
 * @fileOverview Trance Brain V36.0 — "Absolute Continuity".
 * #ЗАЧЕМ: ПЛАН №1282. Исключение пустых Hole в MIDI-доноре через Density-Aware Selection.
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

export interface TranceBrainConfig {
  tempo: number;
  rootNote: number;
  emotion: {
    melancholy: number;
    darkness: number;
    aggression?: number;
  };
  sessionLickHistory?: string[];
  cloudAxioms?: any[];
  selectedCompositionIds?: string[];
  activeAnchorId?: string | null;
  activeAnchorRoot?: number | null;
  genre: string;
  useHeritage: boolean;
  isImprovising: boolean;
}

export const DEFAULT_CONFIG: TranceBrainConfig = {
  tempo: 124, 
  rootNote: 55,
  genre: 'psybient',
  useHeritage: true,
  isImprovising: false,
  emotion: {
    melancholy: 0.35,
    darkness: 0.5,
    aggression: 0.2 
  }
};

export class TranceBrain {
  private config: TranceBrainConfig;
  private seed: number;
  private mood: Mood;
  private genre: Genre;
  private random: any;
  private currentAxiom: any[] = [];
  private currentAxiomMaxTick: number = 0;
  private currentTimeScale: number = 1;
  private currentNativeRoot: number | null = null;
  private currentPreferredInstrument: string | null = null;
  private currentBassAxiom: any[] = [];
  private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];
  private currentDrumAxioms: { phrase: any[], role: string, id: string }[] = [];
  private currentLickId: string = '';
  private currentTrackName: string = 'Local';
  private sessionAnchorId: string | null = null;
  private ensembleStatus: 'SIBLING' | 'ADAPTIVE' | 'LOCAL' = 'ADAPTIVE';
  private soloistBusyUntilBar: number = -1;
  private soloistRestUntilBar: number = -1;
  private currentTransposition: number = 0;
  private microTransposition: number = 0;
  private lickHistory: string[] = [];
  private sessionAxiomHistory: string[] = [];
  private cloudAxioms: any[] = [];
  private activeAnchorId: string | null = null;

  private lastSparkleTime = -999;
  private lastTextureTime = -999;

  private readonly MELODY_CEILING = 71;
  private readonly GOLDEN_TICKS = [0, 3, 6, 9];

  constructor(
    seed: number,
    mood: Mood,
    genre: Genre,
    useHeritage: boolean = true
  ) {
    this.seed = seed;
    this.mood = mood;
    this.genre = genre;
    this.random = this.createSeededRandom(seed);
    this.config = {
      ...DEFAULT_CONFIG,
      sessionLickHistory: [],
      cloudAxioms: [],
      selectedCompositionIds: [],
      activeAnchorId: null,
      genre: genre || 'psybient',
      useHeritage: useHeritage,
      isImprovising: true,
      emotion: {
        melancholy: ['melancholic', 'dark', 'anxious'].includes(mood) ? 0.55 : 0.25,
        darkness: ['dark', 'gloomy'].includes(mood) ? 0.7 : 0.4,
        aggression: 0.2
      }
    };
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
    if (!isFinite(v)) return 60;
    while (v > this.MELODY_CEILING) v -= 12;
    return v;
  }

  public updateCloudAxioms(
    axioms: any[],
    activeAnchorId?: string | null,
    useHeritage?: boolean,
    isImprovising?: boolean,
    axiomHistory?: string[]
  ) {
    this.cloudAxioms = axioms || [];
    this.config.cloudAxioms = axioms;
    if (activeAnchorId !== undefined) this.activeAnchorId = activeAnchorId;
    if (useHeritage !== undefined) this.useHeritage = useHeritage;
    if (this.isImprovising !== undefined) this.isImprovising = isImprovising;
    if (axiomHistory !== undefined) this.sessionAxiomHistory = axiomHistory;
    if (this.config.cloudAxioms.length > 0 && this.useHeritage) {
      this.soloistBusyUntilBar = -1;
    }
  }

  private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number): number {
    if (totalBars <= 0) return 0;
    const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
    if (this.isImprovising) {
      return calculateMusiNum(epoch + startOffset, 11, this.seed, totalBars);
    }
    const barsElapsed = epoch - startEpoch;
    return (barsElapsed + startOffset) % totalBars;
  }

  private phraseBarCount(phrase: any[]): number {
    if (!phrase || phrase.length === 0) return 1;
    let maxT = 0;
    for (const n of phrase) if (n.t > maxT) maxT = n.t;
    return Math.max(1, Math.floor(maxT / TICKS_PER_BAR) + 1);
  }

  private rippleLongNote(e: FractalEvent, chord: GhostChord): FractalEvent[] {
    const rawType = Array.isArray(e.type) ? e.type[0] : e.type;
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

  private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): number | undefined {
    this.currentAxiom = [];
    this.currentBassAxiom = [];
    this.currentAccompAxioms = [];
    this.currentDrumAxioms = [];
    this.currentNativeRoot = null;
    this.currentPreferredInstrument = null;
    this.ensembleStatus = 'ADAPTIVE';

    if (!this.useHeritage || this.cloudAxioms.length === 0) return undefined;

    const poolToUse = this.cloudAxioms.filter(ax => ax.ignored !== true);
    let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
    let filteredPool: any[] = [];

    if (effectiveAnchor) {
      filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
    } else {
      filteredPool = poolToUse.filter(ax => {
        const axGenres = Array.isArray(ax.genre) ? ax.genre : [ax.genre];
        const isTranceMatch = axGenres.some(g => ['trance', 'psybient', 'ambient', 'foundry'].includes(g));
        return isTranceMatch;
      });
      if (filteredPool.length === 0) filteredPool = poolToUse;
    }

    if (filteredPool.length > 0) {
      let basePool = filteredPool.filter(ax => ax.role === 'melody');
      if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role.toLowerCase().includes('accomp'));
      if (basePool.length > 0) {
        if (!effectiveAnchor) {
          const firstChoice = basePool[calculateMusiNum(this.seed, 13, 0, basePool.length)];
          if (firstChoice) {
            this.sessionAnchorId = normalizeStr(firstChoice.compositionId);
            effectiveAnchor = this.sessionAnchorId;
            filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
            basePool = filteredPool.filter(ax => ax.role === 'melody' || ax.role.toLowerCase().includes('accomp'));
          }
        }
        if (basePool.length > 0) {
          // #ЗАЧЕМ: ПЛАН №1282. Исключение пустых Hole в MIDI-доноре.
          const availableOffsets = Array.from(new Set(basePool.map(ax => ax.barOffset || 0))).sort((a,b) => a-b);
          
          if (availableOffsets.length > 0) {
              const tension = dna.tensionMap?.[epoch] ?? 0.5;
              const mosaicIdx = this.getMosaicIndex(epoch, 0, availableOffsets.length, tension);
              const targetOffset = availableOffsets[mosaicIdx];
              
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
                this.lickHistory.push(selected.id);
                this.currentTrackName = selected.compositionId;
                this.currentLickId = selected.id || 'DNA-Lick';
                this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                this.currentPreferredInstrument = selected.preferredInstrument || null;
                let rawPhrase = decompressCompactPhrase(selected.phrase);
                if (selected.role === 'melody') rawPhrase = mergeIdenticalNotes(rawPhrase);
                const cid = normalizeStr(selected.compositionId);
                const bassSibling = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                if (bassSibling) this.currentBassTheme = { phrase: decompressCompactPhrase(bassSibling.phrase), startBar: epoch, endBar: epoch + (selected.bars || 4), id: bassSibling.id };
                const accompSiblings = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                this.currentAccompAxioms = accompSiblings.map(ax => ({
                  phrase: decompressCompactPhrase(ax.phrase),
                  role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument
                }));
                const drumSiblings = poolToUse.filter(ax => ax.role.toLowerCase().includes('drum') && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                this.currentDrumAxioms = drumSiblings.map(ax => ({ phrase: decompressCompactPhrase(ax.phrase), role: ax.role, id: ax.id }));

                const baseBars = selected.bars || 4;
                this.currentAxiomMaxTick = baseBars * TICKS_PER_BAR;
                this.currentAxiom = rawPhrase;
                this.soloistBusyUntilBar = epoch + baseBars;
                this.ensembleStatus = 'SIBLING';
                return selected.nativeBpm || undefined;
              }
          }
        }
      }
    }
    this.currentTrackName = 'Generative';
    this.soloistBusyUntilBar = epoch + 4;
    return undefined;
  }

  private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
    let notes = [...phrase];
    const roll = calculateMusiNum(seed, 7, 0, 100);
    if (roll < 20) notes = invertPhrase(notes);
    else if (roll < 40) notes = retrogradePhrase(notes);
    else if (roll < 60) notes = applyRhythmicJitter(notes, seed);
    return notes;
  }

  public generateBar(
    epoch: number,
    currentChord: GhostChord,
    navInfo: NavigationInfo,
    dna: SuiteDNA,
    hints: InstrumentHints
  ): any {
    const tension = dna.tensionMap?.[epoch] ?? 0.5;
    const isBridge = navInfo.currentPart.id.includes('BRIDGE') || navInfo.currentPart.id.includes('TRANSITION') || navInfo.currentPart.id.includes('PROLOGUE');
    this.currentTimeScale = navInfo.currentPart.instrumentRules?.melody?.timeScale || 1;

    if (navInfo.isPartTransition) {
      this.soloistBusyUntilBar = epoch;
      const shifts = [0, 2, -2, 5, 7, -5];
      this.currentTransposition = shifts[this.random.nextInt(shifts.length)];
      this.microTransposition = 0;
    }

    let newBpm: number | undefined;
    const isSoloistFree = epoch >= this.soloistBusyUntilBar;
    if (isSoloistFree && this.soloistRestUntilBar <= epoch) {
      if (this.random.next() < 0.12 || tension < 0.1) this.soloistRestUntilBar = epoch + 1;
    }
    const isSoloistResting = epoch < this.soloistRestUntilBar;

    if (isSoloistFree && !isSoloistResting && !isBridge) {
      newBpm = this.selectNextAxiom(navInfo, dna, epoch);
    }

    const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
    const resChord = { ...currentChord, rootNote: resRoot };
    const events: FractalEvent[] = [];

    const ensembleAnchor = this.currentTheme ? this.currentTheme.startBar : epoch;

    if (isBridge) {
      const bridgeEvents = this.renderTranceBridge(epoch, resChord, tension, hints);
      return { events: bridgeEvents, lickId: 'Soft Bridge', trackName: this.currentTrackName, newBpm };
    }

    if (hints.drums) {
        events.push(...this.renderFoundryTranceDrums(epoch, tension));
        if (this.currentDrumAxioms.length > 0) {
            const axiomEvents = this.currentDrumAxioms.flatMap(ax => {
                const availableOffsets = Array.from(new Set(ax.phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
                if (availableOffsets.length === 0) return [];
                const mosaicIdx = this.getMosaicIndex(epoch, ensembleAnchor, availableOffsets.length, tension);
                const barOffset = availableOffsets[mosaicIdx] * TICKS_PER_BAR;
                
                return ax.phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR)
                    .map(n => ({
                        type: 'perc-002', note: 60, time: (n.t - barOffset) * TICK_TO_BEAT,
                        duration: 0.1, weight: 0.45, technique: 'hit'
                    }));
            });
            events.push(...axiomEvents as FractalEvent[]);
        }
    }

    const bassEvents = hints.bass ? this.renderRollingBass(resChord, epoch, tension, dna) : [];
    events.push(...bassEvents.flatMap(e => this.rippleLongNote(e, resChord)));

    const usedTargetLayers = new Set<string>();
    const instrumentOverrides: Partial<InstrumentHints> = {};

    if (this.currentPreferredInstrument && hints.melody && !isSoloistResting) {
      instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', this.config.genre as Genre);
    }

    let melodyEvents: FractalEvent[] = [];
    if (hints.melody && !isSoloistResting) {
      if (this.currentAxiom.length > 0 && epoch < this.soloistBusyUntilBar) {
        const availableOffsets = Array.from(new Set(this.currentAxiom.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
        if (availableOffsets.length > 0) {
            const mosaicIdx = this.getMosaicIndex(epoch, ensembleAnchor, availableOffsets.length, tension);
            const barOffset = availableOffsets[mosaicIdx] * TICKS_PER_BAR;
            let barNotes = this.currentAxiom.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR);
            let activeAxiom = this.applyMutationLogic(barNotes.map(n => ({...n, t: n.t - barOffset})), tension, this.seed + epoch);
            melodyEvents = this.renderMelodicSegment(epoch, resChord, dna, 'melody', activeAxiom, TICKS_PER_BAR, this.currentTimeScale, tension, 0);
        }
      }
      if (melodyEvents.length === 0 && this.random.next() < 0.4) {
          melodyEvents = this.renderGapArp(epoch, resChord, tension);
      }
      events.push(...melodyEvents.flatMap(e => this.rippleLongNote(e, resChord)));
    }

    if (!isSoloistResting) {
      this.currentAccompAxioms.forEach((ax) => {
        const rawRole = ax.role.toLowerCase();
        let target: InstrumentPart | null = rawRole.includes('piano') ? 'pianoAccompaniment' : (rawRole.includes('accomp') ? 'accompaniment' : null);
        if (target && (hints as any)[target] && !usedTargetLayers.has(target)) {
          const availableOffsets = Array.from(new Set(ax.phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
          if (availableOffsets.length > 0) {
              const mosaicIdx = this.getMosaicIndex(epoch, ensembleAnchor, availableOffsets.length, tension);
              const barOffset = availableOffsets[mosaicIdx] * TICKS_PER_BAR;
              let barNotes = ax.phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR).map(n => ({...n, t: n.t - barOffset}));
              let p = this.applyMutationLogic(barNotes, tension, this.seed + epoch + 1);
              const rendered = this.renderHeritageAccompaniment(resChord, epoch, p, target, dna, tension, 0);
              if (rendered.length > 0) {
                if (ax.preferredInstrument) (instrumentOverrides as any)[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, this.config.genre as Genre);
                events.push(...rendered.flatMap(e => this.rippleLongNote(e, resChord)));
                usedTargetLayers.add(target);
              }
          }
        }
      });
      if (hints.accompaniment && !usedTargetLayers.has('accompaniment')) {
        events.push(...this.renderPowerChordAccompaniment(epoch, resChord, tension));
        usedTargetLayers.add('accompaniment');
      }
    }

    events.push(...this.renderAtmosphericEvents(epoch, tension));

    events.forEach(e => { if (!e.params) e.params = {}; e.params.tension = tension; });
    return {
      events, tension, beautyScore: 0.9, trackName: this.currentTrackName, newBpm, instrumentOverrides,
      activeAxioms: { melody: isSoloistResting ? 'Breath' : this.currentLickId },
      narrative: `Neuro Space: ${this.currentTrackName} | Atmos: ACTIVE`
    };
  }

  private renderFoundryTranceDrums(epoch: number, tension: number): FractalEvent[] {
    const events: FractalEvent[] = [];
    [0, 3, 6, 9].forEach(t => events.push({ 
        type: 'drum_foundry_quality', note: 36, time: t * TICK_TO_BEAT, duration: 0.1, 
        weight: 0.75, technique: 'hit', dynamics: 'f', phrasing: 'staccato' 
    }));
    [3, 9].forEach(t => events.push({
      type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.1,
      weight: 0.55, technique: 'hit', dynamics: 'p', phrasing: 'staccato'
    }));
    const varietyProb = 0.4 + (tension * 0.5);
    [1.5, 4.5, 7.5, 10.5].forEach(t => {
      if (this.random.next() < varietyProb) {
        events.push({
          type: 'drum_25693__walter_odington__hackney-hat-1', note: 42, time: t * TICK_TO_BEAT, duration: 0.05,
          weight: 0.6, technique: 'hit'
        });
      }
    });
    return events;
  }

  private renderRollingBass(chord: GhostChord, epoch: number, tension: number, dna: SuiteDNA): FractalEvent[] {
    const root = this.constrainBassOctave(chord.rootNote - 12);
    const events: FractalEvent[] = [];
    [1.5, 4.5, 7.5, 10.5].forEach(t => {
        events.push({
            type: 'bass', note: root, time: t * TICK_TO_BEAT, duration: 1.2 * TICK_TO_BEAT,
            weight: 0.75, technique: 'pulse', dynamics: 'mf', params: { drive: 0.3 } 
        });
    });
    return events;
  }

  private renderPowerChordAccompaniment(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
    const root = chord.rootNote + 12;
    const intervals = [0, 7, 12];
    const events: FractalEvent[] = [];
    this.GOLDEN_TICKS.forEach(t => {
        if (this.random.next() < (0.65 + tension * 0.3)) {
            intervals.forEach(interval => {
                events.push({
                    type: 'accompaniment', note: this.constrainAccompanimentOctave(root + interval),
                    time: t * TICK_TO_BEAT, duration: 3.5 * TICK_TO_BEAT, 
                    weight: 0.55, technique: 'swell', dynamics: 'p', params: { attack: 0.2, release: 0.8 } 
                });
            });
        }
    });
    return events;
  }

  private renderMelodicSegment(epoch: number, chord: GhostChord, dna: SuiteDNA, type: string, phrase: any[], maxTick: number, timeScale: number, tension: number, barOffset: number): FractalEvent[] {
    const barNotes = phrase.filter(n => n.t >= barOffset && n.t < barOffset + (TICKS_PER_BAR / timeScale));
    return barNotes.map((n) => {
      const relativeTick = n.t - barOffset;
      const rawNote = chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition + this.microTransposition;
      return {
        type: type as any, note: this.wrapMelody(rawNote),
        time: relativeTick * TICK_TO_BEAT * timeScale, duration: (n.d * TICK_TO_BEAT * timeScale),
        weight: 0.85, technique: 'pick', phrasing: n.phrasing || 'legato',
        params: { attack: 0.1, release: 1.5 }
      };
    });
  }

  private renderGapArp(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
    const root = chord.rootNote + 12;
    const scale = [0, 7, 12, 19]; 
    return [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].filter(() => this.random.next() < 0.5).map(t => ({
        type: 'melody', note: this.wrapMelody(root + scale[this.random.nextInt(scale.length)]),
        time: t * TICK_TO_BEAT, duration: 0.5 * TICK_TO_BEAT, weight: 0.5, technique: 'pick', dynamics: 'p'
    }));
  }

  private renderHeritageAccompaniment(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, dna: SuiteDNA, tension: number, barOffset: number): FractalEvent[] {
    return phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR).map(n => {
      const rawNote = chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition + this.microTransposition;
      return {
        type: type, note: this.wrapMelody(rawNote),
        time: (n.t - barOffset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, 
        weight: 0.55, technique: 'hit'
      };
    });
  }

  private renderTranceBridge(epoch: number, chord: GhostChord, tension: number, hints: InstrumentHints): FractalEvent[] {
    const root = chord.rootNote + this.currentTransposition;
    return [{
        type: 'accompaniment', note: this.constrainAccompanimentOctave(root + 12),
        time: 0, duration: 4.0, weight: 0.45, technique: 'swell'
    }];
  }

  private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
    const events: FractalEvent[] = [];
    const barDuration = (60 / (this.config.tempo || 124)) * 4;
    const currentTime = epoch * barDuration;

    if (this.random.next() < 0.25) { 
      events.push({
        type: 'sfx', note: 60, time: this.random.next() * 3.5, duration: 4.0, weight: 1.1,
        technique: 'hit', dynamics: 'p', phrasing: 'legato',
        params: { 
          mood: this.mood, genre: this.genre, 
          rules: { categories: [{ name: 'voice', weight: 0.6 }, { name: 'laser', weight: 0.4 }] } 
        }
      });
    }

    if (currentTime - this.lastSparkleTime >= 6) {
        if (this.random.next() < 0.275) {
            this.lastSparkleTime = currentTime;
            events.push({
                type: 'sparkle', note: 60 + this.random.nextInt(24), time: this.random.next() * 3.5,
                duration: 4.0, weight: 1.25, technique: 'hit', dynamics: 'p', phrasing: 'legato',
                params: { category: this.random.next() < 0.5 ? 'electro' : 'light', genre: this.genre, mood: this.mood }
            });
        }
    }
    return events;
  }

  private constrainBassOctave(note: number): number { let n = note; if(!isFinite(n)) return 36; while (n > 47) n -= 12; while (n < 28) n += 12; return n; }
  private constrainAccompanimentOctave(note: number): number { let n = note; if(!isFinite(n)) return 60; while (n > 71) n -= 12; while (n < 48) n += 12; return n; }
}
