import type { FractalEvent, Mood, Genre } from '@/types/music';
import { vault } from './audio-cache';

/**
 * @fileOverview Менеджер SFX V17.0 — "Procedural Fallback & High Volume".
 * #ЗАЧЕМ: Гарантированная работа атмосферы даже при отсутствии сетевого манифеста.
 */

const FALLBACK_SFX_CATEGORIES = ['voice', 'laser', 'bongo'];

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
        // #ЗАЧЕМ: Увеличение преампа для отчетливой слышимости эффектов.
        this.preamp.gain.value = 1.35; 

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
        
        try {
            // 1. Попытка загрузить манифест
            const response = await fetch('/sfx-manifest.json');
            let sfxSamples: any = {};
            
            if (response.ok) {
                sfxSamples = await response.json();
            } else {
                // 2. Фолбэк: Ручное построение путей при отсутствии манифеста
                console.warn('[SfxManager] Manifest not found, using procedural fallback');
                FALLBACK_SFX_CATEGORIES.forEach(cat => {
                    sfxSamples[cat] = Array.from({length: 5}, (_, i) => `/assets/music/sfx/${cat}/${cat}_sample_${i}.ogg`);
                });
            }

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
            console.log('[SfxManager] Ready. Categories:', Array.from(this.buffers.keys()));
        } catch (e) {
            console.warn('[SfxSynthManager] Init warning (continuing with existing buffers):', e);
            this.isReady = true; // Позволяем работать тем, что успело загрузиться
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

    public trigger(events: FractalEvent[], barStartTime: number, tempo: number): void {
        if (!this.isReady) return;
        events.forEach(event => {
            const types = Array.isArray(event.type) ? event.type : [event.type];
            if (!types.includes('sfx')) return;
            
            const p = event.params || {};
            const category = this.getCategoryForContext(p.mood, p.genre, p.rules);
            const samplePool = this.buffers.get(category);
            
            if (!samplePool || samplePool.length === 0) {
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
        if (rules?.categories?.length > 0) {
            const totalWeight = rules.categories.reduce((sum: number, cat: any) => sum + (cat.weight || 1), 0);
            let rand = Math.random() * totalWeight;
            for (const category of rules.categories) {
                rand -= (category.weight || 1);
                if (rand <= 0) {
                    const name = String(category.name).toLowerCase();
                    if (name.includes('voice')) return 'voice';
                    if (name.includes('laser')) return 'laser';
                    if (name.includes('bongo')) return 'bongo';
                    if (this.buffers.has(name)) return name;
                    return 'voice'; 
                }
            }
        }
        
        const g = String(genre).toLowerCase();
        if (g === 'reggae') return Math.random() < 0.7 ? 'bongo' : 'voice';
        if (g === 'foundry') return Math.random() < 0.6 ? 'laser' : 'voice';
        if (g === 'psybient') return Math.random() < 0.5 ? 'laser' : 'voice';
        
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
