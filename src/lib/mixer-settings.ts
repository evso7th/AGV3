/**
 * @fileOverview Единый пульт управления громкостью AuraGroove (V6.0).
 * #ЗАЧЕМ: Централизованное управление тремя уровнями усиления: Hardware, Role и Genre.
 * #ОБНОВЛЕНО (ПЛАН №4550): Глобальное восстановление громкости мелодии (0.25 -> 0.75).
 */

import type { Genre, SoundMix } from '@/types/music';

export const MIXER_SETTINGS = {
  /**
   * 1. Уровень калибровки "железа" (Hardware Preamp).
   * Выравнивает разные источники звука до их попадания в микс.
   */
  samplerDefaults: {
    master: 0.75,     
    acoustic: 0.5,   
    electric: 0.45,   
    piano: 0.50,      
    orchestral: 0.65, 
    chords: 0.85,
    bass: 1.0,
    cs80: 0.75        
  },

  /**
   * 2. Баланс ролей (Role Weight).
   * Определяет "вес" инструмента в пространстве.
   */
  roleBalance: {
    bass: 0.70,        
    melody: 0.75,      // #ЗАЧЕМ: ПЛАН №4550. Поднято с 0.25 для слышимости лид-гитары.
    accompaniment: 0.60,
    drums: 1.00,       
    sparkles: 0.35,
    sfx: 0.35,
    harmony: 0.50,
    pianoAccompaniment: 0.50,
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
      sparkles: 0.3,
      sfx: 0.2,
      harmony: 0.5,
      pianoAccompaniment: 0.5,
    },
    foundry: {
      bass: 0.25, 
      melody: 0.3,
      accompaniment: 0.5,
      drums: 0.6,
      sparkles: 0.5,
      sfx: 0.5,
      harmony: 0.5,
      pianoAccompaniment: 0.3,
    },
    ambient: {
      bass: 0.45,
      melody: 0.3,
      accompaniment: 0.5,
      drums: 0.4,
      sparkles: 0.5,
      sfx: 0.3,
      harmony: 0.5,
      pianoAccompaniment: 0.5,
    },
    blues: {
      bass: 0.5,
      melody: 0.25,
      accompaniment: 0.4,
      drums: 0.3,
      sparkles: 0.01,
      sfx: 0.01,
      harmony: 0.3,
      pianoAccompaniment: 0.4,
    },
    cyber_blues: {
      bass: 0.25,
      melody: 0.3,
      accompaniment: 0.5,
      drums: 0.6,
      sparkles: 0.5,
      sfx: 0.5,
      harmony: 0.5,
      pianoAccompaniment: 0.5,
    },
    reggae: {
      bass: 0.75, 
      melody: 0.3,
      accompaniment: 0.5,
      drums: 0.6,
      sparkles: 0.1,
      sfx: 0.05,
      harmony: 0.25,
      pianoAccompaniment: 0.3,
    },
    psybient: {
      bass: 0.4,
      melody: 0.5,
      accompaniment: 0.99,
      drums: 0.45,
      sparkles: 0.5,
      sfx: 0.25,
      harmony: 0.25,
      pianoAccompaniment: 0.5,
    }
  } as Record<string, SoundMix>
};
