import type { Genre, Mood } from '@/types/music';
import { vault } from './audio-cache';

/**
 * @fileOverview Sparkle Player V3.5 — "Pool Restoration".
 * #ЗАЧЕМ: ПЛАН №4105. Реанимация пулов сэмплов для тяжелых жанров.
 */

const REAL_SPARKLE_FILES: Record<string, string[]> = {
    'light': [
        '/assets/music/sparkles/180181__ecfike__slow-motion-music_(1).ogg',
        '/assets/music/sparkles/231573__keweldog__treesconversion_(1).ogg',
        '/assets/music/sparkles/256441__adeathy__ambience_04_white_(1).ogg',
        '/assets/music/sparkles/256442__adeathy__ambience_03_lightgrey_(1).ogg',
        '/assets/music/sparkles/256444__adeathy__ambience_01_black_(1).ogg',
        '/assets/music/sparkles/256445__adeathy__ambience_02_darkgrey_(1).ogg',
        '/assets/music/sparkles/330392__talan_pl__deepspacepad_(1).ogg',
        '/assets/music/sparkles/381234__waveplaysfx__synth-seq-filtered-atmospheric-pluck-loop.ogg',
        '/assets/music/sparkles/400830__waveplaysfx__synth-seq-cute-sine-tone-pluck-sequence-e5-c4.ogg',
        '/assets/music/sparkles/513184__eliwynnmusic__ambient-4_(1).ogg'
    ],
    'ambient_common': [
        '/assets/music/sparkles/ambient/freesound_community-021382_ambient-spacewav-69144.mp3',
        '/assets/music/sparkles/ambient/freesound_community-a-chase-in-metropolis-77472.mp3',
        '/assets/music/sparkles/ambient/freesound_community-ambiance1-33706.mp3',
        '/assets/music/sparkles/ambient/freesound_community-ambiance_brook_calm-20028.mp3',
        '/assets/music/sparkles/ambient/freesound_community-a-place-in-space-72508.mp3',
        '/assets/music/sparkles/ambient/freesound_community-backyard-nature-14737.mp3',
        '/assets/music/sparkles/ambient/freesound_community-badlands-wind-slow-open-barren-landscape-near-stream-alberta-100315-18027.mp3',
        '/assets/music/sparkles/ambient/freesound_community-bragernesasen-18874.mp3',
        '/assets/music/sparkles/ambient/freesound_community-rain-light-6704.mp3',
        '/assets/music/sparkles/ambient/freesound_community-waves-14877.mp3'
    ],
    'dark': [
        '/assets/music/droplets/dark/00_-_Curse_of_Darkness.ogg',
        '/assets/music/droplets/dark/00_-_Dark_spell_-_2.ogg',
        '/assets/music/droplets/dark/00_-_Dark_whispers.ogg',
        '/assets/music/droplets/dark/00_-_Door_to_Darkness.ogg',
        '/assets/music/droplets/dark/01_Synth_2.ogg',
        '/assets/music/droplets/dark/07Space_Chimes_Am.ogg',
        '/assets/music/droplets/dark/09_SFX_Hit.ogg',
        '/assets/music/droplets/dark/10The_Light_That_Burns_Am_70Bpm.ogg',
        '/assets/music/droplets/dark/Analog_Stab_Cm_70Bpm.ogg',
        '/assets/music/droplets/dark/Reverse_SynthAm_90Bpm.ogg'
    ],
    'electro': [
        '/assets/music/droplets/electro/African Night.ogg',
        '/assets/music/droplets/electro/Coil.ogg',
        '/assets/music/droplets/electro/Collision.ogg',
        '/assets/music/droplets/electro/Deep Sea.ogg',
        '/assets/music/droplets/electro/Electricity.ogg',
        '/assets/music/droplets/electro/Electro Train.ogg',
        '/assets/music/droplets/electro/HousedBass7.ogg',
        '/assets/music/droplets/electro/Metallix.ogg',
        '/assets/music/droplets/electro/Tekki.ogg',
        '/assets/music/droplets/electro/Triologic.ogg'
    ]
};

export class SparklePlayer {
    private audioContext: AudioContext;
    private gainNode: GainNode;
    private hpf: BiquadFilterNode;
    private preamp: GainNode;
    private categoryBuffers: Map<string, AudioBuffer[]> = new Map();
    public isInitialized = false;
    private isFullyInitialized = false;
    private activeSources: Set<AudioBufferSourceNode> = new Set();

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.gainNode = this.audioContext.createGain();
        
        this.preamp = this.audioContext.createGain();
        this.preamp.gain.value = 1.25; 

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
            try { 
                oldest.onended = null;
                oldest.stop(); 
            } catch (e) {}
            this.activeSources.delete(oldest);
        }
    }

    async init(limitPerCategory: number = -1) {
        if (this.isFullyInitialized) return;

        const categories = Object.keys(REAL_SPARKLE_FILES);
        const loadTasks: Promise<void>[] = [];

        for (const cat of categories) {
            if (!this.categoryBuffers.has(cat)) this.categoryBuffers.set(cat, []);
            const bufferTarget = this.categoryBuffers.get(cat)!;
            
            const urls = REAL_SPARKLE_FILES[cat];
            const targetUrls = limitPerCategory > 0 ? urls.slice(0, limitPerCategory) : urls;

            targetUrls.forEach((url: string) => {
                loadTasks.push(this.loadSample(url).then(buf => {
                    if (buf) bufferTarget.push(buf);
                }));
            });
        }

        await Promise.all(loadTasks);
        this.isInitialized = true;
        if (limitPerCategory === -1) this.isFullyInitialized = true;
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
        const m = String(mood || 'neutral').toLowerCase();
        const g = String(genre || 'ambient').toLowerCase();
        
        if (category && this.categoryBuffers.has(category)) {
            targetPool = this.categoryBuffers.get(category)!;
        } 
        
        if (targetPool.length === 0) {
            if (m.includes('dark') || m.includes('anxious') || g === 'foundry' || g === 'cyber_blues') {
                targetPool = this.categoryBuffers.get('dark') || this.categoryBuffers.get('electro') || [];
            } else {
                targetPool = this.categoryBuffers.get('light') || this.categoryBuffers.get('ambient_common') || [];
            }
        }

        if (targetPool.length === 0) {
            for (const pool of this.categoryBuffers.values()) {
                if (pool.length > 0) { targetPool = pool; break; }
            }
        }

        if (targetPool.length === 0) return;
        
        const now = this.audioContext.currentTime;
        const playTime = Math.max(time, now + 0.005);
        
        if (!isFinite(playTime)) return;
        this.enforceSamplerQuota();
        
        const buffer = targetPool[Math.floor(Math.random() * targetPool.length)];
        const source = this.audioContext.createBufferSource();
        source.buffer = buffer;
        const voiceGain = this.audioContext.createGain();
        source.connect(voiceGain).connect(this.preamp);
        
        const duration = Math.min(buffer.duration, 5.0);

        voiceGain.gain.setValueAtTime(0, playTime);
        voiceGain.gain.linearRampToValueAtTime(1.0, playTime + 0.05);
        voiceGain.gain.setTargetAtTime(0.0001, playTime + duration, 0.5);

        source.start(playTime);
        source.stop(playTime + duration + 1.0);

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
