import type { FractalEvent, Mood, Genre } from '@/types/music';
import { vault } from './audio-cache';

/**
 * @fileOverview Менеджер SFX V17.2 — "Manual Trigger & Path Integrity".
 * #ЗАЧЕМ: Поддержка метода triggerManual и гарантированное наличие винила.
 */

const REAL_SFX_FILES: Record<string, string[]> = {
    'voice': [
        '/assets/music/sfx/voice/953__vate__processed-vocoder-voice.ogg',
        '/assets/music/sfx/voice/137943__ionicsmusic__robot-voice-no-data.ogg',
        '/assets/music/sfx/voice/196890__ionicsmusic__race-robot-finish-line.ogg',
        '/assets/music/sfx/voice/219567__qubodup__robot-shutdown-sequence-initiated.ogg',
        '/assets/music/sfx/voice/277403__landlucky__game-over-sfx-and-voice.ogg'
    ],
    'laser': [
        '/assets/music/sfx/laser/01_SFX.ogg',
        '/assets/music/sfx/laser/34_SFX.ogg',
        '/assets/music/sfx/laser/41_SFX.ogg',
        '/assets/music/sfx/laser/825552__akelley6__computer-error-beep.ogg',
        '/assets/music/sfx/laser/825582__akelley6__lazer-blast.ogg'
    ],
    'bongo': [
        '/assets/music/sfx/bongo/bongo_bonga_c.ogg',
        '/assets/music/sfx/bongo/bongo_one_shot_90bpm_e_minor.ogg'
    ],
    'vinyl': [
        '/assets/music/vinyl_disk.ogg'
    ]
};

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
        this.preamp.gain.value = 1.25; 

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
            const response = await fetch('/sfx-manifest.json');
            let sfxSamples: any = response.ok ? await response.json() : REAL_SFX_FILES;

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
        } catch (e) {
            this.isReady = true; 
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
                if (anyPool) this.playSample(anyPool, barStartTime + (event.time * (60 / tempo)));
                return;
            }

            this.playSample(samplePool, barStartTime + (event.time * (60/tempo)));
        });
    }

    public triggerManual(category: string, time: number, velocity: number = 1.0): void {
        if (!this.isReady) return;
        const pool = this.buffers.get(category);
        if (pool && pool.length > 0) {
            this.playSample(pool, time, velocity);
        } else {
            // Фолбэк на любую категорию
            for (const p of this.buffers.values()) {
                if (p.length > 0) {
                    this.playSample(p, time, velocity);
                    return;
                }
            }
        }
    }
    
    private playSample(pool: AudioBuffer[], time: number, velocity: number = 1.0) {
        if (pool.length === 0) return;
        this.enforceSamplerQuota();

        const buffer = pool[Math.floor(Math.random() * pool.length)];
        const source = this.context.createBufferSource();
        source.buffer = buffer;
        
        const gainNode = this.context.createGain();
        gainNode.gain.value = velocity;
        
        source.connect(gainNode).connect(this.preamp);
        
        const startTime = Math.max(time, this.context.currentTime);
        if (isFinite(startTime)) {
            source.start(startTime);
            source.stop(startTime + buffer.duration + 0.1);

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
    }

    private getCategoryForContext(mood?: Mood, genre?: Genre, rules?: any): string {
        if (rules?.categories?.length > 0) {
            const totalWeight = rules.categories.reduce((sum: number, cat: any) => sum + (cat.weight || 1), 0);
            let rand = Math.random() * totalWeight;
            for (const category of rules.categories) {
                rand -= (category.name === 'voice' ? (category.weight || 1) * 2 : (category.weight || 1));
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
