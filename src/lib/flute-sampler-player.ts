import type { Note } from "@/types/music";
import { vault } from './audio-cache';

/**
 * #ЗАЧЕМ: Сэмплер флейты V4.9 — "Timing Resiliency".
 * #ЧТО: Устранение RangeError при планировании в прошлом.
 */

type VelocitySample = {
    velocity: number;
    file: string;
};

type SamplerInstrument = {
    buffers: Map<number, { velocity: number; buffer: AudioBuffer }[]>;
};

export class FluteSamplerPlayer {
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
        this.preamp.gain.value = 1.5;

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
            try { oldest.stop(); } catch (e) {}
            this.activeCleanups.get(oldest)?.();
        }
    }

    public setPreampGain(gain: number) {
        if (isFinite(gain)) {
            this.preamp.gain.setTargetAtTime(gain, this.audioContext.currentTime, 0.02);
        }
    }

    public setVolume(volume: number) {
        if (!isFinite(volume)) return;
        this.outputNode.gain.setTargetAtTime(volume, this.audioContext.currentTime, 0.01);
    }

    async loadInstrument(instrumentName: string, sampleMap: Record<string, VelocitySample[]>): Promise<boolean> {
        if (this.instruments.has(instrumentName)) {
            return true;
        }

        try {
            const loadedBuffers = new Map<number, { velocity: number; buffer: AudioBuffer }[]>();
            
            const loadPromises = Object.entries(sampleMap).flatMap(([noteStr, samples]) => {
                const midi = this.noteToMidi(noteStr);
                if (midi === null) return [];
                
                if (!loadedBuffers.has(midi)) {
                    loadedBuffers.set(midi, []);
                }
                
                return samples.map(async (sample) => {
                    try {
                        const arrayBuffer = await vault.fetch(sample.file);
                        if (!arrayBuffer) return;
                        const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer.slice(0));
                        loadedBuffers.get(midi)!.push({ velocity: sample.velocity, buffer: audioBuffer });
                    } catch (error) {}
                });
            });

            await Promise.all(loadPromises);

            for (const samples of loadedBuffers.values()) {
                samples.sort((a, b) => a.velocity - b.velocity);
            }

            if (Array.from(loadedBuffers.values()).every(arr => arr.length === 0)) {
                 return false;
            }
            
            this.instruments.set(instrumentName, { buffers: loadedBuffers });
            this.isInitialized = true;
            return true;
        } catch (error) {
            return false;
        }
    }
    
    public schedule(notes: Note[], time: number) {
        const instrument = this.instruments.get('flute');
        if (!this.isInitialized || !instrument) return;

        notes.forEach(note => {
            const { buffer, midi: sampleMidi } = this.findBestSample(instrument, note.midi, note.velocity);
            if (!buffer) return;

            const now = this.audioContext.currentTime;
            const playTime = Math.max(time + note.time, now + 0.005);
            
            const velocity = note.velocity ?? 0.7;
            const duration = note.duration || 1.0;

            if (!isFinite(playTime) || !isFinite(velocity) || !isFinite(note.midi) || !isFinite(sampleMidi)) return;
            this.enforceSamplerQuota();

            const source = this.audioContext.createBufferSource();
            source.buffer = buffer;
            
            const gainNode = this.audioContext.createGain();
            
            const playbackRate = Math.pow(2, (note.midi - sampleMidi) / 12);
            if (!isFinite(playbackRate)) return;

            gainNode.gain.setValueAtTime(0, playTime);
            gainNode.gain.linearRampToValueAtTime(velocity, playTime + 0.005);

            source.connect(gainNode);
            gainNode.connect(this.preamp);

            source.playbackRate.value = playbackRate;

            const stopTime = playTime + 6.0;
            gainNode.gain.setTargetAtTime(0.0001, playTime + duration, 0.9);

            let cleaned = false;
            const cleanup = () => {
                if (cleaned) return;
                cleaned = true;
                this.activeSources.delete(source);
                this.activeCleanups.delete(source);
                source.onended = null;
                try { source.disconnect(); } catch (e) {}
                try { gainNode.disconnect(); } catch (e) {}
            };

            this.activeSources.add(source);
            this.activeCleanups.set(source, cleanup);
            source.onended = cleanup;

            source.start(playTime);
            source.stop(stopTime);
        });
    }

    private findBestSample(instrument: SamplerInstrument, targetMidi: number, targetVelocity: number = 0.7): { buffer: AudioBuffer | null, midi: number } {
        const availableMidiNotes = Array.from(instrument.buffers.keys());
        
        if (availableMidiNotes.length === 0) return { buffer: null, midi: targetMidi };
        const closestMidi = availableMidiNotes.reduce((prev, curr) => 
            Math.abs(curr - targetMidi) < Math.abs(prev - targetMidi) ? curr : prev
        );

        const velocityLayers = instrument.buffers.get(closestMidi);
        if (!velocityLayers || velocityLayers.length === 0) {
            return { buffer: null, midi: closestMidi };
        }
        
        let bestSample = velocityLayers.find(sample => sample.velocity >= targetVelocity);
        
        if (!bestSample) {
            bestSample = velocityLayers[velocityLayers.length - 1];
        }

        return { buffer: bestSample.buffer, midi: closestMidi };
    }

    private noteToMidi(note: string): number | null {
        const match = note.match(/([A-G])([#b]?)(-?\d+)/);
        if (!match) return null;
        
        const noteName = `${match[1].toUpperCase()}${match[2]}`;
        const octave = parseInt(match[3], 10);
        
        const noteMap: Record<string, number> = {
            'C': 0, 'C#': 1, 'DB': 1, 'D': 2, 'D#': 3, 'EB': 3, 'E': 4,
            'F': 5, 'F#': 6, 'GB': 6, 'G': 7, 'G#': 8, 'AB': 8, 'A': 9, 'A#': 10, 'BB': 10, 'B': 11
        };

        const noteIndex = noteMap[noteName];
        if (noteIndex === undefined) return null;

        return 12 * (octave + 1) + noteIndex;
    }

    public stopAll() {
        Array.from(this.activeSources).forEach(source => {
            try { source.stop(); } catch (e) {}
            this.activeCleanups.get(source)?.();
        });
        this.activeSources.clear();
        this.activeCleanups.clear();
    }

    public dispose() {
        this.stopAll();
        try { this.preamp.disconnect(); } catch (e) {}
        try { this.hpf.disconnect(); } catch (e) {}
        try { this.outputNode.disconnect(); } catch (e) {}
    }
}
