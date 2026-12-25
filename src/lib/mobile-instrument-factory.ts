/**
 * @fileOverview AGME: AuraGroove Mobile Engine V1.1.
 * #ЗАЧЕМ: Радикальная экономия ресурсов на мобильных устройствах.
 * #ЧТО: 1. Шинная обработка эффектов (Bus FX).
 *       2. Вельветовый хвост (Release Capping).
 *       3. Умягчение баса (V17.26): замена Sawtooth на Triangle и жесткий LPF.
 */

import { dbToGain } from './guitar-loudness';
import { MIXER_SETTINGS } from './mixer-settings';
import { InstrumentAPI, globalActiveVoices, fadingVoices, hardKill, deepCleanup } from './instrument-factory';

// Оптимизированные лимиты для мобильных
const MOBILE_RELEASE_TIME = 1.2; 
const MOBILE_VOICE_LIMIT = 48;

export async function buildMobileInstrument(ctx: AudioContext, {
  type = 'synth', preset = {} as any, output = ctx.destination, role = null, seed 
}: { type?: string, preset?: any, output?: AudioNode, role?: string | null, seed?: number } = {}): Promise<InstrumentAPI> {
  
  const instrumentGain = ctx.createGain();
  instrumentGain.gain.value = preset.volume ?? 0.5;

  // --- BUS FX CHAIN (Создается один раз на инструмент) ---
  const busGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  
  // #ЗАЧЕМ: ПЛАН №17.26. Умягчение баса через низкий срез фильтра на общей шине.
  const baseCutoff = preset.lpf?.cutoff || 2000;
  filter.frequency.value = type === 'bass' ? Math.min(baseCutoff, 450) : baseCutoff;

  let chainHead: AudioNode = instrumentGain;
  
  // Drive на шине (экономия CPU в N раз)
  if (preset.drive?.amount > 0.05) {
    const shaper = ctx.createWaveShaper();
    // Используем упрощенную кривую для мобильных
    const n = 2048, c = new Float32Array(n), k = preset.drive.amount * 4;
    for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        c[i] = x / (1 + k * Math.abs(x));
    }
    shaper.curve = c;
    chainHead.connect(shaper);
    chainHead = shaper;
  }

  chainHead.connect(filter);
  filter.connect(busGain);
  busGain.connect(output);

  let destroyed = false;

  return {
    get preset() { return preset; },
    noteOn: (midi, when = ctx.currentTime, velocity = 1.0, duration = 1.0, params = null) => {
      if (destroyed || ctx.state === 'closed') return;
      
      const now = Math.max(when, ctx.currentTime);
      const osc = ctx.createOscillator();
      const voiceGain = ctx.createGain();
      
      const rawType = (preset.osc?.type || preset.oscs?.[0]?.type || 'sawtooth') as OscillatorType;
      
      // #ЗАЧЕМ: ПЛАН №17.26. "Круглый" бас. Заменяем агрессивную пилу на треугольник на уровне осциллятора.
      if (type === 'bass' && rawType === 'sawtooth') {
          osc.type = 'triangle';
      } else {
          osc.type = rawType;
      }

      osc.frequency.setValueAtTime(440 * Math.pow(2, (midi - 69) / 12), now);
      
      osc.connect(voiceGain);
      voiceGain.connect(instrumentGain);
      
      const attack = Math.min(preset.adsr?.a || 0.01, duration * 0.5);
      voiceGain.gain.setValueAtTime(0, now);
      voiceGain.gain.linearRampToValueAtTime(velocity * 0.2, now + attack);
      
      // "Вельветовый хвост": принудительное затухание
      const releaseStart = now + duration;
      const stopAt = releaseStart + MOBILE_RELEASE_TIME;
      
      voiceGain.gain.setTargetAtTime(0.0001, releaseStart, MOBILE_RELEASE_TIME / 3);
      
      osc.start(now);
      osc.stop(stopAt);
      
      osc.onended = () => {
          try {
              voiceGain.disconnect();
              osc.disconnect();
          } catch(e) {}
      };
    },
    allNotesOff: () => {
        instrumentGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
    setPreset: (p) => {
        const bCutoff = p.lpf?.cutoff || 2000;
        const fCutoff = type === 'bass' ? Math.min(bCutoff, 450) : bCutoff;
        filter.frequency.setTargetAtTime(fCutoff, ctx.currentTime, 0.05);
    },
    setVolume: (v) => {
        instrumentGain.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
    },
    dispose: () => {
      destroyed = true;
      instrumentGain.disconnect();
      filter.disconnect();
      busGain.disconnect();
    },
    disconnect: () => { busGain.disconnect(); },
    connect: (dest) => { if (dest) busGain.connect(dest); }
  };
}
