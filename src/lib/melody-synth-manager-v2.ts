/**
 * @fileOverview Melody Synth Manager V2.7 — "Direct Routing & Bass Samplers".
 * #ЗАЧЕМ: Поддержка сэмплеров для баса и мгновенное переключение хинтов.
 * #ОБНОВЛЕНО: Нормализация начального преампа до 0.5.
 */
import type { FractalEvent } from '@/types/fractal';
import type { PlayableNote as Note } from "@/types/music";
import { buildMultiInstrument } from './instrument-factory';
import { UNIFIED_V2_REGISTRY, V1_TO_V2_PRESET_MAP } from './presets-v2';
import { BASS_PRESETS } from './bass-presets';
import { normalizeEventType } from './music-theory';
import type { BlackGuitarSampler } from './black-guitar-sampler';
import type { TelecasterGuitarSampler } from './telecaster-guitar-sampler';
import type { DarkTelecasterSampler } from './dark-telecaster-sampler';
import type { CS80GuitarSampler } from './cs80-guitar-sampler';

export class MelodySynthManagerV2 {
    private audioContext: AudioContext;
    private destination: AudioNode;
    public isInitialized = false;
    private partName: 'melody' | 'bass';

    private synth: any | null = null;
    private telecasterSampler: TelecasterGuitarSampler;
    private blackAcousticSampler: BlackGuitarSampler;
    private darkTelecasterSampler: DarkTelecasterSampler;
    private cs80Sampler: CS80GuitarSampler;

    private activePresetName: string = 'none';
    private preamp: GainNode;
    private isChangingInstrument = false;
    private cleanupControllers = new Map<string, AbortController>();

    constructor(
        audioContext: AudioContext, 
        destination: AudioNode,
        telecasterSampler: TelecasterGuitarSampler,
        blackAcousticSampler: BlackGuitarSampler,
        darkTelecasterSampler: DarkTelecasterSampler,
        cs80Sampler: CS80GuitarSampler,
        partName: 'melody' | 'bass'
    ) {
        this.audioContext = audioContext;
        this.destination = destination;
        this.telecasterSampler = telecasterSampler;
        this.blackAcousticSampler = blackAcousticSampler;
        this.darkTelecasterSampler = darkTelecasterSampler;
        this.cs80Sampler = cs80Sampler;
        this.partName = partName;

        this.preamp = this.audioContext.createGain();
        // #ЗАЧЕМ: Тонкая настройка начальной громкости.
        this.preamp.gain.value = 0.5;
        this.preamp.connect(this.destination);
    }

    async init() {
        if (this.isInitialized) return;
        const initialPresetName = this.partName === 'bass' ? 'bass_jazz_warm' : 'telecaster';
        await this.setInstrument(initialPresetName);
        this.isInitialized = true;
    }

    public setPreampGain(gain: number) {
        if (isFinite(gain)) {
            this.preamp.gain.cancelScheduledValues(this.audioContext.currentTime);
            this.preamp.gain.setTargetAtTime(gain, this.audioContext.currentTime, 0.02);
        }
    }

    private scheduleCleanup(inst: any, delayMs: number, id: string) {
        const controller = new AbortController();
        this.cleanupControllers.set(id, controller);

        const timeoutId = setTimeout(() => {
            try { 
                if (inst.dispose) {
                    inst.dispose();
                }
            } catch (e) {}
            this.cleanupControllers.delete(id);
        }, delayMs);

        controller.signal.addEventListener('abort', () => {
            clearTimeout(timeoutId);
        }, { once: true });
    }

    private async loadInstrument(presetName: string, instrumentType: 'bass' | 'synth' | 'organ' | 'guitar' = 'synth') {
        if (this.isChangingInstrument) return;
        this.isChangingInstrument = true;

        const preset = instrumentType === 'bass'
            ? BASS_PRESETS[presetName as keyof typeof BASS_PRESETS]
            : UNIFIED_V2_REGISTRY[presetName];

        if (!preset) {
            this.isChangingInstrument = false;
            return;
        }
        
        try {
            const newInstrument = await buildMultiInstrument(this.audioContext, {
                type: instrumentType,
                preset: preset,
                output: this.preamp
            });
            
            const oldInst = this.synth;
            this.synth = newInstrument;
            this.activePresetName = presetName;

            if (oldInst) {
                this.scheduleCleanup(oldInst, 5000, `loadInstrument-${Date.now()}`);
            }
        } catch (error) {
            // Error logged centrally
        } finally {
            this.isChangingInstrument = false;
        }
    }

    public schedule(events: FractalEvent[], barStartTime: number, tempo: number, instrumentHint?: string, barCount: number = 0) {
        if (!isFinite(barStartTime) || !isFinite(tempo) || tempo <= 0) return;
        if (barStartTime + 0.15 < this.audioContext.currentTime) return;

        const boundedTempo = Math.max(20, Math.min(300, tempo));
        const beatDuration = 60 / boundedTempo;

        const notesToPlay = events.filter(e => normalizeEventType(e).has(this.partName)).map(e => {
            const extraDuration = this.partName === 'bass' ? 0.6 : 1.2; 
            return { 
                midi: e.note, 
                time: e.time * beatDuration, 
                duration: (e.duration * beatDuration) + extraDuration, 
                velocity: e.weight, 
                technique: e.technique, 
                pan: e.pan, 
                params: { ...e.params, tempo: boundedTempo, technique: e.technique }
            };
        });
        
        let finalHint = instrumentHint;
        const samplers = ['blackAcoustic', 'telecaster', 'darkTelecaster', 'cs80'];
        
        if (finalHint && finalHint !== this.activePresetName && !this.isChangingInstrument) {
            // Если хинт - конкретный сэмплер, переключаем мгновенно. 
            // Иначе (для синтезаторов) ждем начала фразы (каждые 4 такта).
            const isSampler = samplers.includes(finalHint);
            const isPhraseBoundary = barCount % 4 === 0;

            if (isSampler || notesToPlay.length === 0 || isPhraseBoundary || this.activePresetName === 'none') {
                this.setInstrument(finalHint);
            }
        }

        if (this.activePresetName === 'none') return;
        if (notesToPlay.length === 0) return;

        const currentActive = this.activePresetName;
        
        // --- SAMPLER ROUTING ---
        if (currentActive === 'cs80') {
            this.cs80Sampler.schedule(notesToPlay, barStartTime, tempo);
            return;
        }
        if (currentActive === 'blackAcoustic') {
            this.blackAcousticSampler.schedule(notesToPlay, barStartTime, tempo);
            return;
        }
        if (currentActive === 'telecaster') {
            this.telecasterSampler.schedule(notesToPlay, barStartTime, tempo);
            return;
        }
        if (currentActive === 'darkTelecaster') {
            this.darkTelecasterSampler.schedule(notesToPlay, barStartTime, tempo);
            return;
        }
        
        if (!this.synth) return;
        
        // Layering for dirty guitar feel
        if (this.partName === 'melody' && (currentActive === 'guitar_muffLead' || currentActive === 'guitar_shineOn')) { 
            this.blackAcousticSampler.schedule(notesToPlay, barStartTime, tempo, true);
        }
        
        notesToPlay.forEach(note => {
            const rawNoteOnTime = barStartTime + note.time;
            const now = this.audioContext.currentTime;
            if (rawNoteOnTime + 0.05 < now) return;
            const noteOnTime = Math.max(rawNoteOnTime, now + 0.005);
            if (this.synth.setPan && note.pan !== undefined) this.synth.setPan(note.pan);
            if (isFinite(note.duration) && note.duration > 0) {
                 this.synth.noteOn(note.midi, noteOnTime, note.velocity, note.duration, note.params);
            }
        });
    }
    
    public async setInstrument(instrumentName: string) {
       if (instrumentName === this.activePresetName) return;
       
       const isBassPart = this.partName === 'bass';
       const samplers = ['blackAcoustic', 'telecaster', 'darkTelecaster', 'cs80'];
       
       if (samplers.includes(instrumentName)) {
           // Если это сэмплер, гасим синт и переключаем флаг
           if (this.synth) {
               const old = this.synth;
               this.scheduleCleanup(old, 5000, `to-sampler-${Date.now()}`);
               this.synth = null;
           }
           this.activePresetName = instrumentName;
           return;
       }

       const preset = isBassPart
           ? BASS_PRESETS[instrumentName as keyof typeof BASS_PRESETS]
           : UNIFIED_V2_REGISTRY[instrumentName];

       if (preset) {
           await this.loadInstrument(instrumentName, isBassPart ? 'bass' : (preset.type || 'synth'));
       } else {
           if (this.synth) {
               const old = this.synth;
               this.scheduleCleanup(old, 5000, `setInstrument-${Date.now()}`);
               this.synth = null;
           }
           this.activePresetName = instrumentName;
       }
    }

    public allNotesOff() {
        if (this.synth && this.synth.allNotesOff) this.synth.allNotesOff();
        this.telecasterSampler.stopAll();
        this.blackAcousticSampler.stopAll();
        this.darkTelecasterSampler.stopAll();
        this.cs80Sampler.stopAll();
    }

    public stop() { this.allNotesOff(); }

    public dispose() {
        this.stop();
        for (const [, controller] of this.cleanupControllers) controller.abort();
        this.cleanupControllers.clear();
        if (this.synth && this.synth.dispose) this.synth.dispose();
        this.preamp.disconnect();
    }
}
