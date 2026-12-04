/**
 * @fileOverview Trance Brain V40.2 — "SFX Density Correction".
 * #ЗАЧЕМ: Разряжение плотности SFX в 2 раза (до 0.05) по запросу пользователя.
 * #ЧТО: ПЛАН №1290. Sequential Flow + Texture Injection.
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
  
  private currentTheme: { phrase: any[], startBar: number, endBar: number, id: string, availableOffsets: number[] } | null = null;
  private currentBassTheme: { phrase: any[], startBar: number, endBar: number, id: string, availableOffsets: number[] } | null = null;
  private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string, availableOffsets: number[] }[] = [];

  private soloistBusyUntilBar: number = -1;
  private axiomStartEpoch: number = 0;
  private currentMutationType: string = 'none';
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

  public updateCloudAxioms(axioms: any[], activeAnchorId: string | null, useHeritage: boolean, axiomHistory: string[], selectedCompositionIds?: string[]) {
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

  public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
    const tension = dna.tensionMap?.[epoch] ?? 0.5;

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
    
    // #ЗАЧЕМ: Реставрация SFX и Sparkles.
    if (hints.sfx) events.push(...this.renderAmbientSfx(epoch, tension));
    if (hints.sparkles) events.push(...this.renderAmbientSparkles(epoch, tension));

    if (hints.bass) {
        let b: FractalEvent[] = [];
        if (this.currentBassTheme && epoch < this.currentBassTheme.endBar) {
            const offsets = this.currentBassTheme.availableOffsets;
            if (offsets.length > 0) {
                const idx = (epoch - this.currentBassTheme.startBar) % offsets.length;
                b = this.renderHeritageBass(epoch, resChord, tension, offsets[idx]);
            }
        }
        if (b.length === 0) b = this.renderRollingBass(resChord, epoch, tension);
        events.push(...b);
    }

    this.currentAccompAxioms.forEach(ax => {
        const role = ax.role.toLowerCase();
        let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : (role.includes('harmony') ? 'harmony' : null));
        if (target && (hints as any)[target]) {
            const offsets = ax.availableOffsets;
            if (offsets.length > 0) {
                const idx = (epoch - ensembleAnchor) % offsets.length;
                events.push(...this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, offsets[idx]));
            }
        }
    });

    if (hints.melody) {
        let m: FractalEvent[] = [];
        if (this.currentTheme && epoch < this.currentTheme.endBar) {
            const offsets = this.currentTheme.availableOffsets;
            if (offsets.length > 0) {
                const idx = (epoch - this.currentTheme.startBar) % offsets.length;
                m = this.renderHeritageMelody(epoch, resChord, tension, offsets[idx]);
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
        : poolToUse.filter(ax => (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).some(g => g === 'trance' || g === 'foundry'));

    if (filteredPool.length > 0) {
        const basePool = filteredPool.filter(ax => ax.role === 'melody');
        if (basePool.length > 0) {
            const selected = basePool[this.random.nextInt(basePool.length)];
            if (selected) {
                this.currentTrackName = selected.compositionId;
                this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                const cid = normalizeStr(selected.compositionId);
                const bars = selected.bars || 4;
                const findOffsets = (phrase: any[]) => Array.from(new Set(phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);

                const bass = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                if (bass) {
                    const phrase = decompressCompactPhrase(bass.phrase);
                    this.currentBassTheme = { phrase, startBar: epoch, endBar: epoch + bars, id: bass.id, availableOffsets: findOffsets(phrase) };
                }

                this.currentAccompAxioms = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => {
                    const phrase = decompressCompactPhrase(ax.phrase);
                    return { phrase, role: ax.role, id: ax.id, availableOffsets: findOffsets(phrase) };
                });

                const mPhrase = decompressCompactPhrase(selected.phrase);
                this.currentTheme = { phrase: mPhrase, startBar: epoch, endBar: epoch + bars, id: selected.id, availableOffsets: findOffsets(mPhrase) };
                this.soloistBusyUntilBar = epoch + bars;
            }
        }
    }
  }

  private renderAmbientSfx(epoch: number, tension: number): FractalEvent[] {
    // #ЗАЧЕМ: Снижено с 0.1 до 0.05 по запросу пользователя (разряжено в 2 раза).
    const prob = 0.05;
    if (calculateMusiNum(epoch, 31, this.seed, 100) / 100 > prob) return [];
    return [{
      type: 'sfx', note: 60, time: calculateMusiNum(epoch, 7, this.seed, 4) * TICK_TO_BEAT, duration: 2.0, weight: 0.7,
      technique: 'hit', dynamics: 'p', phrasing: 'legato',
      params: { category: tension > 0.6 ? 'laser' : 'voice' }
    }];
  }

  private renderAmbientSparkles(epoch: number, tension: number): FractalEvent[] {
    const prob = 0.2;
    if (calculateMusiNum(epoch, 37, this.seed, 100) / 100 > prob) return [];
    return [{
      type: 'sparkle', note: 60, time: calculateMusiNum(epoch, 11, this.seed, 4) * TICK_TO_BEAT, duration: 1.5, weight: 0.6,
      technique: 'hit', dynamics: 'p', phrasing: 'legato'
    }];
  }

  private renderGenerativeDrums(epoch: number, tension: number): FractalEvent[] {
    const events: FractalEvent[] = [];
    [0, 3, 6, 9].forEach(t => events.push({ type: 'drum_kick_reso', note: 36, time: t * TICK_TO_BEAT, duration: 0.1, weight: 1.1, technique: 'hit', dynamics: 'f', phrasing: 'staccato' }));
    [3, 9].forEach(t => events.push({ type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.9, technique: 'hit', dynamics: 'mf', phrasing: 'staccato' }));
    return events;
  }

  private renderRollingBass(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
    const root = this.constrainBassOctave(chord.rootNote - 12);
    return [1.5, 4.5, 7.5, 10.5].map(t => ({ type: 'bass', note: root, time: t * TICK_TO_BEAT, duration: 1.2 * TICK_TO_BEAT, weight: 0.8, technique: 'pulse', dynamics: 'mf', phrasing: 'legato' }));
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
        time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'pulse', dynamics: 'mf', phrasing: 'legate' as any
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
}
