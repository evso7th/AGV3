/**
 * @fileOverview Dark Foundry Brain V15.4 — "Industrial Monolith Edition".
 * #ЗАЧЕМ: Трансформация Dark Trance в тяжелый индустриальный звук (Black Sabbath logic).
 * #ЧТО: Монолитный унисон баса и пэдов, усиленные барабаны и 65% плотность.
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
import { ShadowBassist } from './shadow-bassist';
import { applyStopTimeGate } from './classic-blues-style';
import {
    getFoundryStyleProfile,
    wrapFoundryNote,
    isFoundryStopTimeBar,
    renderFoundryStyledDrums,
    renderFoundryUnisonRiff,
    renderFoundryBass,
    renderFoundryArpeggio,
    renderFoundryFallbackMelody,
    renderFoundryHarmony,
    type FoundryStyleProfile,
} from './foundry-styles';

class SeededRNG {
  private state: number;
  constructor(seed: number) { this.state = seed; }
  next(): number {
    this.state = (this.state * 1664525 + 1013904223) % Math.pow(2, 32);
    return this.state / Math.pow(2, 32);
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

    private cloudAxioms: any[] = [];
    private activeAnchorId: string | null = null;
    private sessionAnchorId: string | null = null; 
    
    private currentTheme: { phrase: any[], id: string } | null = null;
    private currentAxiomMaxTick: number = 0;
    private currentBassTheme: { phrase: any[], id: string } | null = null;
    private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];
    
    private currentTrackName: string = 'Foundry Pulse';
    private currentNativeRoot: number | null = null;
    private currentPreferredInstrument: string | null = null;
    private soloistBusyUntilBar: number = -1;
    private sessionAxiomHistory: string[] = [];
    
    private readonly MELODY_CEILING = 71;

    constructor(seed: number, mood: Mood, genre: Genre, useHeritage: boolean = true) {
        this.seed = seed;
        this.mood = mood;
        this.genre = genre || 'foundry';
        this.useHeritage = useHeritage;
        this.rng = new SeededRNG(seed);
        this.currentAccompAxioms = [];
        this.currentAxiomMaxTick = 0;
    }

    public updateCloudAxioms(axioms: any[], activeAnchorId?: string | null, useHeritage?: boolean, axiomHistory?: string[]) {
        this.cloudAxioms = axioms || [];
        if (activeAnchorId !== undefined) this.activeAnchorId = activeAnchorId;
        if (useHeritage !== undefined) this.useHeritage = useHeritage;
        if (axiomHistory !== undefined) this.sessionAxiomHistory = axiomHistory || [];
        if (this.cloudAxioms.length > 0 && this.useHeritage) this.soloistBusyUntilBar = -1;
    }

    private wrapMelody(midi: number, profile?: FoundryStyleProfile): number {
        return wrapFoundryNote(midi, profile || getFoundryStyleProfile(this.mood));
    }

    private getMosaicIndex(epoch: number, totalBars: number): number {
        if (totalBars <= 0) return 0;
        const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
        return (epoch + startOffset) % totalBars;
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): void {
        if (!this.useHeritage || this.cloudAxioms.length === 0) return;

        const poolToUse = this.cloudAxioms.filter(ax => ax && ax.ignored !== true);
        let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        
        let filteredPool = effectiveAnchor 
            ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => {
                const axGenres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map(g => String(g).toLowerCase());
                return axGenres.some(g => ['foundry', 'trance', 'industrial'].includes(g));
            });

        if (filteredPool.length > 0) {
            let basePool = filteredPool.filter(ax => String(ax.role || '').toLowerCase() === 'melody');
            if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role && String(ax.role || '').toLowerCase().includes('accomp'));

            if (basePool.length > 0) {
                if (!effectiveAnchor) {
                    const first = basePool[calculateMusiNum(this.seed, 13, 0, basePool.length)];
                    this.sessionAnchorId = normalizeStr(first.compositionId);
                    effectiveAnchor = this.sessionAnchorId;
                    filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
                }

                const selected = filteredPool.find(ax => !this.sessionAxiomHistory.includes(ax.id)) || filteredPool[0];

                if (selected) {
                    this.sessionAxiomHistory.push(selected.id);
                    this.currentTrackName = selected.compositionId;
                    this.currentNativeRoot = keyToMidiRoot(selected.nativeKey);
                    this.currentPreferredInstrument = selected.preferredInstrument || null;
                    
                    const cid = normalizeStr(selected.compositionId);
                    const mPhrase = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
                    this.currentTheme = { phrase: mPhrase, id: selected.id };

                    const actualBars = this.phraseBarCount(mPhrase);
                    
                    const bass = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                    if (bass) this.currentBassTheme = { phrase: decompressCompactPhrase(bass.phrase), id: bass.id };

                    this.currentAccompAxioms = poolToUse.filter(ax => ax.role && (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => ({
                        phrase: decompressCompactPhrase(ax.phrase), role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument
                    }));

                    this.currentAxiomMaxTick = actualBars * TICKS_PER_BAR;
                    this.soloistBusyUntilBar = epoch + 4; 
                }
            }
        }
    }

    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;
        const profile = getFoundryStyleProfile(this.mood);
        if (epoch >= this.soloistBusyUntilBar) this.selectNextAxiom(navInfo, dna, epoch);

        // Следуем за реальной гармонической сеткой (не замораживаем на одном currentNativeRoot).
        const resChord = { ...currentChord };
        const events: FractalEvent[] = [];
        const instrumentOverrides: Partial<InstrumentHints> = {};

        const totalTrackBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const mosaicBar = this.getMosaicIndex(epoch, totalTrackBars);
        const isUnisonLock = tension >= profile.unisonThreshold;
        const isStopTime = isFoundryStopTimeBar(epoch, tension, profile);

        if (hints.drums) events.push(...renderFoundryStyledDrums(epoch, tension, profile, this.seed));

        let accompEvents: FractalEvent[] = [];
        let pianoHeritageCount = 0;

        if (isUnisonLock) {
            // Жёсткий унисонный замок: бас + аккомпанемент бьют один рифф (Kromagon / X-Dream / The Delta / пики Zenon)
            const riff = renderFoundryUnisonRiff(epoch, resChord, tension, profile, (n) => this.constrainBassOctave(n), this.seed);
            if (hints.accompaniment) {
                instrumentOverrides.accompaniment = profile.accompUnisonTimbre;
                accompEvents.push(...riff.accomp);
            }
            if (hints.bass) {
                events.push(...riff.bass);
            }
            // Сохраняем piano-аксиомы, если есть
            this.currentAccompAxioms.forEach(ax => {
                const role = String(ax.role || '').toLowerCase();
                if (role.includes('piano') && hints.pianoAccompaniment) {
                    const layer = this.renderHeritageLayer(resChord, epoch, ax.phrase, 'pianoAccompaniment', tension, mosaicBar, profile);
                    accompEvents.push(...layer);
                    pianoHeritageCount += layer.length;
                }
            });
        } else {
            if (this.rng.next() <= profile.accompBarChance) {
                this.currentAccompAxioms.forEach(ax => {
                    const role = String(ax.role || '').toLowerCase();
                    let target: InstrumentPart | null = role.includes('piano') ? 'pianoAccompaniment' : (role.includes('accomp') ? 'accompaniment' : null);
                    if (target && (hints as any)[target]) {
                        const layer = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, mosaicBar, profile);
                        accompEvents.push(...layer);
                        if (target === 'pianoAccompaniment') pianoHeritageCount += layer.length;
                        if (ax.preferredInstrument) instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, 'foundry');
                    }
                });
            }
            // Если нет аксиомного аккомпанемента — мягкий унисонный каркас вместо вялого пэда
            if (accompEvents.filter(e => e.type === 'accompaniment').length === 0 && hints.accompaniment) {
                const riff = renderFoundryUnisonRiff(epoch, resChord, tension, profile, (n) => this.constrainBassOctave(n), this.seed);
                instrumentOverrides.accompaniment = profile.accompUnisonTimbre;
                accompEvents.push(...riff.accomp);
            }

            if (hints.bass) {
                const hBass = this.currentBassTheme ? this.renderHeritageBass(epoch, resChord, tension, mosaicBar) : [];
                const gBass = renderFoundryBass(epoch, resChord, tension, profile, (n) => this.constrainBassOctave(n));
                const finalBass = ShadowBassist.render(accompEvents, hBass, gBass, (n) => this.constrainBassOctave(n), navInfo, resChord.rootNote, 'foundry');
                events.push(...finalBass);
            }
        }

        // Трансовые арпеджио поверх (если piano-аксиома не перегружает слой)
        if (hints.pianoAccompaniment && pianoHeritageCount < 3) {
            accompEvents.push(...renderFoundryArpeggio(epoch, resChord, tension, profile, this.seed));
        }

        events.push(...accompEvents);

        if (hints.melody) {
            const rawMelodyTimbre = this.currentPreferredInstrument
                || (tension > 0.68 ? profile.melodyPeakTimbre : profile.melodyDefaultTimbre);
            instrumentOverrides.melody = resolveSemanticTimbre(rawMelodyTimbre, tension, 'melody', 'foundry');

            const melodyEvents = this.currentTheme
                ? this.renderHeritageMelody(epoch, resChord, tension, mosaicBar, profile)
                : [];
            if (melodyEvents.length > 0) {
                events.push(...melodyEvents);
            } else {
                events.push(...renderFoundryFallbackMelody(epoch, resChord, tension, profile, this.seed));
            }
        }

        if (hints.harmony) {
            const harmonyRes = renderFoundryHarmony(epoch, resChord, tension, profile, this.seed);
            if (harmonyRes) {
                instrumentOverrides.harmony = harmonyRes.timbre;
                events.push(...harmonyRes.events);
            }
        }

        events.push(...this.renderAtmosphericEvents(epoch, tension));

        const finalEvents = isStopTime ? applyStopTimeGate(events, 2.85) : events;

        return {
            events: finalEvents,
            tension,
            trackName: this.currentTrackName,
            instrumentOverrides,
            activeAxioms: { ensemble: profile.label }
        };
    }

    private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, mosaicBar: number, profile?: FoundryStyleProfile): FractalEvent[] {
        if (!this.currentTheme) return [];
        const p = profile || getFoundryStyleProfile(this.mood);
        const localBarCount = this.phraseBarCount(this.currentTheme.phrase);
        const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;
        return this.currentTheme.phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type: 'melody',
            note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0), p),
            time: (n.t - offset) * TICK_TO_BEAT,
            duration: Math.max(0.18, n.d * TICK_TO_BEAT),
            weight: 0.96 + tension * 0.08,
            technique: (n.tech || 'pick') as Technique,
            dynamics: 'f' as Dynamics,
            phrasing: (n.phrasing || 'legato') as Phrasing,
            params: { attack: p.melodyAttack, release: p.melodyRelease }
        }));
    }

    private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, mosaicBar: number): FractalEvent[] {
        if (!this.currentBassTheme) return [];
        const localBarCount = this.phraseBarCount(this.currentBassTheme.phrase);
        const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;
        return this.currentBassTheme.phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
            type: 'bass',
            note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: (n.t - offset) * TICK_TO_BEAT,
            duration: n.d * TICK_TO_BEAT,
            weight: 1.0,
            technique: 'pulse' as Technique,
            dynamics: 'f' as Dynamics,
            phrasing: 'staccato' as Phrasing,
            params: { attack: 0.008, drive: getFoundryStyleProfile(this.mood).bassDrive }
        }));
    }

    private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, mosaicBar: number, profile?: FoundryStyleProfile): FractalEvent[] {
        if (!phrase || phrase.length === 0) return [];
        const p = profile || getFoundryStyleProfile(this.mood);
        const localBarCount = this.phraseBarCount(phrase);
        const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;

        return phrase.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => {
            const tickInBar = n.t - offset;
            const isGolden = [0, 3, 6, 9].includes(tickInBar);

            // Бережно сохраняем синкопы аксиом (вместо старого отсева 75% на пиках tension).
            if (!isGolden && this.rng.next() > p.accompKeepProb) return null;

            return {
                type,
                note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0), p),
                time: tickInBar * TICK_TO_BEAT,
                duration: Math.max(0.18, n.d * TICK_TO_BEAT),
                weight: 0.72,
                technique: 'hit' as Technique,
                dynamics: 'mf' as Dynamics,
                phrasing: 'legato' as Phrasing
            };
        }).filter(Boolean) as FractalEvent[];
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        if (this.rng.chance(48)) {
            events.push({
                type: 'sfx' as any, note: 60, time: this.rng.next() * 3, duration: 4.0, weight: 0.9, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato',
                params: { rules: { categories: [
                    { name: 'metal', weight: 0.34 },
                    { name: 'laser', weight: 0.32 },
                    { name: 'texture', weight: 0.20 },
                    { name: 'glass', weight: 0.11 },
                    { name: 'voice', weight: 0.03 }
                ] } }
            });
        }
        if (this.rng.chance(85)) { // Повышено с 70
            events.push({
                type: 'sparkles' as any, note: 60, time: this.rng.next() * 3.5, duration: 4.0, weight: 0.8, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato'
            });
        }
        return events;
    }

    private phraseBarCount(phrase: any[]): number { 
        if (!phrase || phrase.length === 0) return 4;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        return Math.max(1, Math.ceil((maxT + 1) / TICKS_PER_BAR)); 
    }

    private constrainBassOctave(n: number): number { 
        let v = n; 
        if (!isFinite(v) || isNaN(v)) return 36;
        while (v > 47) v -= 12; 
        while (v < 31) v += 12; 
        return v; 
    }
}
