import type { FractalEvent, Mood, Genre } from '@/types/music';
import { vault } from './audio-cache';

/**
 * @fileOverview SFX Manager V4.2 — "Leak Resilience".
 * #ЗАЧЕМ: Устранение утечки GainNode (PLAN №3901).
 */

const REAL_SFX_FILES: Record<string, string[]> = {
    'voice': [
        '/assets/music/voices/pixabay/freesound_community-know-more-103229.mp3',
        '/assets/music/voices/pixabay/freesound_community-meat-with-feelings-72551.mp3',
        '/assets/music/voices/pixabay/phatphrogstudio-android-voice-access-granted-477825.mp3',
        '/assets/music/voices/pixabay/freesound_community-robot-voice-does-not-compute-82799.mp3',
        '/assets/music/voices/pixabay/kuzu420-talking-robot-243649.mp3',
        '/assets/music/voices/pixabay/diff_style-robot-friendly-talk-344761.mp3',
        '/assets/music/voices/pixabay/edr-vocoder-program-b87-test-15917.mp3'
    ],
    'laser': [
        '/assets/music/SFX/sfx_100_v2/sfx100v2_hit_01_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_hit_02_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_hit_03_(1)_(1).ogg',
        '/assets/music/SFX/46054__mirmaximus__glitch-city/864183__mirmaximus__sfx_damage_glitch_1_(1).ogg',
        '/assets/music/SFX/46054__mirmaximus__glitch-city/864184__mirmaximus__sfx_damage_glitch_2_(1).ogg'
    ],
    'bongo': [
        '/assets/drums/bongo/pc-01.ogg',
        '/assets/drums/bongo/pc-02.ogg',
        '/assets/drums/bongo/pc-03.ogg',
        '/assets/drums/bongo/pvc-tube-01.ogg',
        '/assets/drums/bongo/pvc-tube-02.ogg',
        '/assets/drums/bongo/pvc-tube-03.ogg'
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
    private activeCleanups: Map<AudioBufferSourceNode, () => void> = new Map();
    private preamp: GainNode;
    private hpf: BiquadFilterNode;

    constructor(context: AudioContext, destination: GainNode) {
        this.context = context;
        this.preamp = this.context.createGain();
        this.preamp.gain.value = 2.0; 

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
            try { 
                // #ЗАЧЕМ: Мы НЕ обнуляем onended. stop() вызовет штатную очистку в playSample.
                oldest.stop(); 
            } catch (e) {}
            this.activeSources.delete(oldest);
        }
    }

    public async init(limitPerCategory: number = -1): Promise<void> {
        if (this.isFullyInitialized) return;
        
        const categories = Object.keys(REAL_SFX_FILES);
        for (const category of categories) {
            const urls = REAL_SFX_FILES[category];
            const targetUrls = limitPerCategory > 0 ? urls.slice(0, limitPerCategory) : urls;
            
            if (!this.buffers.has(category)) this.buffers.set(category, []);
            const categoryBuffers = this.buffers.get(category)!;

            const promises = targetUrls.map((url: string) => this.loadSample(url).then(buffer => {
                if(buffer) categoryBuffers.push(buffer);
            }));
            await Promise.all(promises);
        }
        
        this.isReady = true;
        if (limitPerCategory === -1) this.isFullyInitialized = true;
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
            const category = p.category || this.getCategoryForContext(p.mood, p.genre, p.rules);
            this.triggerManual(category, barStartTime + (event.time * (60 / tempo)), event.weight);
        });
    }

    public triggerManual(category: string, time: number, velocity: number = 1.0): void {
        if (!this.isReady) return;
        let pool = this.buffers.get(category);
        
        if (!pool || pool.length === 0) {
            for (const [name, p] of this.buffers.entries()) {
                if (p.length > 0) {
                    pool = p;
                    break;
                }
            }
        }

        if (pool && pool.length > 0) {
            this.playSample(pool, time, velocity);
        }
    }
    
    private playSample(pool: AudioBuffer[], time: number, velocity: number = 1.0) {
        const now = this.context.currentTime;
        const playTime = Math.max(time, now + 0.005);
        
        if (!isFinite(playTime)) return;
        this.enforceSamplerQuota();

        const buffer = pool[Math.floor(Math.random() * pool.length)];
        const source = this.context.createBufferSource();
        source.buffer = buffer;
        
        const gainNode = this.context.createGain();
        gainNode.gain.value = velocity;
        
        source.connect(gainNode).connect(this.preamp);
        
        source.start(playTime);
        source.stop(playTime + buffer.duration + 0.1);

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
        if (g === 'foundry' || g === 'psybient') return Math.random() < 0.6 ? 'laser' : 'voice';
        
        return Math.random() < 0.5 ? 'voice' : 'laser';
    }
    
    public allNotesOff() {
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
        this.allNotesOff();
        this.preamp.disconnect();
        this.hpf.disconnect();
    }
}
