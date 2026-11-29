import type { Genre, Mood } from '@/types/music';
import { vault } from './audio-cache';

/**
 * @fileOverview Плеер текстур V16.0 — "Dynamic Discovery".
 * #ЗАЧЕМ: Поддержка любых категорий из манифеста (light, dark, electro и т.д.).
 */

export class SparklePlayer {
    private audioContext: AudioContext;
    private gainNode: GainNode;
    private hpf: BiquadFilterNode;
    private preamp: GainNode;
    // Динамическое хранилище пулов сэмплов
    private categoryBuffers: Map<string, AudioBuffer[]> = new Map();
    public isInitialized = false;
    private isFullyInitialized = false;
    private activeSources: Set<AudioBufferSourceNode> = new Set();

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.gainNode = this.audioContext.createGain();
        
        this.preamp = this.audioContext.createGain();
        // #ЗАЧЕМ: ПЛАН №3105. Увеличение громкости для пробития плотного микса.
        this.preamp.gain.value = 1.1; 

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

            const categories = Object.keys(sparkleSamples);
            const loadTasks: Promise<void>[] = [];

            for (const cat of categories) {
                if (!this.categoryBuffers.has(cat)) this.categoryBuffers.set(cat, []);
                const bufferTarget = this.categoryBuffers.get(cat)!;
                
                const urls = sparkleSamples[cat];
                const targetUrls = limitPerCategory > 0 ? urls.slice(0, limitPerCategory) : urls;

                targetUrls.forEach((url: string) => {
                    loadTasks.push(this.loadSample(url).then(buf => {
                        if (buf && !bufferTarget.includes(buf)) bufferTarget.push(buf);
                    }));
                });
            }

            await Promise.all(loadTasks);
            this.isInitialized = true;
            if (limitPerCategory === -1) this.isFullyInitialized = true;
            console.log('[SparklePlayer] Categories loaded:', Array.from(this.categoryBuffers.keys()));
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

    public playRandomSparkle(time: number, genre?: Genre, mood?: Mood, category?: string) {
        if (!this.isInitialized) return;

        let targetPool: AudioBuffer[] = [];
        
        // 1. Прямой поиск по запрошенной категории (напр. 'light')
        if (category && this.categoryBuffers.has(category)) {
            targetPool = this.categoryBuffers.get(category)!;
        } 
        
        // 2. Жанровый/Mood фолбэк если категория не найдена или не задана
        if (targetPool.length === 0) {
            const m = String(mood).toLowerCase();
            const g = String(genre).toLowerCase();
            
            if (m.includes('dark') || m.includes('anxious') || g === 'foundry') {
                targetPool = this.categoryBuffers.get('dark') || [];
            } else if (m.includes('joyful') || m.includes('dreamy')) {
                targetPool = this.categoryBuffers.get('light') || [];
            } else if (g === 'psybient') {
                targetPool = this.categoryBuffers.get('electro') || [];
            }
        }

        // 3. Абсолютный фолбэк на любой доступный звук
        if (targetPool.length === 0) {
            const allAvailable = Array.from(this.categoryBuffers.values()).find(p => p.length > 0);
            if (allAvailable) targetPool = allAvailable;
        }

        if (targetPool.length === 0) return;
        this.enforceSamplerQuota();
        
        const buffer = targetPool[Math.floor(Math.random() * targetPool.length)];
        const source = this.audioContext.createBufferSource();
        source.buffer = buffer;
        const voiceGain = this.audioContext.createGain();
        source.connect(voiceGain).connect(this.preamp);
        
        const now = Math.max(time, this.audioContext.currentTime);
        const duration = Math.min(buffer.duration, 5.0);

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
