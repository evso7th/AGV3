/**
 * @fileOverview Shadow Bassist V2.0 — "Ensemble Fill Engine".
 * #ЗАЧЕМ: Реализация интеллектуального унисона и жанровых переходов.
 * #ЧТО: ПЛАН №4600. Добавлена логика генерации басовых филлов на границах частей.
 */

import { FractalEvent, NavigationInfo, Technique, Dynamics, Phrasing } from '@/types/music';
import { TICK_TO_BEAT, calculateMusiNum } from './music-theory';

export class ShadowBassist {
    /**
     * Рендерит финальный массив басовых событий.
     */
    public static render(
        accompEvents: FractalEvent[], 
        heritageEvents: FractalEvent[], 
        generativeEvents: FractalEvent[],
        constrainFn: (note: number) => number,
        navInfo?: NavigationInfo,
        rootNote: number = 60,
        genre: string = 'ambient'
    ): FractalEvent[] {
        const isTransition = navInfo?.isPartTransition === true;

        // --- 1. ПОДГОТОВКА УНИСОНА ---
        const unisonEvents: FractalEvent[] = [];
        if (accompEvents.length > 0) {
            const timeMap = new Map<number, FractalEvent>();
            accompEvents.forEach(e => {
                const roundedTime = Math.round(e.time * 100) / 100;
                const existing = timeMap.get(roundedTime);
                if (!existing || e.note < existing.note) {
                    timeMap.set(roundedTime, e);
                }
            });

            Array.from(timeMap.values()).forEach(e => {
                unisonEvents.push({
                    ...e,
                    type: 'bass',
                    note: constrainFn(e.note - 12), 
                    technique: 'pulse',            
                    weight: Math.min(1.1, e.weight * 1.05),
                    params: { ...e.params, isUnison: true }
                });
            });
        }

        // --- 2. ВЫБОР ОСНОВЫ ---
        let baseBass = heritageEvents.length > 0 ? heritageEvents : generativeEvents;

        // --- 3. СЛИЯНИЕ С УНИСОНОМ ---
        let finalMix = [...baseBass];
        if (unisonEvents.length > 0) {
            const seenTimes = new Set(baseBass.map(b => Math.round(b.time * 100) / 100));
            unisonEvents.forEach(u => {
                const roundedU = Math.round(u.time * 100) / 100;
                if (!seenTimes.has(roundedU)) {
                    finalMix.push(u);
                }
            });
        }

        // --- 4. ПРИМЕНЕНИЕ ФИЛЛОВ НА ГРАНИЦАХ ---
        if (isTransition) {
            const fill = this.generateFill(genre, rootNote, constrainFn);
            // Заменяем вторую половину такта филлом
            finalMix = [...finalMix.filter(e => e.time < 2.0), ...fill];
        }

        return finalMix.sort((a, b) => a.time - b.time);
    }

    /**
     * Генерация жанровых басовых филлов.
     */
    private static generateFill(genre: string, root: number, constrain: (n: number) => number): FractalEvent[] {
        const fill: FractalEvent[] = [];
        const g = String(genre).toLowerCase();

        if (g.includes('reggae')) {
            // Reggae Walk-up: R -> 2 -> 3 -> 4
            [6, 8, 10, 11].forEach((t, i) => fill.push({
                type: 'bass', note: constrain(root - 12 + [0, 2, 3, 5][i]),
                time: t * TICK_TO_BEAT, duration: 0.3, weight: 1.1, 
                technique: 'pick', dynamics: 'f', phrasing: 'staccato'
            }));
        } else if (g.includes('blues')) {
            // Blues Turnaround: R -> b7 -> 6 -> b6 -> 5
            [6, 7.5, 9, 10.5].forEach((t, i) => fill.push({
                type: 'bass', note: constrain(root - 12 + [0, -2, -3, -4][i]),
                time: t * TICK_TO_BEAT, duration: 0.25, weight: 1.0,
                technique: 'pick', dynamics: 'mf', phrasing: 'legato'
            }));
        } else if (g === 'psybient' || g === 'trance' || g === 'foundry') {
            // Electronic: Octave jumps and syncopation
            [6, 7, 9, 10.5].forEach((t, i) => fill.push({
                type: 'bass', note: constrain(root - 12 + (i % 2 === 0 ? 0 : 12)),
                time: t * TICK_TO_BEAT, duration: 0.15, weight: 1.2,
                technique: 'pulse', dynamics: 'f', phrasing: 'staccato'
            }));
        } else {
            // Ambient Swell: Long root with vibrato
            fill.push({
                type: 'bass', note: constrain(root - 12),
                time: 6 * TICK_TO_BEAT, duration: 2.0, weight: 0.8,
                technique: 'swell', dynamics: 'p', phrasing: 'legato'
            });
        }

        return fill;
    }
}
