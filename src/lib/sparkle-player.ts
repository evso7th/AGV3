import type { Genre, Mood } from '@/types/music';
import { vault } from './audio-cache';

/**
 * @fileOverview Sparkle Player V4.6 — "Full Reservoir Access".
 * #ЗАЧЕМ: ПЛАН №4115. Подключение всех файлов из папки droplets.
 */

const REAL_SPARKLE_FILES: Record<string, string[]> = {
    'all': [
        '/assets/music/sparkles/231573__keweldog__treesconversion_(1).ogg',
        '/assets/music/sparkles/513184__eliwynnmusic__ambient-4_(1).ogg',
        '/assets/music/sparkles/528393__deleted_user_6725533__microfreak-pad-9_(1).ogg',
        '/assets/music/sparkles/528391__deleted_user_6725533__microfreak-pad-17_(1).ogg',
        '/assets/music/sparkles/847621__cvltiv8r__magic-spell-whir-and-boom_(1)_(1).ogg',
        '/assets/music/sparkles/515753__waveplaysfx__sfx-ambience-0-silent-hill-style-background.ogg',
        '/assets/music/sparkles/528385__deleted_user_6725533__microfreak-pad-1_(1).ogg',
        '/assets/music/sparkles/528398__deleted_user_6725533__microfreak-pad-2_(1).ogg',
        '/assets/music/sparkles/857848__cvltiv8r__space-craft-wind-leaving-atmosphere-fx_(1).ogg',
        '/assets/music/sparkles/528397__deleted_user_6725533__microfreak-pad-20_(1).ogg',
        '/assets/music/sparkles/516477__gregorquendel__ambience-cosmic-rain-01_(2).ogg',
        '/assets/music/sparkles/330392__talan_pl__deepspacepad_(1).ogg',
        '/assets/music/sparkles/413589__sergeyionov__cr-atmospheric-percussion_(1).ogg',
        '/assets/music/sparkles/394268__waveplaysfx__sfx-sci-fi-space-sound-effect.ogg',
        '/assets/music/sparkles/528384__deleted_user_6725533__microfreak-pad-10_(1).ogg',
        '/assets/music/sparkles/799312__cvltiv8r__ambient-drone-456-7-7ws-ss-sss-by-cvltiv8r_(1).ogg',
        '/assets/music/sparkles/516479__gregorquendel__deep-space-ambience_(1).ogg',
        '/assets/music/sparkles/799303__cvltiv8r__ambient-drone-df-h-df-g-jh-by-cvltiv8r_(1).ogg',
        '/assets/music/sparkles/456101__burghrecords__future-ambience-background_(1).ogg',
        '/assets/music/sparkles/180181__ecfike__slow-motion-music_(1).ogg',
        '/assets/music/sparkles/468068__dersinnsspace__industrial-crane-movement_(1).ogg',
        '/assets/music/sparkles/388950__waveplaysfx__ambient-bass-deep-dark-phasing-bassy-swell.ogg',
        '/assets/music/sparkles/799354__cvltiv8r__ambient-drone-wq-hj-meh-o-u-u-io-by-cvltiv8r_(1).ogg',
        '/assets/music/sparkles/381234__waveplaysfx__synth-seq-filtered-atmospheric-pluck-loop.ogg',
        '/assets/music/sparkles/516496__gregorquendel__ambience-musical-space-guitar_(1).ogg',
        '/assets/music/sparkles/ambient/freesound_community-medieval_village_atmosphere-79282.mp3',
        '/assets/music/sparkles/ambient/freesound_community-lost-stars-27849.mp3',
        '/assets/music/sparkles/ambient/freesound_community-shape-55250.mp3',
        '/assets/music/sparkles/ambient/freesound_community-a-chase-in-metropolis-77472.mp3',
        '/assets/music/sparkles/ambient/freesound_community-force-field-14688.mp3',
        '/assets/music/sparkles/ambient/freesound_community-stream-river-water-up-close-6061.mp3',
        '/assets/music/sparkles/ambient/freesound_community-space-woosh-72214.mp3',
        '/assets/music/sparkles/ambient/freesound_community-forest-swamp-6751.mp3',
        '/assets/music/sparkles/ambient/freesound_community-void-ripples-35291.mp3',
        '/assets/music/sparkles/ambient/freesound_community-spaceship-cruising-ufo-7176.mp3',
        '/assets/music/sparkles/ambient/freesound_community-bragernesasen-18874.mp3',
        '/assets/music/sparkles/ambient/freesound_community-gentle-ocean-waves-birdsong-and-gull-7109.mp3',
        '/assets/music/sparkles/ambient/freesound_community-ambiance_brook_calm-20028.mp3',
        '/assets/music/sparkles/ambient/freesound_community-wind-2-6196.mp3',
        '/assets/music/sparkles/ambient/freesound_community-strange-sound-35799.mp3',
        '/assets/music/sparkles/ambient/freesound_community-021382_ambient-spacewav-69144.mp3',
        '/assets/music/sparkles/ambient/freesound_community-backyard-nature-14737.mp3',
        '/assets/music/sparkles/ambient/freesound_community-small-fountain-7073.mp3',
        '/assets/music/sparkles/ambient/freesound_community-sci-fi-heartbeat-56403.mp3',
        '/assets/music/sparkles/ambient/freesound_community-garden-sunny-day-54490.mp3',
        '/assets/music/sparkles/ambient/freesound_community-rain-light-6704.mp3',
        '/assets/music/sparkles/ambient/freesound_community-a-place-in-space-72508.mp3',
        '/assets/music/sparkles/ambient/freesound_community-plasma-engine-fx-33559.mp3',
        '/assets/music/sparkles/ambient/freesound_community-tawny-owl-and-robin-early-night-63426.mp3',
        '/assets/music/sparkles/ambient/freesound_community-space-bang-session-mixdown-1-71746.mp3',
        '/assets/music/sparkles/ambient/freesound_community-droplets-in-a-cave-6785.mp3',
        '/assets/music/sparkles/ambient/freesound_community-strange-worlds-02-16-bit-48000khz-77412.mp3',
        '/assets/music/sparkles/ambient/freesound_community-floating-space-ship-22284.mp3',
        '/assets/music/sparkles/ambient/freesound_community-leaves-rustling-14633.mp3',
        '/assets/music/sparkles/ambient/freesound_community-space-predator-68092.mp3',
        '/assets/music/sparkles/ambient/freesound_community-badlands-wind-slow-open-barren-landscape-near-stream-alberta-100315-18027.mp3',
        '/assets/music/sparkles/ambient/freesound_community-ambiance1-33706.mp3',
        '/assets/music/sparkles/ambient/freesound_community-morning-breeze-and-birds-35105.mp3',
        '/assets/music/sparkles/ambient/freesound_community-sea-and-seagull-wave-5932.mp3',
        '/assets/music/sparkles/ambient/freesound_community-waves-14877.mp3',
        '/assets/music/sparkles/ambient/freesound_community-spaced-35369.mp3',
        '/assets/music/droplets/EPstein.ogg',
        '/assets/music/droplets/Fearsome.ogg',
        '/assets/music/droplets/Confusion.ogg',
        '/assets/music/droplets/GlassBell.ogg',
        '/assets/music/droplets/Koto1.ogg',
        '/assets/music/droplets/vibes_a.ogg',
        '/assets/music/droplets/SweetHarpRev1.ogg',
        '/assets/music/droplets/belldom.ogg',
        '/assets/music/droplets/AcChord.ogg',
        '/assets/music/droplets/Sleep.ogg',
        '/assets/music/droplets/Dizzy.ogg',
        '/assets/music/droplets/Freakystones.ogg',
        '/assets/music/droplets/BeepFreak.ogg',
        '/assets/music/droplets/BirdFX.ogg',
        '/assets/music/droplets/BladeWalker.ogg',
        '/assets/music/droplets/merimbo.ogg',
        '/assets/music/droplets/icepad.ogg'
    ]
};

export class SparklePlayer {
    private audioContext: AudioContext;
    private gainNode: GainNode;
    private hpf: BiquadFilterNode;
    private preamp: GainNode;
    private pool: AudioBuffer[] = [];
    private history: number[] = [];
    private readonly MAX_HISTORY = 15;
    public isInitialized = false;
    private activeSources: Set<AudioBufferSourceNode> = new Set();

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.gainNode = this.audioContext.createGain();
        
        this.preamp = this.audioContext.createGain();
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

        const urls = REAL_SPARKLE_FILES['all'];
        const loadTasks = urls.map((url: string) => this.loadSample(url).then(buf => {
            if (buf) this.pool.push(buf);
        }));

        await Promise.all(loadTasks);
        this.isInitialized = true;
        console.log(`[SparkleVault] Global reservoir active: ${this.pool.length} diamonds ready.`);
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
            if (!this.history.includes(pickedIdx)) break;
            attempts++;
        }

        this.history.push(pickedIdx);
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
