/**
 * @fileOverview Dark Foundry Brain V14.0 — "Shadow Bassist Protocol".
 * #ЗАЧЕМ: Внедрение иерархии баса: Унисон > DNA > Gen.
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
import { ShadowBassist } from './shadow-bassist';

class SeededRNG {
  private state: number;
  constructor(seed: number) { this.state = seed; }
  next(): number { this.state = (this.state * 1664525 + 1013904223) % 2 ** 32; return this.state / 2 ** 32; }
  nextInt(max: number): number { if (max <= 0) return 0; return Math.floor(this.next() * max); }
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
    
    private currentTheme: { phrase: any[], startBar: number, endBar: number, id: string, offsets: number[] } | null = null;
    private currentBassTheme: { phrase: any[], startBar: number, endBar: number, id: string, offsets: number[] } | null = null;
    private currentAccompAxioms: { phrase: any[], role: string, id: string, offsets: number[] }[] = [];
    
    private currentTrackName: string = 'Algorithmic';
    private currentNativeRoot: number | null = null;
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
        this.rng = new SeededRNG(seed);
    }

    private wrapMelody(midi: number): number {
        let v = midi; if (!isFinite(v)) return 60;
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
        if (this.cloudAxioms.length > 0 && this.useHeritage) this.soloistBusyUntilBar = -1;
    }

    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;
        const kit = DRUM_KITS.foundry[this.mood as any] || DRUM_KITS.foundry.melancholic;

        if (epoch % 4 === 0) {
            const roll = calculateMusiNum(epoch, 29, this.seed, 100);
            if (roll < 60) this.currentMutationType = 'none';
            else this.currentMutationType = 'retrograde';
        }

        if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

        const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
        const resChord = { ...currentChord, rootNote: resRoot };
        const events: FractalEvent[] = [];

        if (hints.drums) events.push(...this.renderFoundryDrums(epoch, tension, kit));
        if (hints.sfx) events.push(...this.renderIndustrialSfx(epoch, tension));
        if (hints.sparkles) events.push(...this.renderIndustrialSparkles(epoch, tension));

        // --- 1. ACCOMPANIMENT (RENDER FIRST) ---
        let allAccompEvents: FractalEvent[] = [];
        const usedTargetLayers = new Set<string>();
        this.currentAccompAxioms.forEach(ax => {
            const role = ax.role.toLowerCase();
            let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : null);
            if (target && (hints as any)[target] && !usedTargetLayers.has(target) && ax.offsets.length > 0) {
                const idx = (epoch - this.axiomStartEpoch) % ax.offsets.length;
                allAccompEvents.push(...this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, ax.offsets[idx]));
                usedTargetLayers.add(target);
            }
        });
        
        if (hints.accompaniment && !usedTargetLayers.has('accompaniment')) {
            allAccompEvents.push(...this.renderIndustrialPowerPad(epoch, resChord, tension)); 
        }
        events.push(...allAccompEvents);

        // --- 2. BASS (SHADOW BASSIST) ---
        if (hints.bass) {
            // Potential Heritage
            let heritageBass: FractalEvent[] = [];
            if (this.currentBassTheme && this.currentBassTheme.offsets.length > 0) {
                const idx = (epoch - this.axiomStartEpoch) % this.currentBassTheme.offsets.length;
                heritageBass = this.renderHeritageBass(epoch, resChord, tension, this.currentBassTheme.offsets[idx]);
            }

            // Potential Generative
            const genBass = this.renderRollingBass(epoch, resChord, tension);

            // Decision
            const finalBass = ShadowBassist.render(allAccompEvents, heritageBass, genBass, (n) => this.constrainBassOctave(n));
            events.push(...finalBass);
        }

        // --- 3. MELODY ---
        if (hints.melody) {
            let m: FractalEvent[] = [];
            if (this.currentTheme && this.currentTheme.offsets.length > 0) {
                const idx = (epoch - this.axiomStartEpoch) % this.currentTheme.offsets.length;
                m = this.renderHeritageMelody(epoch, resChord, tension, this.currentTheme.offsets[idx]);
            }
            if (m.length === 0) m = this.renderGapFiller(epoch, resChord, tension);
            events.push(...m); 
        }

        return { events, tension, trackName: this.currentTrackName };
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
                const selected = basePool[this.rng.nextInt(basePool.length)];
                if (selected) {
                    this.currentTrackName = selected.compositionId;
                    this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                    const findOffsets = (phrase: any[]) => Array.from(new Set(phrase.map(n => Math.floor(n.t / TICKS_PER_BAR)))).sort((a,b) => a-b);
                    const cid = normalizeStr(selected.compositionId);
                    
                    const bass = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                    if (bass) {
                        const p = decompressCompactPhrase(bass.phrase);
                        this.currentBassTheme = { phrase: p, startBar: epoch, endBar: epoch + (selected.bars || 4), id: bass.id, offsets: findOffsets(p) };
                    }
                    this.currentAccompAxioms = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => {
                        const p = decompressCompactPhrase(ax.phrase);
                        return { phrase: p, role: ax.role, id: ax.id, offsets: findOffsets(p) };
                    });
                    const mPhrase = decompressCompactPhrase(selected.phrase);
                    this.currentTheme = { phrase: mPhrase, startBar: epoch, endBar: epoch + (selected.bars || 4), id: selected.id, offsets: findOffsets(mPhrase) };
                    this.axiomStartEpoch = epoch;
                    this.soloistBusyUntilBar = epoch + (selected.bars || 4);
                }
            }
        }
    }

    private renderIndustrialSfx(epoch: number, tension: number): FractalEvent[] {
      const prob = 0.3 + (tension * 0.3);
      if (calculateMusiNum(epoch, 41, this.seed, 100) / 100 > prob) return [];
      return [{
        type: 'sfx', note: 60, time: calculateMusiNum(epoch, 5, this.seed, 4), duration: 1.5, weight: 0.8,
        technique: 'hit', dynamics: 'mf', phrasing: 'staccato',
        params: { category: 'laser' }
      }];
    }

    private renderIndustrialSparkles(epoch: number, tension: number): FractalEvent[] {
      const prob = 0.25 + (tension * 0.25);
      if (calculateMusiNum(epoch, 43, this.seed, 100) / 100 > prob) return [];
      return [{
        type: 'sparkle', note: 60, time: calculateMusiNum(epoch, 9, this.seed, 4), duration: 1.0, weight: 0.7,
        technique: 'hit', dynamics: 'p', phrasing: 'legato'
      }];
    }

    private renderFoundryDrums(epoch: number, tension: number, kit: any): FractalEvent[] {
        const events: FractalEvent[] = [];
        const kickSample = kit.kick[0];
        [0, 3, 6, 9].forEach(t => events.push({ type: kickSample as any, note: 36, time: t * TICK_TO_BEAT, duration: 0.1, weight: 1.4, technique: 'hit', dynamics: 'ff', phrasing: 'staccato' }));
        [3, 9].forEach(t => events.push({ type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.1, weight: 1.3, technique: 'hit', dynamics: 'f', phrasing: 'staccato' }));
        return events;
    }

    private renderRollingBass(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = this.constrainBassOctave(chord.rootNote - 12);
        return [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].map(t => ({ type: 'bass', note: root, time: t * TICK_TO_BEAT, duration: 0.8 * TICK_TO_BEAT, weight: 0.75, technique: 'pulse', dynamics: 'f', phrasing: 'detached', params: { drive: 0.4 } }));
    }

    private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12; const scale = [0, 3, 7, 10]; 
        return [0, 3, 6, 9].map(t => ({ type: 'melody', note: this.wrapMelody(root + scale[this.rng.nextInt(scale.length)]), time: t * TICK_TO_BEAT, duration: 0.4 * TICK_TO_BEAT, weight: 1.2, technique: 'pick', dynamics: 'f', phrasing: 'staccato' }));
    }

    private renderIndustrialPowerPad(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
        const root = chord.rootNote + 12; const intervals = [0, 7, 12]; const events: FractalEvent[] = [];
        [0, 6].forEach(t => { intervals.forEach(interval => { events.push({ type: 'accompaniment', note: this.construinAccompanimentOctave(root + interval), time: t * TICK_TO_BEAT, duration: 5.5 * TICK_TO_BEAT, weight: 0.75, technique: 'swell', dynamics: 'mf', phrasing: 'legato', params: { drive: 0.7 } }); }); });
        return events;
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, targetOffsetBar: number): FractalEvent[] {
        const offset = targetOffsetBar * TICKS_PER_BAR;
        return this.currentBassTheme!.phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({ type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)), time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'pulse', dynamics: 'mf', phrasing: 'legato' }));
    }

    private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, targetOffsetBar: number): FractalEvent[] {
        const offset = targetOffsetBar * TICKS_PER_BAR;
        return this.currentTheme!.phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({ type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)), time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 1.1, technique: 'pick', dynamics: 'f', phrasing: 'legato' }));
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, targetOffsetBar: number): FractalEvent[] {
        const offset = targetOffsetBar * TICKS_PER_BAR;
        return phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({ type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)), time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'swell', dynamics: 'mf', phrasing: 'legato' }));
    }

    private constrainBassOctave(note: number): number { let v = note; if(!isFinite(v)) return 36; while (v > 47) v -= 12; while (v < 28) v += 12; return v; }
    private construinAccompanimentOctave(note: number): number { let v = note; if(!isFinite(v)) return 60; while (v > 71) v -= 12; while (v < 48) v += 12; return v; }
}
