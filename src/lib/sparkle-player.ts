import type { Genre, Mood } from '@/types/music';
import { vault } from './audio-cache';

/**
 * @fileOverview Sparkle Player V20.0 — "Registry Realignment".
 * #ЗАЧЕМ: Полная синхронизация с `assets_registry.txt`.
 * #ЧТО: Обновлены все пути и категории, удалены несуществующие файлы.
 */

const REAL_SPARKLE_FILES: Record<string, string[]> = {
    'light': [
        '/assets/music/sparkles/700901__laffik__smooth-pad-sytrus-02_(1).ogg',
        '/assets/music/sparkles/647909__arc-en-ciel__mystical_short_atmo_(1).ogg',
        '/assets/music/sparkles/528398__deleted_user_6725533__microfreak-pad-2_(1).ogg',
        '/assets/music/sparkles/513187__eliwynnmusic__ambient-1_(1).ogg',
        '/assets/music/sparkles/513186__eliwynnmusic__ambient-2_(1).ogg',
        '/assets/music/sparkles/506285__fartmuffin__bird-chirps-short.ogg'
    ],
    'dark': [
        '/assets/music/sparkles/677359__saha213131__horrorcinematicdarkhorrorroomtone20_(1).ogg',
        '/assets/music/sparkles/572127__kazarin0v__atmosphere-noise_(1).ogg',
        '/assets/music/sparkles/546067__waveplaysfx__sfx-hit-edm-hit-001.ogg',
        '/assets/music/sparkles/538071__waveplaysfx__sfx-timestretched-noise-lofi-reverb.ogg',
        '/assets/music/sparkles/515723__waveplaysfx__sfx-ambience-silent-hill-style-background.ogg',
        '/assets/music/sparkles/456101__burghrecords__future-ambience-background_(1).ogg',
        '/assets/music/sparkles/396351__waveplaysfx__ambient-bass-bassy-liquidy-phasing-sfx.ogg',
        '/assets/music/sparkles/388950__waveplaysfx__ambient-bass-deep-soft-bassy-hit-alternate.ogg'
    ],
    'electro': [
        '/assets/music/sparkles/861358__qubodup__vespa-driveby-tunnel_(1).ogg',
        '/assets/music/sparkles/849523__cvltiv8r__alien-craft-ambience-fx_(1).ogg',
        '/assets/music/sparkles/413588__sergeyionov__cr-ambient-glitch_(1).ogg',
        '/assets/music/sparkles/413591__sergeyionov__cr-lasers-reflection_(1).ogg',
        '/assets/music/sparkles/394268__waveplaysfx__sfx-sci-fi-space-sound-effect.ogg',
        '/assets/music/sparkles/256445__adeathy__ambience_02_darkgrey_(1).ogg',
        '/assets/music/sparkles/256444__adeathy__ambience_01_black_(1).ogg'
    ],
    'ambient_common': [
        '/assets/music/sparkles/ambient/freesound_community-ambiance1-33706.mp3',
        '/assets/music/sparkles/ambient/freesound_community-backyard-nature-14737.mp3',
        '/assets/music/sparkles/ambient/freesound_community-stream-river-water-up-close-6061.mp3',
        '/assets/music/sparkles/ambient/freesound_community-rain-light-6704.mp3',
        '/assets/music/sparkles/ambient/freesound_community-droplets-in-a-cave-6785.mp3',
        '/assets/music/sparkles/ambient/freesound_community-a-place-in-space-72508.mp3'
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
        const m = String(mood).toLowerCase();
        const g = String(genre).toLowerCase();
        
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
