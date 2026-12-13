/**
 * @fileOverview Единый пульт управления громкостью AuraGroove (V5.8).
 * #ЗАЧЕМ: Централизованное управление тремя уровнями усиления: Hardware, Role и Genre.
 * #ОБНОВЛЕНО (ПЛАН №3900): Глобальное восстановление громкости после отката.
 */

import type { Genre, SoundMix } from '@/types/music';

export const MIXER_SETTINGS = {
  /**
   * 1. Уровень калибровки "железа" (Hardware Preamp).
   * Выравнивает разные источники звука до их попадания в микс.
   */
  samplerDefaults: {
    master: 0.75,     // Скорректировано по запросу
    acoustic: 0.65,   // Поднято с 0.25
    electric: 0.75,   // Поднято с 0.15
    piano: 0.60,      // Поднято с 0.45
    orchestral: 0.65, // Поднято с 0.5
    chords: 0.85,
    bass: 1.0,
    cs80: 0.75        // Поднято с 0.4
  },

  /**
   * 2. Баланс ролей (Role Weight).
   * Определяет "вес" инструмента в пространстве.
   */
  roleBalance: {
    bass: 1.00,        // Скорректировано по запросу (был 1.40)
    melody: 0.25,
    accompaniment: 0.60,
    drums: 1.00,       
    sparkles: 0.45,
    sfx: 0.45,
    harmony: 0.60,
    pianoAccompaniment: 0.60,
  } as Record<string, number>,

  /**
   * 3. Жанровые профили (Genre Default Mix).
   * Начальные позиции фейдеров для пользователя.
   */
  genreBalance: {
    default: {
      bass: 0.5,
      melody: 0.2,
      accompaniment: 0.5,
      drums: 0.5,
      sparkles: 0.5,
      sfx: 0.5,
      harmony: 0.5,
      pianoAccompaniment: 0.5,
    },
    foundry: {
      bass: 0.65, 
      melody: 0.5,
      accompaniment: 0.5,
      drums: 0.6,
      sparkles: 0.5,
      sfx: 0.5,
      harmony: 0.5,
      pianoAccompaniment: 0.3,
    },
    ambient: {
      bass: 0.45,
      melody: 0.5,
      accompaniment: 0.5,
      drums: 0.4,
      sparkles: 0.6,
      sfx: 0.5,
      harmony: 0.5,
      pianoAccompaniment: 0.5,
    },
    blues: {
      bass: 0.5,
      melody: 0.35,
      accompaniment: 0.5,
      drums: 0.3,
      sparkles: 0.01,
      sfx: 0.01,
      harmony: 0.3,
      pianoAccompaniment: 0.5,
    },
    cyber_blues: {
      bass: 0.7,
      melody: 0.5,
      accompaniment: 0.5,
      drums: 0.6,
      sparkles: 0.5,
      sfx: 0.5,
      harmony: 0.5,
      pianoAccompaniment: 0.5,
    },
    reggae: {
      bass: 0.75, 
      melody: 0.5,
      accompaniment: 0.5,
      drums: 0.6,
      sparkles: 0.4,
      sfx: 0.6,
      harmony: 0.5,
      pianoAccompaniment: 0.5,
    },
    psybient: {
      bass: 0.6,
      melody: 0.99,
      accompaniment: 0.99,
      drums: 0.45,
      sparkles: 0.5,
      sfx: 0.25,
      harmony: 0.25,
      pianoAccompaniment: 0.5,
    }
  } as Record<string, SoundMix>
};
