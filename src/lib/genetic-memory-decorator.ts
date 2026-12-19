/**
 * @fileOverview Genetic Memory Decorator V4.0 — "Shadow Melodist Protocol".
 * #ЗАЧЕМ: Реализация Теневого Мелодиста. Заполнение пауз в соло-партии диалоговыми филлами.
 * #ЧТО: ПЛАН №4200. Мелодический филлер стал универсальным для всех жанров (Shadow Melodist).
 */
import { FractalEvent } from '@/types/music';
import { 
    findGeneticFillerAxiom, 
    decompressCompactPhrase, 
    TICK_TO_BEAT, 
    TICKS_PER_BAR, 
    DEGREE_TO_SEMITONE 
} from './music-theory';

interface FillerState {
    axiom: any;
    iteration: number; 
    currentBar: number; 
    maxBars: number;
}

let pianoFillerState: FillerState | null = null;
let melodyFillerState: FillerState | null = null; // Теперь это "Shadow Melodist"

export class GeneticMemoryDecorator {
    /**
     * #ЗАЧЕМ: Полный сброс состояния при регенерации.
     */
    public static reset() {
        pianoFillerState = null;
        melodyFillerState = null;
    }

    public static fillGaps(
        events: FractalEvent[],
        genre: string,
        tension: number,
        cloudAxioms: any[],
        rootNote: number,
        entropy: number = 0
    ): FractalEvent[] {
        const isFoundry = genre === 'foundry';
        const isHighEnergy = genre === 'psybient' || isFoundry || genre === 'trance';

        // --- 1. PIANO FILLER (Shadow Pianist) ---
        const hasPiano = events.some(e => e.type === 'pianoAccompaniment');
        if (hasPiano) {
            pianoFillerState = null;
        } else {
            try {
                if (pianoFillerState && pianoFillerState.iteration > 0 && pianoFillerState.iteration % 2 === 0 && pianoFillerState.currentBar === 0) {
                    const candidate = findGeneticFillerAxiom(cloudAxioms, 'pianoAccompaniment', tension, entropy);
                    if (candidate && candidate.id !== pianoFillerState.axiom.id) {
                        pianoFillerState = this.createState(candidate);
                    }
                }

                if (!pianoFillerState) {
                    const best = findGeneticFillerAxiom(cloudAxioms, 'pianoAccompaniment', tension, entropy);
                    if (best) pianoFillerState = this.createState(best);
                }
                if (pianoFillerState) {
                    const filler = this.renderCurrentBar(pianoFillerState, 'pianoAccompaniment', rootNote, 24, false, 0.4);
                    if (filler.length > 0) events.push(...filler);
                    this.advanceState(pianoFillerState);
                    if (pianoFillerState.iteration >= 16) pianoFillerState = null; 
                }
            } catch (e) {
                pianoFillerState = null;
            }
        }

        // --- 2. SHADOW MELODIST (Solo Fills) ---
        // #ЗАЧЕМ: ПЛАН №4200. Теперь мелодист активен во ВСЕХ жанрах.
        const melodyEvents = events.filter(e => e.type === 'melody');
        
        // Порог активации: если в такте меньше 2-х нот, считаем это паузой для "тени"
        const isMelodySilent = melodyEvents.length < 2;

        if (isMelodySilent) {
            try {
                // Шанс активации тени в паузе — 35%. Это делает диалог ненавязчивым.
                const shouldActivateShadow = (Math.sin(entropy * 123.45) + 1) / 2 < 0.35;

                if (shouldActivateShadow) {
                    if (melodyFillerState && melodyFillerState.iteration > 0 && melodyFillerState.iteration % 2 === 0 && melodyFillerState.currentBar === 0) {
                        const candidate = findGeneticFillerAxiom(cloudAxioms, 'melody', tension, entropy + 100);
                        if (candidate && candidate.id !== melodyFillerState.axiom.id) {
                            melodyFillerState = this.createState(candidate);
                        }
                    }

                    if (!melodyFillerState) {
                        const best = findGeneticFillerAxiom(cloudAxioms, 'melody', tension, entropy + 100);
                        if (best) melodyFillerState = this.createState(best);
                    }

                    if (melodyFillerState) {
                        // Теневой мелодист играет тише (0.5) и деликатнее
                        const shadowFills = this.renderCurrentBar(
                            melodyFillerState, 
                            'melody', 
                            rootNote, 
                            12, 
                            isHighEnergy, 
                            isFoundry ? 0.6 : 0.5
                        );
                        
                        if (shadowFills.length > 0) {
                            // Маркируем события как эхо/тень
                            shadowFills.forEach(f => {
                                if (!f.params) f.params = {};
                                f.params.isShadowMelodist = true;
                                f.pan = (f.pan || 0) + 0.2; // Слегка смещаем тень вправо для объема
                            });
                            events.push(...shadowFills);
                        } else {
                            melodyFillerState = null;
                        }
                        
                        if (melodyFillerState) {
                            this.advanceState(melodyFillerState);
                            if (melodyFillerState.iteration >= 8) melodyFillerState = null; // Тень живет меньше
                        }
                    }
                }
            } catch (e) {
                melodyFillerState = null;
            }
        } else {
            // Если основная мелодия вернулась — гасим тень
            melodyFillerState = null;
        }

        return events;
    }

    private static createState(axiom: any): FillerState {
        const phrase = decompressCompactPhrase(axiom.phrase);
        let maxT = 0;
        phrase.forEach(n => { if (n.t > maxT) maxT = n.t; });
        const maxBars = Math.max(1, Math.ceil((maxT + 1) / TICKS_PER_BAR));
        
        return {
            axiom,
            iteration: 0,
            currentBar: 0,
            maxBars: maxBars
        };
    }

    private static renderCurrentBar(state: FillerState, type: string, root: number, octShift: number, isHighEnergy: boolean = false, weightMult: number = 0.6): FractalEvent[] {
        if (!state.axiom || !state.axiom.phrase) return [];
        const phrase = decompressCompactPhrase(state.axiom.phrase);
        const barOffset = state.currentBar * TICKS_PER_BAR;
        const barNotes = phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR);

        return barNotes.map(n => {
            const tickInBar = n.t - barOffset;
            
            // #ЗАЧЕМ: ПЛАН №2.99. Sieve (Золотое сито) для всех филлеров.
            const isGolden = [0, 3, 6, 9].includes(tickInBar);
            if (!isGolden && Math.random() < 0.5) return null;

            return {
                type: type as any,
                note: root + octShift + (DEGREE_TO_SEMITONE[n.deg] || 0),
                time: tickInBar * TICK_TO_BEAT,
                duration: n.d * TICK_TO_BEAT,
                weight: weightMult,
                technique: 'hit' as any,
                dynamics: 'p',
                phrasing: 'legato',
                params: { 
                    isEcho: true, 
                    hpCutoff: isHighEnergy ? 800 : undefined 
                }
            };
        }).filter(Boolean) as FractalEvent[];
    }

    private static advanceState(state: FillerState) {
        state.currentBar++;
        if (state.currentBar >= state.maxBars) {
            state.iteration++;
            state.currentBar = 0;
        }
    }
}
