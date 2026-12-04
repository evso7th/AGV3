/**
 * @fileOverview Shadow Bassist V1.2 — "Unified Low-End Fusion".
 * #ЗАЧЕМ: Исправление исчезновения баса. 
 * #ЧТО: Смешивание унисона с риффом вместо полной замены.
 */

import { FractalEvent } from '@/types/music';

export class ShadowBassist {
    /**
     * Рендерит финальный массив басовых событий на основе контекста такта.
     */
    public static render(
        accompEvents: FractalEvent[], 
        heritageEvents: FractalEvent[], 
        generativeEvents: FractalEvent[],
        constrainFn: (note: number) => number
    ): FractalEvent[] {
        // --- 1. ПОДГОТОВКА УНИСОНА ---
        const unisonEvents: FractalEvent[] = [];
        if (accompEvents.length > 0) {
            const timeMap = new Map<number, FractalEvent>();
            
            // Используем округление времени, чтобы избежать микро-рассинхрона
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
                    weight: Math.min(1.2, e.weight * 1.1),
                    params: { 
                        ...e.params, 
                        isUnison: true,
                        drive: 0.5 
                    }
                });
            });
        }

        // --- 2. ВЫБОР ОСНОВЫ ---
        let baseBass = heritageEvents.length > 0 ? heritageEvents : generativeEvents;

        // --- 3. СЛИЯНИЕ (ФИНАЛЬНЫЙ МИКС) ---
        // Если унисонные ноты есть, мы подмешиваем их к основе, 
        // но только если они не конфликтуют по времени слишком сильно.
        if (unisonEvents.length > 0) {
            const finalMix = [...baseBass];
            const seenTimes = new Set(baseBass.map(b => Math.round(b.time * 100) / 100));

            unisonEvents.forEach(u => {
                const roundedU = Math.round(u.time * 100) / 100;
                if (!seenTimes.has(roundedU)) {
                    finalMix.push(u);
                }
            });

            return finalMix.sort((a, b) => a.time - b.time);
        }

        return baseBass;
    }
}
