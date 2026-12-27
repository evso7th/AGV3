/**
 * @fileOverview Drum Fill Registry & Shadow Drummer Engine V2.7
 * #ЗАЧЕМ: Поддержка сбивок во всех жанрах (включая Ambient).
 * #ЧТО: ПЛАН №4110. Сняты ограничения для Ambient.
 */

import type { FractalEvent, Technique } from '@/types/music';
import { TICK_TO_BEAT, calculateMusiNum } from '../music-theory';

export const FILL_CONFIG = {
    triggerEveryNBars: 8,       
    tranceTriggerEveryNBars: 4,  
    tensionThreshold: 0.85,     
    historyLimit: 6,            
    excludedGenres: [] as string[], 
    defaultVelocity: 1.25,
    melodyGuardThreshold: 6,
    varietyKickProbability: 0.4 
};

const VARIETY_KICKS = ['drum_kick_reverb', 'drum_kick_pd20', 'drum_kick_pd23', 'drum_kick_quality'];

type FillPattern = {
    id: string;
    events: { t: number, d: number, type: string, v?: number, tech?: Technique }[];
};

export const FILL_PATTERNS: { straight: FillPattern[], shuffle: FillPattern[] } = {
    straight: [
        { id: 'S_LINEAR_SIX', events: [ 
            { t: 6, d: 1, type: 'drum_snare', v: 1.1 },
            { t: 7, d: 1, type: 'drum_snare', v: 0.9 },
            { t: 8, d: 1, type: 'drum_Sonor_Classix_High_Tom', v: 1.0 },
            { t: 9, d: 1, type: 'drum_Sonor_Classix_High_Tom', v: 1.0 },
            { t: 10, d: 1, type: 'drum_Sonor_Classix_Mid_Tom', v: 1.2 },
            { t: 11, d: 1, type: 'drum_Sonor_Classix_Low_Tom', v: 1.3 }
        ]},
        { id: 'S_SYNC_ACCENTS', events: [ 
            { t: 6, d: 1.5, type: 'drum_kick_reso', v: 1.3 },
            { t: 6, d: 1.5, type: 'drum_ride_wetter', v: 1.4 },
            { t: 7.5, d: 1.5, type: 'drum_snare', v: 1.1 },
            { t: 9, d: 1.5, type: 'drum_kick_reso', v: 1.2 },
            { t: 10.5, d: 1.5, type: 'drum_ride_wetter', v: 1.5 }
        ]},
        { id: 'S_EPIC_LADDER', events: [
            { t: 0, d: 3, type: 'drum_kick_reso', v: 1.30 },
            { t: 3, d: 3, type: 'drum_snare', v: 1.10 },
            { t: 6, d: 1.5, type: 'drum_Sonor_Classix_High_Tom', v: 1.25 },
            { t: 7.5, d: 1.5, type: 'drum_Sonor_Classix_Mid_Tom', v: 1.30 },
            { t: 9, d: 1.5, type: 'drum_Sonor_Classix_Low_Tom', v: 1.35 },
            { t: 10.5, d: 1.5, type: 'drum_snare', v: 1.45 }
        ]}
    ],
    shuffle: [
        { id: 'T_RUDIMENT_FLOW', events: [ 
            { t: 6, d: 1, type: 'drum_25693__walter_odington__hackney-hat-1', v: 0.8 },
            { t: 7, d: 1, type: 'drum_snare', v: 1.1 },
            { t: 8, d: 1, type: 'drum_snare', v: 0.7 },
            { t: 9, d: 1, type: 'drum_25693__walter_odington__hackney-hat-1', v: 0.9 },
            { t: 10, d: 1, type: 'drum_snare', v: 1.2 },
            { t: 11, d: 1, type: 'drum_snare', v: 1.2 }
        ]},
        { id: 'T_DUB_CYMBAL_ROLL', events: [
            { t: 0, d: 6, type: 'drum_kick_reso', v: 1.40 },
            { t: 0, d: 1, type: 'drum_ride_wetter', v: 1.50 },
            { t: 3, d: 1, type: 'drum_ride_wetter', v: 1.30 },
            { t: 6, d: 2, type: 'drum_snare_off', v: 1.30 },
            { t: 9, d: 1.5, type: 'drum_Sonor_Classix_Low_Tom', v: 1.25 },
            { t: 10.5, d: 1.5, type: 'drum_snare', v: 1.40 },
            { t: 11.5, d: 2, type: 'drum_ride_wetter', v: 1.50 }
        ]},
        { id: 'T_BLUES_STORM_FULL', events: [
            { t: 0, d: 3, type: 'drum_kick_reso', v: 1.40 },
            { t: 3, d: 3, type: 'drum_snare', v: 1.20 },
            { t: 6, d: 2, type: 'drum_Sonor_Classix_High_Tom', v: 1.25 },
            { t: 7, d: 2, type: 'drum_Sonor_Classix_Mid_Tom', v: 1.25 },
            { t: 8, d: 2, type: 'drum_Sonor_Classix_Low_Tom', v: 1.30 },
            { t: 9, d: 1.5, type: 'drum_snare', v: 1.35 },
            { t: 10.5, d: 1.5, type: 'drum_kick_reso', v: 1.40 },
            { t: 11.5, d: 2, type: 'drum_ride_wetter', v: 1.50 }
        ]}
    ]
};

export class ShadowDrummer {
    private static history: string[] = [];

    public static decorate(
        events: FractalEvent[], 
        barCount: number, 
        tension: number, 
        genre: string, 
        feel: string = 'straight'
    ): FractalEvent[] {
        if (FILL_CONFIG.excludedGenres.includes(genre)) return events;

        // Сохраняем стоп-тайм (паузу на 4-й доле), чтобы барабаны не размазывали тишину.
        const stopTimeGate = events.find(e => typeof e.params?.stopTimeGate === 'number')?.params?.stopTimeGate;
        if (typeof stopTimeGate === 'number') {
            return events.filter(e => e.time < stopTimeGate - 0.01);
        }

        const isTrance = genre === 'psybient' || genre === 'foundry';
        const isAmbient = genre === 'ambient';
        const isBluesLike = genre === 'blues' || genre === 'cyber_blues';

        const melodyNotesInFillZone = (!isTrance && !isAmbient)
            ? events.filter(e => {
                const types = Array.isArray(e.type) ? e.type : [e.type];
                return types.includes('melody') && e.time >= (FILL_CONFIG.melodyGuardThreshold * TICK_TO_BEAT);
              }).length
            : 0;

        // В блюзе одиночная тянущаяся нота/бенд не должна глушить барабанный брейк.
        if (isBluesLike ? melodyNotesInFillZone >= 3 : melodyNotesInFillZone > 0) return events;

        const interval = (isTrance || (isBluesLike && (feel === 'shuffle' || tension >= 0.45)))
            ? FILL_CONFIG.tranceTriggerEveryNBars
            : FILL_CONFIG.triggerEveryNBars;
        const isTimeForFill = (barCount + 1) % interval === 0;
        const isExtremeTension = tension >= FILL_CONFIG.tensionThreshold;
        
        const isPreFill = (barCount + 2) % interval === 0;
        if (isPreFill) {
            const pickup: FractalEvent = {
                type: 'drum_snare',
                note: 38,
                time: 11 * TICK_TO_BEAT, 
                duration: 0.1,
                weight: 1.1,
                technique: 'hit',
                dynamics: 'mf',
                phrasing: 'staccato'
            };
            return [...events, pickup];
        }

        const isPostFill = barCount % interval === 0 && barCount > 0;
        if (isPostFill) {
            const landing: FractalEvent = {
                type: 'drum_crash2',
                note: 49,
                time: 0,
                duration: 1.5,
                weight: 1.1,
                technique: 'hit',
                dynamics: 'f',
                phrasing: 'staccato'
            };
            return [...events, landing];
        }

        if (!isTimeForFill && !isExtremeTension) return events;

        const poolType = (feel === 'shuffle' || genre === 'blues' || genre === 'reggae') ? 'shuffle' : 'straight';
        const pool = FILL_PATTERNS[poolType];

        const available = pool.filter(p => !this.history.includes(p.id));
        const picked = available.length > 0 
            ? available[Math.floor(Math.random() * available.length)]
            : pool[Math.floor(Math.random() * pool.length)];

        this.history.push(picked.id);
        if (this.history.length > FILL_CONFIG.historyLimit) this.history.shift();

        const nonDrumEvents = events.filter(e => {
            const type = Array.isArray(e.type) ? e.type[0] : e.type;
            const t = String(type).toLowerCase();
            const isDrumOrPerc = t.startsWith('drum') || t.startsWith('perc') || t === 'drums';
            const isAtmosphere = t.includes('sfx') || t.includes('sparkle');
            return !isDrumOrPerc || isAtmosphere;
        });

        const useVarietyKick = Math.random() < FILL_CONFIG.varietyKickProbability;
        const varietyKick = VARIETY_KICKS[Math.floor(Math.random() * VARIETY_KICKS.length)];

        const fillEvents: FractalEvent[] = picked.events.map(fe => {
            let eventType = fe.type;
            if (useVarietyKick && eventType === 'drum_kick_reso') {
                eventType = varietyKick;
            }

            return {
                type: eventType,
                note: 36, 
                time: fe.t * TICK_TO_BEAT,
                duration: fe.d * TICK_TO_BEAT,
                weight: fe.v || FILL_CONFIG.defaultVelocity,
                technique: fe.tech || 'hit',
                dynamics: 'mf',
                phrasing: 'staccato',
                params: { isFill: true, fillId: picked.id }
            };
        });

        return [...nonDrumEvents, ...fillEvents];
    }
}
