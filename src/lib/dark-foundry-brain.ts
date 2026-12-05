/**
 * @fileOverview Dark Foundry Brain V13.1 — "Unified Signature Protocol".
 * #ЗАЧЕМ: Исправление рассинхрона аргументов при обновлении из FractalMusicEngine.
 */

import type {
    FractalEvent,
    GhostChord,
    Mood,
    SuiteDNA,
    NavigationInfo,
    InstrumentHints,
    InstrumentPart,
    Genre
} from '@/types/music';
import type { Technique, Dynamics, Phrasing } from '@/types/fractal';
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

export class DarkFoundryBrain {
    private seed: number;
    private mood: Mood;
    private genre: Genre;
    private rng: SeededRNG;

    private sessionAnchorId: string | null = null;
    private currentTrackName: string = 'Algorithmic';
    
    private currentTheme: { phrase: any[], startBar: number, endBar: number, id: string } | null = null;
    private currentAxiomMaxTick: number = 0;
    private currentBassTheme: { phrase: any[], startBar: number, endBar: number, id: string } | null = null;
    private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];
    
    private soloistBusyUntilBar: number = -1;
    private currentMutationType: string = 'none';
    private sessionAxiomHistory: string[] = [];

    constructor(seed: number, mood: Mood, genre: Genre = 'foundry', useHeritage: boolean = true) {
        this.seed = seed;
        this.mood = mood;
        this.genre = genre;
        this.rng = new SeededRNG(seed);
    }

    /**
     * #ЗАЧЕМ: ПЛАН №1283. Унифицированная сигнатура обновления.
     */
    public updateCloudAxioms(
        axioms: any[], 
        activeAnchorId: string | null, 
        useHeritage: boolean, 
        axiomHistory: string[], 
        selectedCompositionIds?: string[]
    ) {
        this.sessionAxiomHistory = axiomHistory || [];
        if (activeAnchorId !== undefined) this.sessionAnchorId = activeAnchorId;
        if (axioms && axioms.length > 0) {
            this.soloistBusyUntilBar = -1;
        }
    }

    private wrapMelody(midi: number): number {
        let v = midi;
        while (v > 71) v -= 12;
        return v;
    }

    private constrainBassOctave(midi: number): number {
        let note = midi;
        while (note < 28) note += 12;
        while (note > 48) note -= 12;
        return note;
    }

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number): number {
        if (totalBars <= 0) return 0;
        return Math.abs(epoch - startEpoch) % totalBars;
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
        this.currentTheme = null; this.currentBassTheme = null; this.currentAccompAxioms = [];
        const pool = (dna.cloudAxioms || []).filter(ax => ax.ignored !== true);
        if (pool.length === 0) return;

        let effectiveAnchor = dna.activeAnchorId ? normalizeStr(dna.activeAnchorId) : this.sessionAnchorId;
        const filteredPool = effectiveAnchor ? pool.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : pool.filter(ax => (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).some(g => ['trance', 'psybient', 'foundry'].includes(String(g).toLowerCase())));

        if (filteredPool.length > 0) {
            const selected = filteredPool.find(ax => !this.sessionAxiomHistory.includes(ax.id)) || filteredPool[0];
            if (selected) {
                this.sessionAxiomHistory.push(selected.id);
                this.currentTrackName = selected.compositionId;
                const cid = normalizeStr(selected.compositionId);
                const rawPhrase = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
                this.currentTheme = { phrase: rawPhrase, startBar: epoch, endBar: epoch + (selected.bars || 4), id: selected.id };
                this.soloistBusyUntilBar = epoch + (selected.bars || 4);
            }
        }
    }

    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;
        if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

        const resChord = { ...currentChord };
        const events: FractalEvent[] = [];

        if (hints.bass) events.push(...this.renderRollingBass(epoch, resChord, tension));
        if (hints.melody && this.currentTheme) {
            const barOffset = (epoch % 4) * TICKS_PER_BAR;
            const m = this.currentTheme.phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR).map(n => ({
                type: 'melody', note: this.wrapMelody(resChord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
                time: (n.t - barOffset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'hit' as Technique
            }));
            events.push(...m as FractalEvent[]);
        }
        return { events, tension, trackName: this.currentTrackName };
    }

    private renderRollingBass(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = this.constrainBassOctave(chord.rootNote - 12);
        return [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].map(t => ({
            type: 'bass', note: root, time: t * TICK_TO_BEAT, duration: 0.8 * TICK_TO_BEAT,
            weight: 0.75, technique: 'pulse' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
        }));
    }
}
