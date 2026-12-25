import type { Note } from "@/types/music";
import { dbToGain } from './guitar-loudness';
import { vault } from './audio-cache';

/**
 * @fileOverview Yamaha CS-80 Sampler V6.9 — "Lean Start".
 * #ЗАЧЕМ: Реализация минимальной загрузки (minimal) для экономии RAM.
 */

const CS80_NOTE_NAMES = ["c", "c", "d", "eb", "e", "f", "f", "g", "g", "a", "bb", "b"];

const getCS80Path = (layer: 1 | 2, midi: number) => {
    const octave = Math.floor(midi / 12) - 1;
    const name = CS80_NOTE_NAMES[midi % 12];
    const layerFolder = layer === 1 ? "norm_notes" : "long_notes";
    return `/assets/acoustic_guitar_samples/CS80/${layerFolder}/cs-80-guitar-${layer}-${midi}-${name}${octave}-vel-127.ogg`;
};

type CS80Layer = {
    norm: AudioBuffer;
    long: AudioBuffer;
};

export class CS80GuitarSampler {
    private audioContext: AudioContext;
    private destination: AudioNode;
    private buffers = new Map<number, CS80Layer>();
    public isInitialized = false;
    private isFullyInitialized = false;
    private isLoading = false;
    private preamp: GainNode;
    private hpf: BiquadFilterNode;
    private outputTrim: GainNode;
    private activeSources: Set<AudioBufferSourceNode> = new Set();

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.destination = destination;
        this.preamp = this.audioContext.createGain();
        this.preamp.gain.value = 0.4; 

        this.hpf = this.audioContext.createBiquadFilter();
        this.hpf.type = 'highpass';
        this.hpf.frequency.value = 150;

        this.outputTrim = this.audioContext.createGain();
        this.outputTrim.gain.value = 1.0;

        this.preamp.connect(this.hpf);
        this.hpf.connect(this.outputTrim);
        this.outputTrim.connect(this.destination);
    }

    private enforceSamplerQuota(maxAllowed = 12) {
        if (this.activeSources.size < maxAllowed) return;
        const oldest = this.activeSources.values().next().value;
        if (oldest) {
            try { 
                oldest.stop(); 
            } catch (e) { this.activeSources.delete(oldest); }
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

    async init(minimal = false): Promise<boolean> {
        if (this.isFullyInitialized) return true;
        if (minimal && this.isInitialized) return true;
        this.isLoading = true;
        
        try {
            const loadSample = async (url: string) => {
                const arrayBuffer = await vault.fetch(url);
                if (!arrayBuffer) return null;
                return await this.audioContext.decodeAudioData(arrayBuffer.slice(0));
            };

            const loadPromises: Promise<void>[] = [];
            
            // #ЗАЧЕМ: Режим минимальной загрузки. Берем только ключевые ноты (октавы).
            const midiStart = 36;
            const midiEnd = 96;
            
            for (let midi = midiStart; midi <= midiEnd; midi++) {
                // Если minimal, грузим только каждые 12 нот (октавные якоря)
                if (minimal && (midi % 12 !== 0)) continue;

                loadPromises.push((async () => {
                    if (this.buffers.has(midi)) return;
                    const norm = await loadSample(getCS80Path(1, midi));
                    const long = await loadSample(getCS80Path(2, midi));
                    if (norm && long) {
                        this.buffers.set(midi, { norm, long });
                    }
                })());
            }

            await Promise.all(loadPromises);
            this.isInitialized = true;
            if (!minimal) this.isFullyInitialized = true;
            this.isLoading = false;
            return true;
        } catch (error) {
            this.isLoading = false;
            return false;
        }
    }

    public schedule(notes: Note[], time: number, tempo: number = 72) {
        if (!this.isInitialized) return;
        const barDuration = (60 / tempo) * 4;

        notes.forEach(note => {
            const layer = this.buffers.get(note.midi);
            const isLong = (note.duration || 0) >= barDuration;

            if (!layer) {
                this.playClosest(note, time, isLong, tempo);
                return;
            }

            const buffer = isLong ? layer.long : layer.norm;
            this.playSample(buffer, note.midi, note.midi, time + note.time, note.velocity || 0.7, note.duration || 1.0, tempo);
        });
    }

    private playClosest(note: Note, time: number, isLong: boolean, tempo: number = 72) {
        const keys = Array.from(this.buffers.keys());
        if (keys.length === 0) return;
        const targetMidi = note.midi;
        const closestMidi = keys.reduce((prev, curr) => 
            Math.abs(curr - targetMidi) < Math.abs(prev - targetMidi) ? curr : prev
        );
        const layer = this.buffers.get(closestMidi);
        if (!layer) return;

        const buffer = isLong ? layer.long : layer.norm;
        this.playSample(buffer, closestMidi, targetMidi, time + note.time, note.velocity || 0.7, note.duration || 1.0, tempo);
    }

    private playSample(buffer: AudioBuffer, sampleMidi: number, targetMidi: number, startTime: number, velocity: number, duration: number, tempo: number = 72) {
        if (!isFinite(startTime) || !isFinite(velocity)) return;
        
        const now = this.audioContext.currentTime;
        const playTime = Math.max(startTime, now + 0.005);

        this.enforceSamplerQuota();

        const source = this.audioContext.createBufferSource();
        source.buffer = buffer;
        const gainNode = this.audioContext.createGain();

        source.connect(gainNode).connect(this.preamp);

        const pitchRate = Math.pow(2, (targetMidi - sampleMidi) / 12);
        source.playbackRate.value = isFinite(pitchRate) ? pitchRate : 1.0;

        gainNode.gain.setValueAtTime(0, playTime);
        gainNode.gain.linearRampToValueAtTime(velocity, playTime + 0.01);
        
        const stopTime = playTime + 6.0;
        gainNode.gain.setTargetAtTime(0.0001, playTime + duration, 1.2); 

        source.start(playTime);
        source.stop(stopTime);

        this.activeSources.add(source);
        source.onended = () => {
            this.activeSources.delete(source);
            source.onended = null;
            try { 
                source.disconnect();
                gainNode.disconnect(); 
            } catch(e) {}
        };
    }

    public stopAll() {
        this.activeSources.forEach(source => {
            try { 
                source.onended = null;
                source.stop(); 
                source.disconnect();
            } catch(e) {}
        });
        this.activeSources.clear();
    }

    public dispose() { this.stopAll(); this.preamp.disconnect(); this.hpf.disconnect(); this.outputTrim.disconnect(); }
}
