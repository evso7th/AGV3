import type { Note as NoteEvent } from "@/types/music";
import { YAMAHA_CHORD_SAMPLES } from "./assets/yamaha-chord-samples";
import { dbToGain } from './guitar-loudness';
import { vault } from './audio-cache';

/**
 * @fileOverview Yamaha Chords Sampler V1.8 — "Timing Resiliency".
 * #ЗАЧЕМ: Устранение RangeError при планировании в прошлом.
 */
export class YamahaChordsSampler {
    private audioContext: AudioContext;
    private samples: Map<string, AudioBuffer[]> = new Map();
    public output: GainNode;
    public isInitialized: boolean = false;
    private isFullyInitialized: boolean = false;
    private isLoading: boolean = false;
    private preamp: GainNode;
    private hpf: BiquadFilterNode;
    private activeSources: Set<AudioBufferSourceNode> = new Set();
    private activeCleanups: Map<AudioBufferSourceNode, () => void> = new Map();
    private readonly MAX_CACHED_CHORDS = 24;

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.output = this.audioContext.createGain();
        
        this.preamp = this.audioContext.createGain();
        this.preamp.gain.value = 1.0; 

        this.hpf = this.audioContext.createBiquadFilter();
        this.hpf.type = 'highpass';
        this.hpf.frequency.value = 150;

        this.preamp.connect(this.hpf);
        this.hpf.connect(this.output);
        this.output.connect(destination);
    }

    public setPreampGain(gain: number) {
        if (isFinite(gain)) {
            const now = this.audioContext.currentTime;
            this.preamp.gain.cancelScheduledValues(now);
            this.preamp.gain.setTargetAtTime(gain, now, 0.02);
        }
    }

    private enforceSamplerQuota(maxAllowed = 12) {
        if (this.activeSources.size < maxAllowed) return;
        const oldest = this.activeSources.values().next().value;
        if (oldest) {
            try { oldest.stop(); } catch (e) {
                const cleanup = this.activeCleanups.get(oldest);
                if (cleanup) cleanup();
                else this.activeSources.delete(oldest);
            }
        }
    }

    async init(minimal = false) {
        if (this.isFullyInitialized) return;
        if (minimal && this.isInitialized) return;
        this.isLoading = true;

        const coreChords = ['C', 'Cm', 'G', 'D', 'Dm', 'A', 'Am', 'E', 'Em', 'F', 'Bm'];
        const samplePromises: Promise<void>[] = [];

        for (const chordName in YAMAHA_CHORD_SAMPLES) {
            if (minimal && !coreChords.includes(chordName)) continue;
            const urls = YAMAHA_CHORD_SAMPLES[chordName];
            samplePromises.push(this.loadChordBuffers(chordName, urls));
        }

        await Promise.all(samplePromises);
        this.isInitialized = true;
        if (!minimal) this.isFullyInitialized = true;
        this.isLoading = false;
    }

    private async loadChordBuffers(chordName: string, urls: string[]) {
        if (!this.samples.has(chordName)) {
            if (this.samples.size >= this.MAX_CACHED_CHORDS) {
                const firstKey = this.samples.keys().next().value;
                if (firstKey) this.samples.delete(firstKey);
            }
            this.samples.set(chordName, []);
        }
        const bufferList = this.samples.get(chordName)!;
        
        for (const url of urls) {
            try {
                const arrayBuffer = await vault.fetch(url);
                if (arrayBuffer) {
                    const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer.slice(0));
                    bufferList.push(audioBuffer);
                }
            } catch (e) {}
        }
    }
    
    public schedule(notes: (NoteEvent & { chordName?: string })[], startTime: number) {
        if (!this.isInitialized || notes.length === 0) return;

        notes.forEach(note => {
            const matchedName = this.findBestChordMatch(note.chordName || '');
            if (!matchedName) return;

            const buffers = this.samples.get(matchedName);
            if (buffers && buffers.length > 0) {
                const buffer = buffers[Math.floor(Math.random() * buffers.length)];
                
                // #ЗАЧЕМ: Защита от RangeError.
                const now = this.audioContext.currentTime;
                const playTime = Math.max(startTime + note.time, now + 0.005);
                if (!isFinite(playTime)) return;

                this.enforceSamplerQuota();

                const source = this.audioContext.createBufferSource();
                source.buffer = buffer;
                
                const noteGain = this.audioContext.createGain();
                const velocity = note.velocity ?? 0.7;
                
                source.connect(noteGain);
                noteGain.connect(this.preamp);
                
                noteGain.gain.setValueAtTime(0, playTime);
                noteGain.gain.linearRampToValueAtTime(velocity, playTime + 0.01);
                
                const CAP = 6.0;
                const stopTime = playTime + CAP;
                
                source.start(playTime);
                
                noteGain.gain.setTargetAtTime(0.0001, playTime + (note.duration || 1.0), 1.0);
                source.stop(stopTime);

                const cleanup = () => {
                    this.activeSources.delete(source);
                    this.activeCleanups.delete(source);
                    source.onended = null;
                    try { source.disconnect(); } catch (e) {}
                    try { noteGain.disconnect(); } catch (e) {}
                };
                this.activeSources.add(source);
                this.activeCleanups.set(source, cleanup);
                source.onended = cleanup;
            }
        });
    }

    private findBestChordMatch(requestedChord: string): string | null {
        if (!requestedChord) return null;
        const target = requestedChord.trim();
        if (this.samples.has(target)) return target;
        let simplified = target.replace(/(m?)(maj|dim|aug|sus|add|dim)?\d+$/, '$1');
        if (this.samples.has(simplified)) return simplified;
        const root = target.match(/^[A-G][#b]?/)?.[0];
        if (root && this.samples.has(root)) return root;
        return null;
    }

    public setVolume(volume: number) {
        if (isFinite(volume)) {
            const now = this.audioContext.currentTime;
            this.output.gain.cancelScheduledValues(now);
            this.output.gain.setTargetAtTime(volume, now, 0.02);
        }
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
        this.output.disconnect();
    }
}
