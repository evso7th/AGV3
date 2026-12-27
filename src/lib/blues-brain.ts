/**
 * @fileOverview Blues Brain V89.6 — "Density Optimization".
 * #ЗАЧЕМ: ПЛАН №17.26. Повышение плотности аккомпанемента для мобильных до 65%.
 */

import {
  FractalEvent,
  GhostChord,
  InstrumentHints,
  Mood,
  SuiteDNA,
  NavigationInfo,
  BluesCognitiveState,
  InstrumentPart,
  Technique,
  Genre
} from '@/types/music';
import { CommonMood, Dynamics, Phrasing } from '@/types/fractal';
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
import {
  getClassicBluesProfile,
  selectClassicMutation,
  renderClassicShuffleDrums,
  renderClassicFallbackBass,
  articulateClassicHeritageBass,
  renderClassicMelodyFromAxiom,
  renderClassicGapFiller,
  renderClassicConversationalComp,
  renderClassicPianoAnswer,
  renderClassicHarmony,
  getBluesBarIn12,
  isClassicUnisonPeakBar,
  isClassicStopTimeBar,
  applyStopTimeGate,
  renderClassicUnisonLock,
  renderLPianistTurnaround,
} from './classic-blues-style';

const MOOD_TO_COMMON: Record<Mood, CommonMood> = {
  epic: 'light', joyful: 'light', enthusiastic: 'light',
  dreamy: 'neutral', contemplative: 'neutral', calm: 'neutral',
  melancholic: 'dark', dark: 'dark', anxious: 'dark', gloomy: 'dark'
};

const MIDI_NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export interface BluesBrainConfig {
  tempo: number;
  rootNote: number;
  emotion: {
    melancholy: number;
    darkness: number;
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

export const DEFAULT_CONFIG: BluesBrainConfig = {
  tempo: 72,
  rootNote: 55,
  genre: 'blues',
  useHeritage: true,
  isImprovising: false,
  emotion: { melancholy: 0.82, darkness: 0.25 }
};

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export class BluesBrain {
  private config: BluesBrainConfig;
  private seed: number;
  private mood: Mood;
  private random: any;

  private currentAxiom: any[] = [];
  private currentAxiomMaxTick: number = 0;
  private currentTimeScale: number = 1;
  private currentNativeRoot: number | null = null;
  private currentPreferredInstrument: string | null = null;

  private currentBassAxiom: any[] = [];
  private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];
  private currentDrumAxioms: { phrase: any[], role: string }[] = [];

  private currentLickId: string = '';
  private currentTrackName: string = 'Local';
  private sessionAnchorId: string | null = null; 
  private ensembleStatus: 'SIBLING' | 'ADAPTIVE' | 'LOCAL' = 'ADAPTIVE';

  private soloistBusyUntilBar: number = -1;
  private soloistRestingUntilBar: number = -1;

  private currentTransposition: number = 0;
  private microTransposition: number = 0;

  private activeHarmonyInstrument: 'violin' | 'guitarChords' = 'guitarChords';
  private lastHarmonyKey: string = '';
  private sessionAxiomHistory: string[] = [];

  private state: BluesCognitiveState & {
      lastMutationType: string,
      lastTension: number,
      recentLicks: string[],
      lastPlayedOffset: number
  };

  private readonly MELODY_CEILING = 71;

  constructor(
      seed: number,
      mood: Mood,
      genre: Genre = 'blues',
      useHeritage: boolean = true
  ) {
    this.seed = seed;
    this.mood = mood;
    this.random = this.createSeededRandom(seed);

    this.config = {
      ...DEFAULT_CONFIG,
      genre: genre,
      useHeritage: useHeritage,
      isImprovising: true,
      emotion: {
        melancholy: ['melancholic', 'dark', 'anxious'].includes(mood) ? 0.85 : 0.4,
        darkness: ['dark', 'gloomy'].includes(mood) ? 0.35 : 0.2
      }
    };

    // Принудительная инициализация для защиты от TypeError
    this.currentAxiom = [];
    this.currentBassAxiom = [];
    this.currentAccompAxioms = [];

    this.state = {
      phraseState: 'call',
      tensionLevel: 0.3,
      phraseHistory: [],
      pianoHistory: [],
      accompHistory: [],
      mesoHistory: [],
      macroHistory: [],
      lastPhraseHash: '',
      lastLickId: '',
      blueNotePending: false,
      emotion: { ...this.config.emotion },
      stagnationStrikes: { micro: 0, meso: 0, macro: 0 },
      lastMutationType: 'none',
      lastTension: 0.5,
      recentLicks: [],
      lastPlayedOffset: -1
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
    if (!isFinite(v)) return 60;
    while (v > this.MELODY_CEILING) v -= 12;
    return v;
  }

  public updateCloudAxioms(
      axioms: any[], 
      activeAnchorId: string | null, 
      useHeritage: boolean, 
      axiomHistory: string[], 
      selectedCompositionIds?: string[]
  ) {
      const wasEmpty = !this.config.cloudAxioms || this.config.cloudAxioms.length === 0;
      this.config.cloudAxioms = axioms || [];
      this.config.activeAnchorId = activeAnchorId ?? null;
      this.config.useHeritage = useHeritage ?? true;
      this.sessionAxiomHistory = axiomHistory || [];
      this.config.selectedCompositionIds = selectedCompositionIds || [];
      this.config.isImprovising = this.config.selectedCompositionIds.length === 0;

      if (this.config.activeAnchorId === null) this.sessionAnchorId = null;

      if (wasEmpty && this.config.cloudAxioms.length > 0 && this.config.useHeritage) {
          this.soloistBusyUntilBar = -1;
      }
  }

  private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number): number {
      if (totalBars <= 0) return 0;
      const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
      if (this.config.isImprovising) {
          return calculateMusiNum(epoch + startOffset, 11, this.seed, totalBars);
      }
      const barsElapsed = epoch - startEpoch;
      return (barsElapsed + startOffset) % totalBars;
  }

  private selectHarmonyInstrument(epoch: number, tension: number, hasHeritageStrings: boolean) {
      this.activeHarmonyInstrument = 'guitarChords';
  }

  private rippleLongNote(e: FractalEvent, chord: GhostChord): FractalEvent[] {
    if (e.duration < 4.0 || e.type === 'bass') return [e]; 
    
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
        const rawType = Array.isArray(e.type) ? e.type[0] : e.type;
        let finalNote = note;
        if (rawType === 'melody' || rawType === 'pianoAccompaniment') finalNote = this.wrapMelody(note);
        else finalNote = this.constrainAccompanimentOctave(note);

        rippled.push({
            ...e, note: finalNote, time: e.time + (i * chunkDur), duration: chunkDur * 1.15,
            params: { ...e.params, attack: i === 0 ? (e.params?.attack || 0.5) : 0.8, release: 2.5 }
        });
    }
    return rippled;
  }

  private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): number | undefined {
      this.currentAxiom = []; this.currentBassAxiom = []; this.currentAccompAxioms = []; this.currentDrumAxioms = [];
      this.currentNativeRoot = null; this.currentPreferredInstrument = null; this.ensembleStatus = 'ADAPTIVE';

      if (!this.config.useHeritage || !this.config.cloudAxioms || this.config.cloudAxioms.length === 0) return undefined;

      const poolToUse = this.config.cloudAxioms.filter(ax => ax.ignored !== true);
      let effectiveAnchor = this.config.activeAnchorId ? normalizeStr(this.config.activeAnchorId) : this.sessionAnchorId;
      
      let filteredPool: any[] = [];
      if (effectiveAnchor) {
          filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
      } else {
          filteredPool = poolToUse.filter(ax => {
              const axGenres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map(g => String(g).toLowerCase());
              const genreMatch = axGenres.some(g => String(g).toLowerCase().includes('blues'));
              return genreMatch && (ax.mood?.length === 0 || ax.mood?.includes(this.mood));
          });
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
                  const maxDonorBars = Math.max(4, ...basePool.map(ax => (ax.barOffset || 0) + (ax.bars || 4)));
                  const tension = dna.tensionMap?.[epoch] ?? 0.5;
                  const targetOffset = this.getMosaicIndex(epoch, 0, maxDonorBars, tension);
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
                      this.currentTrackName = selected.compositionId;
                      this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                      this.currentPreferredInstrument = selected.preferredInstrument || null;
                      let rawPhrase = decompressCompactPhrase(selected.phrase);
                      if (selected.role === 'melody') rawPhrase = mergeIdenticalNotes(rawPhrase);

                      const cid = normalizeStr(selected.compositionId);
                      const bassSibling = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                      if (bassSibling) this.currentBassAxiom = decompressCompactPhrase(bassSibling.phrase);

                      const accompSiblings = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => ({
                          phrase: decompressCompactPhrase(ax.phrase),
                          role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument
                      }));

                      this.currentAccompAxioms = accompSiblings;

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
      this.currentTrackName = 'Generative';
      this.soloistBusyUntilBar = epoch + 4;
      return undefined;
  }

  private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
      let notes = [...phrase];
      if (this.state.lastMutationType === 'inversion') notes = invertPhrase(notes);
      else if (this.state.lastMutationType === 'retrograde') notes = retrogradePhrase(notes);
      else if (this.state.lastMutationType === 'jitter') notes = applyRhythmicJitter(notes, seed);
      if (this.state.lastMutationType === 'density_guard' && tension < 0.4) notes = notes.filter((_, i) => i % 2 === 0);
      return notes;
  }

  public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
    const tension = dna.tensionMap?.[epoch] ?? 0.5;
    this.state.lastTension = tension;
    const isBridge = navInfo.currentPart.id.includes('BRIDGE') || navInfo.currentPart.id.includes('TRANSITION') || navInfo.currentPart.id.includes('PROLOGUE');

    if (navInfo.isPartTransition) {
        this.soloistBusyUntilBar = epoch;
        this.currentTransposition = [0, 2, -2, 5, 7, -5][this.random.nextInt(6)];
    }

    const classicProfile = getClassicBluesProfile(this.mood);

    if (epoch % 4 === 0) {
        const mutationRand = this.random.next();
        if (classicProfile) {
            this.state.lastMutationType = selectClassicMutation(mutationRand, this.config.isImprovising);
        } else {
            const mutationThreshold = this.config.isImprovising ? 0.9 : 0.65;
            if (mutationRand < mutationThreshold * 0.4) this.state.lastMutationType = 'inversion';
            else if (mutationRand < mutationThreshold * 0.7) this.state.lastMutationType = 'retrograde';
            else if (mutationRand < mutationThreshold) this.state.lastMutationType = 'jitter';
            else this.state.lastMutationType = 'none';
        }
    }

    const isSoloistFree = epoch >= this.soloistBusyUntilBar;
    if (isSoloistFree && this.soloistRestingUntilBar <= epoch) {
        if (this.random.next() < 0.08 || tension < 0.1) this.soloistRestingUntilBar = epoch + 1; 
    }
    const isSoloistResting = epoch < this.soloistRestingUntilBar;

    let newBpm: number | undefined;
    if (isSoloistFree && !isSoloistResting && !isBridge) {
        newBpm = this.selectNextAxiom(navInfo, dna, epoch);
    }

    const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
    const resChord = { ...currentChord, rootNote: resRoot };
    const events: FractalEvent[] = [];

    if (isBridge) {
        const bridgeEvents = this.renderLiquidBridge(epoch, resChord, tension, hints);
        bridgeEvents.forEach(e => { if (!e.params) e.params = {}; e.params.tension = tension; });
        return { events: bridgeEvents, lickId: 'Liquid Bridge', trackName: this.currentTrackName, activeAxioms: { melody: 'Bridge Flow' } };
    }

    if (hints.drums) {
        events.push(
            ...(classicProfile
                ? renderClassicShuffleDrums(epoch, tension, isSoloistResting, classicProfile, () => this.random.next())
                : this.renderHybridDrums(epoch, tension, isSoloistResting))
        );
    }

    const usedTargetLayers = new Set<string>();
    const instrumentOverrides: Partial<InstrumentHints> = {};

    // Мелодию вычисляем раньше в классическом режиме, чтобы аккомпанемент и пиано слышали солиста.
    let classicMelodyEvents: FractalEvent[] = [];
    if (classicProfile && hints.melody && !isSoloistResting) {
        if (this.currentPreferredInstrument) {
            instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'blues');
        } else {
            instrumentOverrides.melody = classicProfile.preferredLead;
        }
        if (this.currentAxiom.length > 0 && epoch < this.soloistBusyUntilBar) {
            const activeAxiom = this.applyMutationLogic(this.currentAxiom, tension, this.seed + epoch);
            classicMelodyEvents = renderClassicMelodyFromAxiom(
                epoch, resChord, activeAxiom, this.currentAxiomMaxTick, this.currentTimeScale, tension,
                this.soloistBusyUntilBar, this.currentTransposition,
                (e, s, t, tn) => this.getMosaicIndex(e, s, t, tn),
                (n) => this.wrapMelody(n),
                classicProfile, this.seed
            );
        }
        if (classicMelodyEvents.length === 0) {
            classicMelodyEvents = renderClassicGapFiller(
                epoch, resChord, tension, this.currentTransposition,
                (n) => this.wrapMelody(n), classicProfile, this.seed
            );
        }
        classicMelodyEvents.forEach(e => e.pan = -0.15);
    }

    let accompEvents: FractalEvent[] = [];
    if (!isSoloistResting) {
        const playChance = classicProfile ? classicProfile.accompPlayChance : 0.65;
        const sieveDrop = classicProfile ? classicProfile.sieveDropChance : 0.80;
        const shouldPlayAccomp = this.random.next() <= playChance;
        if (shouldPlayAccomp) {
            const useMono = classicProfile ? (this.random.next() < 0.35) : (this.random.next() < 0.8); 

            this.currentAccompAxioms.forEach((ax, axiomIdx) => {
                const role = String(ax.role || '').toLowerCase(); 
                const isPiano = role.includes('piano');
                if (isPiano && !classicProfile && this.random.next() > 0.4) return;

                let target: InstrumentPart | null = isPiano ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : null);
                if (target && hints[target] && !usedTargetLayers.has(target)) {
                    let p = this.applyMutationLogic(ax.phrase, tension, this.seed + epoch + 1);
                    
                    const rendered = p.filter(n => {
                        if (useMono && axiomIdx > 0) return false;
                        const tInBar = n.t % TICKS_PER_BAR;
                        const isGolden = classicProfile
                            ? [0, 2, 3, 5, 6, 8, 9, 11].includes(Math.round(tInBar))
                            : [0, 3, 6, 9].includes(tInBar);
                        if (!isGolden && this.random.next() < sieveDrop) return false;
                        return true;
                    }).map(n => {
                        const rawNote = resChord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition;
                        const finalNote = target === 'pianoAccompaniment' ? this.wrapMelody(rawNote) : this.constrainAccompanimentOctave(rawNote);
                        return {
                            type: target!, note: finalNote, time: (n.t % TICKS_PER_BAR) * TICK_TO_BEAT, duration: Math.min(n.d, classicProfile ? 4 : 6) * TICK_TO_BEAT,
                            weight: classicProfile ? 0.68 : 0.6, technique: 'hit' as Technique, 
                            params: classicProfile
                                ? { attack: n.params?.attack ?? 0.012, release: 0.65, drive: clamp(classicProfile.leadDrive * 0.55, 0.12, 0.36) }
                                : { attack: n.params?.attack, release: 1.5 }
                        };
                    });

                    if (rendered.length > 0) {
                        if (ax.preferredInstrument) instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'blues');
                        accompEvents.push(...rendered);
                        usedTargetLayers.add(target);
                    }
                }
            });
            if (hints.accompaniment && !usedTargetLayers.has('accompaniment')) {
                const adaptiveAcc = classicProfile
                    ? renderClassicConversationalComp(
                        epoch, resChord, tension, classicMelodyEvents, this.currentTransposition,
                        (n) => this.constrainAccompanimentOctave(n), classicProfile, this.seed
                      )
                    : this.renderConversationalAccompaniment(epoch, resChord, tension, []);
                accompEvents.push(...adaptiveAcc);
                usedTargetLayers.add('accompaniment');
            }
        }
    }
    events.push(...accompEvents);

    if (hints.bass) {
        const rawHeritageBass = (this.currentBassAxiom?.length > 0) ? this.renderHeritageBass(epoch, resChord, tension) : [];
        if (classicProfile) {
            const hBass = rawHeritageBass.length > 0 ? articulateClassicHeritageBass(rawHeritageBass, classicProfile) : [];
            const gBass = renderClassicFallbackBass(resChord, epoch, this.currentTransposition, classicProfile, (n) => this.constrainBassOctave(n));
            const finalBass = ShadowBassist.render(accompEvents, hBass, gBass, (n) => this.constrainBassOctave(n), navInfo, resChord.rootNote, 'blues', epoch, tension);
            events.push(...finalBass);
        } else {
            const gBass = tension > 0.7 ? this.renderWalkingBass(resChord, epoch) : this.renderRiffBass(resChord, epoch);
            const finalBass = ShadowBassist.render(accompEvents, rawHeritageBass, gBass, (n) => this.constrainBassOctave(n), navInfo, resChord.rootNote, 'blues');
            events.push(...finalBass);
        }
    }

    if (classicProfile) {
        if (classicMelodyEvents.length > 0) {
            events.push(...classicMelodyEvents);
        }
    } else if (hints.melody && !isSoloistResting) {
        let melodyEvents: FractalEvent[] = [];
        if (this.currentAxiom.length > 0 && epoch < this.soloistBusyUntilBar) {
            let activeAxiom = this.applyMutationLogic(this.currentAxiom, tension, this.seed + epoch);
            melodyEvents = this.renderMelodicSegment(epoch, resChord, dna, 'melody', activeAxiom, this.currentAxiomMaxTick, this.currentTimeScale, tension);
        }
        if (melodyEvents.length === 0) melodyEvents = this.renderGapFiller(epoch, resChord, tension);
        melodyEvents.forEach(e => e.pan = -0.15);
        events.push(...melodyEvents.flatMap(e => this.rippleLongNote(e, resChord)));
    }

    const barIn12 = classicProfile ? getBluesBarIn12(epoch) : -1;
    const isUnisonPeak = classicProfile ? isClassicUnisonPeakBar(barIn12, tension, this.mood) : false;
    const isStopTime = classicProfile ? isClassicStopTimeBar(barIn12, tension, this.mood) : false;
    const isTurnaroundBar = classicProfile ? (barIn12 === 10 || barIn12 === 11) : false;

    if (classicProfile && isUnisonPeak && hints.bass) {
        const lock = renderClassicUnisonLock(
            resChord, barIn12, tension, this.currentTransposition, this.mood,
            (n) => this.constrainBassOctave(n), (n) => this.constrainAccompanimentOctave(n), classicProfile
        );
        // Заменяем бас и аккомпанемент плотным синхронным унисоном (аксиома солиста сохраняется!).
        for (let i = events.length - 1; i >= 0; i--) {
            if (events[i].type === 'bass' || events[i].type === 'accompaniment') events.splice(i, 1);
        }
        events.push(...lock.bass, ...lock.accomp);
        if (classicMelodyEvents.length === 0 && hints.melody && !isSoloistResting) {
            events.push(...lock.accomp.filter((_, idx) => idx % 3 === 0).map(e => ({ ...e, type: 'melody' as any, note: this.wrapMelody(e.note + 12) })));
        }
    }

    if (hints.pianoAccompaniment && !usedTargetLayers.has('pianoAccompaniment')) {
        if (classicProfile) {
            if (isTurnaroundBar) {
                const lEvents = renderLPianistTurnaround(
                    epoch, resChord, tension, this.currentTransposition, classicMelodyEvents,
                    (n) => this.wrapMelody(n), classicProfile, this.seed
                );
                if (lEvents.length > 0) {
                    events.push(...lEvents);
                    usedTargetLayers.add('pianoAccompaniment');
                }
            } else if (this.random.next() <= 0.90) {
                const pEvents = renderClassicPianoAnswer(epoch, resChord, tension, classicMelodyEvents, (n) => this.wrapMelody(n), classicProfile);
                if (pEvents.length > 0) {
                    events.push(...pEvents);
                    usedTargetLayers.add('pianoAccompaniment');
                }
            }
        } else if (this.random.next() <= 0.4) {
            const pResult = this.renderVirtuosoPiano(epoch, resChord, tension, []);
            if (pResult.events.length > 0) {
                pResult.events.forEach(e => e.pan = 0.2);
                events.push(...pResult.events);
                usedTargetLayers.add('pianoAccompaniment');
            }
        }
    }

    if (hints.harmony && !usedTargetLayers.has('harmony')) {
        if (classicProfile) {
            const rootPc = (((resChord.rootNote + this.currentTransposition) % 12) + 12) % 12;
            const harmonyKey = `${rootPc}:${resChord.chordType}`;
            const isChordChange = harmonyKey !== this.lastHarmonyKey;
            const isPhraseStart = epoch % 4 === 0;
            const shouldPlay = isChordChange || isPhraseStart || ((isSoloistResting || classicMelodyEvents.length <= 2) && calculateMusiNum(epoch, 13, this.seed, 10) < 7);
            if (shouldPlay) {
                instrumentOverrides.harmony = 'telecasterChords';
                const harmonyEvents = renderClassicHarmony(
                    resChord, epoch, tension, this.currentTransposition,
                    (n) => this.constrainAccompanimentOctave(n), classicProfile,
                    isChordChange, isPhraseStart, isSoloistResting
                );
                events.push(...harmonyEvents);
                this.lastHarmonyKey = harmonyKey;
                usedTargetLayers.add('harmony');
            }
        } else {
            instrumentOverrides.harmony = 'guitarChords';
            if (calculateMusiNum(epoch, 13, this.seed, 10) < 3) {
                this.selectHarmonyInstrument(epoch, tension, false);
                const harmonyEvents = this.renderDerivativeHarmony(resChord, epoch, this.activeHarmonyInstrument);
                harmonyEvents.forEach(e => e.pan = 0.35);
                events.push(...harmonyEvents);
                usedTargetLayers.add('harmony');
            }
        }
    }

    const finalEvents = (classicProfile && isStopTime) ? applyStopTimeGate(events, 2.85) : events;
    finalEvents.forEach(e => { if (!e.params) e.params = {}; e.params.tension = tension; });
    return {
        events: finalEvents, tension, beautyScore: 0.5, trackName: this.currentTrackName, mutationType: this.state.lastMutationType, newBpm, instrumentOverrides,
        activeAxioms: { melody: isSoloistResting ? 'Breath' : (this.currentAxiom.length > 0 ? this.currentTrackName : 'Algo'), ensemble: classicProfile ? (isUnisonPeak ? `${classicProfile.label} [Unison]` : (isTurnaroundBar ? `${classicProfile.label} [Turn]` : classicProfile.label)) : 'Shadow Link' },
        narrative: classicProfile ? `Classic Blues (${classicProfile.label}): ${this.currentTrackName}` : `Blues Evolution: ${this.currentTrackName}`
    };
  }

  private renderConversationalAccompaniment(epoch: number, chord: GhostChord, tension: number, melodyEvents: FractalEvent[]): FractalEvent[] {
      const isSoloistBusy = melodyEvents.length > 3;
      const root = chord.rootNote + 12 + this.currentTransposition + this.microTransposition;
      const isMinor = chord.chordType === 'minor';
      const intervals = isMinor ? [0, 3, 7, 10] : [0, 4, 7, 10]; 
      const events: FractalEvent[] = [];

      const useMono = this.random.next() < 0.7;

      if (isSoloistBusy) {
          [1.5, 4.5, 7.5, 10.5].forEach(t => {
              if (this.random.next() < 0.4) return;

              if (calculateMusiNum(epoch + t, 11, this.seed, 10) < (4 + tension * 4)) {
                  intervals.forEach((interval, i) => {
                      if (useMono && i > 0) return; 
                      events.push({
                          type: 'accompaniment', note: this.constrainAccompanimentOctave(root + interval),
                          time: t * TICK_TO_BEAT, duration: 0.3 * TICK_TO_BEAT, weight: 0.45 + (tension * 0.15),
                          technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing, params: { attack: 0.01, release: 0.6 }
                      });
                  });
              }
          });
      } else {
          [0, 6].forEach((t) => { 
              intervals.forEach((interval, i) => {
                  if (useMono && i > 0) return;
                  events.push({
                      type: 'accompaniment', note: this.constrainAccompanimentOctave(root + interval),
                      time: t * TICK_TO_BEAT, duration: 3.0, weight: 0.5 + (tension * 0.2),
                      technique: 'swell' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing, params: { attack: 1.0, release: 2.5 }
                  });
              });
          });
      }
      return events;
  }

  private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
      const events: FractalEvent[] = [];
      const root = chord.rootNote + 12;
      const scale = [0, 3, 5, 6, 7, 10]; 
      const noteCount = calculateMusiNum(epoch, 3, this.seed, 3) + 1;
      const ticks = [0, 3, 6, 9].sort(() => this.random.next() - 0.5).slice(0, noteCount);
      ticks.forEach(t => {
          const degIdx = calculateMusiNum(epoch + t, 11, this.seed, scale.length);
          const rawNote = root + scale[degIdx] + this.currentTransposition + this.microTransposition;
          events.push({
              type: 'melody', note: this.wrapMelody(rawNote), time: t * TICK_TO_BEAT, duration: 1.8 * TICK_TO_BEAT,
              weight: 0.65 + (tension * 0.15), technique: tension > 0.4 ? 'vb' : 'pick' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing
          });
      });
      return events;
  }

  private renderHybridDrums(epoch: number, tension: number, isSoloistResting: boolean): FractalEvent[] {
      const events: FractalEvent[] = [];
      events.push({ type: 'drum_kick_reso', note: 36, time: 0, duration: 0.1, weight: 1.05, technique: 'hit', dynamics: 'f', phrasing: 'staccato' });
      if (tension > 0.6 || this.random.next() < 0.4) events.push({ type: 'drum_kick_reso', note: 36, time: 6 * TICK_TO_BEAT, duration: 0.1, weight: 0.9, technique: 'hit', dynamics: 'mf', phrasing: 'staccato' });
      [3, 9].forEach(t => events.push({ type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.95, technique: 'hit', dynamics: 'mf', phrasing: 'staccato' }));
      [1, 2, 4, 5, 7, 8, 10, 11].forEach(t => { if (this.random.next() < (tension > 0.7 ? 0.65 : 0.45)) events.push({ type: 'drum_snare_ghost_note', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.1 + (this.random.next() * 0.2), technique: 'ghost' }); });
      [0, 3, 6, 9].forEach(t => events.push({ type: 'drum_25693__walter_odington__hackney-hat-1', note: 42, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.35, technique: 'hit' }));
      const isFourthBar = epoch % 4 === 3;
      if (isFourthBar || isSoloistResting) {
          const tomSequence = ['drum_Sonor_Classix_High_Tom', 'drum_Sonor_Classix_Mid_Tom', 'drum_Sonor_Classix_Low_Tom'];
          [9, 10, 11].forEach((t, i) => events.push({ type: tomSequence[i] as any, note: 40, time: t * TICK_TO_BEAT, duration: 0.5, weight: (0.8 + i * 0.1), technique: 'hit', pan: -0.8 + (i * 0.8) }));
      }
      return events;
  }

  private renderMelodicSegment(epoch: number, chord: GhostChord, dna: SuiteDNA, type: string, phrase: any[], maxTick: number, timeScale: number, tension: number): FractalEvent[] {
    const totalBarsInPhrase = Math.ceil((maxTick * timeScale) / TICKS_PER_BAR);
    const startEpoch = this.soloistBusyUntilBar - totalBarsInPhrase;
    const mosaicBar = this.getMosaicIndex(epoch, startEpoch, totalBarsInPhrase, tension);
    const barOffset = mosaicBar * (TICKS_PER_BAR / timeScale);
    const barNotes = phrase.filter(n => n.t >= barOffset && n.t < barOffset + (TICKS_PER_BAR / timeScale));
    const goldenTicks = [0, 3, 6, 9]; 

    return barNotes.map((n) => {
        const relativeTick = n.t - barOffset;
        const isGolden = goldenTicks.some(gt => Math.abs(relativeTick - gt) < 0.1);
        
        let weight = isGolden ? 0.95 : 0.75;
        let durationScale = isGolden ? 1.5 : 1.0;

        return {
            type: type as any, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
            time: relativeTick * TICK_TO_BEAT * timeScale, duration: (n.d * TICK_TO_BEAT * timeScale) * durationScale,
            weight, technique: (n.tech === 'vb' || isGolden ? 'vb' : 'pick') as Technique, 
            phrasing: n.phrasing || 'legato' as Phrasing,
            params: { attack: (isGolden ? 0.005 : 0.02), release: 3.5 }
        };
    });
  }

  private renderHeritageBass(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
      if (!this.currentBassAxiom || this.currentBassAxiom.length === 0) return [];
      const totalBars = Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR);
      const startEpoch = this.soloistBusyUntilBar - totalBars;
      const mosaicBar = this.getMosaicIndex(epoch, startEpoch, totalBars, tension);
      const barOffset = mosaicBar * TICKS_PER_BAR;
      let notes = this.currentBassAxiom.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR);
      notes = this.applyMutationLogic(notes, tension, this.seed + epoch);
      return notes.map(n => ({ type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition), time: (n.t - barOffset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85, technique: 'pick' as Technique }));
  }

  private renderRiffBass(chord: GhostChord, epoch: number): FractalEvent[] {
    const root = chord.rootNote - 12 + this.currentTransposition;
    const barInRiff = epoch % 4;
    const riff = [ [{ t: 0, n: root }, { t: 4, n: root }, { t: 8, n: root + 7 }], [{ t: 0, n: root }, { t: 6, n: root + 7 }, { t: 9, n: root + 10 }], [{ t: 0, n: root + 7 }, { t: 4, n: root + 5 }, { t: 8, n: root }], [{ t: 0, n: root }, { t: 4, n: root + 3 }, { t: 8, n: root + 4 }] ];
    return riff[barInRiff].map(p => ({ type: 'bass', note: this.constrainBassOctave(p.n), time: p.t * TICK_TO_BEAT, duration: 4 * TICK_TO_BEAT, weight: 0.8, technique: 'pick' as Technique }));
  }

  private renderWalkingBass(chord: GhostChord, epoch: number): FractalEvent[] {
    const root = chord.rootNote - 12 + this.currentTransposition;
    return [root, root + 4, root + 7, root + 11].map((p, i) => ({ type: 'bass', note: this.constrainBassOctave(p), time: (i * 3) * TICK_TO_BEAT, duration: 3 * TICK_TO_BEAT, weight: 0.75, technique: 'pick' as Technique }));
  }

  private renderVirtuosoPiano(epoch: number, chord: GhostChord, tension: number, melodyEvents: FractalEvent[]): { events: FractalEvent[], style: string } {
      const events: FractalEvent[] = [];
      const root = chord.rootNote + 12 + this.currentTransposition;
      if (melodyEvents.length > 0) {
          melodyEvents.forEach((m, i) => { 
              if (i % 2 !== 0) return;
              
              const tickInBar = Math.round(m.time / TICK_TO_BEAT);
              const isGolden = [0, 3, 6, 9].includes(tickInBar);
              // #ЗАЧЕМ: Ultra-Sieve (0.80).
              if (!isGolden && this.random.next() < 0.80) return;

              events.push({ 
                  ...m, 
                  type: 'pianoAccompaniment', 
                  note: this.wrapMelody(m.note + (chord.chordType === 'minor' ? 3 : 4)), 
                  weight: 0.65, 
                  technique: 'hit' as Technique 
              }); 
          });
          return { events, style: "Shadow Support" };
      }
      return { events: [], style: "none" };
  }

  private renderLiquidBridge(epoch: number, chord: GhostChord, tension: number, hints: InstrumentHints): FractalEvent[] {
      const events: FractalEvent[] = []; const root = chord.rootNote + this.currentTransposition; const scale = [0, 2, 4, 5, 7, 9, 11];
      [0, 3, 6, 9].forEach((t, i) => events.push({ type: 'bass', note: this.constrainBassOctave(root - 12 + scale[i % scale.length]), time: t * TICK_TO_BEAT, duration: 3.0 * TICK_TO_BEAT, weight: 0.7, technique: 'pick' as Technique }));
      events.push({ type: 'accompaniment', note: this.constrainAccompanimentOctave(root + 12), time: 0, duration: 4.0, weight: 0.4, technique: 'hit' as Technique });
      return events;
  }

  private renderDerivativeHarmony(currentChord: GhostChord, epoch: number, timbre: 'violin' | 'guitarChords'): FractalEvent[] {
      const rootMidi = currentChord.rootNote + this.currentTransposition;
      const note = this.constrainAccompanimentOctave(rootMidi + 12);
      return [{ type: 'harmony', note: note, time: 0, duration: 4.0, weight: 0.35, technique: 'hit' as Technique, chordName: MIDI_NOTE_NAMES[rootMidi % 12] + (currentChord.chordType === 'minor' ? 'm' : '') }];
  }

  private constrainBassOctave(note: number): number { 
      let n = note; 
      if (!isFinite(n)) return 36;
      while (n > 47) n -= 12; while (n < 31) n += 12; return n; 
  }
  private constrainAccompanimentOctave(note: number): number { 
      let n = note; 
      if (!isFinite(n)) return 60;
      while (n > 71) n -= 12; while (n < 48) n += 12; return n; 
  }
}
