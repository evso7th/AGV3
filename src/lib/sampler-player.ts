import type { Note } from "@/types/music";
import { vault } from './audio-cache';

type SamplerInstrument = {
    buffers: Map<number, AudioBuffer>; 
    noteRange: [number, number];
};

/**
 * #ЗАЧЕМ: Универсальный сэмплер V4.9 — "Leak Resilience".
 * #CHTO: Устранение утечки GainNode (PLAN №3901).
 */
export class SamplerPlayer {
    private audioContext: AudioContext;
    private outputNode: GainNode;
    private instruments = new Map<string, SamplerInstrument>();
    public isInitialized = false;
    private isLoading = false;
    private preamp: GainNode; 
    private hpf: BiquadFilterNode; 
    private activeSources: Set<AudioBufferSourceNode> = new Set();
    private activeCleanups: Map<AudioBufferSourceNode, () => void> = new Map();

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.outputNode = this.audioContext.createGain();
        
        this.preamp = this.audioContext.createGain();
        this.preamp.gain.value = 0.6; 

        this.hpf = this.audioContext.createBiquadFilter();
        this.hpf.type = 'highpass';
        this.hpf.frequency.value = 150;
        
        this.preamp.connect(this.hpf);
        this.hpf.connect(this.outputNode);
        
        this.outputNode.connect(destination);
    }
    
    private enforceSamplerQuota(maxAllowed = 24) {
        if (this.activeSources.size < maxAllowed) return;
        const oldest = this.activeSources.values().next().value;
        if (oldest) {
            try { 
                // #ЗАЧЕМ: Мы НЕ обнуляем onended. stop() вызовет штатную очистку в schedule.
                oldest.stop(); 
            } catch (e) { this.activeSources.delete(oldest); }
        }
    }

    public setPreampGain(gain: number) {
        if (isFinite(gain)) {
            this.preamp.gain.setTargetAtTime(gain, this.audioContext.currentTime, 0.02);
        }
    }

    public setVolume(volume: number) {
        if (isFinite(volume)) {
            this.outputNode.gain.setTargetAtTime(volume, this.audioContext.currentTime, 0.02);
        }
    }


    async loadInstrument(instrumentName: string, sampleMap: Record<string, string>): Promise<boolean> {
        if (this.instruments.has(instrumentName)) {
            return true;
        }

        try {
            const loadedBuffers = new Map<number, AudioBuffer>();
            let minMidi = Infinity;
            let maxMidi = -Infinity;

            const loadPromises = Object.entries(sampleMap).map(async ([noteStr, url]) => {
                const midi = this.noteToMidi(noteStr);
                if (midi === null) return;
                
                minMidi = Math.min(minMidi, midi);
                maxMidi = Math.max(maxMidi, midi);

                try {
                    const arrayBuffer = await vault.fetch(url);
                    if (arrayBuffer) {
                        const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer.slice(0));
                        loadedBuffers.set(midi, audioBuffer);
                    }
                } catch (error) {
                    console.warn(`[Sampler] Failed to decode ${url}`);
                }
            });

            await Promise.all(loadPromises);

            if (loadedBuffers.size === 0) {
                console.warn(`[Sampler] No buffers loaded for ${instrumentName}`);
                return false;
            }
            
            this.instruments.set(instrumentName, {
                buffers: loadedBuffers,
                noteRange: [minMidi, maxMidi],
            });
            
            this.isInitialized = true;
            return true;
        } catch (error) {
            console.error(`[Sampler] Critical error loading ${instrumentName}:`, error);
            return false;
        }
    }
    
    public schedule(instrumentName: string, notes: Note[], time: number, loggerPrefix?: string) {
        if (!this.isInitialized) return;
        const instrument = this.instruments.get(instrumentName);
        if (!instrument) return;

        notes.forEach(note => {
            const { buffer, midi: sampleMidi } = this.findClosestSample(instrument, note.midi);
            if (!buffer) return;

            const now = this.audioContext.currentTime;
            const playTime = Math.max(time + note.time, now + 0.005);
            
            const velocity = note.velocity ?? 0.7;
            const duration = note.duration || 1.0;

            if (!isFinite(velocity) || !isFinite(playTime)) return;
            this.enforceSamplerQuota();

            const source = this.audioContext.createBufferSource();
            source.buffer = buffer;
            
            const gainNode = this.audioContext.createGain();
            source.connect(gainNode);
            gainNode.connect(this.preamp);

            const playbackRate = Math.pow(2, (note.midi - sampleMidi) / 12);
            source.playbackRate.value = isFinite(playbackRate) ? playbackRate : 1.0;

            gainNode.gain.setValueAtTime(0, playTime);
            gainNode.gain.linearRampToValueAtTime(velocity, playTime + 0.005);
            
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
        });
    }

    private findClosestSample(instrument: SamplerInstrument, targetMidi: number): { buffer: AudioBuffer | null, midi: number } {
        const availableMidis = Array.from(instrument.buffers.keys());
        if (availableMidis.length === 0) return { buffer: null, midi: targetMidi };
        const closestMidi = availableMidis.reduce((prev, curr) => 
            Math.abs(curr - targetMidi) < Math.abs(prev - targetMidi) ? curr : prev
        );
        return { buffer: instrument.buffers.get(closestMidi) ?? null, midi: closestMidi };
    }

    private noteToMidi(note: string): number | null {
        const match = note.match(/([A-G])([#b]?)(-?\d+)/);
        if (!match) return null;
        const noteName = `${match[1].toUpperCase()}${match[2]}`;
        const octave = parseInt(match[3], 10);
        const noteMap: Record<string, number> = { 'C': 0, 'C#': 1, 'DB': 1, 'D': 2, 'D#': 3, 'EB': 3, 'E': 4, 'F': 5, 'F#': 6, 'GB': 6, 'G': 7, 'G#': 8, 'AB': 8, 'A': 9, 'A#': 10, 'BB': 10, 'B': 11 };
        return 12 * (octave + 1) + (noteMap[noteName] ?? 0);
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
        this.outputNode.disconnect();
    }
}
