import type { Genre, Mood } from '@/types/music';
import { vault } from './audio-cache';

/**
 * @fileOverview Sparkle Player V6.0 — "Absolute Chaos Protocol".
 * #ЗАЧЕМ: Тотальная консолидация всех сэмплов в единый ротационный пул.
 * #ЧТО: ПЛАН №5115. Прямой импорт всех файлов без категорий.
 */

const REAL_SPARKLE_FILES: string[] = [
    // --- DROPLETS ROOT ---
    '/assets/music/droplets/01_SFX.ogg',
    '/assets/music/droplets/AcChord.ogg',
    '/assets/music/droplets/BeepFreak.ogg',
    '/assets/music/droplets/belldom.ogg',
    '/assets/music/droplets/BirdFX.ogg',
    '/assets/music/droplets/BladeWalker.ogg',
    '/assets/music/droplets/Confusion.ogg',
    '/assets/music/droplets/Dizzy.ogg',
    '/assets/music/droplets/dreams.mp3',
    '/assets/music/droplets/end.mp3',
    '/assets/music/droplets/EPstein.ogg',
    '/assets/music/droplets/Fearsome.ogg',
    '/assets/music/droplets/Freakystones.ogg',
    '/assets/music/droplets/GlassBell.ogg',
    '/assets/music/droplets/icepad.ogg',
    '/assets/music/droplets/Koto1.ogg',
    '/assets/music/droplets/merimbo.ogg',
    '/assets/music/droplets/ocean.mp3',
    '/assets/music/droplets/Sleep.ogg',
    '/assets/music/droplets/sweepingbells.ogg',
    '/assets/music/droplets/SweetHarpRev1.ogg',
    '/assets/music/droplets/vibes_a.ogg',
    
    // --- DROPLETS DARK ---
    '/assets/music/droplets/dark/00_-_Curse_of_Darkness.ogg',
    '/assets/music/droplets/dark/00_-_Dark_spell_-_2.ogg',
    '/assets/music/droplets/dark/00_-_Dark_whispers.ogg',
    '/assets/music/droplets/dark/00_-_Door_to_Darkness.ogg',
    '/assets/music/droplets/dark/00_-_Multiverse_Gate.ogg',
    '/assets/music/droplets/dark/00_-_Rumbling_Kick.ogg',
    '/assets/music/droplets/dark/00_-_The_Darkness_Occupied.ogg',
    '/assets/music/droplets/dark/00_-_Unholy_Bells.ogg',
    '/assets/music/droplets/dark/01_Synth_2.ogg',
    '/assets/music/droplets/dark/03Rain_On_Mars_Am.ogg',
    '/assets/music/droplets/dark/04In_The_Shadows_Am_70Bpm.ogg',
    '/assets/music/droplets/dark/07Space_Chimes_Am.ogg',
    '/assets/music/droplets/dark/09_SFX_Hit.ogg',
    '/assets/music/droplets/dark/09Martian_Forrest_Am_70Bpm.ogg',
    '/assets/music/droplets/dark/10The_Light_That_Burns_Am_70Bpm.ogg',
    '/assets/music/droplets/dark/11-Synth.ogg',
    '/assets/music/droplets/dark/12Broken_Replicant_70Bpm.ogg',
    '/assets/music/droplets/dark/27_SFX_2.ogg',
    '/assets/music/droplets/dark/28_SFX.ogg',
    '/assets/music/droplets/dark/50_SFX_2.ogg',
    '/assets/music/droplets/dark/Analog_Stab_Cm_70Bpm.ogg',
    '/assets/music/droplets/dark/Big_Synth_Pad_Hit_Cm_70Bpm.ogg',
    '/assets/music/droplets/dark/Cosmic_FX_C_70Bpm.ogg',
    '/assets/music/droplets/dark/CS_Grit_Synth_Dm_70Bpm.ogg',
    '/assets/music/droplets/dark/Dark_Kick_70Bpm.ogg',
    '/assets/music/droplets/dark/Dark_Matter_Synth_C_70Bpm.ogg',
    '/assets/music/droplets/dark/Deep_Kick_FX_70Bpm.ogg',
    '/assets/music/droplets/dark/Drill.ogg',
    '/assets/music/droplets/dark/Fearsome.ogg',
    '/assets/music/droplets/dark/Grounding.ogg',
    '/assets/music/droplets/dark/Gulls.ogg',
    '/assets/music/droplets/dark/Panning_Synth_C_70Bpm.ogg',
    '/assets/music/droplets/dark/Reverse_SynthAm_90Bpm.ogg',
    '/assets/music/droplets/dark/Synth_Cm.ogg',

    // --- DROPLETS ELECTRO ---
    '/assets/music/droplets/electro/Tubator.ogg',
    '/assets/music/droplets/electro/SalvingPad.ogg',
    '/assets/music/droplets/electro/Coil.ogg',
    '/assets/music/droplets/electro/Plucker.ogg',
    '/assets/music/droplets/electro/CloseA.ogg',
    '/assets/music/droplets/electro/E_Rhythm.ogg',
    '/assets/music/droplets/electro/HousedBass7.ogg',
    '/assets/music/droplets/electro/Brass Pad.ogg',
    '/assets/music/droplets/electro/Slow Motion.ogg',
    '/assets/music/droplets/electro/New Rave.ogg',
    '/assets/music/droplets/electro/Metallix.ogg',
    '/assets/music/droplets/electro/Starter.ogg',
    '/assets/music/droplets/electro/ElectroShock.ogg',
    '/assets/music/droplets/electro/Electro Train.ogg',
    '/assets/music/droplets/electro/Triologic.ogg',
    '/assets/music/droplets/electro/MelancholicPad.ogg',
    '/assets/music/droplets/electro/African Night.ogg',
    '/assets/music/droplets/electro/Barebelli.ogg',
    '/assets/music/droplets/electro/Electricity.ogg',
    '/assets/music/droplets/electro/Triologic.ogg',
    '/assets/music/droplets/electro/Repeated.ogg',
    '/assets/music/droplets/electro/Solina.ogg',
    '/assets/music/droplets/electro/Smoking.ogg',
    '/assets/music/droplets/electro/Collision.ogg',
    '/assets/music/droplets/electro/Riot.ogg',
    '/assets/music/droplets/electro/Tekki.ogg',

    // --- SPARKLES ROOT ---
    '/assets/music/sparkles/231573__keweldog__treesconversion_(1).ogg',
    '/assets/music/sparkles/513184__eliwynnmusic__ambient-4_(1).ogg',
    '/assets/music/sparkles/847621__cvltiv8r__magic-spell-whir-and-boom_(1)_(1).ogg',
    '/assets/music/sparkles/515753__waveplaysfx__sfx-ambience-0-silent-hill-style-background.ogg',
    '/assets/music/sparkles/330392__talan_pl__deepspacepad_(1).ogg',
    '/assets/music/sparkles/381234__waveplaysfx__synth-seq-filtered-atmospheric-pluck-loop.ogg',
    '/assets/music/sparkles/861358__qubodup__vespa-driveby-tunnel_(1).ogg',
    
    // --- AMBIENT COMMON ---
    '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-001.ogg',
    '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-002.ogg',
    '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-003.ogg',
    '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-010.ogg',
    '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-020.ogg',
    '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-030.ogg',
    '/assets/music/droplets/ambient_common/Bluezone-Dbox-atm-034.ogg'
];

export class SparklePlayer {
    private audioContext: AudioContext;
    private gainNode: GainNode;
    private hpf: BiquadFilterNode;
    private preamp: GainNode;
    private pool: AudioBuffer[] = [];
    private history: string[] = [];
    private readonly MAX_HISTORY = 15;
    public isInitialized = false;
    private activeSources: Set<AudioBufferSourceNode> = new Set();

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.gainNode = this.audioContext.createGain();
        
        this.preamp = this.audioContext.createGain();
        // #ЗАЧЕМ: Повышение слышимости в плотном миксе.
        this.preamp.gain.value = 2.5; 

        this.hpf = this.audioContext.createBiquadFilter();
        this.hpf.type = 'highpass';
        this.hpf.frequency.value = 200;

        this.preamp.connect(this.hpf);
        this.hpf.connect(this.gainNode);
        this.gainNode.connect(destination);
    }

    async init() {
        if (this.isInitialized) return;

        const loadTasks = REAL_SPARKLE_FILES.map((url: string) => this.loadSample(url).then(buf => {
            if (buf) this.pool.push(buf);
        }));

        await Promise.all(loadTasks);
        this.isInitialized = true;
        console.log(`[SparkleVault] Global reservoir active: ${this.pool.length} objects ready.`);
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

    public playRandomSparkle(time: number) {
        if (!this.isInitialized || this.pool.length === 0) return;

        let pickedIdx: number = -1;
        let attempts = 0;
        
        while (attempts < 10) {
            pickedIdx = Math.floor(Math.random() * this.pool.length);
            const path = REAL_SPARKLE_FILES[pickedIdx];
            if (!this.history.includes(path)) break;
            attempts++;
        }

        const path = REAL_SPARKLE_FILES[pickedIdx];
        this.history.push(path);
        if (this.history.length > this.MAX_HISTORY) this.history.shift();

        const buffer = this.pool[pickedIdx];
        const now = this.audioContext.currentTime;
        const playTime = Math.max(time, now + 0.005);
        
        if (!isFinite(playTime)) return;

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
