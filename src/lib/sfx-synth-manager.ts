import type { FractalEvent, Mood, Genre } from '@/types/fractal';
import { vault } from './audio-cache';

/**
 * @fileOverview Менеджер SFX V15.5 — "Global Accessibility Fix".
 * #ЗАЧЕМ: Исправление маппинга категорий (voice/laser) и защита от пустых параметров.
 */

export class SfxSynthManager {
    private context: AudioContext;
    private isReady = false;
    private isFullyInitialized = false;
    private buffers: Map<string, AudioBuffer[]> = new Map();
    private activeSources: Set<AudioBufferSourceNode> = new Set();
    private preamp: GainNode;
    private hpf: BiquadFilterNode;

    constructor(context: AudioContext, destination: GainNode) {
        this.context = context;
        this.preamp = this.context.createGain();
        this.preamp.gain.value = 0.45; // Увеличен базовый преамп для лучшей слышимости

        this.hpf = this.context.createBiquadFilter();
        this.hpf.type = 'highpass';
        this.hpf.frequency.value = 120;

        this.preamp.connect(this.hpf);
        this.hpf.connect(destination);
    }

    private enforceSamplerQuota(maxAllowed = 24) {
        if (this.activeSources.size < maxAllowed) return;
        const oldest = this.activeSources.values().next().value;
        if (oldest) {
            try { oldest.stop(); } catch (e) { this.activeSources.delete(oldest); }
        }
    }

    public async init(limitPerCategory: number = -1): Promise<void> {
        if (this.isFullyInitialized) return;
        if (limitPerCategory > 0 && this.isReady) return;

        try {
            const response = await fetch('/sfx-manifest.json');
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            const sfxSamples = await response.json();

            const allCategories = Object.keys(sfxSamples);
            for (const category of allCategories) {
                const urls = sfxSamples[category];
                const targetUrls = limitPerCategory > 0 ? urls.slice(0, limitPerCategory) : urls;
                
                if (!this.buffers.has(category)) this.buffers.set(category, []);
                const categoryBuffers = this.buffers.get(category)!;

                const promises = targetUrls.map((url: string) => this.loadSample(url).then(buffer => {
                    if(buffer && !categoryBuffers.includes(buffer)) categoryBuffers.push(buffer);
                }));
                await Promise.all(promises);
            }
            this.isReady = true;
            if (limitPerCategory === -1) this.isFullyInitialized = true;
            console.log('[SfxManager] Initialized categories:', Array.from(this.buffers.keys()));
        } catch (e) {
            console.warn('[SfxSynthManager] Init error:', e);
        }
    }
    
    private async loadSample(url: string): Promise<AudioBuffer | null> {
        try {
            const arrayBuffer = await vault.fetch(url);
            if (!arrayBuffer) return null;
            return await this.context.decodeAudioData(arrayBuffer.slice(0));
        } catch (error) {
            return null;
        }
    }

    public triggerManual(category: string, time: number, volume: number = 0.4): void {
        if (!this.isReady) return;
        const samplePool = this.buffers.get(category);
        if (!samplePool || samplePool.length === 0) return;

        this.enforceSamplerQuota();
        const buffer = samplePool[Math.floor(Math.random() * samplePool.length)];
        const source = this.context.createBufferSource();
        source.buffer = buffer;
        
        const manualGain = this.context.createGain();
        manualGain.gain.value = volume;
        source.connect(manualGain).connect(this.preamp);
        
        const now = Math.max(time, this.context.currentTime);
        source.start(now);
        source.stop(now + buffer.duration + 0.1);

        this.activeSources.add(source);
        source.onended = () => { 
            this.activeSources.delete(source); 
            source.onended = null;
            try { 
                source.disconnect();
                manualGain.disconnect(); 
            } catch(e) {} 
        };
    }

    public trigger(events: FractalEvent[], barStartTime: number, tempo: number): void {
        if (!this.isReady) return;
        events.forEach(event => {
            if (event.type !== 'sfx') return;
            
            // Безопасное извлечение параметров
            const p = event.params || {};
            const mood = p.mood;
            const genre = p.genre;
            const rules = p.rules;
            
            const category = this.getCategoryForContext(mood, genre, rules);
            const samplePool = this.buffers.get(category);
            
            if (!samplePool || samplePool.length === 0) {
                // ПЛАН №3055: Умный поиск любого доступного пула при провале маппинга
                const anyPool = Array.from(this.buffers.values()).find(p => p.length > 0);
                if (!anyPool) return;
                this.playSample(anyPool, barStartTime + (event.time * (60 / tempo)));
                return;
            }

            this.playSample(samplePool, barStartTime + (event.time * (60/tempo)));
        });
    }
    
    private playSample(pool: AudioBuffer[], time: number) {
        if (pool.length === 0) return;
        this.enforceSamplerQuota();

        const buffer = pool[Math.floor(Math.random() * pool.length)];
        const source = this.context.createBufferSource();
        source.buffer = buffer;
        source.connect(this.preamp);
        
        const startTime = Math.max(time, this.context.currentTime);
        if (isFinite(startTime)) {
            source.start(startTime);
            source.stop(startTime + buffer.duration + 0.1);

            this.activeSources.add(source);
            source.onended = () => { 
                this.activeSources.delete(source); 
                source.onended = null;
                try { source.disconnect(); } catch(e) {} 
            };
        }
    }

    private getCategoryForContext(mood?: Mood, genre?: Genre, rules?: any): string {
        // 1. Приоритет правилам из события
        if (rules?.categories?.length > 0) {
            const totalWeight = rules.categories.reduce((sum: number, cat: any) => sum + (cat.weight || 1), 0);
            let rand = Math.random() * totalWeight;
            for (const category of rules.categories) {
                rand -= (category.weight || 1);
                if (rand <= 0) {
                    const name = String(category.name).toLowerCase();
                    // Маппинг имен
                    if (name.includes('voice')) return 'voice';
                    if (name.includes('laser')) return 'laser';
                    if (name.includes('bongo')) return 'bongo';
                    if (this.buffers.has(name)) return name;
                    return 'voice'; 
                }
            }
        }
        
        // 2. Жанровый маппинг
        const g = String(genre).toLowerCase();
        if (g === 'reggae') return Math.random() < 0.7 ? 'bongo' : 'voice';
        if (g === 'foundry') return Math.random() < 0.6 ? 'laser' : 'voice';
        if (g === 'psybient') return Math.random() < 0.5 ? 'laser' : 'voice';
        
        // 3. Фолбэк по умолчанию
        return 'voice';
    }
    
    public allNotesOff() {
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
        this.allNotesOff();
        this.preamp.disconnect();
        this.hpf.disconnect();
    }
}
