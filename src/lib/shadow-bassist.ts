/**
 * @fileOverview Shadow Bassist V1.0 — "Symbiotic Low-End".
 * #ЗАЧЕМ: Реализация ПЛАНА №3300. Иерархический рендеринг баса.
 * #ЧТО: 1. Унисон с аккомпанементом (Приоритет 1).
 *       2. Аксиомы Наследия (Приоритет 2).
 *       3. Генеративный рифф (Приоритет 3).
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
        // --- ПРИОРИТЕТ 1: УНИСОН ---
        // Если в аккомпанементе есть ноты, бас должен следовать за ними.
        if (accompEvents.length > 0) {
            // Группируем по времени, чтобы бас не превращался в аккорд (берем только самую низкую ноту в моменте)
            const timeMap = new Map<number, FractalEvent>();
            
            accompEvents.forEach(e => {
                const existing = timeMap.get(e.time);
                // На каждом тике оставляем только корень (самую низкую ноту)
                if (!existing || e.note < existing.note) {
                    timeMap.set(e.time, e);
                }
            });

            return Array.from(timeMap.values()).map(e => ({
                ...e,
                type: 'bass',
                note: constrainFn(e.note - 12), // Сдвиг на октаву вниз и клэмп
                technique: 'pulse',            // Пробивной индустриальный характер
                weight: Math.min(1.2, e.weight * 1.15), // Бас должен быть чуть тяжелее
                params: { 
                    ...e.params, 
                    isUnison: true,
                    drive: 0.5 
                }
            }));
        }

        // --- ПРИОРИТЕТ 2: НАСЛЕДИЕ (DNA) ---
        if (heritageEvents.length > 0) {
            return heritageEvents;
        }

        // --- ПРИОРИТЕТ 3: ГЕНЕРАТИВНЫЙ РИФФ ---
        return generativeEvents;
    }
}
