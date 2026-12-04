/**
@fileOverview Cyber Blues Brain V3.4 — "Heritage Priority & Fixed Bass".
#ЗАЧЕМ: Исправление исчезновения баса и приоритет хинтов аксиом.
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
const MIDI_NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export class CyberBluesBrain {
  private seed: number;
  private mood: Mood;
  private genre: Genre;
  private random: any;

  private currentAxiom: any[] = [];
  private currentAxiomId: string | null = null;
  private currentAxiomOffsets: number[] = [];
  private currentNativeRoot: number | null = null;
  private currentPreferredInstrument: string | null = null;
  
  private currentBassAxiom: any[] = [];
  private currentBassOffsets: number[] = [];
  private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string, offsets: number[] }[] = [];

  private currentTrackName: string = 'Algorithmic';
  private sessionAnchorId: string | null = null; 
  private soloistBusyUntilBar: number = -1;
  private axiomStartEpoch: number = 0;

  private currentTransposition: number = 0;
  private sessionAxiomHistory: string[] = [];
  private selectedCompositionIds: string[] = [];

  private readonly MELODY_CEILING = 71;

  private state: { lastMutationType: string; lastTension: number };

  constructor(seed: number, mood: Mood, genre: Genre, useHeritage: boolean = true) {
    this.seed = seed;
    this.mood = mood;
    this.genre = genre;
    this.random = this.createSeededRandom(seed);
    this.state = { lastMutationType: 'none', lastTension: 0.5 };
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
    this.sessionAxiomHistory = axiomHistory || [];
    this.selectedCompositionIds = selectedCompositionIds || [];
    if (axioms?.length > 0) this.soloistBusyUntilBar = -1;
  }

  private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
    this.currentAxiom = []; this.currentBassAxiom = []; this.currentAccompAxioms = [];
    const pool = (dna.cloudAxioms || []).filter(ax => ax.ignored !== true);
    if (pool.length === 0) return;

    let effectiveAnchor = dna.activeAnchorId ? normalizeStr(dna.activeAnchorId) : this.sessionAnchorId;
    const filteredPool = effectiveAnchor ? pool.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
      : pool.filter(ax => {
        const axGenres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map(g => String(g).toLowerCase());
        return axGenres.some((g: string) => HEAVY_BLUES_GENRES.includes(g)) && (this.selectedCompositionIds.length === 0 || this.selectedCompositionIds.includes(ax.compositionId));
      });

    if (filteredPool.length > 0) {
      let basePool = filteredPool.filter(ax => ax.role === 'melody');
      if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role.toLowerCase().includes('accomp'));
      const selected = basePool[this.random.nextInt(basePool.length)];
      if (selected) {
        this.currentTrackName = selected.compositionId;
        this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
        this.currentPreferredInstrument = selected.preferredInstrument || null;
        this.currentAxiomId = selected.id;

        const cid = normalizeStr(selected.compositionId);
        const findOffsets = (phrase: any[]) => Array.from(new Set(phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);

        const bass = pool.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
        if (bass) {
          const bPhrase = decompressCompactPhrase(bass.phrase);
          this.currentBassAxiom = bPhrase;
          this.currentBassOffsets = findOffsets(bPhrase);
        }
        this.currentAccompAxioms = pool.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => {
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
      if (mutationRand < 0.4) this.state.lastMutationType = 'none';
      else if (mutationRand < 0.6) this.state.lastMutationType = 'inversion';
      else if (mutationRand < 0.8) this.state.lastMutationType = 'retrograde';
      else this.state.lastMutationType = 'jitter';
    }

    if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

    const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
    const resChord = { ...currentChord, rootNote: resRoot };
    const events: FractalEvent[] = [];
    const instrumentOverrides: Partial<InstrumentHints> = {};

    // --- 1. DRUMS & TEXTURES ---
    if (hints.drums) events.push(...this.renderHybridDrums(epoch, tension));
    if (hints.sfx) events.push(...this.renderIndustrialSfx(epoch, tension));
    if (hints.sparkles) events.push(...this.renderIndustrialSparkles(epoch, tension));

    // --- 2. ACCOMPANIMENT ---
    const allAccompEvents: FractalEvent[] = [];
    const usedTargetLayers = new Set<string>();
    this.currentAccompAxioms.forEach((ax) => {
        const role = ax.role.toLowerCase();
        let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : null);
        if (target && (hints as any)[target] && !usedTargetLayers.has(target) && ax.offsets.length > 0) {
            const idx = (epoch - this.axiomStartEpoch) % ax.offsets.length;
            const barOffset = ax.offsets[idx] * TICKS_PER_BAR;
            let notes = ax.phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR).map(n => ({...n, t: n.t - barOffset}));
            allAccompEvents.push(...this.renderHeritageLayer(resChord, epoch, this.applyMutationLogic(notes), target, tension));
            if (ax.preferredInstrument) {
                instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'foundry');
            }
            usedTargetLayers.add(target);
        }
    });

    if (hints.accompaniment && !usedTargetLayers.has('accompaniment')) {
        allAccompEvents.push(...this.renderPowerChordAccompaniment(epoch, resChord, tension));
    }
    events.push(...allAccompEvents);

    // --- 3. HARMONY LAYER ---
    if (hints.harmony) {
        events.push(...this.renderAdaptiveHarmony(resChord, epoch, tension));
        instrumentOverrides.harmony = 'guitarChords'; 
    }

    // --- 4. BASS (SHADOW BASSIST) ---
    if (hints.bass) {
        let heritageBass: FractalEvent[] = [];
        if (this.currentBassOffsets.length > 0) {
            const idx = (epoch - this.axiomStartEpoch) % this.currentBassOffsets.length;
            const barOffset = this.currentBassOffsets[idx] * TICKS_PER_BAR;
            let notes = this.currentBassAxiom.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR).map(n => ({...n, t: n.t - barOffset}));
            heritageBass = notes.map(n => ({ type: 'bass', note: this.constrainBassOctave(resChord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition), time: (n.t) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'pick', params: { drive: 0.6 } }));
        }
        // ShadowBassist render ensures bass is never empty and follows the groove
        const finalBass = ShadowBassist.render(allAccompEvents, heritageBass, this.renderHeavyRiffBass(resChord, epoch, tension), (n) => this.constrainBassOctave(n));
        events.push(...finalBass);
    }

    // --- 5. MELODY ---
    if (hints.melody) {
        let melodyEvents: FractalEvent[] = [];
        if (this.currentAxiomOffsets.length > 0) {
            const idx = (epoch - this.axiomStartEpoch) % this.currentAxiomOffsets.length;
            const barOffset = this.currentAxiomOffsets[idx] * TICKS_PER_BAR;
            let notes = this.currentAxiom.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR).map(n => ({...n, t: n.t - barOffset}));
            melodyEvents = this.renderMelodicSegment(epoch, resChord, dna, 'melody', this.applyMutationLogic(notes), tension);
            if (this.currentPreferredInstrument) {
                instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'foundry');
            }
        }
        if (melodyEvents.length === 0) melodyEvents = this.renderGapFiller(epoch, resChord, tension);
        melodyEvents.forEach(e => e.pan = -0.15);
        events.push(...melodyEvents);
    }

    return { 
        events, 
        tension, 
        trackName: this.currentTrackName, 
        instrumentOverrides,
        activeAxioms: {
            melody: this.currentAxiomId || 'none',
            bass: this.currentBassTheme ? 'heritage' : 'heavy-riff'
        }
    };
  }

  private renderIndustrialSfx(epoch: number, tension: number): FractalEvent[] {
    const prob = 0.1;
    if (calculateMusiNum(epoch, 31, this.seed, 100) / 100 > prob) return [];
    return [{
      type: 'sfx', note: 60, time: calculateMusiNum(epoch, 7, this.seed, 4) * TICK_TO_BEAT, duration: 2.0, weight: 0.7,
      technique: 'hit', dynamics: 'p', phrasing: 'legato',
      params: { category: tension > 0.6 ? 'laser' : 'voice' }
    }];
  }

  private renderIndustrialSparkles(epoch: number, tension: number): FractalEvent[] {
    const prob = 0.2;
    if (calculateMusiNum(epoch, 37, this.seed, 100) / 100 > prob) return [];
    return [{
      type: 'sparkle', note: 60, time: calculateMusiNum(epoch, 11, this.seed, 4) * TICK_TO_BEAT, duration: 1.5, weight: 0.6,
      technique: 'hit', dynamics: 'p', phrasing: 'legato'
    }];
  }

  private applyMutationLogic(phrase: any[]): any[] {
    if (this.state.lastMutationType === 'inversion') return invertPhrase(phrase);
    if (this.state.lastMutationType === 'retrograde') return retrogradePhrase(phrase);
    if (this.state.lastMutationType === 'jitter') return applyRhythmicJitter(phrase, this.seed + this.soloistBusyUntilBar);
    return phrase;
  }

  private renderAdaptiveHarmony(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
    const root = chord.rootNote + 12 + this.currentTransposition;
    const weight = 0.35 + (tension * 0.2);
    const chordName = MIDI_NOTE_NAMES[root % 12] + (chord.chordType === 'minor' ? 'm' : '');
    
    if (tension > 0.8) {
        return [0, 3, 6, 9].map(t => ({
            type: 'harmony', note: this.constrainBassOctave(root + 24),
            time: t * TICK_TO_BEAT, duration: 2.2 * TICK_TO_BEAT, weight: weight * 1.3,
            technique: 'hit', dynamics: 'f', phrasing: 'staccato', chordName,
            params: { drive: 0.7 }
        }));
    } else {
        return [0, 6].map(t => ({
            type: 'harmony', note: this.constrainBassOctave(root + 24),
            time: t * TICK_TO_BEAT, duration: 5.0 * TICK_TO_BEAT, weight,
            technique: 'hit', dynamics: 'mf', phrasing: 'legate' as any, chordName,
            params: { drive: 0.4 }
        }));
    }
  }

  private renderHeavyRiffBass(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
    const root = chord.rootNote - 12 + this.currentTransposition;
    const riff = [ 
        [{ t: 0, n: root }, { t: 3, n: root }, { t: 6, n: root + 7 }, { t: 9, n: root }], 
        [{ t: 0, n: root }, { t: 4.5, n: root + 7 }, { t: 6, n: root }, { t: 9, n: root + 3 }] 
    ];
    return riff[epoch % 2].map(p => ({ 
        type: 'bass', note: this.constrainBassOctave(p.n), 
        time: p.t * TICK_TO_BEAT, duration: 2.5 * TICK_TO_BEAT, 
        weight: 0.95, technique: 'pick', params: { drive: 0.65 } 
    }));
  }

  private renderPowerChordAccompaniment(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
    const root = chord.rootNote + 12 + this.currentTransposition;
    const intervals = [0, 7, 12];
    return [0, 6].flatMap(t => intervals.map(interval => ({
        type: 'accompaniment', note: this.constrainBassOctave(root + interval + 24),
        time: t * TICK_TO_BEAT, duration: 5.5 * TICK_TO_BEAT, weight: 0.7, technique: 'power-chords',
        dynamics: 'mf', phrasing: 'legato', params: { drive: 0.5 }
    })));
  }

  private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
    const root = chord.rootNote + 12; const scale = [0, 3, 5, 6, 7, 10];
    const t = [0, 3, 6, 9][this.random.nextInt(4)];
    const rawNote = root + scale[this.random.nextInt(scale.length)] + this.currentTransposition;
    return [{ type: 'melody', note: this.wrapMelody(rawNote), time: t * TICK_TO_BEAT, duration: 2.2 * TICK_TO_BEAT, weight: 0.85, technique: 'pick', dynamics: 'mf', phrasing: 'legato' }];
  }

  private renderHybridDrums(epoch: number, tension: number): FractalEvent[] {
    const events: FractalEvent[] = [];
    events.push({ type: 'drum_kick_reso', note: 36, time: 0, duration: 0.1, weight: 1.2, technique: 'hit', dynamics: 'ff', phrasing: 'staccato' });
    [3, 9].forEach(t => events.push({ type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, weight: 1.1, technique: 'hit', dynamics: 'ff', phrasing: 'staccato' }));
    return events;
  }

  private renderMelodicSegment(epoch: number, chord: GhostChord, dna: SuiteDNA, type: string, phrase: any[], tension: number): FractalEvent[] {
    return phrase.map((n) => ({
      type: type as any, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
      time: n.t * TICK_TO_BEAT, duration: (n.d * TICK_TO_BEAT),
      weight: 0.85, technique: 'pick', phrasing: n.phrasing || 'legato', dynamics: 'mf'
    }));
  }

  private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number): FractalEvent[] {
    return phrase.map(n => ({
      type: type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
      time: n.t * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.55, technique: 'hit', dynamics: 'p', phrasing: 'legato'
    }));
  }

  private constrainBassOctave(note: number): number { let n = note; while (n > 47) n -= 12; while (n < 28) n += 12; return n; }
}
