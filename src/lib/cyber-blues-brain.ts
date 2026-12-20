/**
 * @fileOverview Cyber Blues Brain V46.0 — "Solid Foundation Protocol".
 * #ЗАЧЕМ: Исправление хрипов и заиканий в рок-блюзе.
 * - Отключен Rippling для баса и аккомпанемента.
 * - Принудительный детерминизм через Seeded RNG.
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
import type { Technique, Dynamics, Phrasing } from '@/types/fractal';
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
const VARIETY_KICKS = ['drum_kick_reverb', 'drum_kick_pd20', 'drum_kick_pd23', 'drum_kick_quality'];

export class CyberBluesBrain {
  private config: any;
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
  private soloistRestUntilBar: number = -1;

  private currentTransposition: number = 0;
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
      tempo: 82,
      rootNote: 55,
      genre: genre || 'cyber_blues',
      useHeritage: useHeritage,
      isImprovising: true,
      cloudAxioms: []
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
      return (Math.abs(epoch - startEpoch) + startOffset) % totalBars;
  }

  private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): number | undefined {
      if (!this.config.useHeritage || !this.config.cloudAxioms || this.config.cloudAxioms.length === 0) return undefined;

      const poolToUse = this.config.cloudAxioms.filter((ax: any) => ax && ax.ignored !== true);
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
                      const actualBars = this.phraseBarCount(this.currentAxiom);

                      const cid = normalizeStr(selected.compositionId);
                      const bassSibling = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                      if (bassSibling) this.currentBassAxiom = decompressCompactPhrase(bassSibling.phrase);

                      const accompSiblings = poolToUse.filter(ax => ax.role && (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => ({
                          phrase: decompressCompactPhrase(ax.phrase),
                          role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument
                      }));

                      this.currentAccompAxioms = accompSiblings;
                      
                      this.currentAxiomMaxTick = actualBars * TICKS_PER_BAR;
                      this.axiomStartEpoch = epoch;
                      this.soloistBusyUntilBar = epoch + 4;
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

    if (navInfo.isPartTransition) {
        this.soloistBusyUntilBar = epoch;
        this.currentTransposition = [0, 2, -2, 5, 7, -5][this.random.nextInt(6)];
    }

    if (epoch % 4 === 0) {
        const mutationRand = this.random.next();
        const mutationThreshold = this.config.isImprovising ? 0.9 : 0.65;
        if (mutationRand < mutationThreshold * 0.25) this.state.lastMutationType = 'inversion';
        else if (mutationRand < mutationThreshold * 0.5) this.state.lastMutationType = 'retrograde';
        else if (mutationRand < mutationThreshold * 0.75) this.state.lastMutationType = 'jitter';
        else this.state.lastMutationType = 'none';
    }

    const isSoloistFree = epoch >= this.soloistBusyUntilBar;
    if (isSoloistFree && this.soloistRestUntilBar <= epoch) {
        if (this.random.next() < 0.1 || tension < 0.15) this.soloistRestUntilBar = epoch + 1; 
    }
    const isSoloistResting = epoch < this.soloistRestUntilBar;

    let newBpm: number | undefined;
    if (isSoloistFree && !isSoloistResting) {
        newBpm = this.selectNextAxiom(navInfo, dna, epoch);
    }

    const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
    const resChord = { ...currentChord, rootNote: resRoot };
    const events: FractalEvent[] = [];
    const instrumentOverrides: Partial<InstrumentHints> = {};

    if (hints.drums) events.push(...this.renderHybridDrums(epoch, tension, isSoloistResting));

    const totalTrackBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
    const ensembleAnchor = this.axiomStartEpoch || 0;
    const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, totalTrackBars);

    let accompEvents: FractalEvent[] = [];
    if (this.random.next() <= 0.65) {
        const useMono = this.random.next() < 0.7; 

        this.currentAccompAxioms.forEach((ax, axiomIdx) => {
            const role = ax.role.toLowerCase(); 
            if (role.includes('piano') && this.random.next() > 0.6) return;

            let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : (role.includes('harmony') ? 'harmony' : null));
            if (target && (hints as any)[target]) {
                const layer = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, ensembleAnchor, mosaicBar);
                
                if (useMono && axiomIdx > 0) {
                   const rootOnly = layer.sort((a,b) => a.note - b.note).slice(0, 1);
                   accompEvents.push(...rootOnly);
                } else {
                   accompEvents.push(...layer);
                }

                if (ax.preferredInstrument) instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'cyber_blues');
            }
        });

        if (hints.accompaniment && !accompEvents.some(e => e.type === 'accompaniment')) {
            const powerChords = this.renderPowerChordAccompaniment(epoch, resChord, tension);
            accompEvents.push(...powerChords);
        }
    }
    events.push(...accompEvents);

    if (hints.bass) {
        const hBass = this.currentBassAxiom.length > 0 ? this.renderHeritageBass(epoch, resChord, tension, ensembleAnchor, mosaicBar) : [];
        const gBass = this.renderHeavyRiffBass(resChord, epoch, tension);
        // #ЗАЧЕМ: Убрано дробление баса (Rippling Off) для стабильности лоу-энда.
        const finalBass = ShadowBassist.render(accompEvents, hBass, gBass, (n) => this.constrainBassOctave(n));
        events.push(...finalBass);
        instrumentOverrides.bass = resolveSemanticTimbre('bass_rock_pick', tension, 'bass', 'cyber_blues');
    }

    if (hints.melody && !isSoloistResting) {
        let mEvents: FractalEvent[] = [];
        if (this.currentAxiom.length > 0) {
            mEvents = this.renderHeritageMelody(epoch, resChord, tension, ensembleAnchor, mosaicBar);
        }
        if (mEvents.length === 0) mEvents = this.renderGapFiller(epoch, resChord, tension);
        mEvents.forEach(e => e.pan = -0.15);
        events.push(...mEvents);
        instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument || 'guitar_muffLead', tension, 'melody', 'cyber_blues');
    }

    if (hints.pianoAccompaniment && !accompEvents.some(e => e.type === 'pianoAccompaniment')) {
        const pResult = this.renderVirtuosoPiano(epoch, resChord, tension, events.filter(e => e.type === 'melody'));
        events.push(...pResult.events);
    }

    events.push(...this.renderAtmosphericEvents(epoch, tension));

    return {
        events, tension, trackName: this.currentTrackName, mutationType: this.state.lastMutationType, newBpm, instrumentOverrides,
        activeAxioms: { 
          melody: isSoloistResting ? 'Breath' : this.currentTrackName, 
          ensemble: accompEvents.length > 0 ? 'Shadow Unison' : 'Rock Riff' 
        },
        narrative: `Cyber-Blues Drive: ${this.currentTrackName}`
    };
  }

  private renderPowerChordAccompaniment(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
      const root = chord.rootNote + 12 + this.currentTransposition;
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
      let kickType = 'drum_kick_reso';
      if ((epoch % 16) >= 14) kickType = VARIETY_KICKS[calculateMusiNum(this.seed, 7, epoch, VARIETY_KICKS.length)];
      events.push({ type: kickType as any, note: 36, time: 0, duration: 0.1, weight: 1.05, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing });
      if (tension > 0.6 || this.random.next() < 0.4) events.push({ type: kickType as any, note: 36, time: 6 * TICK_TO_BEAT, duration: 0.1, weight: 0.9, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing });
      [3, 9].forEach(t => events.push({ type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.95, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing }));
      [0, 3, 6, 9].forEach(t => events.push({ type: 'drum_25693__walter_odington__hackney-hat-1', note: 42, time: t * TICK_TO_BEAT, duration: 0.1, weight: 0.35, technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing }));
      if (epoch % 4 === 3 || isSoloistResting) {
          const tomSequence = ['drum_Sonor_Classix_High_Tom', 'drum_Sonor_Classix_Mid_Tom', 'drum_Sonor_Classix_Low_Tom'];
          [9, 10, 11].forEach((t, i) => events.push({ type: tomSequence[i] as any, note: 40, time: t * TICK_TO_BEAT, duration: 0.5, weight: (0.8 + i * 0.1), technique: 'hit' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'staccato' as Phrasing, pan: -0.8 + (i * 0.8) }));
      }
      return events;
  }

  private renderHeavyRiffBass(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
      const root = chord.rootNote - 12 + this.currentTransposition;
      const riff = [{ t: 0, n: root }, { t: 3, n: root }, { t: 6, n: root + 7 }, { t: 9, n: root + 3 }];
      return riff.map(p => ({
          type: 'bass', note: this.constrainBassOctave(p.n), time: p.t * TICK_TO_BEAT, duration: 2.0 * TICK_TO_BEAT,
          weight: 0.95, technique: 'pick' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing, params: { drive: 0.7 }
      }));
  }

  private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
      if (!this.currentAxiom || this.currentAxiom.length === 0) return [];
      let mutated = this.applyMutationLogic(this.currentAxiom, tension, this.seed + ensembleAnchor);
      const localBar = Math.abs(mosaicBar) % this.phraseBarCount(mutated);
      const offset = localBar * TICKS_PER_BAR;
      
      return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => {
          const isGolden = [0, 3, 6, 9].some(gt => Math.abs((n.t - offset) - gt) < 0.1);
          let durationScale = isGolden ? 2.0 : 1.0;

          return {
              type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
              time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT * durationScale, weight: isGolden ? 0.95 : 0.8, 
              technique: 'bn' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing, params: { drive: 0.8 }
          };
      });
  }

  private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
      if (!this.currentBassAxiom || this.currentBassAxiom.length === 0) return [];
      let mutated = this.applyMutationLogic(this.currentBassAxiom, tension, this.seed + ensembleAnchor + 5);
      const localBar = Math.abs(mosaicBar) % this.phraseBarCount(mutated);
      const offset = localBar * TICKS_PER_BAR;
      return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
          type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
          time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'pick' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing, params: { drive: 0.75 }
      }));
  }

  private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
      if (!phrase || phrase.length === 0) return [];
      let mutated = this.applyMutationLogic(phrase, tension, this.seed + ensembleAnchor + 10);
      const localBar = Math.abs(mosaicBar) % this.phraseBarCount(mutated);
      const offset = localBar * TICKS_PER_BAR;

      const isAccomp = type === 'accompaniment' || type === 'harmony' || type === 'pianoAccompaniment';

      return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => {
          const tickInBar = n.t - offset;
          const isGolden = [0, 3, 6, 9].includes(tickInBar);

          if (isAccomp && !isGolden && this.random.next() < 0.5) return null;

          return {
              type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition),
              time: tickInBar * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.7, technique: 'hit' as Technique, 
              dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing, params: { drive: 0.6 }
          };
      }).filter(Boolean) as FractalEvent[];
  }

  private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
      const root = chord.rootNote + 12 + this.currentTransposition;
      const scale = [0, 3, 5, 7, 10];
      return [0, 6].map(t => ({
          type: 'melody', note: this.wrapMelody(root + scale[calculateMusiNum(epoch + t, 11, this.seed, scale.length)]),
          time: t * TICK_TO_BEAT, duration: 1.5 * TICK_TO_BEAT, weight: 0.8, technique: 'bn' as Technique,
          dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing, params: { drive: 0.7 }
      }));
  }

  private renderVirtuosoPiano(epoch: number, chord: GhostChord, tension: number, melodyEvents: FractalEvent[]): { events: FractalEvent[], style: string } {
    const events: FractalEvent[] = [];
    const root = chord.rootNote + 12 + this.currentTransposition;
    if (melodyEvents.length > 0) {
      melodyEvents.forEach((m, i) => {
        if (i % 2 !== 0) return;
        
        const tickInBar = Math.round(m.time / TICK_TO_BEAT);
        const isGolden = [0, 3, 6, 9].includes(tickInBar);
        if (!isGolden && this.random.next() < 0.5) return;

        events.push({
          ...m,
          type: 'pianoAccompaniment',
          note: this.wrapMelody(m.note + (chord.chordType === 'minor' ? 3 : 4)),
          weight: 0.65,
          technique: 'hit' as Technique
        });
      });
      return { events, style: 'Shadow Support' };
    }
    return { events: [], style: 'none' };
  }

  private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
      const events: FractalEvent[] = [];
      if (this.random.next() < 0.20) {
          events.push({
              type: 'sfx' as any, note: 60, time: this.random.next() * 3, duration: 4.0, weight: 1.0, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato',
              params: { rules: { categories: [{ name: 'laser', weight: 0.9 }, { name: 'voice', weight: 0.1 }] } }
          });
      }
      if (this.random.next() < 0.20) {
          events.push({
              type: 'sparkles' as any, note: 60, time: this.random.next() * 3.5, duration: 4.0, weight: 0.8, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato'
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

