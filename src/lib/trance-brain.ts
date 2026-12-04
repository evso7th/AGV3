/**
 * @fileOverview Trance Brain V35.0 — "Gold Standard V12 & Smart Normalization".
 * @version V35.0
 * @updated 2026-12-04
 * 
 * #ЗАЧЕМ: Реформа Trance/Psybient по образу CyberBlues (Золотой Стандарт V12):
 * - Умная нормализация аксиом (срез начальной тишины minTick / barShift, честный расчет realActiveBars).
 * - Предохранитель от «дыр» и молчания (consecutiveEmptyMelodyBars).
 * - Честная работа мутаций (applyMutationLogic) и поддержка блэклиста (sessionAxiomHistory / freshLicks).
 * - Адаптивный синтез пульсирующего трансового баса (renderDrivingBass) и подбор тембров (resolveSemanticTimbre / instrumentOverrides).
 * - Плотность и читаемость лидов (renderTranceLead) без навязанного раздробления нот (rippleLongNote).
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
import type { CommonMood, Technique, Dynamics, Phrasing } from '@/types/fractal';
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

export interface TranceBrainConfig {
  seed?: number;
  activeAnchorId?: string | null;
  useHeritage?: boolean;
  cloudAxioms?: any[];
  selectedCompositionIds?: string[];
  activeAnchorRoot?: number | null;
  isImprovising?: boolean;
  sessionLickHistory?: string[];
}

export class TranceBrain {
  private seed: number = 0;
  private mood: Mood = 'calm';
  private genre: Genre = 'psybient';
  private config: TranceBrainConfig = {};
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
  private ensembleStatus: string = 'SOLO';
  
  private sessionAxiomHistory: string[] = [];
  private soloistBusyUntilBar: number = -1;
  private consecutiveEmptyMelodyBars: number = 0;
  private readonly GOLDEN_TICKS = [0, 3, 6, 9];

  constructor(seed: number = 1337, mood: Mood = 'calm', genre: Genre = 'psybient', useHeritage: boolean = true) {
    this.seed = seed;
    this.mood = mood;
    this.genre = genre;
    this.rng = new SeededRNG(seed);
    this.config = {
      seed,
      useHeritage,
      cloudAxioms: [],
      selectedCompositionIds: [],
      activeAnchorId: null
    };
  }

  public reseed(seed: number, mood: Mood = 'calm', config: TranceBrainConfig = {}) {
    this.seed = seed;
    this.mood = mood;
    this.config = { ...this.config, ...config };
    this.rng = new SeededRNG(seed);
    this.sessionAnchorId = null;
    this.sessionAxiomHistory = [];
    this.soloistBusyUntilBar = -1;
    this.consecutiveEmptyMelodyBars = 0;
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

  private constrainAccompanimentOctave(midi: number): number {
    let note = midi;
    while (note < 48) note += 12;
    while (note > 72) note -= 12;
    return note;
  }

  public updateCloudAxioms(
    axioms: any[],
    selectedCompositionIds?: string[],
    activeAnchorId?: string | null,
    activeAnchorRoot?: number | null,
    useHeritage?: boolean,
    isImprovising?: boolean,
    axiomHistory?: string[]
  ) {
    this.config.cloudAxioms = axioms || [];
    if (selectedCompositionIds) this.config.selectedCompositionIds = selectedCompositionIds;
    if (activeAnchorId !== undefined) this.config.activeAnchorId = activeAnchorId;
    if (useHeritage !== undefined) this.config.useHeritage = useHeritage;
    if (axiomHistory !== undefined) this.sessionAxiomHistory = axiomHistory;
    if (this.config.cloudAxioms.length > 0 && (this.config.useHeritage ?? true)) {
      this.soloistBusyUntilBar = -1;
    }
  }

  private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number): number {
    if (totalBars <= 0) return 0;
    const startOffset = calculateMusiNum(this.seed, 13, Math.floor(tension * 100), totalBars);
    const barsElapsed = Math.abs(epoch - startEpoch);
    return (barsElapsed + startOffset) % totalBars;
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
    // #ОБНОВЛЕНО: Лид-ноты, пэды и гармония в Trance НЕ распиливаются на мелкие риплы!
    if (rawType === 'melody' || rawType === 'harmony' || rawType === 'accompaniment' || rawType === 'bass' || e.duration < 3.5) return [e];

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
    this.currentAxiom = [];
    this.currentBassAxiom = [];
    this.currentAccompAxioms = [];
    this.currentNativeRoot = null;
    this.currentPreferredInstrument = null;
    this.ensembleStatus = 'ADAPTIVE';

    const useHeritage = this.config.useHeritage ?? true;
    if (!useHeritage || !this.config.cloudAxioms || this.config.cloudAxioms.length === 0) return;

    const poolToUse = this.config.cloudAxioms.filter(ax => ax.ignored !== true);
    let effectiveAnchor = this.config.activeAnchorId ? normalizeStr(this.config.activeAnchorId) : this.sessionAnchorId;

    let filteredPool: any[] = [];
    if (effectiveAnchor) {
      filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
    } else {
      filteredPool = poolToUse.filter(ax => {
        const axGenres = Array.isArray(ax.genre) ? ax.genre : [ax.genre];
        return axGenres.some((g: string) => ['trance', 'psybient', 'foundry'].includes(g));
      });
    }

    if (filteredPool.length === 0 && !effectiveAnchor) filteredPool = poolToUse;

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
            selected = anyFresh.length > 0 ? anyFresh[this.rng.nextInt(anyFresh.length)] : basePool[0];
          }

          if (selected) {
            this.sessionAxiomHistory.push(selected.id);
            if (this.sessionAxiomHistory.length > 40) this.sessionAxiomHistory.shift();

            this.currentTrackName = selected.compositionId;
            this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
            this.currentPreferredInstrument = selected.preferredInstrument || null;
            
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

            const cid = normalizeStr(selected.compositionId);
            const bassSibling = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
            if (bassSibling) this.currentBassAxiom = decompressCompactPhrase(bassSibling.phrase);

            const accompSiblings = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
            this.currentAccompAxioms = accompSiblings.map(ax => ({
              phrase: decompressCompactPhrase(ax.phrase),
              role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument
            }));

            // #УМНАЯ_НОРМАЛИЗАЦИЯ: Честный расчет active bars по последней звучащей ноте
            const maxNoteTick = rawPhrase.length > 0 ? Math.max(...rawPhrase.map((n: any) => n.t + (n.d || 4))) : 0;
            const realActiveBars = Math.max(1, Math.ceil(maxNoteTick / TICKS_PER_BAR));
            const baseBars = Math.min(selected.bars || 4, realActiveBars);

            this.currentAxiomMaxTick = baseBars * TICKS_PER_BAR;
            this.currentAxiom = rawPhrase;
            this.soloistBusyUntilBar = epoch + baseBars;
            this.ensembleStatus = 'SIBLING';
            return;
          }
        }
      }
    }
    this.currentTrackName = 'Trance State';
    this.soloistBusyUntilBar = epoch + 4;
  }

  public generateBar(
    epoch: number,
    currentChord: GhostChord,
    navInfo: NavigationInfo,
    dna: SuiteDNA,
    hints: InstrumentHints
  ): any {
    const tension = dna.tensionMap?.[epoch] ?? 0.5;
    this.currentTimeScale = navInfo.currentPart.instrumentRules?.melody?.timeScale || 1;

    if (navInfo.isPartTransition) {
      this.soloistBusyUntilBar = epoch;
      const shifts = [0, 2, -2, 5, 7, -5];
      this.currentTransposition = shifts[this.rng.nextInt(shifts.length)];
      this.microTransposition = 0;
    }

    if (epoch % 4 === 0) {
      const mutationRand = this.rng.next();
      if (mutationRand < 0.15) this.currentMutationType = 'inversion';
      else if (mutationRand < 0.30) this.currentMutationType = 'retrograde';
      else if (mutationRand < 0.45) this.currentMutationType = 'jitter';
      else this.currentMutationType = 'none';
    }

    if (epoch >= this.soloistBusyUntilBar) {
      this.selectNextAxiom(navInfo, dna, epoch);
    }

    const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
    const resChord = { ...currentChord, rootNote: resRoot };
    const events: FractalEvent[] = [];
    const isSoloistResting = false; // Солист не уходит в искусственные паузы в Trance

    let bassEvents: FractalEvent[] = [];
    if (this.currentBassAxiom.length > 0) {
      const totalBars = Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR);
      const startEpoch = this.soloistBusyUntilBar - totalBars;
      const mosaicBar = this.getMosaicIndex(epoch, startEpoch, totalBars, tension);
      const barOffset = mosaicBar * TICKS_PER_BAR;
      let notes = this.currentBassAxiom.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR);
      notes = this.applyMutationLogic(notes, tension, this.seed + epoch);
      
      bassEvents = notes.map(n => ({
        type: 'bass',
        note: this.constrainBassOctave(resChord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition + this.microTransposition),
        time: (n.t - barOffset) * TICK_TO_BEAT,
        duration: n.d * TICK_TO_BEAT,
        weight: 0.9,
        technique: 'hit' as Technique,
        dynamics: 'f',
        phrasing: 'staccato'
      }));
    } else {
      bassEvents = this.renderDrivingBass(resChord, epoch, tension);
    }
    events.push(...bassEvents.flatMap(e => this.rippleLongNote(e, resChord)));

    const usedTargetLayers = new Set<string>();
    const instrumentOverrides: Partial<InstrumentHints> = {};

    if (this.currentPreferredInstrument && hints.melody) {
      instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', this.genre);
    }

    let melodyEvents: FractalEvent[] = [];
    if (hints.melody) {
      if (this.currentAxiom.length > 0 && epoch < this.soloistBusyUntilBar) {
        let activeAxiom = this.applyMutationLogic(this.currentAxiom, tension, this.seed + epoch);
        melodyEvents = this.renderMelodicSegment(epoch, resChord, dna, 'melody', activeAxiom, this.currentAxiomMaxTick, this.currentTimeScale, tension);
      }
      
      // #УМНАЯ_НОРМАЛИЗАЦИЯ: Предохранитель от «дыр»
      if (melodyEvents.length === 0) {
        this.consecutiveEmptyMelodyBars++;
        if (this.consecutiveEmptyMelodyBars >= 2) {
          this.soloistBusyUntilBar = epoch;
          this.consecutiveEmptyMelodyBars = 0;
        }
        melodyEvents = this.renderTranceLead(epoch, resChord, tension);
      } else {
        this.consecutiveEmptyMelodyBars = 0;
      }

      melodyEvents.forEach(e => e.pan = -0.15);
      events.push(...melodyEvents.flatMap(e => this.rippleLongNote(e, resChord)));
    }

    this.currentAccompAxioms.forEach((ax) => {
      const rawRole = ax.role.toLowerCase();
      let target: InstrumentPart = rawRole.includes('piano') ? 'pianoAccompaniment' : 'accompaniment';
      if (!usedTargetLayers.has(target) && hints[target]) {
        const totalBars = Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR);
        const startEpoch = this.soloistBusyUntilBar - totalBars;
        const mosaicBar = this.getMosaicIndex(epoch, startEpoch, totalBars, tension);
        const barOffset = mosaicBar * TICKS_PER_BAR;
        const phrase = ax.phrase;
        
        const rendered: FractalEvent[] = phrase.filter((n: any) => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR).map((n: any) => ({
          type: target as any,
          note: target === 'pianoAccompaniment' ? this.wrapMelody(resChord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)) : this.constrainAccompanimentOctave(resChord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
          time: (n.t - barOffset) * TICK_TO_BEAT,
          duration: Math.min(n.d, 6) * TICK_TO_BEAT,
          weight: 0.7,
          technique: 'hit' as Technique,
          dynamics: 'f',
          phrasing: 'staccato'
        }));

        if (ax.preferredInstrument) {
          instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, this.genre);
        }
        events.push(...rendered.flatMap(e => this.rippleLongNote(e, resChord)));
        usedTargetLayers.add(target);
      }
    });

    if (hints.harmony && !usedTargetLayers.has('harmony')) {
      const hEvents = this.renderTrancePad(resChord, epoch, tension);
      hEvents.forEach(e => e.pan = 0.3);
      events.push(...hEvents.flatMap(e => this.rippleLongNote(e, resChord)));
      usedTargetLayers.add('harmony');
    }

    events.forEach(e => { if (!e.params) e.params = {}; e.params.tension = tension; });

    return {
      events,
      tension,
      beautyScore: 0.92,
      trackName: this.currentTrackName,
      mutationType: this.currentMutationType,
      instrumentOverrides,
      activeAxioms: { melody: this.currentTrackName || 'Trance Lead', ensemble: this.ensembleStatus },
      narrative: null
    };
  }

  private renderDrivingBass(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
    const root = this.constrainBassOctave(chord.rootNote - 12 + this.currentTransposition + this.microTransposition);
    const events: FractalEvent[] = [];
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].forEach(t => {
      events.push({
        type: 'bass',
        note: root,
        time: t * (TICK_TO_BEAT / 4),
        duration: 0.15,
        weight: t % 4 === 0 ? 0.95 : 0.75,
        technique: 'hit' as Technique,
        phrasing: 'staccato' as Phrasing,
        dynamics: 'f'
      });
    });
    return events;
  }

  private renderTranceLead(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
    const root = chord.rootNote + 12 + this.currentTransposition + this.microTransposition;
    const scale = [0, 3, 5, 7, 10];
    const events: FractalEvent[] = [];
    [0, 3, 6, 9, 12].forEach(t => {
      const idx = calculateMusiNum(epoch + t, 13, this.seed, scale.length);
      events.push({
        type: 'melody',
        note: this.wrapMelody(root + scale[idx]),
        time: t * (TICK_TO_BEAT / 3),
        duration: 0.6 * TICK_TO_BEAT,
        weight: 0.85,
        technique: 'hit' as Technique,
        phrasing: 'legato' as Phrasing,
        dynamics: 'f'
      });
    });
    return events;
  }

  private renderTrancePad(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
    const root = chord.rootNote + 12 + this.currentTransposition + this.microTransposition;
    const ext = chord.chordType === 'minor' ? [0, 3, 7, 10] : [0, 4, 7, 11];
    return ext.map(semitone => ({
      type: 'harmony',
      note: this.constrainAccompanimentOctave(root + semitone),
      time: 0,
      duration: 4.0,
      weight: 0.6,
      technique: 'swell' as Technique,
      phrasing: 'legato' as Phrasing,
      dynamics: 'mf',
      params: { attack: 0.8, release: 2.5 }
    }));
  }

  private renderMelodicSegment(
    epoch: number,
    chord: GhostChord,
    dna: SuiteDNA,
    type: string,
    phrase: any[],
    maxTick: number,
    timeScale: number,
    tension: number
  ): FractalEvent[] {
    const totalBarsInPhrase = Math.ceil((maxTick * timeScale) / TICKS_PER_BAR);
    const startEpoch = this.soloistBusyUntilBar - totalBarsInPhrase;
    const mosaicBar = this.getMosaicIndex(epoch, startEpoch, totalBarsInPhrase, tension);
    const barOffset = mosaicBar * (TICKS_PER_BAR / timeScale);
    const barNotes = phrase.filter(n => n.t >= barOffset && n.t < barOffset + (TICKS_PER_BAR / timeScale));
    
    const useDensityGuard = barNotes.length > 8; 
    const finalNotes = useDensityGuard 
        ? barNotes.filter(n => {
            const relT = n.t - barOffset;
            const isGolden = this.GOLDEN_TICKS.some(gt => Math.abs(relT - gt) < 0.1);
            return isGolden || (this.rng.next() < 0.5); 
        })
        : barNotes;

    return finalNotes.map((n) => {
      const relativeTick = n.t - barOffset;
      let weight = 0.85;
      
      const rawNote = chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition + this.microTransposition;
      return {
        type: type as any,
        note: this.wrapMelody(rawNote),
        time: relativeTick * TICK_TO_BEAT * timeScale,
        duration: n.d * TICK_TO_BEAT * timeScale,
        weight,
        technique: 'pick' as Technique,
        phrasing: (n.phrasing || 'legato') as Phrasing,
        dynamics: 'f',
        params: { attack: 0.1, release: 1.5 }
      };
    });
  }
}
