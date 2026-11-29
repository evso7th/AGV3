import type { FractalEvent, Mood, Genre } from '@/types/music';
import { vault } from './audio-cache';

/**
 * @fileOverview SFX Manager V20.0 — "Pathfinder".
 * #ЗАЧЕМ: Полностью синхронизированы и исправлены пути к SFX согласно `assets_registry.txt`.
 *          - Категория 'voice' обновлена и использует файлы из `/assets/music/voices/`.
 *          - Категория 'laser' заполнена существующими файлами из SFX и sparkles.
 *          - Категория 'bongo' обновлена и использует файлы из `/assets/drums/bongo/`.
 *          - Удалены все ссылки на несуществующие ассеты.
 */

const REAL_SFX_FILES: Record<string, string[]> = {
    'voice': [
        '/assets/music/voices/pixabay/phatphrogstudio-android-voice-access-granted-477825.mp3',
        '/assets/music/voices/pixabay/diff_style-robot-friendly-talk-344761.mp3',
        '/assets/music/voices/pixabay/freesound_community-robot-voice-does-not-compute-82799.mp3',
        '/assets/music/voices/pixabay/freesound_community-you-have-been-selected-94638.mp3',
        '/assets/music/voices/pixabay/edr-vocoder-program-b87-test-15917.mp3',
        '/assets/music/voices/pixabay/universfield-game-over-deep-male-voice-clip-352695.mp3',
        '/assets/music/voices/OGA_CC0/Initializing_(1).ogg',
        '/assets/music/voices/OGA_CC0/TargetAcquired_(1).ogg',
        '/assets/music/voices/OGA_CC0/TargetNeutralized_(1).ogg',
        '/assets/music/voices/OGA_CC0/TargetLost_(1).ogg',
        '/assets/music/voices/OGA_CC0/Ouch_(1).ogg',
        '/assets/music/voices/pixabay/freesound_community-robot-statements-31911.mp3',
        '/assets/music/voices/pixabay/freesound_community-dead-robot-01-82175.mp3'
    ],
    'laser': [
        '/assets/music/sparkles/413591__sergeyionov__cr-lasers-reflection_(1).ogg',
        '/assets/music/SFX/46054__mirmaximus__glitch-city/864189__mirmaximus__sfx_energyglitch_(1).ogg',
        '/assets/music/SFX/46054__mirmaximus__glitch-city/864186__mirmaximus__sfx_outage_hit_(1).ogg',
        '/assets/music/SFX/595789__infamouslazure__magic_burst4.ogg',
        '/assets/music/SFX/265073__altemark__stk.ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_hit_01_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_switch_01_(1)_(1).ogg',
        '/assets/music/sparkles/394268__waveplaysfx__sfx-sci-fi-space-sound-effect.ogg'
    ],
    'bongo': [
        '/assets/drums/bongo/pc-01.ogg',
        '/assets/drums/bongo/pc-02.ogg',
        '/assets/drums/bongo/pc-03.ogg',
        '/assets/music/perc/221363__waveplaysfx__perc-tom-click.ogg',
        '/assets/music/perc/523687__jobot__suction-pop.ogg'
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
            try { 
                oldest.onended = null;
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
            const category = this.getCategoryForContext(p.mood, p.genre, p.rules);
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
