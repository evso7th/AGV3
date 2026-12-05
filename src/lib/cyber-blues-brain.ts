/**
 * @fileOverview Cyber Blues Brain V36.2 — "Sabbath Atmosphere".
 * #ЗАЧЕМ: Активация SFX и Sparkles (0.1 / 0.2) для создания индустриальной атмосферы.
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
  mergeIdenticalNotes,
  keyToMidiRoot,
  resolveSemanticTimbre,
  TICKS_PER_BAR,
  TICK_TO_BEAT,
  invertPhrase,
  retrogradePhrase,
  applyRhythmicJitter
} from './music-theory';

const HEAVY_BLUES_GENRES = ['blues', 'heavy_blues_rock', 'garage_blues', 'stoner_rock', 'blues_rock', 'cyber_blues', 'reggae'];
const MIDI_NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export interface CyberBluesBrainConfig {
    seed?: number;
    mood?: Mood;
    genre?: Genre;
    useHeritage?: boolean;
    isImprovising?: boolean;
    cloudAxioms?: any[];
    activeAnchorId?: string | null;
    enableSfx?: boolean;
    enableSparkles?: boolean;
    selectedCompositionIds?: string[];
}

export class CyberBluesBrain {
  private seed: number;
  private mood: Mood;
  private genre: Genre;
  private random: { next: () => number; nextInt: (max: number) => number };
  private useHeritage: boolean;
  private isImprovising: boolean = false;

  public enableSfx: boolean = true;
  public enableSparkles: boolean = true;

  private cloudAxioms: any[] = [];
  private activeAnchorId: string | null = null;
  private sessionAnchorId: string | null = null;

  private currentAxiom: any[] = [];
  private currentAxiomId: string | null = null;
  private currentAxiomMaxTick: number = 48;
  private currentNativeRoot: number | null = null;
  private currentPreferredInstrument: string | null = null;

  private currentBassAxiom: any[] = [];
  private currentAccompAxioms: { phrase: any[]; role: string; id: string; preferredInstrument?: string }[] = [];

  private currentTrackName: string = 'Cyber-Blues';
  private soloistBusyUntilBar: number = -1;
  private soloistRestingUntilBar: number = -1;
  private axiomStartEpoch: number = 0;

  private currentTransposition: number = 0;
  private microTransposition: number = 0;
  private sessionAxiomHistory: string[] = [];
  private selectedCompositionIds: string[] = [];
  private consecutiveEmptyMelodyBars: number = 0;

  private readonly MELODY_CEILING = 71;
  private state: { lastMutationType: string; lastTension: number };

  constructor(
    seed: number = 1337,
    arg2?: any,
    arg3?: any,
    arg4?: any,
    arg5?: any,
    arg6?: any,
    arg7?: any,
    arg8?: any
  ) {
    this.seed = seed;
    if (typeof arg2 === 'object' && arg2 !== null) {
      this.mood = arg3 || arg2.mood || 'dark';
      this.genre = arg2.genre || 'cyber_blues';
      this.useHeritage = arg2.useHeritage !== undefined ? arg2.useHeritage : true;
      this.enableSfx = arg2.enableSfx !== undefined ? arg2.enableSfx : true;
      this.enableSparkles = arg2.enableSparkles !== undefined ? arg2.enableSparkles : true;
      if (arg2.cloudAxioms) this.cloudAxioms = arg2.cloudAxioms;
    } else {
      this.mood = (typeof arg2 === 'string') ? (arg2 as Mood) : 'dark';
      this.genre = (typeof arg3 === 'string') ? (arg3 as Genre) : 'cyber_blues';
      this.useHeritage = typeof arg4 === 'boolean' ? arg4 : (typeof arg8 === 'boolean' ? arg8 : true);
      if (Array.isArray(arg4)) this.cloudAxioms = arg4;
    }
    this.random = this.createSeededRandom(seed);
    this.state = { lastMutationType: 'none', lastTension: 0.5 };
  }

  private createSeededRandom(seed: number) {
    let s = seed;
    const next = () => {
      s = (s * 1664525 + 1013904223) % (2 ** 32);
      return s / (2 ** 32);
    };
    return {
      next,
      nextInt: (max: number) => Math.floor(next() * max)
    };
  }

  private wrapMelody(midi: number): number {
    let v = midi;
    while (v > this.MELODY_CEILING) v -= 12;
    return v;
  }

  public updateCloudAxioms(
    axioms: any[],
    activeAnchorId?: string | null,
    useHeritage?: boolean,
    isImprovising?: boolean,
    axiomHistory?: string[],
    selectedCompositionIds?: string[]
  ) {
    this.cloudAxioms = axioms || [];
    if (activeAnchorId !== undefined) this.activeAnchorId = activeAnchorId;
    if (this.activeAnchorId === null) this.sessionAnchorId = null;
    if (useHeritage !== undefined) this.useHeritage = useHeritage;
    if (isImprovising !== undefined) this.isImprovising = isImprovising;
    if (axiomHistory !== undefined) this.sessionAxiomHistory = axiomHistory || [];
    if (selectedCompositionIds !== undefined) this.selectedCompositionIds = selectedCompositionIds || [];

    if (this.cloudAxioms.length > 0 && this.useHeritage) {
      this.soloistBusyUntilBar = -1;
      this.consecutiveEmptyMelodyBars = 0;
    }
  }

  private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number): number {
    if (totalBars <= 0) return 0;
    const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
    const barsElapsed = epoch - startEpoch;
    return (barsElapsed + startOffset) % totalBars;
  }

  private phraseBarCount(phrase: any[]): number {
    if (!phrase || phrase.length === 0) return 1;
    let maxT = 0;
    for (const n of phrase) if (n.t > maxT) maxT = n.t;
    return Math.max(1, Math.floor(maxT / TICKS_PER_BAR) + 1);
  }

  private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
    this.currentAxiom = [];
    this.currentBassAxiom = [];
    this.currentAccompAxioms = [];

    const poolToUse = (this.cloudAxioms.length > 0 ? this.cloudAxioms : (dna.cloudAxioms || [])).filter(ax => ax.ignored !== true);
    if (poolToUse.length === 0) return;

    let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;

    let filteredPool = effectiveAnchor
      ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
      : poolToUse.filter(ax => {
          const axGenres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map((g: string) => String(g).toLowerCase());
          return axGenres.some((g: string) => HEAVY_BLUES_GENRES.includes(g)) &&
            (this.selectedCompositionIds.length === 0 || this.selectedCompositionIds.includes(ax.compositionId));
        });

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
          const targetOffset = this.getMosaicIndex(epoch, 0, maxDonorBars);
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
            this.sessionAxiomHistory.push(selected.id);
            if (this.sessionAxiomHistory.length > 40) this.sessionAxiomHistory.shift();

            this.currentTrackName = selected.compositionId;
            this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
            this.currentPreferredInstrument = selected.preferredInstrument || null;
            this.currentAxiomId = selected.id;

            const baseBars = Math.min(8, selected.bars || 4);
            const mPhrase = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
            this.currentAxiom = mPhrase;

            const cid = normalizeStr(selected.compositionId);
            const bassSibling = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
            if (bassSibling) {
              this.currentBassAxiom = decompressCompactPhrase(bassSibling.phrase);
            }

            const accompSiblings = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
            this.currentAccompAxioms = accompSiblings.map(ax => ({
              phrase: decompressCompactPhrase(ax.phrase),
              role: ax.role,
              id: ax.id,
              preferredInstrument: ax.preferredInstrument
            }));

            this.currentAxiomMaxTick = baseBars * TICKS_PER_BAR;
            this.axiomStartEpoch = epoch;
            this.soloistBusyUntilBar = epoch + baseBars;
            return;
          }
        }
      }
    }

    this.currentTrackName = 'Black Sabbath Riff';
    this.soloistBusyUntilBar = epoch + 4;
  }

  public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
    const tension = dna.tensionMap?.[epoch] ?? 0.5;
    const events: FractalEvent[] = [];
    const instrumentOverrides: Partial<InstrumentHints> = {};

    // #ТЕМА_ПРОТОКОЛ: Сброс темы при смене музыкальной секции (Part Transition)
    if (navInfo.isPartTransition) {
      this.soloistBusyUntilBar = epoch;
      if (!this.activeAnchorId) {
        this.sessionAnchorId = null;
      }
      this.currentTransposition = [0, 2, -2, 5, 7, -5][this.random.nextInt(6)];
    }

    // Ритмические мутации фраз каждые 4 такта
    if (epoch % 4 === 0) {
      const mutationRand = this.random.next();
      if (mutationRand < 0.4) this.state.lastMutationType = 'none';
      else if (mutationRand < 0.65) this.state.lastMutationType = 'inversion';
      else if (mutationRand < 0.85) this.state.lastMutationType = 'retrograde';
      else this.state.lastMutationType = 'jitter';
    }

    const isSoloistFree = epoch >= this.soloistBusyUntilBar;
    if (isSoloistFree && this.soloistRestingUntilBar <= epoch) {
      if (this.random.next() < 0.1 || tension < 0.2) this.soloistRestingUntilBar = epoch + 1;
    }
    const isSoloistResting = epoch < this.soloistRestingUntilBar;

    if (isSoloistFree && !isSoloistResting) {
      this.selectNextAxiom(navInfo, dna, epoch);
    }

    const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
    const resChord = { ...currentChord, rootNote: resRoot };

    const ensembleTotalBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
    const ensembleAnchor = this.currentTheme ? this.currentTheme.startBar : epoch;
    const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, ensembleTotalBars);

    // --- 1. DRUMS (Heavy Black Sabbath / Led Zeppelin Beat) ---
    if (hints.drums) {
      events.push(...this.renderHeavyDrums(epoch, tension, isSoloistResting, navInfo.isPartTransition));
    }

    // --- 2. ACCOMPANIMENT & POWER CHORDS ---
    const accompEvents: FractalEvent[] = [];
    const usedTargetLayers = new Set<string>();

    this.currentAccompAxioms.forEach((ax) => {
      const role = ax.role.toLowerCase();
      let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : null);
      if (target && (hints as any)[target] && !usedTargetLayers.has(target)) {
        const rendered = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, mosaicBar);
        if (rendered.length > 0) {
          if (ax.preferredInstrument) {
            instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'foundry');
          }
          accompEvents.push(...rendered);
          usedTargetLayers.add(target);
        }
      }
    });

    if (hints.accompaniment && !usedTargetLayers.has('accompaniment')) {
      const heavyPowerChords = this.renderBlackSabbathPowerRiff(epoch, resChord, tension);
      heavyPowerChords.forEach(e => e.pan = -0.25);
      accompEvents.push(...heavyPowerChords);
      usedTargetLayers.add('accompaniment');
      instrumentOverrides.accompaniment = resolveSemanticTimbre('guitar_muffLead', tension, 'accompaniment', 'foundry');
    }

    events.push(...accompEvents);

    // --- 3. HARMONY LAYER (Industrial Organs / Heavy Chords) ---
    if (hints.harmony) {
      const harmEvents = this.renderAdaptiveHarmony(resChord, epoch, tension);
      harmEvents.forEach(e => e.pan = 0.3);
      events.push(...harmEvents);
      instrumentOverrides.harmony = resolveSemanticTimbre('foorgan', tension, 'harmony', 'foundry');
    }

    // --- 4. BASS (UNISON WITH ACCOMPANIMENT / SABBATH HEAVY UNISON GROOVE) ---
    if (hints.bass) {
      let heritageBass: FractalEvent[] = [];
      if (this.currentBassAxiom.length > 0) {
        heritageBass = this.renderHeritageBass(epoch, resChord, tension, mosaicBar);
      }
      // #ОККЛЮЗИЯ: УНИСОН БАСА И ГИТАРЫ (Black Sabbath / Led Zeppelin Iron Man Unison)
      const unisonBassEvents = this.renderUnisonBass(accompEvents, heritageBass, resChord, epoch, tension);
      unisonBassEvents.forEach(e => e.pan = 0.0);
      events.push(...unisonBassEvents);
      instrumentOverrides.bass = resolveSemanticTimbre('bass_rock_pick', tension, 'bass', 'foundry');
    }

    // --- 5. MELODY LAYER ---
    let m: FractalEvent[] = [];
    if (hints.melody && !isSoloistResting) {
      if (this.currentAxiom.length > 0) {
        m = this.renderHeritageMelody(epoch, resChord, tension, mosaicBar);
      }
      if (m.length > 0) {
        this.consecutiveEmptyMelodyBars = 0;
      } else {
        m = this.renderGapFiller(epoch, resChord, tension);
        this.consecutiveEmptyMelodyBars++;
        if (this.consecutiveEmptyMelodyBars >= 8) {
          this.soloistBusyUntilBar = epoch;
          this.consecutiveEmptyMelodyBars = 0;
        }
      }
      if (this.currentPreferredInstrument) {
        instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'foundry');
      } else {
        instrumentOverrides.melody = resolveSemanticTimbre('darkTelecaster', tension, 'melody', 'foundry');
      }
      m.forEach(e => e.pan = -0.15);
      events.push(...m);
    }

    // --- 6. ATMOSPHERIC / CYBER SFX & SPARKLES ---
    events.push(...this.renderAtmosphericEvents(epoch, tension));

    return {
      events,
      tension,
      trackName: this.currentTrackName,
      mutationType: this.state.lastMutationType,
      instrumentOverrides,
      activeAxioms: {
        melody: this.currentAxiomId || 'Sabbath Riff',
        bass: this.currentBassAxiom.length > 0 ? 'heritage-unison' : 'heavy-unison-riff'
      },
      narrative: `Cyber-Blues Sabbath Unison: ${this.currentTrackName}`
    };
  }

  private applyMutationLogic(phrase: any[], epoch: number): any[] {
    let notes = [...phrase];
    if (this.state.lastMutationType === 'inversion') notes = invertPhrase(notes);
    else if (this.state.lastMutationType === 'retrograde') notes = retrogradePhrase(notes);
    else if (this.state.lastMutationType === 'jitter') notes = applyRhythmicJitter(notes, this.seed + epoch);
    return notes;
  }

  /**
   * #УНИСОН БАСА И ГИТАРЫ:
   * Гитара и бас играют рифф в плотный октавный унисон (в стиле Iron Man / Whole Lotta Love).
   */
  private renderUnisonBass(
    accompEvents: FractalEvent[],
    heritageBass: FractalEvent[],
    chord: GhostChord,
    epoch: number,
    tension: number
  ): FractalEvent[] {
    if (heritageBass.length > 0) {
      return heritageBass;
    }

    const bassEvents: FractalEvent[] = [];
    const root = chord.rootNote - 12 + this.currentTransposition;

    if (accompEvents.length > 0) {
      // Прямое дублирование аккомпанемента/power-chords в бас в октавный унисон
      accompEvents.forEach(acc => {
        if (acc.type === 'accompaniment' || acc.type === 'melody') {
          bassEvents.push({
            type: 'bass',
            note: this.constrainBassOctave(acc.note - 12),
            time: acc.time,
            duration: acc.duration,
            weight: 0.95,
            technique: 'pick' as Technique,
            dynamics: 'f' as Dynamics,
            phrasing: 'legato' as Phrasing,
            params: { drive: 0.75 }
          });
        }
      });
      if (bassEvents.length > 0) return bassEvents;
    }

    // Генеративный унисонный тяжелый рифф (Sabbath / Zeppelin style)
    const riffPatterns = [
      // Sabbath "Iron Man" Pentatonic Riff: Root - Root - m3 - P4 - b5 - P4 - m3
      [
        { t: 0, n: root }, { t: 3, n: root }, { t: 4.5, n: root + 3 },
        { t: 6, n: root + 5 }, { t: 7.5, n: root + 6 }, { t: 9, n: root + 5 }, { t: 10.5, n: root + 3 }
      ],
      // Zeppelin Heavy Blues Walkdown: Root - m7 - P5 - P4 - m3 - Root
      [
        { t: 0, n: root }, { t: 1.5, n: root + 10 }, { t: 3, n: root + 7 },
        { t: 6, n: root + 5 }, { t: 7.5, n: root + 3 }, { t: 9, n: root }
      ]
    ];

    const chosenPattern = riffPatterns[epoch % 2];
    return chosenPattern.map(p => ({
      type: 'bass',
      note: this.constrainBassOctave(p.n),
      time: p.t * TICK_TO_BEAT,
      duration: 1.8 * TICK_TO_BEAT,
      weight: 1.0,
      technique: 'pick' as Technique,
      dynamics: 'f' as Dynamics,
      phrasing: 'legato' as Phrasing,
      params: { drive: 0.8 }
    }));
  }

  private renderBlackSabbathPowerRiff(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
    const root = chord.rootNote + 12 + this.currentTransposition;
    const intervals = [0, 7, 12]; // Тяжелый квинтаккорд (Power Chord)

    const riffPatterns = [
      // Iron Man syncopated power chords
      [
        { t: 0, chordOffset: 0 }, { t: 3, chordOffset: 0 }, { t: 4.5, chordOffset: 3 },
        { t: 6, chordOffset: 5 }, { t: 7.5, chordOffset: 6 }, { t: 9, chordOffset: 5 }, { t: 10.5, chordOffset: 3 }
      ],
      // Zeppelin blues rock power chords
      [
        { t: 0, chordOffset: 0 }, { t: 1.5, chordOffset: 10 }, { t: 3, chordOffset: 7 },
        { t: 6, chordOffset: 5 }, { t: 7.5, chordOffset: 3 }, { t: 9, chordOffset: 0 }
      ]
    ];

    const chosenPattern = riffPatterns[epoch % 2];
    return chosenPattern.flatMap(p => intervals.map(interval => ({
      type: 'accompaniment',
      note: this.wrapMelody(root + p.chordOffset + interval),
      time: p.t * TICK_TO_BEAT,
      duration: 1.6 * TICK_TO_BEAT,
      weight: 0.85 + (tension * 0.1),
      technique: 'power-chords' as Technique,
      dynamics: 'f' as Dynamics,
      phrasing: 'staccato' as Phrasing,
      chordName: MIDI_NOTE_NAMES[(root + p.chordOffset) % 12] + '5',
      params: { drive: 0.85 }
    })));
  }

  private renderAdaptiveHarmony(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
    const root = chord.rootNote + 12 + this.currentTransposition;
    const weight = 0.4 + (tension * 0.2);
    const chordName = MIDI_NOTE_NAMES[root % 12] + (chord.chordType === 'minor' ? 'm' : '');

    if (tension > 0.6) {
      return [0, 3, 6, 9].map(t => ({
        type: 'harmony',
        note: this.wrapMelody(root + 12),
        time: t * TICK_TO_BEAT,
        duration: 2.0 * TICK_TO_BEAT,
        weight: weight * 1.2,
        technique: 'hit' as Technique,
        dynamics: 'f' as Dynamics,
        phrasing: 'staccato' as Phrasing,
        chordName,
        params: { drive: 0.7 }
      }));
    } else {
      return [0, 6].map(t => ({
        type: 'harmony',
        note: this.wrapMelody(root + 12),
        time: t * TICK_TO_BEAT,
        duration: 5.0 * TICK_TO_BEAT,
        weight,
        technique: 'hit' as Technique,
        dynamics: 'mf' as Dynamics,
        phrasing: 'legato' as Phrasing,
        chordName,
        params: { drive: 0.5 }
      }));
    }
  }

  private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
    if (!this.currentAxiom || this.currentAxiom.length === 0) return [];
    let phrase = this.applyMutationLogic(this.currentAxiom, epoch);
    const localBar = Math.abs(mosaicBar) % this.phraseBarCount(phrase);
    const offset = localBar * TICKS_PER_BAR;
    const barNotes = phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR);

    return barNotes.map(n => ({
      type: 'melody',
      note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
      time: (n.t - offset) * TICK_TO_BEAT,
      duration: n.d * TICK_TO_BEAT,
      weight: 0.85,
      technique: 'pick' as Technique,
      dynamics: 'f' as Dynamics,
      phrasing: 'legato' as Phrasing,
      params: { drive: 0.7 }
    }));
  }

  private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
    if (!this.currentBassAxiom || this.currentBassAxiom.length === 0) return [];
    let phrase = this.applyMutationLogic(this.currentBassAxiom, epoch);
    const localBar = Math.abs(mosaicBar) % this.phraseBarCount(phrase);
    const offset = localBar * TICKS_PER_BAR;
    const barNotes = phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR);

    return barNotes.map(n => ({
      type: 'bass',
      note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
      time: (n.t - offset) * TICK_TO_BEAT,
      duration: n.d * TICK_TO_BEAT,
      weight: 0.95,
      technique: 'pick' as Technique,
      dynamics: 'f' as Dynamics,
      phrasing: 'legato' as Phrasing,
      params: { drive: 0.75 }
    }));
  }

  private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, mosaicBar: number): FractalEvent[] {
    let mutated = this.applyMutationLogic(phrase, epoch);
    const localBar = Math.abs(mosaicBar) % this.phraseBarCount(mutated);
    const offset = localBar * TICKS_PER_BAR;
    return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
      type,
      note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
      time: (n.t - offset) * TICK_TO_BEAT,
      duration: n.d * TICK_TO_BEAT,
      weight: 0.65,
      technique: 'power-chords' as Technique,
      dynamics: 'f' as Dynamics,
      phrasing: 'legato' as Phrasing,
      params: { drive: 0.7 }
    }));
  }

  private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
    const events: FractalEvent[] = [];
    const root = chord.rootNote + 12 + this.currentTransposition;
    const scale = [0, 3, 5, 6, 7, 10]; // Блюзовый пентатонический лад с b5
    const offbeats = [0, 3, 6, 9];
    const count = calculateMusiNum(epoch, 7, this.seed, 2) + 1;

    for (let i = 0; i < count; i++) {
      const tIdx = calculateMusiNum(epoch + i, 11, this.seed, offbeats.length);
      const sIdx = calculateMusiNum(epoch + i, 13, this.seed, scale.length);
      events.push({
        type: 'melody',
        note: this.wrapMelody(root + scale[sIdx]),
        time: offbeats[tIdx] * TICK_TO_BEAT,
        duration: 2.0 * TICK_TO_BEAT,
        weight: 0.8,
        technique: 'pick' as Technique,
        dynamics: 'f' as Dynamics,
        phrasing: 'legato' as Phrasing,
        params: { drive: 0.65 }
      });
    }
    return events;
  }

  private renderHeavyDrums(epoch: number, tension: number, isSoloistResting: boolean, isPartTransition: boolean): FractalEvent[] {
    const events: FractalEvent[] = [];

    // Heavy Kick on Beat 1 and syncopated beat 3/4
    events.push({
      type: 'drum_kick_reso', note: 36, time: 0, duration: 0.1, weight: 1.25,
      technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
    });

    if (tension > 0.4 || epoch % 2 === 1) {
      events.push({
        type: 'drum_kick_reso', note: 36, time: 6 * TICK_TO_BEAT, duration: 0.1, weight: 1.1,
        technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
      });
    }

    // Heavy Snare on Beats 2 & 4 (3 & 9 ticks)
    [3, 9].forEach(t => {
      events.push({
        type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, weight: 1.2,
        technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
      });
    });

    // Driving closed hi-hat ghost notes
    [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].forEach(t => {
      events.push({
        type: 'drum_closed_hi_hat_ghost', note: 42, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.4,
        technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing
      });
    });

    // Heavy Crash on Section Transition
    if (isPartTransition) {
      events.push({
        type: 'drum_crash2', note: 49, time: 0, duration: 3.0, weight: 1.3,
        technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
      });
    }

    return events;
  }

  private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
    const events: FractalEvent[] = [];
    if (!this.enableSfx && !this.enableSparkles) return events;

    // #ЗАЧЕМ: Хирургическая операция. Узаконены вероятности 0.1 и 0.2.
    const sfxProb = 0.1;
    const sparkleProb = 0.2;

    if (this.enableSparkles && this.random.next() < sparkleProb) {
      events.push({
        type: 'sparkle', note: 60, time: this.random.next() * 3.5, duration: 4.0, weight: 0.8,
        technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
        params: { category: 'cyber_industrial', genre: 'foundry', mood: this.mood }
      });
    }

    if (this.enableSfx && this.random.next() < sfxProb) {
      events.push({
        type: 'sfx', note: 60, time: 0.5 + this.random.next() * 3.0, duration: 4.0, weight: 0.9,
        technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing,
        params: {
          mood: this.mood,
          genre: 'foundry',
          rules: { categories: [{ name: 'dark', weight: 0.5 }, { name: 'laser', weight: 0.3 }, { name: 'voice', weight: 0.2 }] }
        }
      });
    }

    return events;
  }

  private constrainBassOctave(n: number): number {
    let v = n;
    while (v > 47) v -= 12;
    while (v < 28) v += 12;
    return v;
  }
}
