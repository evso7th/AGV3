import type { Genre, Mood } from '@/types/music';
import { vault } from './audio-cache';

/**
 * @fileOverview Sparkle Player V18.0 — "Atmospheric Variety Protocol".
 * #ЗАЧЕМ: Тотальное расширение встроенных пулов и исправление ротации.
 */

const REAL_SPARKLE_FILES: Record<string, string[]> = {
    'light': [
        '/assets/music/droplets/light/Bpm174_E_MixedFeelings_Pad.ogg',
        '/assets/music/droplets/light/Bpm174_E_China_Pad.ogg',
        '/assets/music/droplets/light/Bpm174_E_Love_Pad.ogg',
        '/assets/music/droplets/light/Bpm174_E_Notes_Pad.ogg',
        '/assets/music/droplets/light/Bpm174_E_BackgroundNotes_Pad.ogg',
        '/assets/music/droplets/light/Bpm174_E_Vintage_Pad.ogg',
        '/assets/music/droplets/light/Bpm174_E_Thiny_Synth.ogg',
        '/assets/music/droplets/light/Bpm174_E_Lucky_Synth.ogg',
        '/assets/music/droplets/light/ElectroKettle_SP_01.ogg',
        '/assets/music/droplets/SweetHarpRev1.ogg',
        '/assets/music/droplets/GlassBell.ogg'
    ],
    'dark': [
        '/assets/music/droplets/dark/01_Synth_2.ogg',
        '/assets/music/droplets/dark/03Rain_On_Mars_Am.ogg',
        '/assets/music/droplets/dark/07Space_Chimes_Am.ogg',
        '/assets/music/droplets/dark/Fearsome.ogg',
        '/assets/music/droplets/dark/Grounding.ogg',
        '/assets/music/droplets/dark/Gulls.ogg',
        '/assets/music/droplets/dark/09_SFX_Hit.ogg',
        '/assets/music/droplets/dark/Analog_Stab_Cm_70Bpm.ogg',
        '/assets/music/droplets/dark/Reverse_SynthAm_90Bpm.ogg',
        '/assets/music/droplets/Fearsome.ogg'
    ],
    'electro': [
        '/assets/music/droplets/electro/Tubator.ogg',
        '/assets/music/droplets/electro/Coil.ogg',
        '/assets/music/droplets/electro/Triologic.ogg',
        '/assets/music/droplets/electro/Tekki.ogg',
        '/assets/music/droplets/electro/Starter.ogg',
        '/assets/music/droplets/electro/Electricity.ogg',
        '/assets/music/droplets/electro/Deep Sea.ogg',
        '/assets/music/droplets/electro/Collision.ogg',
        '/assets/music/droplets/electro/New Rave.ogg',
        '/assets/music/droplets/electro/WhooshB.ogg',
        '/assets/music/droplets/BeepFreak.ogg'
    ],
    'ambient_common': [
        '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-001.ogg',
        '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-005.ogg',
        '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-010.ogg',
        '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-015.ogg',
        '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-020.ogg',
        '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-025.ogg',
        '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-030.ogg',
        '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-034.ogg'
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
    private history: string[] = [];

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

        let sparkleSamples: any = REAL_SPARKLE_FILES;
        try {
            const response = await fetch('/sparkles-manifest.json');
            if (response.ok) {
                const manifest = await response.json();
                sparkleSamples = { ...REAL_SPARKLE_FILES, ...manifest };
            }
        } catch (e) {
            console.warn('[Sparkles] Manifest load failed, using fallbacks');
        }

        const categories = Object.keys(sparkleSamples);
        const loadTasks: Promise<void>[] = [];

        for (const cat of categories) {
            if (!this.categoryBuffers.has(cat)) this.categoryBuffers.set(cat, []);
            const bufferTarget = this.categoryBuffers.get(cat)!;
            
            const urls = sparkleSamples[cat];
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
