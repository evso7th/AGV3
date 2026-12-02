/**
@fileOverview Cyber Blues Brain V3.0 — "Shadow Bassist Protocol".
#ЗАЧЕМ: Внедрение иерархии баса: Унисон > DNA > Gen.
#ЧТО: Реорганизация generateBar для поддержки контекста аккомпанемента.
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
import { ShadowBassist } from './shadow-bassist';

const HEAVY_BLUES_GENRES = ['blues', 'heavy_blues_rock', 'garage_blues', 'stoner_rock', 'blues_rock', 'cyber_blues'];

export interface BluesBrainConfig {
  tempo: number;
  rootNote: number;
  emotion: { melancholy: number; darkness: number; aggression?: number; };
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
  tempo: 82,
  rootNote: 55,
  genre: 'heavy_blues_rock',
  useHeritage: true,
  isImprovising: false,
  emotion: { melancholy: 0.35, darkness: 0.85, aggression: 0.75 }
};

export class CyberBluesBrain {
  private config: BluesBrainConfig;
  private seed: number;
  private mood: Mood;
  private genre: Genre;
  private random: any;

  private currentAxiom: any[] = [];
  private currentAxiomOffsets: number[] = [];
  private currentNativeRoot: number | null = null;
  
  private currentBassAxiom: any[] = [];
  private currentBassOffsets: number[] = [];
  private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string, offsets: number[] }[] = [];

  private currentTrackName: string = 'Local';
  private sessionAnchorId: string | null = null; 
  private soloistBusyUntilBar: number = -1;
  private axiomStartEpoch: number = 0;

  private currentTransposition: number = 0;
  private sessionAxiomHistory: string[] = [];
  private selectedCompositionIds: string[] = [];

  private readonly MELODY_CEILING = 71;

  private state: BluesCognitiveState & {
    lastMutationType: string,
    lastTension: number,
    recentLicks: string[],
    lastPlayedOffset: number
  };

  constructor(seed: number, mood: Mood, genre: Genre, useHeritage: boolean = true) {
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
      genre: genre || 'heavy_blues_rock',
      useHeritage: useHeritage,
      isImprovising: true,
      emotion: {
        melancholy: ['melancholic', 'dark', 'anxious'].includes(mood) ? 0.55 : 0.25,
        darkness: ['dark', 'gloomy'].includes(mood) ? 0.9 : 0.65,
        aggression: 0.75
      }
    };
    this.state = {
      phraseState: 'call', tensionLevel: 0.3, phraseHistory: [], pianoHistory: [], accompHistory: [],
      mesoHistory: [], macroHistory: [], lastPhraseHash: '', lastLickId: '', blueNotePending: false,
      emotion: { ...this.config.emotion }, stagnationStrikes: { micro: 0, meso: 0, macro: 0 },
      lastMutationType: 'none', lastTension: 0.5, recentLicks: [], lastPlayedOffset: -1
    };
  }

  private createSeededRandom(seed: number) {
    let state = seed;
    const next = () => { state = (state * 1664525 + 1013904223) % 2 ** 32; return state / 2 ** 32; };
    return { next, nextInt: (max: number) => Math.floor(next() * max) };
  }

  private wrapMelody(midi: number): number {
    let v = midi;
    while (v > this.MELODY_CEILING) v -= 12;
    return v;
  }

  public updateCloudAxioms(axioms: any[], activeAnchorId: string | null, useHeritage: boolean, axiomHistory: string[], selectedCompositionIds?: string[]) {
    this.config.cloudAxioms = axioms || [];
    this.config.activeAnchorId = activeAnchorId ?? null;
    this.config.useHeritage = useHeritage ?? true;
    this.sessionAxiomHistory = axiomHistory || [];
    this.selectedCompositionIds = selectedCompositionIds || [];
    this.config.isImprovising = this.selectedCompositionIds.length === 0;
    if (this.config.cloudAxioms?.length > 0 && this.config.useHeritage) this.soloistBusyUntilBar = -1;
  }

  private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
    this.currentAxiom = []; this.currentBassAxiom = []; this.currentAccompAxioms = [];
    if (!this.config.useHeritage || !this.config.cloudAxioms || this.config.cloudAxioms.length === 0) return;

    const poolToUse = this.config.cloudAxioms.filter(ax => ax.ignored !== true);
    let effectiveAnchor = this.config.activeAnchorId ? normalizeStr(this.config.activeAnchorId) : this.sessionAnchorId;
    const filteredPool = effectiveAnchor ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
      : poolToUse.filter(ax => {
        const axGenres = Array.isArray(ax.genre) ? ax.genre : [ax.genre];
        return axGenres.some((g: string) => HEAVY_BLUES_GENRES.includes(g)) && (this.selectedCompositionIds.length === 0 || this.selectedCompositionIds.includes(ax.compositionId));
      });

    if (filteredPool.length > 0) {
      let basePool = filteredPool.filter(ax => ax.role === 'melody');
      if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role.toLowerCase().includes('accomp'));
      const selected = basePool[this.random.nextInt(basePool.length)];
      if (selected) {
        this.currentTrackName = selected.compositionId;
        this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
        const cid = normalizeStr(selected.compositionId);
        const findOffsets = (phrase: any[]) => Array.from(new Set(phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);

        const bass = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
        if (bass) {
          const bPhrase = decompressCompactPhrase(bass.phrase);
          this.currentBassAxiom = bPhrase;
          this.currentBassOffsets = findOffsets(bPhrase);
        }
        this.currentAccompAxioms = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => {
          const p = decompressCompactPhrase(ax.phrase);
          return { phrase: p, role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument, offsets: findOffsets(p) };
        });

        const mPhrase = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
        this.currentAxiom = mPhrase;
        this.currentAxiomOffsets = findOffsets(mPhrase);
        this.axiomStartEpoch = epoch;
        this.soloistBusyUntilBar = epoch + (selected.bars || 4);
      }
    }
  }

  public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
    const tension = dna.tensionMap?.[epoch] ?? 0.5;
    if (navInfo.isPartTransition) { this.soloistBusyUntilBar = epoch; this.currentTransposition = [0, 2, -2, 5, 7, -5][this.random.nextInt(6)]; }

    if (epoch % 4 === 0) {
      const mutationRand = this.random.next();
      if (mutationRand < 0.3) this.state.lastMutationType = 'none';
      else if (mutationRand < 0.5) this.state.lastMutationType = 'inversion';
      else if (mutationRand < 0.7) this.state.lastMutationType = 'retrograde';
      else this.state.lastMutationType = 'jitter';
    }

    if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

    const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
    const resChord = { ...currentChord, rootNote: resRoot };
    const events: FractalEvent[] = [];

    // --- 1. DRUMS ---
    if (hints.drums) events.push(...this.renderHybridDrums(epoch, tension));

    // --- 2. ACCOMPANIMENT (RENDER FIRST FOR UNISON CONTEXT) ---
    const allAccompEvents: FractalEvent[] = [];
    const usedTargetLayers = new Set<string>();
    this.currentAccompAxioms.forEach((ax) => {
        const role = ax.role.toLowerCase();
        let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : null);
        if (target && (hints as any)[target] && !usedTargetLayers.has(target) && ax.offsets.length > 0) {
            const idx = (epoch - this.axiomStartEpoch) % ax.offsets.length;
            const barOffset = ax.offsets[idx] * TICKS_PER_BAR;
            let notes = ax.phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR).map(n => ({...n, t: n.t - barOffset}));
            allAccompEvents.push(...this.renderHeritageAccompaniment(resChord, epoch, this.applyMutationLogic(notes, tension, this.seed + epoch + 1), target, dna, tension, 0));
            usedTargetLayers.add(target);
        }
    });

    if (hints.accompaniment && !usedTargetLayers.has('accompaniment')) {
        allAccompEvents.push(...this.renderPowerChordAccompaniment(epoch, resChord, tension));
    }
    events.push(...allAccompEvents);

    // --- 3. BASS (SHADOW BASSIST LOGIC) ---
    if (hints.bass) {
        // Potential Priority 2 (Heritage)
        let heritageBass: FractalEvent[] = [];
        if (this.currentBassOffsets.length > 0) {
            const idx = (epoch - this.axiomStartEpoch) % this.currentBassOffsets.length;
            const barOffset = this.currentBassOffsets[idx] * TICKS_PER_BAR;
            let notes = this.currentBassAxiom.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR).map(n => ({...n, t: n.t - barOffset}));
            heritageBass = notes.map(n => ({ type: 'bass', note: this.constrainBassOctave(resChord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition), time: (n.t) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'pick', params: { drive: 0.6 } }));
        }

        // Potential Priority 3 (Generative)
        const genBass = this.renderHeavyRiffBass(resChord, epoch, tension);

        // SYMBIOZ: ShadowBassist decide
        const finalBass = ShadowBassist.render(allAccompEvents, heritageBass, genBass, (n) => this.constrainBassOctave(n));
        events.push(...finalBass);
    }

    // --- 4. MELODY ---
    if (hints.melody) {
        let melodyEvents: FractalEvent[] = [];
        if (this.currentAxiomOffsets.length > 0) {
            const idx = (epoch - this.axiomStartEpoch) % this.currentAxiomOffsets.length;
            const barOffset = this.currentAxiomOffsets[idx] * TICKS_PER_BAR;
            let notes = this.currentAxiom.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR);
            let active = this.applyMutationLogic(notes.map(n => ({...n, t: n.t - barOffset})), tension, this.seed + epoch);
            melodyEvents = this.renderMelodicSegment(epoch, resChord, dna, 'melody', active, TICKS_PER_BAR, 1.0, tension, 0);
        }
        if (melodyEvents.length === 0) melodyEvents = this.renderGapFiller(epoch, resChord, tension);
        melodyEvents.forEach(e => e.pan = -0.15);
        events.push(...melodyEvents);
    }

    return { events, tension, trackName: this.currentTrackName };
  }

  private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
    let notes = [...phrase];
    if (this.state.lastMutationType === 'inversion') notes = invertPhrase(notes);
    else if (this.state.lastMutationType === 'retrograde') notes = retrogradePhrase(notes);
    else if (this.state.lastMutationType === 'jitter') notes = applyRhythmicJitter(notes, seed);
    return notes;
  }

  private renderHeavyRiffBass(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
    const root = chord.rootNote - 12 + this.currentTransposition;
    const riff = [ [{ t: 0, n: root }, { t: 3, n: root }, { t: 6, n: root + 7 }, { t: 9, n: root }], [{ t: 0, n: root }, { t: 4.5, n: root + 7 }, { t: 6, n: root }, { t: 9, n: root + 3 }] ];
    return riff[epoch % 2].map(p => ({ type: 'bass', note: this.constrainBassOctave(p.n), time: p.t * TICK_TO_BEAT, duration: 2.5 * TICK_TO_BEAT, weight: 0.95, technique: 'pick', params: { drive: 0.65 } }));
  }

  private renderPowerChordAccompaniment(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
    const root = chord.rootNote + 12 + this.currentTransposition;
    const intervals = [0, 7, 12];
    return [0, 6].flatMap(t => intervals.map(interval => ({
        type: 'accompaniment',
        note: this.constrainBassOctave(root + interval + 24), // Keep it high for clarity
        time: t * TICK_TO_BEAT,
        duration: 5.5 * TICK_TO_BEAT,
        weight: 0.7,
        technique: 'power-chords',
        dynamics: 'mf',
        phrasing: 'legato',
        params: { drive: 0.5 }
    })));
  }

  private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
    const root = chord.rootNote + 12; const scale = [0, 3, 5, 6, 7, 10];
    const t = [0, 3, 6, 9][this.random.nextInt(4)];
    const rawNote = root + scale[this.random.nextInt(scale.length)] + this.currentTransposition;
    return [{ type: 'melody', note: this.wrapMelody(rawNote), time: t * TICK_TO_BEAT, duration: 2.2 * TICK_TO_BEAT, weight: 0.85, technique: tension > 0.4 ? 'vb' : 'pick', dynamics: 'mf', phrasing: 'legato' }];
  }

  private renderHybridDrums(epoch: number, tension: number): FractalEvent[] {
    const events: FractalEvent[] = [];
    events.push({ type: 'drum_kick_reso', note: 36, time: 0, duration: 0.1, weight: 1.2, technique: 'hit', dynamics: 'ff', phrasing: 'staccato' });
    [3, 9].forEach(t => events.push({ type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, weight: 1.1, technique: 'hit', dynamics: 'ff', phrasing: 'staccato' }));
    return events;
  }

  private renderMelodicSegment(epoch: number, chord: GhostChord, dna: SuiteDNA, type: string, phrase: any[], maxTick: number, timeScale: number, tension: number, barOffset: number): FractalEvent[] {
    return phrase.map((n) => ({
      type: type as any, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
      time: n.t * TICK_TO_BEAT * timeScale, duration: (n.d * TICK_TO_BEAT * timeScale),
      weight: 0.85, technique: 'pick', phrasing: n.phrasing || 'legato', dynamics: 'mf'
    }));
  }

  private renderHeritageAccompaniment(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, dna: SuiteDNA, tension: number, barOffset: number): FractalEvent[] {
    return phrase.map(n => ({
      type: type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
      time: n.t * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.55, technique: 'hit', dynamics: 'p', phrasing: 'legato'
    }));
  }

  private constrainBassOctave(note: number): number { let n = note; while (n > 47) n -= 12; while (n < 28) n += 12; return n; }
}