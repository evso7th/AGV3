/**
 * @fileOverview Dark Foundry Brain V10.9 — "Absolute Continuity".
 * #ЗАЧЕМ: ПЛАН №1282. Исключение тишины в наследии через Density-Aware Offset Mapping.
 */

import type {
    FractalEvent,
    GhostChord,
    Mood,
    SuiteDNA,
    NavigationInfo,
    InstrumentHints,
    InstrumentPart,
    Genre,
    Technique
} from '@/types/music';
import {
    calculateMusiNum,
    DEGREE_TO_SEMITONE,
    decompressCompactPhrase,
    resolveSemanticTimbre,
    mergeIdenticalNotes,
    keyToMidiRoot,
    normalizeStr,
    TICKS_PER_BAR,
    TICK_TO_BEAT,
    invertPhrase,
    retrogradePhrase,
    applyRhythmicJitter
} from './music-theory';
import { DRUM_KITS } from './assets/drum-kits';

class SeededRNG {
  private state: number;
  constructor(seed: number) { this.state = seed; }
  next(): number {
    this.state = (this.state * 1664525 + 1013904223) % 2 ** 32;
    return this.state / 2 ** 32;
  }
  nextInt(max: number): number { 
      if (max <= 0) return 0;
      return Math.floor(this.next() * max); 
  }
  chance(p: number): boolean { return this.next() < p / 100; }
}

export class DarkFoundryBrain {
    private seed: number;
    private mood: Mood;
    private genre: Genre;
    private rng: SeededRNG;
    private useHeritage: boolean;
    private isImprovising: boolean = false;

    private cloudAxioms: any[] = [];
    private activeAnchorId: string | null = null;
    private sessionAnchorId: string | null = null; 
    
    private currentTheme: { phrase: any[], startBar: number, endBar: number, id: string } | null = null;
    private currentAxiomMaxTick: number = 0;
    private currentBassTheme: { phrase: any[], startBar: number, endBar: number, id: string } | null = null;
    private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];
    
    private currentTrackName: string = 'Algorithmic';
    private currentNativeRoot: number | null = null;
    private soloistBusyUntilBar: number = -1;
    private currentMutationType: string = 'none';
    private microTransposition: number = 0;
    private sessionAxiomHistory: string[] = [];
    
    private readonly MELODY_CEILING = 71;
    private readonly GOLDEN_TICKS = [0, 3, 6, 9];

    constructor(seed: number, mood: Mood, genre: Genre, useHeritage: boolean = true) {
        this.seed = seed;
        this.mood = mood;
        this.genre = genre;
        this.useHeritage = useHeritage;
        this.rng = new SeededRNG(seed);
    }

    private isGolden(tick: number): boolean {
        const relT = ((tick % TICKS_PER_BAR) + TICKS_PER_BAR) % TICKS_PER_BAR;
        return this.GOLDEN_TICKS.some(gt => Math.abs(relT - gt) < 0.1);
    }

    private wrapMelody(midi: number): number {
        let v = midi;
        if (!isFinite(v)) return 60;
        while (v > this.MELODY_CEILING) v -= 12;
        return v;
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
        this.cloudAxioms = axioms || [];
        if (activeAnchorId !== undefined) this.activeAnchorId = activeAnchorId;
        if (useHeritage !== undefined) this.useHeritage = useHeritage;
        if (this.isImprovising !== undefined) this.isImprovising = isImprovising;
        if (axiomHistory !== undefined) this.sessionAxiomHistory = axiomHistory;
        if (this.cloudAxioms.length > 0 && this.useHeritage) this.soloistBusyUntilBar = -1;
    }

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number): number {
        if (totalBars <= 0) return 0;
        const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
        if (this.isImprovising) return calculateMusiNum(epoch + startOffset, 7, this.seed, totalBars);
        const barsElapsed = epoch - startEpoch;
        return Math.abs(barsElapsed + startOffset) % totalBars;
    }

    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;
        const kit = DRUM_KITS.foundry[this.mood as any] || DRUM_KITS.foundry.melancholic;

        if (epoch % 4 === 0) {
            const roll = calculateMusiNum(epoch, 29, this.seed, 100);
            if (roll < 30) this.currentMutationType = 'none';
            else if (roll < 60) this.currentMutationType = 'retrograde';
            else this.currentMutationType = 'jitter';
        }

        if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

        const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
        const resChord = { ...currentChord, rootNote: resRoot };
        
        const events: FractalEvent[] = [];
        const ensembleAnchor = this.currentTheme ? this.currentTheme.startBar : epoch;

        let allAccompEvents: FractalEvent[] = [];
        const usedTargetLayers = new Set<string>();
        
        this.currentAccompAxioms.forEach(ax => {
            const role = ax.role.toLowerCase();
            let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('harmony') ? 'harmony' : (role.includes('accomp') ? 'accompaniment' : null));
            if (target && (hints as any)[target] && !usedTargetLayers.has(target)) {
                const availableOffsets = Array.from(new Set(ax.phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
                if (availableOffsets.length > 0) {
                    const mosaicIdx = this.getMosaicIndex(epoch, ensembleAnchor, availableOffsets.length, tension);
                    let renders = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, availableOffsets[mosaicIdx]);
                    allAccompEvents.push(...renders);
                    usedTargetLayers.add(target);
                }
            }
        });
        
        if (hints.accompaniment && !usedTargetLayers.has('accompaniment')) {
            allAccompEvents.push(...this.renderIndustrialPowerPad(epoch, resChord, tension)); 
        }

        let bassEvents: FractalEvent[] = [];
        if (hints.bass) {
            if (allAccompEvents.length > 0) {
                bassEvents = this.renderUnisonBass(allAccompEvents);
            } else if (this.currentBassTheme && epoch < this.currentBassTheme.endBar) {
                const availableOffsets = Array.from(new Set(this.currentBassTheme.phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
                if (availableOffsets.length > 0) {
                    const mosaicIdx = this.getMosaicIndex(epoch, ensembleAnchor, availableOffsets.length, tension);
                    bassEvents = this.renderHeritageBass(epoch, resChord, tension, availableOffsets[mosaicIdx]);
                }
            } else {
                bassEvents = this.renderRollingBass(epoch, resChord, tension);
            }
        }

        events.push(...allAccompEvents.flatMap(e => this.rippleLongNote(e, resChord)));
        events.push(...bassEvents.flatMap(e => this.rippleLongNote(e, resChord)));

        if (hints.drums) {
            events.push(...this.renderFoundryDrums(epoch, tension, kit));
        }

        if (hints.melody) {
            let melodyEvents: FractalEvent[] = [];
            if (this.currentTheme && epoch < this.currentTheme.endBar) {
                const availableOffsets = Array.from(new Set(this.currentTheme.phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
                if (availableOffsets.length > 0) {
                    const mosaicIdx = this.getMosaicIndex(epoch, ensembleAnchor, availableOffsets.length, tension);
                    melodyEvents = this.renderHeritageMelody(epoch, resChord, tension, availableOffsets[mosaicIdx]);
                }
            }
            if (melodyEvents.length === 0) {
                melodyEvents.push(...this.renderGapFiller(epoch, resChord, tension));
            }
            events.push(...melodyEvents.flatMap(e => this.rippleLongNote(e, resChord))); 
        }

        return {
            events, tension, beautyScore: 0.95,
            trackName: this.currentTrackName,
            mutationType: this.currentMutationType,
            activeAxioms: { melody: this.currentTheme ? this.currentTheme.id : 'Mincer Protocol', ensemble: 'Unison Monolith' },
            narrative: `Foundry Evolution: ${this.currentTrackName}`
        };
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
        this.currentTheme = null; this.currentBassTheme = null; this.currentAccompAxioms = [];
        if (!this.useHeritage || this.cloudAxioms.length === 0) return;
        const poolToUse = this.cloudAxioms.filter(ax => ax.ignored !== true);
        let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        const filteredPool = effectiveAnchor ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).includes('trance') || (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).includes('foundry'));
        if (filteredPool.length > 0) {
            const basePool = filteredPool.filter(ax => ax.role === 'melody');
            if (basePool.length > 0) {
                const availableOffsets = Array.from(new Set(basePool.map(ax => ax.barOffset || 0))).sort((a,b) => a-b);
                if (availableOffsets.length > 0) {
                    const mosaicIdx = this.getMosaicIndex(epoch, 0, availableOffsets.length, 0.5);
                    const targetOffset = availableOffsets[mosaicIdx];
                    const freshLicks = basePool.filter(ax => (ax.barOffset || 0) === targetOffset && !this.sessionAxiomHistory.includes(ax.id));
                    const selected = freshLicks.length > 0 ? freshLicks[this.rng.nextInt(freshLicks.length)] : basePool[this.rng.nextInt(basePool.length)];
                    if (selected) {
                        this.currentTrackName = selected.compositionId;
                        this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                        const cid = normalizeStr(selected.compositionId);
                        const bass = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                        if (bass) this.currentBassTheme = { phrase: decompressCompactPhrase(bass.phrase), startBar: epoch, endBar: epoch + (selected.bars || 4), id: bass.id };
                        this.currentAccompAxioms = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => ({ phrase: decompressCompactPhrase(ax.phrase), role: ax.role, id: ax.id }));
                        this.currentTheme = { phrase: decompressCompactPhrase(selected.phrase), startBar: epoch, endBar: epoch + (selected.bars || 4), id: selected.id };
                        this.soloistBusyUntilBar = epoch + (selected.bars || 4);
                    }
                }
            }
        }
    }

    private renderFoundryDrums(epoch: number, tension: number, kit: any): FractalEvent[] {
        const events: FractalEvent[] = [];
        const kickSample = kit.kick[0];
        [0, 3, 6, 9].forEach(t => events.push({ 
            type: kickSample as any, note: 36, time: t * TICK_TO_BEAT, duration: 0.1, 
            weight: 1.4, technique: 'hit', dynamics: 'ff', phrasing: 'staccato' 
        }));
        [3, 9].forEach(t => events.push({ 
            type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, 
            weight: 1.3, technique: 'hit', dynamics: 'f', phrasing: 'staccato' 
        }));
        return events;
    }

    private renderRollingBass(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = this.constrainBassOctave(chord.rootNote - 12);
        return [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].map(t => ({
            type: 'bass', note: root, time: t * TICK_TO_BEAT, duration: 0.8 * TICK_TO_BEAT,
            weight: 0.75, technique: 'pulse', dynamics: 'f', phrasing: 'detached', params: { drive: 0.4 }
        }));
    }

    private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12;
        const scale = [0, 3, 7, 10]; 
        return [0, 3, 6, 9].map(t => ({
            type: 'melody', note: this.wrapMelody(root + scale[this.rng.nextInt(scale.length)]),
            time: t * TICK_TO_BEAT, duration: 0.4 * TICK_TO_BEAT,
            weight: 1.2, technique: 'pick', dynamics: 'f', phrasing: 'staccato'
        }));
    }

    private renderIndustrialPowerPad(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12;
        const intervals = [0, 7, 12]; 
        const events: FractalEvent[] = [];
        [0, 3, 6, 9].forEach(t => {
            intervals.forEach(interval => {
                events.push({
                    type: 'accompaniment', note: this.constrainAccompanimentOctave(root + interval),
                    time: t * TICK_TO_BEAT, duration: 3.2 * TICK_TO_BEAT, weight: 0.75, 
                    technique: 'swell', dynamics: 'mf', phrasing: 'legato', params: { drive: 0.7 }
                });
            });
        });
        return events;
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, targetOffsetBar: number): FractalEvent[] {
        const offset = targetOffsetBar * TICKS_PER_BAR;
        return this.currentBassTheme!.phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'pulse', dynamics: 'mf', phrasing: 'legato'
        }));
    }

    private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, targetOffsetBar: number): FractalEvent[] {
        const offset = targetOffsetBar * TICKS_PER_BAR;
        return this.currentTheme!.phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 1.1, technique: 'pick', dynamics: 'f', phrasing: 'legato'
        }));
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, targetOffsetBar: number): FractalEvent[] {
        const offset = targetOffsetBar * TICKS_PER_BAR;
        return phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'swell', dynamics: 'mf', phrasing: 'legato'
        }));
    }

    private splitIntoPulses(startTick: number, totalDurationTicks: number, midi: number, weight: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        const MAX_BASS_DUR = 3; let remaining = totalDurationTicks; let currentT = startTick;
        while (remaining > 0) {
            const pulseDur = Math.min(remaining, MAX_BASS_DUR);
            events.push({ type: 'bass', note: this.constrainBassOctave(midi), time: currentT * TICK_TO_BEAT, duration: Math.max(0.1, (pulseDur - 0.2)) * TICK_TO_BEAT, weight: weight, technique: 'pulse', dynamics: 'f', phrasing: 'staccato', params: { drive: 0.8 } });
            currentT += MAX_BASS_DUR; remaining -= MAX_BASS_DUR;
        }
        return events;
    }

    private renderUnisonBass(accompEvents: FractalEvent[]): FractalEvent[] {
        const bassEvents: FractalEvent[] = []; const seenTicks = new Set<number>();
        accompEvents.sort((a, b) => a.time - b.time).forEach(ae => {
            if (!seenTicks.has(ae.time)) {
                seenTicks.add(ae.time); const startTick = Math.round(ae.time / TICK_TO_BEAT); const durTicks = Math.round(ae.duration / TICK_TO_BEAT);
                bassEvents.push(...this.splitIntoPulses(startTick, durTicks, ae.note - 12, Math.min(1.2, ae.weight * 1.25)));
            }
        });
        return bassEvents;
    }

    private renderAtmosphericEvents(epoch: number, tension: number, tempo: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        if (this.rng.chance(30)) { 
            events.push({
                type: 'sfx', note: 60, time: this.rng.next() * 3, duration: 4.0, weight: 1.2, technique: 'hit',
                params: { mood: this.mood, genre: this.genre, rules: { categories: [{ name: 'laser', weight: 0.6 }, { name: 'voice', weight: 0.4 }] } }
            });
        }
        return events;
    }

    private rippleLongNote(e: FractalEvent, chord: GhostChord): FractalEvent[] {
        const rawType = Array.isArray(e.type) ? e.type[0] : e.type;
        if (['melody', 'harmony', 'pianoAccompaniment'].includes(rawType)) return [e];
        if (e.duration < 3.5) return [e];
        const rippled: FractalEvent[] = [];
        const isMinor = chord.chordType === 'minor';
        const ripplePool = isMinor ? [0, 3, 7, 8, 10] : [0, 4, 7, 9, 11];
        const numChunks = Math.ceil(e.duration / 1.5);
        const chunkDur = e.duration / numChunks;
        const baseOctaveMidi = Math.floor(e.note / 12) * 12;
        for (let i = 0; i < numChunks; i++) {
          let note: number;
          if (i === 0) note = e.note;
          else {
            const seedOffset = Math.floor(e.time * 12);
            const idx = calculateMusiNum(seedOffset + i, 13, this.seed, ripplePool.length);
            note = baseOctaveMidi + ripplePool[idx];
          }
          rippled.push({ ...e, note, time: e.time + (i * chunkDur), duration: chunkDur * 1.15, params: { ...e.params, attack: i === 0 ? (e.params?.attack || 0.5) : 0.8, release: 2.5 } });
        }
        return rippled;
    }

    private constrainBassOctave(note: number): number { let v = note; if(!isFinite(v)) return 36; while (v > 47) v -= 12; while (v < 28) v += 12; return v; }
    private constrainAccompanimentOctave(note: number): number { let v = note; if(!isFinite(v)) return 60; while (v > 71) v -= 12; while (v < 48) v += 12; return v; }
}
