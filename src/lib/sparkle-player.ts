import type { Genre, Mood } from '@/types/music';
import { vault } from './audio-cache';

/**
 * @fileOverview Плеер текстур V15.5 — "Global Accessibility Fix".
 * #ЗАЧЕМ: Устранение лишних блокировок и улучшение выбора пула.
 */

export class SparklePlayer {
    private audioContext: AudioContext;
    private gainNode: GainNode;
    private hpf: BiquadFilterNode;
    private preamp: GainNode;
    private melodicBuffers: AudioBuffer[] = [];
    private organicBuffers: AudioBuffer[] = [];
    public isInitialized = false;
    private isFullyInitialized = false;
    private activeSources: Set<AudioBufferSourceNode> = new Set();

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.gainNode = this.audioContext.createGain();
        
        this.preamp = this.audioContext.createGain();
        this.preamp.gain.value = 0.35; // Увеличен преамп для прозрачности

        this.hpf = this.audioContext.createBiquadFilter();
        this.hpf.type = 'highpass';
        this.hpf.frequency.value = 200;

        this.preamp.connect(this.hpf);
        this.hpf.connect(this.gainNode);
        this.gainNode.connect(destination);
    }

    private enforceSamplerQuota(maxAllowed = 24) {
        if (this.activeSources.size < maxAllowed) return;
        const oldest = this.activeSources.values().next().value;
        if (oldest) {
            try { oldest.stop(); } catch (e) { this.activeSources.delete(oldest); }
        }
    }

    async init(limitPerCategory: number = -1) {
        if (this.isFullyInitialized) return;
        if (limitPerCategory > 0 && this.isInitialized) return;

        try {
            const response = await fetch('/sparkles-manifest.json');
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            const sparkleSamples = await response.json();

            const categories = Object.keys(sparkleSamples) as (keyof typeof sparkleSamples)[];
            const loadTasks: Promise<void>[] = [];

            for (const cat of categories) {
                const urls = sparkleSamples[cat];
                const targetUrls = limitPerCategory > 0 ? urls.slice(0, limitPerCategory) : urls;
                const bufferTarget = cat === 'MELODIC' ? this.melodicBuffers : this.organicBuffers;

                targetUrls.forEach((url: string) => {
                    loadTasks.push(this.loadSample(url).then(buf => {
                        if (buf && !bufferTarget.includes(buf)) bufferTarget.push(buf);
                    }));
                });
            }

            await Promise.all(loadTasks);
            this.isInitialized = true;
            if (limitPerCategory === -1) this.isFullyInitialized = true;
            console.log('[SparklePlayer] Buffers loaded: Melodic:', this.melodicBuffers.length, 'Organic:', this.organicBuffers.length);
        } catch (e) {
            console.warn('[SparklePlayer] Init error:', e);
        }
    }
    
    private async loadSample(url: string): Promise<AudioBuffer | null> {
        try {
            const arrayBuffer = await vault.fetch(url);
            if (!arrayBuffer) return null;
            return await this.audioContext.decodeAudioData(arrayBuffer.slice(0));
        } catch (error) {
            return null;
        }
    }

    public playRandomSparkle(time: number, genre?: Genre, mood?: Mood, category?: 'MELODIC' | 'ORGANIC') {
        if (!this.isInitialized) return;

        // ПЛАН №3060: Либерализация. Удалена блокировка жанров.
        
        let samplePool: AudioBuffer[] = [];
        if (category === 'MELODIC') {
            samplePool = this.melodicBuffers;
        } else if (category === 'ORGANIC') {
            samplePool = this.organicBuffers;
        } else {
            // Умный выбор пула на основе жанра
            const melodicChance = (genre === 'ambient' || genre === 'psybient') ? 0.35 : 0.7;
            samplePool = Math.random() < melodicChance ? this.melodicBuffers : this.organicBuffers;
        }

        if (samplePool.length === 0) {
            samplePool = this.melodicBuffers.length > 0 ? this.melodicBuffers : this.organicBuffers;
        }

        if (samplePool.length === 0) return;
        this.enforceSamplerQuota();
        
        const buffer = samplePool[Math.floor(Math.random() * samplePool.length)];
        const source = this.audioContext.createBufferSource();
        source.buffer = buffer;
        const voiceGain = this.audioContext.createGain();
        source.connect(voiceGain).connect(this.preamp);
        
        const now = Math.max(time, this.audioContext.currentTime);
        const duration = Math.min(buffer.duration, 5.0); // Защита от слишком длинных файлов

        voiceGain.gain.setValueAtTime(0, now);
        voiceGain.gain.linearRampToValueAtTime(1.0, now + 0.05);
        voiceGain.gain.setTargetAtTime(0.0001, now + duration, 0.5);

        source.start(now);
        source.stop(now + duration + 1.0);

        this.activeSources.add(source);
        source.onended = () => {
            this.activeSources.delete(source);
            source.onended = null;
            try { 
                source.disconnect();
                voiceGain.disconnect();
            } catch(e) {}
        };
    }
    
    public setVolume(volume: number) {
        if (isFinite(volume)) {
            this.gainNode.gain.setTargetAtTime(volume, this.audioContext.currentTime, 0.05);
        }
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

    public dispose() { 
        this.stopAll(); 
        this.gainNode.disconnect(); 
        this.hpf.disconnect();
        this.preamp.disconnect();
    }
}
