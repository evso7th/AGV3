import type { FractalEvent, Mood, Genre } from '@/types/music';
import { vault } from './audio-cache';

/**
 * @fileOverview SFX Manager V19.0 — "Full Registry Sync".
 * #ЗАЧЕМ: Исправлены пути к вокалу и эффектам согласно assets_registry.txt.
 */

const REAL_SFX_FILES: Record<string, string[]> = {
    'voice': [
        '/assets/music/sfx/voice/953__vate__processed-vocoder-voice.ogg',
        '/assets/music/sfx/voice/137943__ionicsmusic__robot-voice-no-data.ogg',
        '/assets/music/sfx/voice/187919__vasotelvi__deletion-completed.ogg.1296434.wav',
        '/assets/music/sfx/voice/196890__ionicsmusic__race-robot-finish-line.ogg',
        '/assets/music/sfx/voice/219567__qubodup__robot-shutdown-sequence-initiated.ogg',
        '/assets/music/sfx/voice/220372__thehiddenvoice__robotic-voice.ogg',
        '/assets/music/sfx/voice/234940__esseffe1__bot1.ogg',
        '/assets/music/sfx/voice/273060__carmsie__helter-skelter.ogg',
        '/assets/music/sfx/voice/277403__landlucky__game-over-sfx-and-voice.ogg',
        '/assets/music/sfx/voice/287974__deleted_user_4798915__sfx-robotic-transmission.ogg',
        '/assets/music/sfx/voice/316288__littlerobotsoundfactory__robot2_05.ogg',
        '/assets/music/sfx/voice/332848__carmsie__never-let-you-go.ogg',
        '/assets/music/sfx/voice/339624__carmsie__know-more.ogg',
        '/assets/music/sfx/voice/339625__carmsie__just-a-dream.ogg',
        '/assets/music/sfx/voice/339631__carmsie__robot-statements.ogg',
        '/assets/music/sfx/voice/339633__carmsie__meat-with-feelings.ogg',
        '/assets/music/sfx/voice/342944__carmsie__evil-is-a-master-of-disguise.ogg',
        '/assets/music/sfx/voice/343094__carmsie__think-about-it.ogg',
        '/assets/music/sfx/voice/486699__nicknamelarry__scaryvoice-saying-hello-world.ogg',
        '/assets/music/sfx/voice/514696__metrostock99__robot-what-is-happening-to-me.ogg',
        '/assets/music/sfx/voice/717306__iceofdoom__the-upload-finally-finished.ogg',
        '/assets/music/sfx/voice/783026__soundcannon42__robot-voice-analyze-neurons-for-musical-creativity.ogg',
        '/assets/music/sfx/voice/Hello_who_would_you_.ogg',
        '/assets/music/sfx/voice/I_m_afraid_of_nothin.ogg',
        '/assets/music/sfx/voice/Nothing_is_certain_b.ogg',
        '/assets/music/sfx/voice/wazzap_bro_relax.ogg',
        '/assets/music/sfx/voice/you_are_just_another.ogg',
        '/assets/music/sfx/voice/Enjoy_every_moment_F.ogg.824252.wav'
    ],
    'laser': [
        '/assets/music/sfx/laser/01_SFX.ogg',
        '/assets/music/sfx/laser/34_SFX.ogg',
        '/assets/music/sfx/laser/41_SFX.ogg',
        '/assets/music/sfx/laser/825552__akelley6__computer-error-beep.ogg',
        '/assets/music/sfx/laser/825554__akelley6__doggy-synth.ogg',
        '/assets/music/sfx/laser/825582__akelley6__lazer-blast.ogg',
        '/assets/music/sfx/laser/Robot_Confused.ogg',
        '/assets/music/sfx/825576__akelley6__vintage-power-down.ogg',
        '/assets/music/sfx/825577__akelley6__vintage-power-up.ogg',
        '/assets/music/sfx/825572__akelley6__magic-ui.ogg'
    ],
    'bongo': [
        '/assets/music/sfx/bongo/bongo_bonga_c.ogg',
        '/assets/music/sfx/bongo/bongo_ bossa_perc_a.ogg',
        '/assets/music/sfx/bongo/bongo_one_shot_90bpm_e_minor.ogg',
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
