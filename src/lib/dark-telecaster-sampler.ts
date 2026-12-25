import type { Note, Technique } from "@/types/music";
import { BLUES_GUITAR_VOICINGS } from './assets/guitar-voicings';
import { GUITAR_PATTERNS } from './assets/guitar-patterns';
import { dbToGain } from './guitar-loudness';
import { vault } from './audio-cache';
import { getSharedCurve, createOverdriveCurve } from './dsp-curves';

/**
 * @fileOverview Сэмплер Dark Telecaster V6.4 — "Leak Resilience".
 * #ЗАЧЕМ: Устранение утечки GainNode (PLAN №3901).
 */

type SamplerInstrument = {
    buffers: Map<number, AudioBuffer>;
};

const isMobile = typeof navigator !== 'undefined' && (
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
);

export class DarkTelecasterSampler {
    private audioContext: AudioContext;
    private destination: AudioNode;
    private instruments = new Map<string, SamplerInstrument>();
    public isInitialized = false;
    private isLoading = false;

    private preamp: GainNode;
    private hpf: BiquadFilterNode; 
    private overdrive: WaveShaperNode;
    private toneFilter: BiquadFilterNode;
    private delay: DelayNode;
    private feedbackGain: GainNode;
    private delayMix: GainNode;
    private outputTrim: GainNode;
    private activeSources: Set<AudioBufferSourceNode> = new Set();
    private activeCleanups: Map<AudioBufferSourceNode, () => void> = new Map();

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.destination = destination;

        this.preamp = this.audioContext.createGain();
        this.preamp.gain.value = 0.02;

        this.hpf = this.audioContext.createBiquadFilter();
        this.hpf.type = 'highpass';
        this.hpf.frequency.value = 150;

        this.overdrive = this.audioContext.createWaveShaper();
        this.overdrive.curve = getSharedCurve('overdrive-042', () => createOverdriveCurve(0.42));
        this.overdrive.oversample = isMobile ? 'none' : '4x';

        this.toneFilter = this.audioContext.createBiquadFilter();
        this.toneFilter.type = 'lowpass';
        this.toneFilter.frequency.value = 3600;
        this.toneFilter.Q.value = 0.7;

        this.delay = this.audioContext.createDelay(2.0);
        this.delay.delayTime.value = 0.33;
        this.feedbackGain = this.audioContext.createGain();
        this.feedbackGain.gain.value = 0.32;
        this.delayMix = this.audioContext.createGain();
        this.delayMix.gain.value = 0.30;

        this.outputTrim = this.audioContext.createGain();
        this.outputTrim.gain.value = 1.0;

        this.preamp.connect(this.hpf);
        this.hpf.connect(this.overdrive);
        this.overdrive.connect(this.toneFilter);
        this.toneFilter.connect(this.outputTrim);
        this.toneFilter.connect(this.delay);
        this.delay.connect(this.feedbackGain);
        this.feedbackGain.connect(this.delay);
        this.delay.connect(this.delayMix);
        this.delayMix.connect(this.outputTrim);
        this.outputTrim.connect(this.destination);
    }

    private enforceSamplerQuota(maxAllowed = 12) {
        if (this.activeSources.size < maxAllowed) return;
        const oldest = this.activeSources.values().next().value;
        if (oldest) {
            try { 
                // #ЗАЧЕМ: Мы НЕ обнуляем onended. stop() вызовет штатную очистку в playSample.
                oldest.stop(); 
            } catch (e) {
                this.activeSources.delete(oldest);
            }
        }
    }

    public setOutputTrim(db: number) {
        if (isFinite(db)) this.outputTrim.gain.setTargetAtTime(dbToGain(db), this.audioContext.currentTime, 0.02);
    }

    public setPreampGain(gain: number) {
        if (isFinite(gain)) {
            this.preamp.gain.setTargetAtTime(gain, this.audioContext.currentTime, 0.02);
        }
    }

    async init(): Promise<boolean> {
        return this.loadInstrument('darkTelecaster', {
            'c6': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_C6.ogg',
            'b5': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_B5.ogg',
            'a5': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_A5.ogg',
            'g5': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_G5.ogg',
            'f5': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_F5.ogg',
            'e5': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_E5.ogg',
            'd5': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_D5.ogg',
            'c5': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_C5.ogg',
            'b4': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_B4.ogg',
            'a4': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_A4.ogg',
            'g4': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_G4.ogg',
            'f4': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_F4.ogg',
            'e4': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_E4.ogg',
            'd4': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_D4.ogg',
            'c4': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_C4.ogg',
            'b3': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_B3.ogg',
            'a3': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_A3.ogg',
            'g3': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_G3.ogg',
            'f3': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_F3.ogg',
            'e3': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_E3.ogg',
            'd3': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_D3.ogg',
            'c3': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_C3.ogg',
            'b2': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_B2.ogg',
            'a2': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_A2.ogg',
            'g2': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_G2.ogg',
            'f2': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_F2.ogg',
            'e2': '/assets/acoustic_guitar_samples/telecaster/TELECASTER_E2.ogg',
        });
    }

    async loadInstrument(instrumentName: 'darkTelecaster', sampleMap: Record<string, string>): Promise<boolean> {
        if (this.isInitialized || this.isLoading) return true;
        this.isLoading = true;

        try {
            const loadedBuffers = new Map<number, AudioBuffer>();
            const loadSample = async (url: string) => {
                const arrayBuffer = await vault.fetch(url);
                if (!arrayBuffer) return null;
                return await this.audioContext.decodeAudioData(arrayBuffer.slice(0));
            };
            
            const notePromises = Object.entries(sampleMap).map(async ([key, url]) => {
                const midi = this.keyToMidi(key);
                if (midi) {
                    const buffer = await loadSample(url);
                    if (buffer) loadedBuffers.set(midi, buffer);
                }
            });

            await Promise.all(notePromises);
            this.instruments.set(instrumentName, { buffers: loadedBuffers });
            this.isInitialized = true;
            this.isLoading = false;
            return true;
        } catch (error) {
            this.isLoading = false;
            return false;
        }
    }
    
    public schedule(notes: Note[], time: number, tempo: number = 120) {
        const instrument = this.instruments.get('darkTelecaster');
        if (!this.isInitialized || !instrument) return;

        notes.forEach(note => {
            if (note.technique && (note.technique.startsWith('F_') || note.technique.startsWith('S_'))) {
                this.playPattern(instrument, note, time, tempo);
            } else {
                this.playSingleNote(instrument, note, time);
            }
        });
    }

    private playPattern(instrument: SamplerInstrument, note: Note, barStartTime: number, tempo: number) {
        const patternName = note.technique as string;
        const patternData = GUITAR_PATTERNS[patternName];
        if (!patternData) return;

        const voicingName = note.params?.voicingName || 'E7_open';
        const voicing = BLUES_GUITAR_VOICINGS[voicingName];
        if (!voicing) return;

        const beatDuration = 60 / tempo;
        const ticksPerBeat = 3;

        for (const event of patternData.pattern) {
            for (const tick of event.ticks) {
                const noteTimeInBar = (tick / ticksPerBeat) * beatDuration;
                for (const stringIndex of event.stringIndices) {
                    if (stringIndex < voicing.length) {
                        const midiNote = voicing[voicing.length - 1 - stringIndex];
                        const { buffer, midi: sampleMidi } = this.findBestSample(instrument, midiNote);
                        if (buffer) {
                             const playTime = barStartTime + noteTimeInBar + ((patternData.rollDuration / ticksPerBeat) * beatDuration * (voicing.length - 1 - stringIndex));
                             this.playSample(buffer, sampleMidi, midiNote, playTime, note.velocity || 0.7, note.duration || 1.0);
                        }
                    }
                }
            }
        }
    }

    private playSingleNote(instrument: SamplerInstrument, note: Note, startTime: number) {
        const { buffer, midi: sampleMidi } = this.findBestSample(instrument, note.midi);
        if (buffer) {
            this.playSample(buffer, sampleMidi, note.midi, startTime + (note.time || 0), note.velocity || 0.7, note.duration || 1.0);
        }
    }
    
    private playSample(buffer: AudioBuffer, sampleMidi: number, targetMidi: number, startTime: number, velocity: number, duration: number) {
        if (!isFinite(startTime) || !isFinite(velocity)) return;
        
        const now = this.audioContext.currentTime;
        const playTime = Math.max(startTime, now + 0.005);

        this.enforceSamplerQuota();

        const source = this.audioContext.createBufferSource();
        source.buffer = buffer;
        const gainNode = this.audioContext.createGain();

        source.connect(gainNode).connect(this.preamp);

        const playbackRate = Math.pow(2, (targetMidi - sampleMidi) / 12);
        source.playbackRate.value = isFinite(playbackRate) ? playbackRate : 1.0;

        gainNode.gain.setValueAtTime(0, playTime);
        gainNode.gain.linearRampToValueAtTime(velocity, playTime + 0.022);
        
        const stopTime = playTime + 6.0;
        gainNode.gain.setTargetAtTime(0.0001, playTime + duration, 0.8);

        source.start(playTime);
        source.stop(stopTime);

        const cleanup = () => {
            this.activeSources.delete(source);
            this.activeCleanups.delete(source);
            source.onended = null;
            try { source.disconnect(); } catch (e) {}
            try { gainNode.disconnect(); } catch (e) {}
        };
        this.activeSources.add(source);
        this.activeCleanups.set(source, cleanup);
        source.onended = cleanup;
    }

    private findBestSample(instrument: SamplerInstrument, targetMidi: number): { buffer: AudioBuffer | null, midi: number } {
        const availableMidis = Array.from(instrument.buffers.keys());
        if (availableMidis.length === 0) return { buffer: null, midi: targetMidi };
        const closestMidi = availableMidis.reduce((prev, curr) => 
            Math.abs(curr - targetMidi) < Math.abs(prev - targetMidi) ? curr : prev
        );
        return { buffer: instrument.buffers.get(closestMidi) ?? null, midi: closestMidi };
    }
    
    private keyToMidi(key: string): number | null {
        const noteMatch = key.toLowerCase().match(/([a-g][b#]?)(\d)/);
        if (!noteMatch) return null;
        let [, name, octaveStr] = noteMatch;
        const octave = parseInt(octaveStr) + 1;
        const noteMap: Record<string, number> = { 'c': 0, 'c#': 1, 'db': 1, 'd': 2, 'd#': 3, 'eb': 3, 'e': 4, 'f': 5, 'f#': 6, 'gb': 6, 'g': 7, 'g#': 8, 'ab': 8, 'a': 9, 'a#': 10, 'bb': 10, 'b': 11 };
        return 12 * octave + noteMap[name];
    }

    public stopAll() {
        const entries = Array.from(this.activeCleanups.entries());
        this.activeCleanups.clear();
        this.activeSources.clear();
        entries.forEach(([source, cleanup]) => {
            try {
                source.onended = null;
                source.stop();
            } catch (e) {}
            cleanup();
        });
    }

    public dispose() {
        this.stopAll();
        this.preamp.disconnect();
        this.hpf.disconnect();
        this.delay.disconnect();
        this.feedbackGain.disconnect();
        this.delayMix.disconnect();
        this.outputTrim.disconnect();
    }
}
