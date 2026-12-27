import type { FractalEvent, Mood, Genre } from '@/types/music';
import { vault } from './audio-cache';

/**
 * @fileOverview SFX Manager V5.0 — "Full Library Rotation & Voice Restraint".
 * #ЗАЧЕМ: Подключение десятков реальных SFX-ассетов по категориям, защита от
 *         повторов, исправление fallback (неизвестные категории больше не падают в voice)
 *         и жёсткий cooldown на голоса (не чаще 1 раза в 45 секунд).
 */

export const REAL_SFX_FILES: Record<string, string[]> = {
    'voice': [
        '/assets/music/voices/pixabay/fidelfortune-beauty-woman-voice-ancient-chant-mystic-205225.mp3',
        '/assets/music/voices/pixabay/fidelfortune-woman-voice-very-nice-voice-and-melody-304199.mp3',
        '/assets/music/voices/pixabay/phatphrogstudio-android-voice-standby-477826.mp3',
        '/assets/music/voices/pixabay/phatphrogstudio-android-voice-access-granted-477825.mp3',
        '/assets/music/voices/pixabay/freesound_community-initiating-shutdown-94634.mp3',
        '/assets/music/voices/pixabay/freesound_community-classcified-android-88675.mp3',
        '/assets/music/voices/pixabay/freesound_community-radiationz-music-106725.mp3',
        '/assets/music/voices/pixabay/freesound_community-cybertron-106425.mp3',
        '/assets/music/voices/pixabay/freesound_community-you-have-been-selected-94638.mp3',
        '/assets/music/voices/pixabay/alien_i_trust-alien-i-trust-who-defines-life-if-thought-is-life-then-i-am-eternal-289010.mp3',
        '/assets/music/voices/pixabay/edr-vocoder-program-b87-test-15917.mp3',
        '/assets/music/voices/pixabay/diff_style-robot-friendly-talk-344761.mp3'
    ],
    'laser': [
        '/assets/music/SFX/sfx_100_v2/sfx100v2_hit_01_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_hit_02_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_hit_03_(1)_(1).ogg',
        '/assets/music/SFX/46054__mirmaximus__glitch-city/864183__mirmaximus__sfx_damage_glitch_1_(1).ogg',
        '/assets/music/SFX/46054__mirmaximus__glitch-city/864184__mirmaximus__sfx_damage_glitch_2_(1).ogg',
        '/assets/music/SFX/46054__mirmaximus__glitch-city/864185__mirmaximus__sfx_damage_glitch_3_(1).ogg',
        '/assets/music/SFX/46054__mirmaximus__glitch-city/864186__mirmaximus__sfx_outage_hit_(1).ogg',
        '/assets/music/SFX/46054__mirmaximus__glitch-city/864187__mirmaximus__sfx_pc_crash_(1).ogg',
        '/assets/music/SFX/46054__mirmaximus__glitch-city/864188__mirmaximus__sfx_computer_froze_(1).ogg',
        '/assets/music/SFX/46054__mirmaximus__glitch-city/864189__mirmaximus__sfx_energyglitch_(1).ogg',
        '/assets/music/SFX/46054__mirmaximus__glitch-city/864196__mirmaximus__sfx_speaker_inter2_(1).ogg',
        '/assets/music/SFX/46054__mirmaximus__glitch-city/864197__mirmaximus__sfx_speaker_interference_(1).ogg',
        '/assets/music/SFX/384686__waveplaysfx__sfx-grindy-pulse-fx.ogg',
        '/assets/music/SFX/518748__waveplaysfx__sfx-short-warb-3.ogg',
        '/assets/music/SFX/507757__waveplaysfx__sfx-hit-edm-hit-000.ogg',
        '/assets/music/SFX/553744__waveplaysfx__sfx-hit-edm-hit-003.ogg',
        '/assets/music/SFX/662342__fmaudio__interface-erase-8.ogg',
        '/assets/music/SFX/50849__m-red__wavebasesingle.ogg'
    ],
    'texture': [
        '/assets/music/SFX/384695__waveplaysfx__sfx-atmospheric-ambient-fade.ogg',
        '/assets/music/SFX/518145__waveplaysfx__media-deep-bass-swell-appgame-sfx.ogg',
        '/assets/music/SFX/384843__waveplaysfx__bass-classic-duueerrr-bass-sound.ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_air_01_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_air_02_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_air_03_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_loop_ambient_01_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_loop_ambient_02_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_loop_ambient_03_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_loop_ambient_04_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_loop_water_01_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_loop_water_02_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_loop_water_03_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_loop_machine_01_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_loop_machine_02_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_loop_machine_03_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_loop_machine_04_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_thunder_01_(1)_(1).ogg'
    ],
    'metal': [
        '/assets/music/SFX/sfx_100_v2/sfx100v2_metal_01_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_metal_02_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_metal_03_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_metal_04_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_metal_05_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_metal_06_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_metal_hit_01_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_metal_hit_02_(1)_(1).ogg',
        '/assets/music/SFX/104354__rutgermuller__metal-pipe-falling-on-concrete-in-basement-2.ogg',
        '/assets/music/SFX/249496__jasvanroe__metal-hooks-on-metal.ogg',
        '/assets/music/SFX/402692__waveplaysfx__sfx-short-bassy-industrial-hit.ogg',
        '/assets/music/SFX/417401__waveplaysfx__drums-techno-clapsnare.ogg'
    ],
    'glass': [
        '/assets/music/SFX/sfx_100_v2/sfx100v2_glass_01_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_glass_02_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_glass_03_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_glass_04_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_glass_05_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_glass_06_(1)_(1).ogg',
        '/assets/music/SFX/268606__breo2012__hollow-bell.ogg',
        '/assets/music/SFX/546170__waveplaysfx__eerie-music-box-hits.ogg',
        '/assets/music/SFX/577680__mistakeless__reverb-piano-chord-2.ogg',
        '/assets/music/SFX/595789__infamouslazure__magic_burst4.ogg'
    ],
    'wood': [
        '/assets/music/SFX/sfx_100_v2/sfx100v2_wood_01_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_wood_02_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_wood_03_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_wood_04_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_wood_hit_01_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_wood_hit_02_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_wood_hit_03_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_stones_01_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_stones_02_(1)_(1).ogg',
        '/assets/music/SFX/sfx_100_v2/sfx100v2_stones_03_(1)_(1).ogg'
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

const NON_VOICE_FALLBACK_ORDER = ['texture', 'glass', 'laser', 'metal', 'wood', 'bongo'];
const VOICE_COOLDOWN_SEC = 45;

function shuffleCopy<T>(items: T[]): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

export class SfxSynthManager {
    private context: AudioContext;
    private isReady = false;
    private isFullyInitialized = false;
    private buffers: Map<string, AudioBuffer> = new Map();
    private inFlight: Map<string, Promise<AudioBuffer | null>> = new Map();
    private recentUrlsByCategory: Map<string, string[]> = new Map();
    private activeSources: Set<AudioBufferSourceNode> = new Set();
    private activeCleanups: Map<AudioBufferSourceNode, () => void> = new Map();
    private isBgDecoding = false;
    private lastVoiceTime = -Infinity;
    private preamp: GainNode;
    private hpf: BiquadFilterNode;

    constructor(context: AudioContext, destination: GainNode) {
        this.context = context;
        this.preamp = this.context.createGain();
        this.preamp.gain.value = 1.6;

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
                oldest.stop();
            } catch (e) {}
            this.activeSources.delete(oldest);
        }
    }

    public async init(limitPerCategory: number = 8): Promise<void> {
        if (this.isFullyInitialized) return;

        const categories = Object.keys(REAL_SFX_FILES);
        const tasks: Promise<void>[] = [];
        for (const category of categories) {
            const urls = REAL_SFX_FILES[category];
            const pool = limitPerCategory > 0 ? shuffleCopy(urls).slice(0, limitPerCategory) : urls;
            for (const url of pool) {
                tasks.push(this.loadSample(url).then(() => undefined));
            }
        }
        await Promise.all(tasks);

        this.isReady = true;
        if (limitPerCategory === -1) this.isFullyInitialized = true;
    }

    private loadSample(url: string): Promise<AudioBuffer | null> {
        const cached = this.buffers.get(url);
        if (cached) return Promise.resolve(cached);

        const existing = this.inFlight.get(url);
        if (existing) return existing;

        const task = (async () => {
            try {
                const arrayBuffer = await vault.fetch(url);
                if (!arrayBuffer) return null;
                const decoded = await this.context.decodeAudioData(arrayBuffer.slice(0));
                this.buffers.set(url, decoded);
                return decoded;
            } catch (error) {
                return null;
            } finally {
                this.inFlight.delete(url);
            }
        })();

        this.inFlight.set(url, task);
        return task;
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

    private pickUrlFromCategory(category: string): string | null {
        const urls = REAL_SFX_FILES[category];
        if (!urls || urls.length === 0) return null;

        const recent = this.recentUrlsByCategory.get(category) || [];
        const maxRecent = Math.max(0, Math.min(8, urls.length - 1));
        const candidates = urls.filter(u => !recent.includes(u));
        const pool = candidates.length > 0 ? candidates : urls;
        const chosen = pool[Math.floor(Math.random() * pool.length)];

        const updated = [...recent, chosen].slice(-Math.max(1, maxRecent));
        this.recentUrlsByCategory.set(category, updated);
        return chosen;
    }

    private resolveEffectiveCategory(requested: string, playTime: number): string {
        const normalized = this.normalizeCategoryName(requested);
        if (normalized === 'voice') {
            if (playTime - this.lastVoiceTime < VOICE_COOLDOWN_SEC) {
                // Cooldown active — silently substitute a non-voice atmospheric category
                return NON_VOICE_FALLBACK_ORDER[Math.floor(Math.random() * 3)]; // texture / glass / laser
            }
        }
        return normalized;
    }

    private normalizeCategoryName(raw: string): string {
        const name = String(raw || '').toLowerCase();
        if (name.includes('voice') || name.includes('vocal')) return 'voice';
        if (name.includes('laser') || name.includes('glitch') || name.includes('hit')) return 'laser';
        if (name.includes('sweep') || name.includes('texture') || name.includes('ambient') || name.includes('water') || name.includes('air')) return 'texture';
        if (name.includes('metal') || name.includes('industrial') || name.includes('pipe')) return 'metal';
        if (name.includes('glass') || name.includes('bell') || name.includes('chime') || name.includes('box')) return 'glass';
        if (name.includes('wood') || name.includes('stone')) return 'wood';
        if (name.includes('bongo') || name.includes('tube') || name.includes('perc')) return 'bongo';
        if (name.includes('vinyl')) return 'vinyl';
        if (REAL_SFX_FILES[name]) return name;
        return 'texture';
    }

    public triggerManual(category: string, time: number, velocity: number = 1.0): void {
        if (!this.isReady) return;
        const now = this.context.currentTime;
        const playTime = Math.max(time, now + 0.005);
        if (!isFinite(playTime)) return;

        const effectiveCategory = this.resolveEffectiveCategory(category, playTime);
        const chosenUrl = this.pickUrlFromCategory(effectiveCategory);
        let buffer = chosenUrl ? this.buffers.get(chosenUrl) : undefined;

        if (!buffer) {
            // Single-flight lazy-load so live decodeAudioData never bursts during playback
            if (chosenUrl && !this.isBgDecoding) {
                this.isBgDecoding = true;
                this.loadSample(chosenUrl).finally(() => {
                    this.isBgDecoding = false;
                });
            }

            // Pick a cached sample from the same category first, else non-voice fallback
            const sameCatUrls = (REAL_SFX_FILES[effectiveCategory] || []).filter(u => this.buffers.has(u));
            if (sameCatUrls.length > 0) {
                const pick = sameCatUrls[Math.floor(Math.random() * sameCatUrls.length)];
                buffer = this.buffers.get(pick);
            } else {
                for (const fbCat of NON_VOICE_FALLBACK_ORDER) {
                    const fbUrls = (REAL_SFX_FILES[fbCat] || []).filter(u => this.buffers.has(u));
                    if (fbUrls.length > 0) {
                        const pick = fbUrls[Math.floor(Math.random() * fbUrls.length)];
                        buffer = this.buffers.get(pick);
                        break;
                    }
                }
            }
        }

        if (!buffer) return;

        if (effectiveCategory === 'voice') {
            this.lastVoiceTime = playTime;
        }
        this.playBuffer(buffer, playTime, velocity);
    }

    private playBuffer(buffer: AudioBuffer, playTime: number, velocity: number = 1.0) {
        this.enforceSamplerQuota();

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
                    return this.normalizeCategoryName(category.name);
                }
            }
        }

        const g = String(genre).toLowerCase();
        const r = Math.random();
        if (g === 'reggae') {
            if (r < 0.40) return 'bongo';
            if (r < 0.70) return 'wood';
            if (r < 0.90) return 'glass';
            return 'texture';
        }
        if (g === 'foundry') {
            if (r < 0.36) return 'metal';
            if (r < 0.68) return 'laser';
            if (r < 0.88) return 'texture';
            if (r < 0.96) return 'glass';
            return 'voice';
        }
        if (g === 'psybient') {
            if (r < 0.34) return 'texture';
            if (r < 0.60) return 'glass';
            if (r < 0.82) return 'laser';
            if (r < 0.96) return 'bongo';
            return 'voice';
        }

        if (r < 0.30) return 'texture';
        if (r < 0.56) return 'glass';
        if (r < 0.80) return 'laser';
        if (r < 0.96) return 'wood';
        return 'voice';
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
        this.buffers.clear();
        this.inFlight.clear();
        this.recentUrlsByCategory.clear();
        this.preamp.disconnect();
        this.hpf.disconnect();
    }
}
