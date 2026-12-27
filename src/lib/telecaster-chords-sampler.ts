import type { Note as NoteEvent } from "@/types/music";
import { TELECASTER_CHORD_SAMPLES } from "./assets/telecaster-chord-samples";
import { dbToGain } from './guitar-loudness';
import { vault } from './audio-cache';

/**
 * @fileOverview Telecaster Chords Sampler V3.6 — "Eternal Tail Protocol".
 * #ЗАЧЕМ: Устранение глотания хвостов (ПЛАН №3700).
 */
export class TelecasterChordsSampler {
    private audioContext: AudioContext;
    private samples: Map<string, AudioBuffer[]> = new Map();
    public output: GainNode;
    public isInitialized: boolean = false;
    private isFullyInitialized: boolean = false;
    private isLoading: boolean = false;
    private preamp: GainNode;
    private activeSources: Set<AudioBufferSourceNode> = new Set();
    private activeCleanups: Map<AudioBufferSourceNode, () => void> = new Map();
    private readonly MAX_CACHED_CHORDS = 24; 

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.output = this.audioContext.createGain();
        
        this.preamp = this.audioContext.createGain();
        this.preamp.gain.value = 0.9; 
        this.preamp.connect(this.output);
        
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

        const coreChords = ['C', 'Cm', 'G', 'Gm', 'D', 'Dm', 'A', 'Am', 'E', 'Em', 'F', 'Fm', 'Bb', 'Bm'];
        const samplePromises: Promise<void>[] = [];

        for (const chordName in TELECASTER_CHORD_SAMPLES) {
            if (minimal && !coreChords.includes(chordName)) continue;
            const urls = TELECASTER_CHORD_SAMPLES[chordName];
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
            const match = this.findBestChordMatch(note.chordName || '');
            if (!match) return;

            const buffers = this.samples.get(match.key);
            if (buffers && buffers.length > 0) {
                const buffer = buffers[Math.floor(Math.random() * buffers.length)];
                
                const now = this.audioContext.currentTime;
                const t0 = Math.max(startTime + note.time, now + 0.005);
                if (!isFinite(t0)) return;

                this.enforceSamplerQuota();

                const source = this.audioContext.createBufferSource();
                source.buffer = buffer;
                if (match.semitones !== 0) {
                    source.playbackRate.value = Math.pow(2, match.semitones / 12);
                }
                
                const noteGain = this.audioContext.createGain();
                const velocity = note.velocity ?? 0.7;
                
                source.connect(noteGain);
                noteGain.connect(this.preamp);
                
                noteGain.gain.setValueAtTime(0, t0);
                noteGain.gain.linearRampToValueAtTime(velocity, t0 + 0.01);
                
                const CAP = 6.0;
                const stopTime = t0 + CAP;
                
                source.start(t0);
                
                // Мягкий спад (tau 1.0)
                noteGain.gain.setTargetAtTime(0.0001, t0 + (note.duration || 1.0), 1.0);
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

    private findBestChordMatch(requestedChord: string): { key: string; semitones: number } | null {
        if (!requestedChord) return null;
        const target = requestedChord.trim();
        const rootMatch = target.match(/^([A-G][#b]?)(.*)$/);
        if (!rootMatch) return null;

        const NOTE_TO_PC: Record<string, number> = {
            C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5,
            'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11
        };
        const ENHARMONIC_ALIAS: Record<string, string> = {
            'C#': 'Db', Db: 'C#', 'D#': 'Eb', Eb: 'D#', 'F#': 'Gb', Gb: 'F#',
            'G#': 'Ab', Ab: 'G#', 'A#': 'Bb', Bb: 'A#'
        };

        const rawRoot = rootMatch[1];
        const rawSuffix = rootMatch[2];
        const isMinor = /^m(?!aj)/i.test(rawSuffix);
        const quality = isMinor ? 'm' : '';
        const aliasRoot = ENHARMONIC_ALIAS[rawRoot];

        const candidates: string[] = [
            target,
            ...(aliasRoot ? [aliasRoot + rawSuffix] : []),
            rawRoot + quality,
            ...(aliasRoot ? [aliasRoot + quality] : [])
        ];

        for (const cand of candidates) {
            const list = this.samples.get(cand);
            if (list && list.length > 0) return { key: cand, semitones: 0 };
        }

        const targetPc = NOTE_TO_PC[rawRoot];
        if (targetPc === undefined) return null;

        // Подбираем ближайший загруженный аккорд того же наклонения (мажор/минор) в пределах ±2 полутонов.
        let bestKey: string | null = null;
        let bestShift = 99;
        this.samples.forEach((buffers, key) => {
            if (!buffers || buffers.length === 0) return;
            const m = key.match(/^([A-G][#b]?)(m?)$/);
            if (!m) return;
            if ((m[2] === 'm') !== isMinor) return;
            const keyPc = NOTE_TO_PC[m[1]];
            if (keyPc === undefined) return;
            let diff = targetPc - keyPc;
            while (diff > 6) diff -= 12;
            while (diff < -6) diff += 12;
            if (Math.abs(diff) < Math.abs(bestShift)) {
                bestShift = diff;
                bestKey = key;
            }
        });

        if (bestKey && Math.abs(bestShift) <= 2) {
            return { key: bestKey, semitones: bestShift };
        }

        // Последний резерв: мажорная тоника или её энгармоник без сдвига.
        for (const fallback of [rawRoot, aliasRoot]) {
            if (fallback && (this.samples.get(fallback)?.length || 0) > 0) {
                return { key: fallback, semitones: 0 };
            }
        }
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
        this.output.disconnect();
    }
}
