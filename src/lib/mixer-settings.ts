/**
 * @fileOverview Единый пульт управления громкостью AuraGroove (V6.2).
 * #ЗАЧЕМ: ПЛАН №5.1. Усиление ритм-секции Cyber Blues для тяжелого звука.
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
    electric: 0.5,   
    piano: 0.5,      
    orchestral: 0.5, 
    chords: 0.5,
    bass: 1.0,
    cs80: 0.5        
  },

  /**
   * 2. Баланс ролей (Role Weight).
   * Определяет "вес" инструмента в пространстве.
   */
  roleBalance: {
    bass: 0.60,        
    melody: 0.30,      
    accompaniment: 0.60,
    drums: 1.00,       
    sparkles: 0.35,
    sfx: 0.35,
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
      melody: 0.25,
      accompaniment: 0.35,
      drums: 0.5,
      sparkles: 0.3,
      sfx: 0.2,
      harmony: 0.5,
      pianoAccompaniment: 0.5,
    },
    foundry: {
      bass: 0.65,
      melody: 0.62,
      accompaniment: 0.64,
      drums: 0.68,
      sparkles: 0.35,
      sfx: 0.32,
      harmony: 0.50,
      pianoAccompaniment: 0.48,
    },
    ambient: {
      bass: 0.52,
      melody: 0.64,
      accompaniment: 0.62,
      drums: 0.46,
      sparkles: 0.30,
      sfx: 0.22,
      harmony: 0.44,
      pianoAccompaniment: 0.56,
    },
    blues: {
      bass: 0.5,
      melody: 0.1,
      accompaniment: 0.4,
      drums: 0.3,
      sparkles: 0.01,
      sfx: 0.01,
      harmony: 0.5,
      pianoAccompaniment: 0.42,
    },
    cyber_blues: {
      bass: 0.58,        // Усилено
      melody: 0.52,      // Сбалансировано
      accompaniment: 0.50, // Немного притоплено
      drums: 0.72,       // Усилено для стомп-эффекта
      sparkles: 0.4,
      sfx: 0.4,
      harmony: 0.6,
      pianoAccompaniment: 0.45,
    },
    reggae: {
      bass: 0.72,
      melody: 0.60,
      accompaniment: 0.58,
      drums: 0.62,
      sparkles: 0.18,
      sfx: 0.16,
      harmony: 0.48,
      pianoAccompaniment: 0.50,
    },
    psybient: {
      bass: 0.60,
      melody: 0.65,
      accompaniment: 0.60,
      drums: 0.65,
      sparkles: 0.45,
      sfx: 0.40,
      harmony: 0.50,
      pianoAccompaniment: 0.50,
    }
  } as Record<string, SoundMix>
};
