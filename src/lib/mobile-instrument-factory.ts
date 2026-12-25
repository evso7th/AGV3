/**
 * @fileOverview AGME: AuraGroove Mobile Engine V1.2.
 * #ЗАЧЕМ: Исправление неполной логики ADSR, Voice Stealing и ресурсных утечек.
 * #ЧТО: 1. Полноценная поддержка ADSR, detune и role balance.
 *       2. Внедрение globalActiveVoices и лимитов полифонии.
 *       3. Полная очистка цепочки эффектов в dispose().
 */

import { MIXER_SETTINGS } from './mixer-settings';
import { 
    InstrumentAPI, 
    globalActiveVoices, 
    enforceVoiceLimit, 
    deepCleanup,
    VoiceRecord 
} from './instrument-factory';

const MOBILE_RELEASE_TIME = 1.2; 
const MOBILE_VOICE_LIMIT = 48;

const VALID_OSC_TYPES = ['sine', 'square', 'sawtooth', 'triangle'];

export async function buildMobileInstrument(ctx: AudioContext, {
  type = 'synth', preset = {} as any, output = ctx.destination, role = null, seed 
}: { type?: string, preset?: any, output?: AudioNode, role?: string | null, seed?: number } = {}): Promise<InstrumentAPI> {
  
  const instSeed = seed || Math.floor(Math.random() * 2 ** 32);
  const instrumentId = `mobile_inst_${instSeed.toString(36)}`;
  
  const instrumentGain = ctx.createGain();
  instrumentGain.gain.value = preset.volume ?? 0.5;

  // --- BUS FX CHAIN ---
  const busGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  
  const baseCutoff = preset.lpf?.cutoff || preset.filter?.cutoff || 2000;
  filter.frequency.value = type === 'bass' ? Math.min(baseCutoff, 450) : baseCutoff;

  let chainHead: AudioNode = instrumentGain;
  let shaperNode: WaveShaperNode | null = null;
  
  // Drive на шине
  if (preset.drive?.amount > 0.05) {
    shaperNode = ctx.createWaveShaper();
    const n = 2048, c = new Float32Array(n), k = preset.drive.amount * 4;
    for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        c[i] = x / (1 + k * Math.abs(x));
    }
    shaperNode.curve = c;
    chainHead.connect(shaperNode);
    chainHead = shaperNode;
  }

  chainHead.connect(filter);
  filter.connect(busGain);
  busGain.connect(output);

  let destroyed = false;

  return {
    get preset() { return preset; },
    noteOn: (midi, when = ctx.currentTime, velocity = 1.0, duration = 1.0, params = null) => {
      if (destroyed || !isFinite(midi) || ctx.state === 'closed') return;
      
      // 1. Соблюдаем лимиты
      enforceVoiceLimit(ctx);

      const now = Math.max(when, ctx.currentTime);
      const osc = ctx.createOscillator();
      const voiceGain = ctx.createGain();
      
      // 2. Параметры звука
      const rawType = (preset.osc?.type || preset.oscs?.[0]?.type || 'sawtooth') as OscillatorType;
      osc.type = (type === 'bass' && rawType === 'sawtooth') ? 'triangle' : (VALID_OSC_TYPES.includes(rawType) ? rawType : 'sawtooth');
      
      const detune = (params?.detune ?? 0) + (preset.humanize?.pitchCents ?? 0) * (Math.random() * 2 - 1);
      osc.frequency.setValueAtTime(440 * Math.pow(2, (midi - 69) / 12), now);
      osc.detune.setValueAtTime(detune, now);
      
      // 3. Балансировка
      const balanceKey = role || type;
      const roleMult = (MIXER_SETTINGS.roleBalance as any)[balanceKey] ?? 1.0;
      const level = velocity * 0.25 * roleMult;

      // 4. ADSR
      const adsr = preset.adsr || { a: 0.01, d: 0.1, s: 0.7, r: 0.3 };
      const attack = Math.min(adsr.a || adsr.attack || 0.01, duration * 0.4);
      const decay = adsr.d || adsr.decay || 0.1;
      const sustain = adsr.s || adsr.sustain || 0.7;
      const release = Math.min(adsr.r || adsr.release || 0.3, MOBILE_RELEASE_TIME);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(level, now + attack);
      voiceGain.gain.setTargetAtTime(level * sustain, now + attack, decay / 3);

      const releaseStart = now + duration;
      const expirationTime = releaseStart + release * 5;
      
      voiceGain.gain.setTargetAtTime(0.0001, releaseStart, release / 3);
      
      osc.connect(voiceGain);
      voiceGain.connect(instrumentGain);
      
      osc.start(now);
      osc.stop(expirationTime);
      
      // 5. Регистрация в глобальном реестре голосов
      const record: VoiceRecord = {
          nodes: [osc, voiceGain],
          paramLinks: [],
          nodeLinks: [],
          voiceState: { node: voiceGain, startTime: now },
          disposed: false,
          type,
          role: balanceKey,
          instrumentId,
          expirationTime,
          ctx
      };

      globalActiveVoices.add(record);

      osc.onended = () => {
          deepCleanup(record, true);
      };
    },
    allNotesOff: () => {
        globalActiveVoices.forEach(v => {
            if (v.instrumentId === instrumentId) deepCleanup(v, false);
        });
    },
    setPreset: (p) => {
        if (destroyed) return;
        const bCutoff = p.lpf?.cutoff || p.filter?.cutoff || 2000;
        const fCutoff = type === 'bass' ? Math.min(bCutoff, 450) : bCutoff;
        filter.frequency.setTargetAtTime(fCutoff, ctx.currentTime, 0.05);
    },
    setVolume: (v) => {
        if (destroyed) return;
        instrumentGain.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
    },
    dispose: () => {
      destroyed = true;
      globalActiveVoices.forEach(v => {
          if (v.instrumentId === instrumentId) deepCleanup(v, true);
      });
      
      try {
          instrumentGain.disconnect();
          if (shaperNode) shaperNode.disconnect();
          filter.disconnect();
          busGain.disconnect();
      } catch(e) {}
    },
    disconnect: () => { 
        try { busGain.disconnect(); } catch(e) {}
    },
    connect: (dest) => { 
        if (dest && !destroyed) {
            try { busGain.connect(dest); } catch(e) {}
        }
    }
  };
}
