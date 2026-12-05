/**
 * @fileOverview Blues Brain V86.0 — "Adaptive Harmony Protocol".
 * #ЗАЧЕМ: ПЛАН №5500. Включение слоя гармонии (только guitarChords) с адаптацией к T.
 */

import type {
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
  
  export interface BluesBrainConfig {
    tempo: number;
    rootNote: number;
    emotion: { melancholy: number; darkness: number; };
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
    emotion: { melancholy: 0.85, darkness: 0.25 }
  };
  
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const MIDI_NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  export class BluesBrain {
    private config: BluesBrainConfig;
    private seed: number;
    private mood: Mood;
    private random: any;
  
    private currentAxiom: any[] = [];
    private currentAxiomOffsets: number[] = [];
    private axiomStartEpoch: number = 0;
    private soloistBusyUntilBar: number = -1;

    private currentNativeRoot: number | null = null;
    private currentPreferredInstrument: string | null = null;
  
    private currentBassAxiom: any[] = [];
    private currentBassOffsets: number[] = [];
    private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string, offsets: number[] }[] = [];
  
    private currentTrackName: string = 'Algorithmic';
    private sessionAnchorId: string | null = null; 
    private currentTransposition: number = 0;
    private sessionAxiomHistory: string[] = [];
    private selectedCompositionIds: string[] = [];
  
    private state: BluesCognitiveState & {
        lastMutationType: string,
        lastTension: number
    };
  
    private readonly MELODY_CEILING = 71;
  
    constructor(seed: number, mood: Mood, genre: Genre, useHeritage: boolean = true) {
      this.seed = seed;
      this.mood = mood;
      this.random = this.createSeededRandom(seed);
  
      this.config = {
        ...DEFAULT_CONFIG,
        genre: genre || 'blues',
        useHeritage: useHeritage,
        isImprovising: true,
        emotion: {
          melancholy: ['melancholic', 'dark', 'anxious'].includes(mood) ? 0.85 : 0.4,
          darkness: ['dark', 'gloomy'].includes(mood) ? 0.35 : 0.2
        }
      };
  
      this.state = {
        phraseState: 'call', tensionLevel: 0.3, phraseHistory: [], pianoHistory: [], accompHistory: [],
        mesoHistory: [], macroHistory: [], lastPhraseHash: '', blueNotePending: false,
        emotion: { ...this.config.emotion }, stagnationStrikes: { micro: 0, meso: 0, macro: 0 },
        lastMutationType: 'none', lastTension: 0.5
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
        
        const filteredPool = effectiveAnchor 
            ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => {
                const axGenres = Array.isArray(ax.genre) ? ax.genre : [ax.genre];
                return axGenres.includes('blues') && (this.selectedCompositionIds.length === 0 || this.selectedCompositionIds.includes(ax.compositionId));
            });
  
        if (filteredPool.length > 0) {
            let basePool = filteredPool.filter(ax => ax.role === 'melody');
            if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role.toLowerCase().includes('accomp'));
  
            if (basePool.length > 0) {
                const selected = basePool[this.random.nextInt(basePool.length)];
                if (selected) {
                    this.currentTrackName = selected.compositionId;
                    this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                    const findOffsets = (phrase: any[]) => Array.from(new Set(phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
                    const cid = normalizeStr(selected.compositionId);
                    
                    const bass = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                    if (bass) {
                        const p = decompressCompactPhrase(bass.phrase);
                        this.currentBassAxiom = p;
                        this.currentBassOffsets = findOffsets(p);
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
    }
  
    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
      const tension = dna.tensionMap?.[epoch] ?? 0.5;
      this.state.lastTension = tension;

      if (navInfo.isPartTransition) {
          this.soloistBusyUntilBar = epoch;
          this.currentTransposition = [0, 2, -2, 5, 7, -5][this.random.nextInt(6)];
      }
  
      if (epoch % 4 === 0) {
          const roll = this.random.next();
          if (roll < 0.4) this.state.lastMutationType = 'none';
          else if (roll < 0.6) this.state.lastMutationType = 'inversion';
          else if (roll < 0.8) this.state.lastMutationType = 'retrograde';
          else this.state.lastMutationType = 'jitter';
      }
  
      if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);
  
      const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
      const resChord = { ...currentChord, rootNote: resRoot };
      const events: FractalEvent[] = [];
      const instrumentOverrides: Partial<InstrumentHints> = {};

      if (hints.drums) events.push(...this.renderHybridDrums(epoch, tension));
  
      if (hints.bass) {
          let b: FractalEvent[] = [];
          if (this.currentBassOffsets.length > 0) {
              const idx = (epoch - this.axiomStartEpoch) % this.currentBassOffsets.length;
              b = this.renderHeritageBass(epoch, resChord, tension, this.currentBassOffsets[idx]);
          }
          if (b.length === 0) b = this.renderRiffBass(resChord, epoch);
          events.push(...b);
      }
  
      this.currentAccompAxioms.forEach((ax) => {
          const role = ax.role.toLowerCase(); 
          let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : null);
          if (target && (hints as any)[target] && ax.offsets.length > 0) {
              const idx = (epoch - this.axiomStartEpoch) % ax.offsets.length;
              events.push(...this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, ax.offsets[idx]));
          }
      });

      if (hints.accompaniment && !events.some(e => e.type === 'accompaniment')) {
          events.push(...this.renderPowerChordAccompaniment(epoch, resChord, tension));
      }

      // --- HARMONY LAYER (GUITAR CHORDS ADAPTIVE) ---
      if (hints.harmony) {
          events.push(...this.renderAdaptiveHarmony(resChord, epoch, tension));
          instrumentOverrides.harmony = 'guitarChords'; // FORCE only guitar chords
      }
  
      if (hints.melody) {
          let m: FractalEvent[] = [];
          if (this.currentAxiomOffsets.length > 0) {
              const idx = (epoch - this.axiomStartEpoch) % this.currentAxiomOffsets.length;
              m = this.renderHeritageMelody(epoch, resChord, tension, this.currentAxiomOffsets[idx]);
          }
          if (m.length === 0) m = this.renderGapFiller(epoch, resChord, tension);
          m.forEach(e => e.pan = -0.15);
          events.push(...m);
      }
  
      return { events, tension, trackName: this.currentTrackName, instrumentOverrides };
    }
  
    private renderAdaptiveHarmony(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12 + this.currentTransposition;
        const weight = 0.3 + (tension * 0.15);
        const chordName = MIDI_NOTE_NAMES[root % 12] + (chord.chordType === 'minor' ? 'm' : '');
        
        // Adaptive phrasing based on Tension
        if (tension > 0.8) {
            // High tension: Rhythmic 4-hits (1, 2, 3, 4 beats)
            return [0, 3, 6, 9].map(t => ({
                type: 'harmony', note: this.constrainAccompanimentOctave(root + 12),
                time: t * TICK_TO_BEAT, duration: 2.5 * TICK_TO_BEAT, weight: weight * 1.2,
                technique: 'hit', dynamics: 'mf', phrasing: 'staccato', chordName,
                params: { drive: 0.6 }
            }));
        } else if (tension > 0.5) {
            // Medium tension: Hits on 1 and 3
            return [0, 6].map(t => ({
                type: 'harmony', note: this.constrainAccompanimentOctave(root + 12),
                time: t * TICK_TO_BEAT, duration: 5.0 * TICK_TO_BEAT, weight,
                technique: 'hit', dynamics: 'mf', phrasing: 'legato', chordName,
                params: { drive: 0.3 }
            }));
        } else {
            // Low tension: One long swell
            return [{
                type: 'harmony', note: this.constrainAccompanimentOctave(root + 12),
                time: 0, duration: 4.0, weight: weight * 0.8,
                technique: 'swell', dynamics: 'p', phrasing: 'legato', chordName
            }];
        }
    }

    private renderPowerChordAccompaniment(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12 + this.currentTransposition;
        const intervals = [0, 7, 12];
        return [0, 6].flatMap(t => intervals.map(interval => ({
            type: 'accompaniment', note: this.constrainAccompanimentOctave(root + interval),
            time: t * TICK_TO_BEAT, duration: 5.5 * TICK_TO_BEAT, weight: 0.7,
            technique: 'power-chords', dynamics: 'mf', phrasing: 'legato', params: { drive: 0.5 }
        })));
    }
  
    private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12; const scale = [0, 3, 5, 6, 7, 10]; 
        const t = [0, 3, 6, 9][this.random.nextInt(4)];
        const rawNote = root + scale[this.random.nextInt(scale.length)] + this.currentTransposition;
        return [{
            type: 'melody', note: this.wrapMelody(rawNote), time: t * TICK_TO_BEAT, duration: 2.2 * TICK_TO_BEAT,
            weight: 0.85, technique: 'pick', dynamics: 'mf', phrasing: 'legato'
        }];
    }
  
    private renderHybridDrums(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        events.push({ type: 'drum_kick_reso', note: 36, time: 0, duration: 0.1, weight: 1.2, technique: 'hit', dynamics: 'f', phrasing: 'staccato' });
        [3, 9].forEach(t => events.push({ type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, weight: 1.0, technique: 'hit', dynamics: 'mf', phrasing: 'staccato' }));
        return events;
    }
  
    private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, targetOffsetBar: number): FractalEvent[] {
        const offset = targetOffsetBar * TICKS_PER_BAR;
        let notes = this.currentAxiom.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR);
        if (this.state.lastMutationType !== 'none') notes = this.applyMutation(notes);
        return notes.map(n => ({
            type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'pick', dynamics: 'mf', phrasing: 'legato'
        }));
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, targetOffsetBar: number): FractalEvent[] {
        const offset = targetOffsetBar * TICKS_PER_BAR;
        return this.currentBassAxiom.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85, technique: 'pick', dynamics: 'mf', phrasing: 'legato'
        }));
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, targetOffsetBar: number): FractalEvent[] {
        const offset = targetOffsetBar * TICKS_PER_BAR;
        return phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.55, technique: 'hit', dynamics: 'p', phrasing: 'legato'
        }));
    }

    private applyMutation(notes: any[]): any[] {
        if (this.state.lastMutationType === 'inversion') return invertPhrase(notes);
        if (this.state.lastMutationType === 'retrograde') return retrogradePhrase(notes);
        if (this.state.lastMutationType === 'jitter') return applyRhythmicJitter(notes, this.seed + this.axiomStartEpoch);
        return notes;
    }
  
    private renderRiffBass(chord: GhostChord, epoch: number): FractalEvent[] {
      const root = chord.rootNote - 12 + this.currentTransposition;
      const barInRiff = epoch % 4;
      const riff = [ [{ t: 0, n: root }, { t: 4, n: root }, { t: 8, n: root + 7 }], [{ t: 0, n: root }, { t: 6, n: root + 7 }, { t: 9, n: root + 10 }], [{ t: 0, n: root + 7 }, { t: 4, n: root + 5 }, { t: 8, n: root }], [{ t: 0, n: root }, { t: 4, n: root + 3 }, { t: 8, n: root + 4 }] ];
      return riff[barInRiff].map(p => ({ type: 'bass', note: this.constrainBassOctave(p.n), time: p.t * TICK_TO_BEAT, duration: 4 * TICK_TO_BEAT, weight: 0.8, technique: 'pick', dynamics: 'mf', phrasing: 'legato' }));
    }
  
    private constrainBassOctave(note: number): number { let n = note; while (n > 47) n -= 12; while (n < 31) n += 12; return n; }
    private constrainAccompanimentOctave(note: number): number { let n = note; while (n > 71) n -= 12; while (n < 48) n += 12; return n; }
  }
