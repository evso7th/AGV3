/**
 * @fileOverview Cyber Blues Brain V42.0 — "Rigid Unison 3.0".
 * #ЗАЧЕМ: Реализация жесткой сцепки баса и аккомпанемента.
 * #ЧТО: Бас полностью заимствует временную сетку у гитары (0.6 density).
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
import type { CommonMood, Dynamics, Phrasing, Technique } from '@/types/fractal';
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

const HEAVY_BLUES_GENRES = ['blues', 'heavy_blues_rock', 'garage_blues', 'stoner_rock', 'blues_rock', 'cyber_blues'];

export interface CyberBluesBrainConfig {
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

export const DEFAULT_CONFIG: CyberBluesBrainConfig = {
  tempo: 82,
  rootNote: 55,
  genre: 'cyber_blues',
  useHeritage: true,
  isImprovising: false,
  emotion: {
    melancholy: 0.45,
    darkness: 0.85,
    aggression: 0.80
  }
};

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export class CyberBluesBrain {
  private config: CyberBluesBrainConfig;
  private seed: number;
  private mood: Mood;
  private random: any;

  private currentAxiom: any[] = [];
  private currentAxiomMaxTick: number = 0;
  private currentNativeRoot: number | null = null;
  private currentPreferredInstrument: string | null = null;

  private currentBassAxiom: any[] = [];
  private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];

  private currentTrackName: string = 'Cyber-Sabbath';
  private sessionAnchorId: string | null = null; 
  private ensembleStatus: 'SIBLING' | 'ADAPTIVE' | 'LOCAL' = 'ADAPTIVE';

  private soloistBusyUntilBar: number = -1;
  private soloistRestingUntilBar: number = -1;

  private currentTransposition: number = 0;
  private microTransposition: number = 0;
  private sessionAxiomHistory: string[] = [];
  private axiomStartEpoch: number = 0;

  private readonly MELODY_CEILING = 71;
  private state: { lastMutationType: string; lastTension: number };

  constructor(
      seed: number,
      mood: Mood,
      genre: Genre = 'cyber_blues',
      useHeritage: boolean = true
  ) {
    this.seed = seed;
    this.mood = mood;
    this.random = this.createSeededRandom(seed);
    this.state = { lastMutationType: 'none', lastTension: 0.5 };

    this.config = {
      ...DEFAULT_CONFIG,
      genre: genre || 'cyber_blues',
      useHeritage: useHeritage,
      isImprovising: true,
      emotion: {
        melancholy: 0.45,
        darkness: 0.85,
        aggression: 0.80
      }
    };
  }

  private createSeededRandom(seed: number) {
    let state = seed;
    const next = () => {
      state = (state * 1664525 + 1013904223) % Math.pow(2, 32);
      return state / Math.pow(2, 32);
    };
    return { next, nextInt: (max: number) => Math.floor(next() * max) };
  }

  private wrapMelody(midi: number): number {
    let v = midi;
    if (isNaN(v)) return 60;
    while (v > this.MELODY_CEILING) v -= 12;
    while (v < 48) v += 12;
    return v;
  }

  public updateCloudAxioms(
      axioms: any[], 
      activeAnchorId: string | null, 
      useHeritage: boolean, 
      axiomHistory: string[], 
      selectedCompositionIds?: string[]
  ) {
      this.config.cloudAxioms = axioms || [];
      this.config.activeAnchorId = activeAnchorId ?? null;
      this.config.useHeritage = useHeritage ?? true;
      this.sessionAxiomHistory = axiomHistory || [];
      this.config.selectedCompositionIds = selectedCompositionIds || [];
      this.config.isImprovising = this.config.selectedCompositionIds.length === 0;

      if (this.config.activeAnchorId === null) this.sessionAnchorId = null;

      if (this.config.cloudAxioms.length > 0 && this.config.useHeritage) {
          this.soloistBusyUntilBar = -1;
      }
  }

  private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number): number {
      if (totalBars <= 0 || isNaN(totalBars)) return 0;
      const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
      if (this.config.isImprovising) {
          return calculateMusiNum(epoch + startOffset, 11, this.seed, totalBars);
      }
      const barsElapsed = epoch - startEpoch;
      return (barsElapsed + startOffset) % totalBars;
  }

  private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): number | undefined {
      if (!this.config.useHeritage || !this.config.cloudAxioms || this.config.cloudAxioms.length === 0) return undefined;

      if (this.currentAxiom.length > 0 && epoch < this.soloistBusyUntilBar) return undefined;

      const poolToUse = this.config.cloudAxioms.filter(ax => ax && ax.ignored !== true);
      let effectiveAnchor = this.config.activeAnchorId ? normalizeStr(this.config.activeAnchorId) : this.sessionAnchorId;
      
      let filteredPool: any[] = [];
      if (effectiveAnchor) {
          filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
      } else {
          filteredPool = poolToUse.filter(ax => {
              const axGenres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map(g => String(g).toLowerCase());
              return axGenres.some(g => HEAVY_BLUES_GENRES.includes(g));
          });
      }

      if (filteredPool.length > 0) {
          let basePool = filteredPool.filter(ax => ax.role === 'melody');
          if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role && ax.role.toLowerCase().includes('accomp'));

          if (basePool.length > 0) {
              if (!effectiveAnchor) {
                  const firstChoice = basePool[calculateMusiNum(this.seed, 13, 0, basePool.length)];
                  if (firstChoice) {
                      this.sessionAnchorId = normalizeStr(firstChoice.compositionId);
                      effectiveAnchor = this.sessionAnchorId;
                      filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
                      basePool = filteredPool.filter(ax => ax.role === 'melody' || (ax.role && ax.role.toLowerCase().includes('accomp')));
                  }
              }

              if (basePool.length > 0) {
                  const maxDonorBars = Math.max(4, ...basePool.map(ax => (ax.barOffset || 0) + (ax.bars || 4)));
                  const targetOffset = this.getMosaicIndex(epoch, 0, maxDonorBars);
                  const sameOffsetPool = basePool.filter(ax => (ax.barOffset || 0) === targetOffset);
                  const freshLicks = sameOffsetPool.filter(ax => !this.sessionAxiomHistory.includes(ax.id));

                  let selected = null;
                  if (freshLicks.length > 0) selected = freshLicks[this.random.nextInt(freshLicks.length)];
                  else if (sameOffsetPool.length > 0) selected = sameOffsetPool[this.random.nextInt(sameOffsetPool.length)];
                  else {
                      const anyFresh = basePool.filter(ax => !this.sessionAxiomHistory.includes(ax.id));
                      selected = anyFresh.length > 0 ? anyFresh[this.random.nextInt(anyFresh.length)] : basePool[0];
                  }

                  if (selected) {
                      this.currentAxiom = []; this.currentBassAxiom = []; this.currentAccompAxioms = [];
                      this.currentTrackName = selected.compositionId;
                      this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                      this.currentPreferredInstrument = selected.preferredInstrument || null;
                      
                      this.currentAxiom = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));

                      const cid = normalizeStr(selected.compositionId);
                      const bassSibling = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                      if (bassSibling) this.currentBassAxiom = decompressCompactPhrase(bassSibling.phrase);

                      const accompSiblings = poolToUse.filter(ax => ax.role && (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                      this.currentAccompAxioms = accompSiblings.map(ax => ({
                          phrase: decompressCompactPhrase(ax.phrase),
                          role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument
                      }));

                      const baseBars = selected.bars || 4;
                      this.currentAxiomMaxTick = baseBars * TICKS_PER_BAR;
                      this.axiomStartEpoch = epoch;
                      this.soloistBusyUntilBar = epoch + baseBars;
                      this.ensembleStatus = 'SIBLING';
                      return selected.nativeBpm || undefined;
                  }
              }
          }
      }
      this.currentTrackName = 'Generative-Rock';
      this.soloistBusyUntilBar = epoch + 4;
      return undefined;
  }

  private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
      let notes = [...phrase];
      if (this.state.lastMutationType === 'inversion') notes = invertPhrase(notes);
      else if (this.state.lastMutationType === 'retrograde') notes = retrogradePhrase(notes);
      else if (this.state.lastMutationType === 'jitter') notes = applyRhythmicJitter(notes, seed);
      return notes;
  }

  public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
    const tension = dna.tensionMap?.[epoch] ?? 0.5;
    this.state.lastTension = tension;
    const isBridge = navInfo.currentPart.id.includes('BRIDGE') || navInfo.currentPart.id.includes('TRANSITION') || navInfo.currentPart.id.includes('PROLOGUE');

    if (navInfo.isPartTransition) {
        this.currentTransposition = [0, 2, -2, 5, 7, -5][this.random.nextInt(6)];
    }

    if (epoch % 4 === 0) {
        const mutationRand = this.random.next();
        const mutationThreshold = this.config.isImprovising ? 0.9 : 0.65;
        if (mutationRand < mutationThreshold * 0.4) this.state.lastMutationType = 'inversion';
        else if (mutationRand < mutationThreshold * 0.7) this.state.lastMutationType = 'retrograde';
        else if (mutationRand < mutationThreshold) this.state.lastMutationType = 'jitter';
        else this.state.lastMutationType = 'none';
    }

    const isSoloistFree = epoch >= this.soloistBusyUntilBar;
    if (isSoloistFree && this.soloistRestingUntilBar <= epoch) {
        if (this.random.next() < 0.1 || tension < 0.15) this.soloistRestingUntilBar = epoch + 1; 
    }
    const isSoloistResting = epoch < this.soloistRestingUntilBar;

    let newBpm: number | undefined;
    if (isSoloistFree && !isSoloistResting && !isBridge) {
        newBpm = this.selectNextAxiom(navInfo, dna, epoch);
    }

    const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
    const resChord = { ...currentChord, rootNote: resRoot };
    const events: FractalEvent[] = [];

    if (hints.drums) events.push(...this.renderHybridDrums(epoch, tension, isSoloistResting));

    const usedTargetLayers = new Set<string>();
    const instrumentOverrides: Partial<InstrumentHints> = {};

    const ensembleTotalBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
    const ensembleAnchor = this.axiomStartEpoch || 0;
    const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, ensembleTotalBars);

    // ───── 1. CALCULATE ACCOMPANIMENT FIRST (FOR UNISON GRID) ─────
    let allAccompForUnison: FractalEvent[] = [];
    // #ЗАЧЕМ: ПЛАН №4205. Плотность установлена на 0.7.
    const shouldPlayAccomp = this.random.next() <= 0.7;

    if (shouldPlayAccomp) {
        this.currentAccompAxioms.forEach((ax) => {
            const role = ax.role.toLowerCase(); 
            let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : (role.includes('harmony') ? 'harmony' : null));
            if (target && (hints as any)[target] && !usedTargetLayers.has(target)) {
                const rendered = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, mosaicBar);
                if (rendered.length > 0) {
                    if (ax.preferredInstrument) instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'cyber_blues');
                    allAccompForUnison.push(...rendered);
                    usedTargetLayers.add(target);
                }
            }
        });

        if (hints.accompaniment && !usedTargetLayers.has('accompaniment')) {
            const powerChords = this.renderPowerChordAccompaniment(epoch, resChord, tension);
            allAccompForUnison.push(...powerChords);
            usedTargetLayers.add('accompaniment');
        }
    }
    events.push(...allAccompForUnison);

    // ───── 2. BASS UNISON (FOLLOW THE GRID) ─────
    if (hints.bass) {
        let b: FractalEvent[] = [];
        if (allAccompForUnison.length > 0) {
            // #ЗАЧЕМ: Если есть аккомпанемент - бас ОБЯЗАН играть в унисон по его времени.
            b = this.renderRigidUnisonBass(epoch, resChord, tension, mosaicBar, allAccompForUnison);
        } else {
            // Если аккомпанемента нет - играем аксиому или рифф
            b = this.currentBassAxiom.length > 0 ? this.renderHeritageBass(epoch, resChord, tension, mosaicBar) : this.renderHeavyRiffBass(resChord, epoch, tension);
        }
        events.push(...b);
        instrumentOverrides.bass = resolveSemanticTimbre('bass_rock_pick', tension, 'bass', 'cyber_blues');
    }

    if (hints.melody && !isSoloistResting) {
        let m: FractalEvent[] = [];
        if (this.currentAxiom.length > 0) {
            m = this.renderMelodicSegment(epoch, resChord, dna, 'melody', this.currentAxiom, this.currentAxiomMaxTick, 1, tension);
        }
        if (m.length === 0) m = this.renderGapFiller(epoch, resChord, tension);
        m.forEach(e => e.pan = -0.15);
        events.push(...m);
        instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument || 'guitar_muffLead', tension, 'melody', 'cyber_blues');
    }

    events.push(...this.renderAtmosphericEvents(epoch, tension));

    return {
        events, tension, trackName: this.currentTrackName, mutationType: this.state.lastMutationType, newBpm, instrumentOverrides,
        activeAxioms: { 
          melody: isSoloistResting ? 'Breath' : this.currentTrackName, 
          ensemble: allAccompForUnison.length > 0 ? 'Rigid Unison' : 'Dynamic Riff' 
        },
        narrative: `Cyber-Blues Drive: ${this.currentTrackName} [Unison: ${allAccompForUnison.length > 0 ? 'ACTIVE' : 'OFF'}]`
    };
  }

  /**
   * #ЗАЧЕМ: Реализация жесткого унисона. 
   * Бас играет в те же моменты времени, что и гитара.
   */
  private renderRigidUnisonBass(epoch: number, chord: GhostChord, tension: number, mosaicBar: number, accEvents: FractalEvent[]): FractalEvent[] {
      // Собираем уникальные временные метки из аккомпанемента
      const timeMap = new Map<number, number>();
      accEvents.forEach(e => {
          const roundedTime = Math.round(e.time * 100) / 100;
          if (!timeMap.has(roundedTime)) timeMap.set(roundedTime, e.duration);
      });

      const root = chord.rootNote - 12 + this.currentTransposition + this.microTransposition;
      
      // Если есть басовая аксиома - берем из нее ноты, но подставляем время гитары
      if (this.currentBassAxiom.length > 0) {
          const baseHeritage = this.renderHeritageBass(epoch, chord, tension, mosaicBar);
          return Array.from(timeMap.entries()).map(([time, dur], idx) => {
              const hNote = baseHeritage[idx % baseHeritage.length];
              return {
                  type: 'bass',
                  note: hNote ? hNote.note : this.constrainBassOctave(root),
                  time: time,
                  duration: dur * 0.9,
                  weight: 1.1,
                  technique: 'pulse' as Technique,
                  dynamics: 'f' as Dynamics,
                  phrasing: 'staccato' as Phrasing,
                  params: { drive: 0.8, isUnison: true }
              };
          });
      }

      // Если аксиомы нет - чистый генеративный унисон
      return Array.from(timeMap.entries()).map(([time, dur]) => ({
          type: 'bass',
          note: this.constrainBassOctave(root),
          time: time,
          duration: dur * 0.9,
          weight: 1.1,
          technique: 'pulse' as Technique,
          dynamics: 'f' as Dynamics,
          phrasing: 'staccato' as Phrasing,
          params: { drive: 0.85, isUnison: true }
      }));
  }

  private renderPowerChordAccompaniment(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
      const root = chord.rootNote + 12 + this.currentTransposition + this.microTransposition;
      const intervals = [0, 7, 12];
      const events: FractalEvent[] = [];
      [0, 3, 6, 9].forEach(t => {
          intervals.forEach(interval => {
              events.push({
                  type: 'accompaniment', note: this.constrainAccompanimentOctave(root + interval),
                  time: t * TICK_TO_BEAT, duration: 1.5 * TICK_TO_BEAT, weight: 0.75 + (tension * 0.1),
                  technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing, params: { drive: 0.8 }
              });
          });
      });
      return events;
  }

  private renderHybridDrums(epoch: number, tension: number, isSoloistResting: boolean): FractalEvent[] {
      const events: FractalEvent[] = [];
      events.push({ type: 'drum_kick_reso', note: 36, time: 0, duration: 0.1, weight: 1.05, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing });
      if (tension > 0.6 || this.random.next() < 0.4) events.push({ type: 'drum_kick_reso', note: 36, time: 6 * TICK_TO_BEAT, duration: 0.1, weight: 0.9, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing });
      [3, 9].forEach(t => events.push({ type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.95, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing }));
      [1, 2, 4, 5, 7, 8, 10, 11].forEach(t => { if (this.random.next() < (tension > 0.7 ? 0.65 : 0.45)) events.push({ type: 'drum_snare_ghost_note', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.1 + (this.random.next() * 0.2), technique: 'ghost' as Technique, dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing }); });
      [0, 3, 6, 9].forEach(t => events.push({ type: 'drum_25693__walter_odington__hackney-hat-1', note: 42, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.35, technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing }));
      if (epoch % 4 === 3 || isSoloistResting) {
          const tomSequence = ['drum_Sonor_Classix_High_Tom', 'drum_Sonor_Classix_Mid_Tom', 'drum_Sonor_Classix_Low_Tom'];
          [9, 10, 11].forEach((t, i) => events.push({ type: tomSequence[i] as any, note: 40, time: t * TICK_TO_BEAT, duration: 0.5, weight: (0.8 + i * 0.1), technique: 'hit' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing, pan: -0.8 + (i * 0.8) }));
      }
      return events;
  }

  private renderHeavyRiffBass(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
      const root = chord.rootNote - 12 + this.currentTransposition + this.microTransposition;
      const riff = [{ t: 0, n: root }, { t: 3, n: root }, { t: 6, n: root + 7 }, { t: 9, n: root + 3 }];
      return riff.map(p => ({
          type: 'bass', note: this.constrainBassOctave(p.n), time: p.t * TICK_TO_BEAT, duration: 2.0 * TICK_TO_BEAT,
          weight: 0.95, technique: 'pick' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing, params: { drive: 0.7 }
      }));
  }

  private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
      if (!this.currentBassAxiom || this.currentBassAxiom.length === 0) return [];
      const localBar = Math.abs(mosaicBar) % this.phraseBarCount(this.currentBassAxiom);
      const offset = localBar * TICKS_PER_BAR;
      return this.currentBassAxiom.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
          type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition + this.microTransposition),
          time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'pick' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing, params: { drive: 0.75 }
      }));
  }

  private renderMelodicSegment(epoch: number, chord: GhostChord, dna: SuiteDNA, type: string, phrase: any[], maxTick: number, timeScale: number, tension: number): FractalEvent[] {
      if (!phrase || phrase.length === 0) return [];
      const localBar = Math.abs(Math.floor(epoch - (this.axiomStartEpoch || 0))) % this.phraseBarCount(phrase);
      const offset = localBar * TICKS_PER_BAR;
      return phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
          type: type as any, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition + this.microTransposition),
          time: (n.t - offset) * TICK_TO_BEAT * timeScale, duration: n.d * TICK_TO_BEAT * timeScale * 1.5, weight: 0.9, 
          technique: 'bn' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing, params: { drive: 0.8 }
      }));
  }

  private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, mosaicBar: number): FractalEvent[] {
      if (!phrase || phrase.length === 0) return [];
      let mutated = this.applyMutationLogic(phrase, tension, this.seed + epoch + 1);
      const localBar = Math.abs(mosaicBar) % this.phraseBarCount(mutated);
      const offset = localBar * TICKS_PER_BAR;
      return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
          type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition + this.microTransposition),
          time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.7, technique: 'hit' as Technique, 
          dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing, params: { drive: 0.6 }
      }));
  }

  private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
      const root = chord.rootNote + 12 + this.currentTransposition + this.microTransposition;
      const scale = [0, 3, 5, 7, 10];
      return [0, 6].map(t => ({
          type: 'melody', note: this.wrapMelody(root + scale[calculateMusiNum(epoch + t, 11, this.seed, scale.length)]),
          time: t * TICK_TO_BEAT, duration: 3 * TICK_TO_BEAT, weight: 0.8, technique: 'bn' as Technique,
          dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing, params: { drive: 0.7 }
      }));
  }

  private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
      const events: FractalEvent[] = [];
      if (this.random.next() < 0.3) { 
          events.push({ 
            type: 'sparkles', note: 60, time: this.random.next() * 3.5, duration: 4.0, weight: 0.8, technique: 'hit' as Technique, 
            dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
            params: { category: 'all' } 
          });
      }
      if (this.random.next() < 0.15) { 
          events.push({ 
            type: 'sfx', note: 60, time: 0.5 + this.random.next() * 3.0, duration: 4.0, weight: 0.9, technique: 'hit' as Technique, 
            dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
            params: { mood: this.mood, genre: 'foundry', rules: { categories: [{ name: 'laser', weight: 0.5 }, { name: 'voice', weight: 0.5 }] } } 
          });
      }
      return events;
  }

  private phraseBarCount(phrase: any[]): number { 
      if (!phrase || phrase.length === 0) return 4;
      let maxT = 0;
      for (const n of phrase) if (n.t > maxT) maxT = n.t;
      return Math.max(1, Math.floor(maxT / TICKS_PER_BAR) + 1); 
  }
  private constrainBassOctave(n: number): number { 
      let v = n; 
      if (isNaN(v)) return 36;
      while (v > 47) v -= 12; 
      while (v < 31) v += 12; 
      return v; 
  }
  private constrainAccompanimentOctave(n: number): number { 
      let v = n; 
      if (isNaN(v)) return 48;
      while (v > 71) v -= 12; 
      while (v < 48) v += 12; 
      return v; 
  }
}
