/**
 * @fileOverview Ambient Brain V140.0 — "Psychedelic Prog-Ambient".
 * #ЗАЧЕМ: Авторский психоделический прог-эмбиент (Shine On / Give Me the Good Earth):
 *         - accompaniment      = широкие пэды и аккорды (фундамент / ландшафт)
 *         - pianoAccompaniment = текучие медленные прог-арпеджио
 *         - melody             = парящая певучая линия (с фолбэком, без агрессивных мутаций)
 *         - harmony            = ТОЛЬКО «перчик»: теневая ритм-гитара (guitarChords / yamahaChords / telecasterChords)
 *         - drums              = почти полная замена ударных на живую ритмическую перкуссию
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
import type { Dynamics, Phrasing, Technique } from '@/types/fractal';
import {
    calculateMusiNum,
    DEGREE_TO_SEMITONE,
    decompressCompactPhrase,
    mergeIdenticalNotes,
    resolveSemanticTimbre,
    TICKS_PER_BAR,
    TICK_TO_BEAT,
    normalizeStr,
    applyRhythmicJitter
} from './music-theory';
import { ShadowBassist } from './shadow-bassist';
import {
    adaptMasterpieceCameo,
    getAmbientStyleProfile,
    renderAmbientArpeggio,
    renderAmbientBass,
    renderAmbientFallbackMelody,
    renderAmbientHarmonySpice,
    renderAmbientMiniSolo,
    renderAmbientPadChords,
    renderAmbientPercussion,
    renderAmbientPianoRun,
    wrapAmbientNote,
    type AmbientStyleProfile
} from './ambient-styles';

export interface AmbientBrainConfig {
    activeAnchorId?: string | null;
    useHeritage?: boolean;
    cloudAxioms?: any[];
    selectedCompositionIds?: string[];
    activeAnchorRoot?: number | null;
    isImprovising?: boolean;
}

export class AmbientBrain {
    private seed: number = 0;
    private mood: Mood = 'calm';
    private genre: Genre = 'ambient';
    private config: AmbientBrainConfig = {};
    private random: { next: () => number; nextInt: (max: number) => number; };

    private sessionAnchorId: string | null = null;
    private currentTrackName: string = 'Shine On Horizon';
    private currentMutationType: string = 'none';

    private currentMelodyAxiom: { phrase: any[], id: string, bars: number, preferredInstrument?: string } | null = null;
    private currentBassAxiom: { phrase: any[], id: string } | null = null;
    private currentAccompAxioms: any[] = [];
    private currentAxiomMaxTick: number = 64;

    private sessionAxiomHistory: string[] = [];
    private soloistBusyUntilBar: number = 0;
    private axiomStartEpoch: number = 0;
    private nextMischiefBar: number = 4;
    private lastMischiefKind: 'none' | 'piano_run' | 'mini_solo' = 'none';

    constructor(seed: number = 1337, mood: Mood = 'calm', genre: Genre = 'ambient', useHeritage: boolean = true) {
        this.random = this.createSeededRandom(seed);
        this.seed = seed;
        this.mood = mood;
        this.genre = genre;
        this.config = { useHeritage, cloudAxioms: [], selectedCompositionIds: [] };
        this.currentAccompAxioms = [];
        this.currentTrackName = getAmbientStyleProfile(mood).label;
        this.nextMischiefBar = 4 + calculateMusiNum(seed, 19, mood.length, 3);
    }

    private createSeededRandom(seed: number) {
        let s = seed;
        return {
            next: () => { s = (s * 9301 + 49297) % 233280; return s / 233280; },
            nextInt: (max: number) => { s = (s * 9301 + 49297) % 233280; return Math.floor((s / 233280) * max); }
        };
    }

    public updateCloudAxioms(axioms: any[], activeAnchorId: string | null, useHeritage: boolean, axiomHistory: string[], selectedCompositionIds?: string[]) {
        this.config.cloudAxioms = axioms || [];
        this.config.activeAnchorId = activeAnchorId ?? null;
        this.config.useHeritage = useHeritage ?? true;
        this.sessionAxiomHistory = axiomHistory || [];
        this.config.selectedCompositionIds = selectedCompositionIds || [];
        if (this.config.activeAnchorId === null) this.sessionAnchorId = null;
        if (this.config.cloudAxioms.length > 0 && this.config.useHeritage) this.soloistBusyUntilBar = -1;
    }

    private constrainBassOctave(midi: number): number {
        let note = midi;
        if (!isFinite(note)) return 36;
        while (note < 28) note += 12;
        while (note > 48) note -= 12;
        return note;
    }

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number): number {
        if (totalBars <= 0) return 0;
        const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
        return (Math.abs(epoch - startEpoch) + startOffset) % totalBars;
    }

    private phraseBarCount(phrase: any[]): number {
        if (!phrase || phrase.length === 0) return 4;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        return Math.max(1, Math.floor(maxT / TICKS_PER_BAR) + 1);
    }

    private applyMutationLogic(phrase: any[], seed: number): any[] {
        // Сохраняем узнаваемость прог-мотива: только редкий мягкий jitter без destruct-инверсий.
        if (this.currentMutationType === 'jitter') return applyRhythmicJitter([...phrase], seed);
        return [...phrase];
    }

    private selectNextAxioms(epoch: number) {
        if (!this.config.useHeritage || !this.config.cloudAxioms || this.config.cloudAxioms.length === 0) return;

        this.currentMelodyAxiom = null;
        this.currentBassAxiom = null;
        this.currentAccompAxioms = [];

        const poolToUse = this.config.cloudAxioms.filter(ax => ax && ax.ignored !== true);
        let effectiveAnchor = this.config.activeAnchorId ? normalizeStr(this.config.activeAnchorId) : this.sessionAnchorId;

        let filteredPool = effectiveAnchor
            ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).includes('ambient'));

        if (filteredPool.length > 0) {
            let basePool = filteredPool.filter(ax => ax.role === 'melody');
            if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role && ax.role.toLowerCase().includes('accomp'));

            if (basePool.length > 0) {
                if (!effectiveAnchor) {
                    const firstChoice = basePool[calculateMusiNum(this.seed, 17, 0, basePool.length)];
                    if (firstChoice) {
                        this.sessionAnchorId = normalizeStr(firstChoice.compositionId);
                        effectiveAnchor = this.sessionAnchorId;
                        filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
                    }
                }
                const selected = filteredPool.find(ax => !this.sessionAxiomHistory.includes(ax.id)) || filteredPool[0];
                if (selected) {
                    this.sessionAxiomHistory.push(selected.id);
                    this.currentTrackName = selected.compositionId || getAmbientStyleProfile(this.mood).label;
                    const cid = normalizeStr(selected.compositionId);

                    const mPhrase = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
                    this.currentMelodyAxiom = { ...selected, phrase: mPhrase };
                    const actualBars = selected.bars || this.phraseBarCount(mPhrase);

                    const bass = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                    this.currentBassAxiom = bass ? { ...bass, phrase: decompressCompactPhrase(bass.phrase), id: bass.id } : null;

                    this.currentAccompAxioms = poolToUse
                        .filter(ax => (ax.role && (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano'))) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset)
                        .map(ax => ({ ...ax, phrase: decompressCompactPhrase(ax.phrase) }));

                    this.currentAxiomMaxTick = actualBars * TICKS_PER_BAR;
                    this.axiomStartEpoch = epoch;
                    this.soloistBusyUntilBar = epoch + Math.max(4, actualBars);
                }
            }
        }
    }

    public generateBar(epoch: number, resChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.35;
        const profile = getAmbientStyleProfile(this.mood);
        if (epoch >= this.soloistBusyUntilBar) this.selectNextAxioms(epoch);

        if (epoch % 4 === 0) {
            const idx = calculateMusiNum(epoch, 29, this.seed, profile.mutationPool.length);
            this.currentMutationType = profile.mutationPool[idx];
        }

        const events: FractalEvent[] = [];
        const instrumentOverrides: Partial<InstrumentHints> = {};

        const ensembleTotalBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const ensembleAnchor = this.axiomStartEpoch || 0;
        const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, ensembleTotalBars);

        // 1. ACCOMPANIMENT = широкие тёплые пэды и аккорды (фундамент / ландшафт)
        let accompEvents: FractalEvent[] = [];
        if (hints.accompaniment) {
            instrumentOverrides.accompaniment = profile.padTimbre;
            // Всегда кладём дышащий широкий пэд-аккорд в нижний этаж микса
            accompEvents.push(...renderAmbientPadChords(epoch, resChord, tension, profile, this.seed));

            // Дополнительно аккуратно подмешиваем полифонические ноты из Heritage (без 85% mono-схлопывания)
            if (this.random.next() <= profile.accompBarChance) {
                this.currentAccompAxioms.forEach(ax => {
                    const role = String(ax.role || '').toLowerCase();
                    if (role.includes('piano')) return;
                    const layer = this.renderHeritageLayer(resChord, epoch, ax.phrase, 'accompaniment', tension, mosaicBar, profile);
                    accompEvents.push(...layer.map(ev => ({ ...ev, weight: Math.min(ev.weight, 0.56) })));
                });
            }
            events.push(...accompEvents);
        }

        // --- ЛЁГКОЕ МУЗЫКАЛЬНОЕ «ХУЛИГАНСТВО» (пробежка по пианино / короткое соло / камео из мастерписа) ---
        let mischiefKind: 'none' | 'piano_run' | 'mini_solo' = 'none';
        let mischiefLabel: string | undefined;
        if (epoch >= this.nextMischiefBar && (hints.pianoAccompaniment || hints.melody)) {
            const wantPiano = hints.pianoAccompaniment && (this.lastMischiefKind === 'mini_solo' || !hints.melody || (this.lastMischiefKind === 'none' && this.random.next() < 0.55));
            mischiefKind = wantPiano ? 'piano_run' : 'mini_solo';
            this.lastMischiefKind = mischiefKind;
            const span = Math.max(0, profile.mischiefCooldownMax - profile.mischiefCooldownMin);
            const waitBars = profile.mischiefCooldownMin + Math.floor(this.random.next() * (span + 1));
            this.nextMischiefBar = epoch + waitBars;
        }

        // 2. PIANO ACCOMPANIMENT = текучие медленные прог-арпеджио / Rhodes (или игривая пробежка)
        if (hints.pianoAccompaniment) {
            instrumentOverrides.pianoAccompaniment = profile.arpTimbre;
            if (mischiefKind === 'piano_run') {
                const run = renderAmbientPianoRun(epoch, resChord, tension, profile, this.seed);
                mischiefLabel = run.label;
                events.push(...run.events);
            } else {
                const pianoAxioms = this.currentAccompAxioms.filter(ax => String(ax.role || '').toLowerCase().includes('piano'));
                let pianoEvents: FractalEvent[] = [];
                pianoAxioms.forEach(ax => {
                    pianoEvents.push(...this.renderHeritageLayer(resChord, epoch, ax.phrase, 'pianoAccompaniment', tension, mosaicBar, profile));
                });
                if (pianoEvents.length === 0) {
                    pianoEvents = renderAmbientArpeggio(epoch, resChord, tension, profile, this.seed);
                }
                events.push(...pianoEvents);
            }
        }

        // 3. BASS = глубокий дышащий прог/эмбиент-фундамент
        if (hints.bass) {
            const hBass = this.currentBassAxiom
                ? this.renderHeritageLayer(resChord, epoch, this.currentBassAxiom.phrase, 'bass', tension, mosaicBar, profile)
                : [];
            const gBass = renderAmbientBass(epoch, resChord, tension, profile, (n) => this.constrainBassOctave(n));
            const finalBass = ShadowBassist.render(accompEvents, hBass, gBass, (n) => this.constrainBassOctave(n), navInfo, resChord.rootNote, 'ambient');
            events.push(...finalBass);
        }

        // 4. MELODY = парящая психоделическо-прогрессивная тема (или короткое соло / камео из мастерписа!)
        if (hints.melody) {
            const melodyTimbre = tension > 0.65 ? profile.melodyPeakTimbre : profile.melodyDefaultTimbre;
            let melodyEvents: FractalEvent[] = [];
            if (mischiefKind === 'mini_solo') {
                instrumentOverrides.melody = profile.melodyDefaultTimbre === 'guitar_muffLead' ? 'guitar_shineOn' : melodyTimbre;
                const cameo = this.tryBuildMasterpieceCameo(epoch, resChord, tension, profile);
                const solo = cameo || renderAmbientMiniSolo(epoch, resChord, tension, profile, this.seed);
                mischiefLabel = solo.label;
                melodyEvents = solo.events;
            } else if (this.currentMelodyAxiom) {
                instrumentOverrides.melody = this.currentMelodyAxiom.preferredInstrument
                    ? resolveSemanticTimbre(this.currentMelodyAxiom.preferredInstrument, tension, 'melody', 'ambient')
                    : melodyTimbre;
                melodyEvents = this.renderHeritageLayer(resChord, epoch, this.currentMelodyAxiom.phrase, 'melody', tension, mosaicBar, profile);
            }
            if (melodyEvents.length === 0) {
                instrumentOverrides.melody = melodyTimbre;
                melodyEvents = renderAmbientFallbackMelody(epoch, resChord, tension, profile, this.seed);
            }
            events.push(...melodyEvents);
        }

        // 5. HARMONY = ТОЛЬКО «перчик» теневой ритм-гитары (guitarChords / yamahaChords / telecasterChords)
        if (hints.harmony) {
            const spice = renderAmbientHarmonySpice(epoch, resChord, tension, profile, this.seed);
            if (spice) {
                instrumentOverrides.harmony = spice.timbre;
                events.push(...spice.events);
            }
        }

        // 6. ПЕРКУССИЯ вместо обычных ударных (perc, tube, bell, cowbell, brush, мягкие томы)
        events.push(...renderAmbientPercussion(epoch, tension, profile, this.seed));

        // 7. Дальние ландшафты: редкие texture / glass / sparkles (без спама голосами)
        events.push(...this.renderAtmosphericEvents(epoch, tension));

        return {
            events,
            tension,
            trackName: this.currentTrackName,
            instrumentOverrides,
            activeAxioms: {
                ensemble: profile.label,
                ...(mischiefLabel ? { mischief: mischiefLabel } : {})
            }
        };
    }

    private tryBuildMasterpieceCameo(
        epoch: number,
        chord: GhostChord,
        tension: number,
        profile: AmbientStyleProfile
    ): { events: FractalEvent[]; label: string } | null {
        const pool = (this.config.cloudAxioms || []).filter(ax =>
            ax && ax.ignored !== true && ax.phrase &&
            (ax.role === 'melody' || String(ax.role || '').toLowerCase().includes('piano')) &&
            ax.id !== this.currentMelodyAxiom?.id
        );
        if (pool.length === 0 || this.random.next() > 0.48) return null;

        const chosen = pool[calculateMusiNum(epoch, 37, this.seed, pool.length)];
        const phrase = Array.isArray(chosen.phrase) && typeof chosen.phrase[0] === 'object'
            ? chosen.phrase
            : decompressCompactPhrase(chosen.phrase);
        const label = chosen.compositionId || 'Masterpiece';
        return adaptMasterpieceCameo(phrase, chord, tension, profile, this.seed, epoch, label);
    }

    private renderHeritageLayer(
        chord: GhostChord,
        epoch: number,
        phrase: any[],
        type: InstrumentPart,
        tension: number,
        mosaicBar: number,
        profile: AmbientStyleProfile
    ): FractalEvent[] {
        const mutated = this.applyMutationLogic(phrase, this.seed + epoch);
        const localBarCount = this.phraseBarCount(mutated);
        const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;

        const isAccomp = type === 'accompaniment' || type === 'pianoAccompaniment';
        const isMelody = type === 'melody';

        return mutated
            .filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR)
            .map(n => {
                const tickInBar = n.t - offset;
                if (isAccomp && this.random.next() > profile.accompKeepProb) return null;

                const rawMidi = type === 'bass'
                    ? chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)
                    : chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0);

                return {
                    type,
                    note: type === 'bass' ? this.constrainBassOctave(rawMidi) : wrapAmbientNote(rawMidi, profile),
                    time: tickInBar * TICK_TO_BEAT,
                    duration: Math.max(isMelody ? 0.65 : 0.35, n.d * TICK_TO_BEAT),
                    weight: isMelody ? Math.min(0.95, 0.78 + tension * 0.14) : 0.52,
                    technique: (isMelody ? 'vb' : 'swell') as Technique,
                    dynamics: (isMelody ? (tension > 0.6 ? 'mf' : 'mp') : 'p') as Dynamics,
                    phrasing: 'legato' as Phrasing,
                    params: {
                        attack: isMelody ? profile.melodyAttack : 0.25,
                        release: isMelody ? profile.melodyRelease : 2.2
                    }
                };
            })
            .filter(Boolean) as FractalEvent[];
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        if (this.random.next() < 0.18) {
            events.push({
                type: 'sfx' as any,
                note: 60,
                time: this.random.next() * 3,
                duration: 5.0,
                weight: 0.45,
                technique: 'hit' as Technique,
                dynamics: 'p',
                phrasing: 'legato',
                params: {
                    rules: {
                        categories: [
                            { name: 'texture', weight: 0.46 },
                            { name: 'glass', weight: 0.28 },
                            { name: 'wood', weight: 0.14 },
                            { name: 'bongo', weight: 0.08 },
                            { name: 'laser', weight: 0.03 },
                            { name: 'voice', weight: 0.01 }
                        ]
                    }
                }
            });
        }
        if (this.random.next() < 0.28) {
            const sparkleCount = calculateMusiNum(epoch, 17, this.seed, 2) + 2;
            for (let i = 0; i < sparkleCount; i++) {
                events.push({
                    type: 'sparkles' as any,
                    note: 60 + i,
                    time: i * 1.1,
                    duration: 3.5,
                    weight: 0.58,
                    technique: 'hit' as Technique,
                    dynamics: 'p',
                    phrasing: 'legato'
                });
            }
        }
        return events;
    }
}
