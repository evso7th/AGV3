import type { FractalEvent, InstrumentType } from "@/types/fractal";
import { vault } from './audio-cache';

/**
 * @fileOverview Drum Machine V7.9 — "Gain Normalization Standard".
 * #ЗАЧЕМ: Устранение цифрового запирания микса через снижение преампа.
 */

const DRUM_SAMPLES: Record<string, string> = {
    '25677__walter_odington__alex-hat': '/assets/drums/25677__walter_odington__alex-hat.ogg',
    '25678__walter_odington__avalanche-hat': '/assets/drums/25678__walter_odington__avalanche-hat.ogg',
    '25687__walter_odington__blip-hat': '/assets/drums/25687__walter_odington__blip-hat.ogg',
    '25688__walter_odington__brushed-bell-hat': '/assets/drums/25688__walter_odington__brushed-bell-hat.ogg',
    '25691__walter_odington__fastlinger': '/assets/drums/25691__walter_odington__fastlinger.ogg',
    '25693__walter_odington__hackney-hat-1': '/assets/drums/25693__walter_odington__hackney-hat-1.ogg',
    '25694__walter_odington__hackney-hat-2': '/assets/drums/25694__walter_odington__hackney-hat-2.ogg',
    '25695__walter_odington__hackney-hat-3': '/assets/drums/25695__walter_odington__hackney-hat-3.ogg',
    '25696__walter_odington__hackney-hat-4': '/assets/drums/25696__walter_odington__hackney-hat-4.ogg',
    '25701__walter_odington__new-years-hat-1': '/assets/drums/25701__walter_odington__new-years-hat-1.ogg',
    '25702__walter_odington__new-years-hat-2': '/assets/drums/25702__walter_odington__new-years-hat-2.ogg',
    'a-ride1': '/assets/drums/a-ride1.ogg',
    'a-ride2': '/assets/drums/a-ride2.ogg',
    'a-ride3': '/assets/drums/a-ride3.ogg',
    'a-ride4': '/assets/drums/a-ride4.ogg',
    'brush1': '/assets/drums/brush1.ogg',
    'brush2': '/assets/drums/brush2.ogg',
    'brush3': '/assets/drums/brush3.ogg',
    'brush4': '/assets/drums/brush4.ogg',
    'cajon_kick': '/assets/drums/cajon_kick.ogg',
    'closed_hi_hat_ghost': '/assets/drums/closed_hi_hat_ghost.ogg',
    'cowbell': '/assets/drums/cowbell.ogg',
    'crash2': '/assets/drums/crash2.ogg',
    'cymbal1': '/assets/drums/cymbal1.ogg',
    'cymbal2': '/assets/drums/cymbal2.ogg',
    'cymbal3': '/assets/drums/cymbal3.ogg',
    'cymbal4': '/assets/drums/cymbal4.ogg',
    'cymbal_bell1': '/assets/drums/cymbal_bell1.ogg',
    'cymbal_bell2': '/assets/drums/cymbal_bell2.ogg',
    'drum_kick_reso': '/assets/drums/drum_kick_reso.ogg',
    'hightom': '/assets/drums/hightom.ogg',
    'hightom_soft': '/assets/drums/hightom_soft.ogg',
    'kick_drum6': '/assets/drums/kick_drum6.ogg',
    'kick_soft': '/assets/drums/kick_soft.ogg',
    'lowtom': '/assets/drums/lowtom.ogg',
    'lowtom_soft': '/assets/drums/lowtom_soft.ogg',
    'midtom': '/assets/drums/midtom.ogg',
    'midtom_soft': '/assets/drums/midtom_soft.ogg',
    'open_hh_bottom2': '/assets/drums/open_hh_bottom2.ogg',
    'open_hh_top2': '/assets/drums/open_hh_top2.ogg',
    
    'perc-001': '/assets/drums/perc-001.ogg',
    'perc-002': '/assets/drums/perc-002.ogg',
    'perc-003': '/assets/drums/perc-003.ogg',
    'perc-004': '/assets/drums/perc-004.ogg',
    'perc-005': '/assets/drums/perc-005.ogg',
    'perc-006': '/assets/drums/perc-006.ogg',
    'perc-007': '/assets/drums/perc-007.ogg',
    'perc-008': '/assets/drums/perc-008.ogg',
    'perc-009': '/assets/drums/perc-009.ogg',
    'perc-010': '/assets/drums/perc-010.ogg',
    'perc-011': '/assets/drums/perc-011.ogg',
    'perc-012': '/assets/drums/perc-012.ogg',
    'perc-013': '/assets/drums/perc-013.ogg',
    'perc-014': '/assets/drums/perc-014.ogg',
    'perc-015': '/assets/drums/perc-015.ogg',

    'tube-001': '/assets/music/tube/102540__sandyrb__tube-pop.ogg',
    'tube-002': '/assets/music/tube/15876__jonathanjansen__cardboard-tube-2.ogg',
    'tube-003': '/assets/music/tube/222447__speedenza__metal-tube-1-small.ogg',
    'tube-004': '/assets/music/tube/321805__lloydevans09__pvc_pipe_hit_1.ogg',
    'tube-005': '/assets/music/tube/321809__lloydevans09__pvc_pipe_hit_2.ogg',
    'tube-006': '/assets/music/tube/421171__akustika__pvc-tube-01.ogg',
    'tube-007': '/assets/music/tube/426431__dersinnsspace__tube-hit-04-high.ogg',
    'tube-008': '/assets/music/tube/426432__dersinnsspace__tube-hit-03-mid.ogg',
    'tube-009': '/assets/music/tube/528157__gecop__irontube.ogg',
    'tube-010': '/assets/music/tube/707925__nikasound__glass-tube-popping.ogg',
    'tube-011': '/assets/music/tube/278173__adharca__metal-tube-4_(1).ogg',
    'tube-012': '/assets/music/tube/321808__lloydevans09__pvc_pipe_hit_3.ogg',
    'tube-013': '/assets/music/tube/321802__lloydevans09__pvc_pipe_hit_4.ogg',
    'tube-014': '/assets/music/tube/426431__dersinnsspace__tube-hit-04-high.ogg',
    'tube-015': '/assets/music/tube/341499__the_yura__kick-plastic-tube.ogg',
    'tube-016': '/assets/music/tube/426436__dersinnsspace__tube-hit-05-midringing.ogg',
    'tube-017': '/assets/music/tube/486220__salvadormiranda__pvc-tubehit-1.ogg',
    'tube-018': '/assets/music/tube/486221__salvadormiranda__pvc-tube-hit-2.ogg',
    'tube-019': '/assets/music/tube/612585__diogorusso__metalic-tube-finger-slap-48000-hz-24-bit-stereo.ogg',
    'tube-020': '/assets/music/tube/682838__iainmccurdy__cardboard-tube-pop.ogg',
    
    'ride': '/assets/drums/ride.ogg',
    'ride_wetter': '/assets/drums/ride_wetter.ogg',
    'snare_ghost_note': '/assets/drums/snare_ghost_note.ogg',
    'snare_off': '/assets/drums/snare_off.ogg',
    'snare': '/assets/drums/snare.ogg',
    'snarepress': '/assets/drums/snarepress.ogg',
    'Sonor_Classix_High_Tom': '/assets/drums/Sonor_Classix_High_Tom.ogg',
    'Sonor_Classix_Low_Tom': '/assets/drums/Sonor_Classix_Low_Tom.ogg',
    'Sonor_Classix_Mid_Tom': '/assets/drums/Sonor_Classix_Mid_Tom.ogg',
    
    'drum_kick_reverb': '/assets/drums/kick/90243__djkanis__reverb-kick.ogg',
    'drum_kick_pd20': '/assets/drums/kick/494424__akustika__pd-kick-20.ogg',
    'drum_kick_pd23': '/assets/drums/kick/494427__akustika__pd-kick-23.ogg',
    'drum_kick_quality': '/assets/drums/kick/671087__logicogonist__kick-quality-1.ogg',

    'drum_edm_kick': '/assets/drums/381825__waveplaysfx__kick-edm-kick.wav',
    'drum_prog_house_kick': '/assets/drums/385874__waveplaysfx__kick-prog-house-kick.wav',
    'drum_deep_tech_kick': '/assets/drums/386966__waveplaysfx__kick-deep-tech-kick.wav',
    'drum_standard_tech_kick': '/assets/drums/515519__waveplaysfx__kick-standard-tech-kick.wav',
    'drum_quality_kick': '/assets/drums/671087__logicogonist__kick-quality-1.wav',
    
    'drum_foundry_pd_27': '/assets/drums/kick/494431__akustika__pd-kick-27.ogg',
    'drum_foundry_standard': '/assets/drums/kick/515519__waveplaysfx__kick-standard-tech-kick.ogg',
    'drum_foundry_quality': '/assets/drums/kick/671087__logicogonist__kick-quality-1.ogg'
};

const BLUES_KIT_CORE = [
    'drum_kick_reso', 'kick_drum6', 'snare', 'snare_ghost_note', 'snare_off',
    'Sonor_Classix_High_Tom', 'Sonor_Classix_Mid_Tom', 'Sonor_Classix_Low_Tom',
    '25693__walter_odington__hackney-hat-1', 'closed_hi_hat_ghost', 
    'open_hh_bottom2', 'ride_wetter', 'ride', 'crash2',
    'perc-001', 'perc-002', 'perc-005', 'perc-006', 'perc-009', 'perc-012',
    'tube-001', 'tube-003', 'tube-004', 'tube-009', 'tube-011', 'tube-014', 'tube-015', 'tube-016', 'tube-019', 'tube-020',
    'cymbal_bell1', 'cymbal_bell2', 'cowbell',
    'drum_foundry_pd_27', 'drum_foundry_standard', 'drum_foundry_quality',
    'drum_kick_reverb', 'drum_kick_pd20', 'drum_kick_pd23', 'drum_kick_quality',
    'kick_soft', 'open_hh_top2', '25687__walter_odington__blip-hat', '25688__walter_odington__brushed-bell-hat',
    'brush1', 'brush2', 'lowtom_soft', 'midtom_soft', 'hightom_soft'
];

type Sampler = {
    buffers: Map<string, AudioBuffer>;
    activeSources: Set<AudioBufferSourceNode>;
    stopAll: () => void;
    load: (samples: Record<string, string>) => Promise<void>;
    triggerAttack: (note: string, time: number, velocity?: number, pan?: number) => void;
}

function createSampler(audioContext: AudioContext, output: AudioNode): Sampler {
    const buffers = new Map<string, AudioBuffer>();
    const activeSources = new Set<AudioBufferSourceNode>();
    const activeCleanups = new Map<AudioBufferSourceNode, () => void>();

    const load = async (samples: Record<string, string>) => {
        const promises = Object.entries(samples).map(async ([note, url]) => {
            if (buffers.has(note)) return;
            try {
                const arrayBuffer = await vault.fetch(url);
                if (arrayBuffer) {
                    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer.slice(0));
                    buffers.set(note, audioBuffer);
                }
            } catch (error) {}
        });
        await Promise.all(promises);
    };

    const triggerAttack = (note: string, time: number, velocity = 1, pan = 0) => {
        const buffer = buffers.get(note);
        if (!buffer || !isFinite(time)) return;
        const source = audioContext.createBufferSource();
        source.buffer = buffer;
        const gainNode = audioContext.createGain();
        gainNode.gain.value = velocity;
        
        const panner = audioContext.createStereoPanner();
        panner.pan.value = pan;

        source.connect(gainNode).connect(panner).connect(output);
        source.start(time);
        
        const cleanup = () => {
            activeSources.delete(source);
            activeCleanups.delete(source);
            source.onended = null;
            try { source.disconnect(); } catch (e) {}
            try { gainNode.disconnect(); } catch (e) {}
            try { panner.disconnect(); } catch (e) {}
        };
        activeSources.add(source);
        activeCleanups.set(source, cleanup);
        source.onended = cleanup;
    };

    const stopAll = () => {
        const entries = Array.from(activeCleanups.entries());
        activeCleanups.clear();
        activeSources.clear();
        entries.forEach(([source, cleanup]) => {
            try {
                source.onended = null;
                source.stop();
            } catch (e) {}
            cleanup();
        });
    };

    return { buffers, activeSources, stopAll, load, triggerAttack };
}

export class DrumMachine {
    private audioContext: AudioContext;
    private sampler: Sampler | null = null;
    private preamp: GainNode;
    public isInitialized = false;
    private isFullyInitialized = false;

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.preamp = this.audioContext.createGain();
        // #ЗАЧЕМ: Снижено с 1.9 для Headroom.
        this.preamp.gain.value = 0.8;
        this.preamp.connect(destination);
    }

    async init(minimal = false) {
        if (this.isFullyInitialized) return;
        if (minimal && this.isInitialized) return;

        if (!this.sampler) this.sampler = createSampler(this.audioContext, this.preamp);
        
        if (minimal) {
            const coreSamples: Record<string, string> = {};
            BLUES_KIT_CORE.forEach(k => { if(DRUM_SAMPLES[k]) coreSamples[k] = DRUM_SAMPLES[k]; });
            await this.sampler.load(coreSamples);
            this.isInitialized = true;
        } else {
            await this.sampler.load(DRUM_SAMPLES);
            this.isInitialized = true;
            this.isFullyInitialized = true;
        }
    }

    schedule(score: FractalEvent[], barStartTime: number, tempo: number) {
        if (!this.sampler || !this.isInitialized) return;
        const beatDuration = 60 / tempo;
        for (const event of score) {
            const eventType = Array.isArray(event.type) ? event.type[0] : event.type;
            if (typeof eventType !== 'string') continue;
            
            let sampleName = eventType;
            
            if (eventType === 'drums' || eventType === 'drum') {
                const n = event.note;
                if (n === 36) sampleName = 'drum_kick_reso';
                else if (n === 38) sampleName = 'drum_snare';
                else if (n === 42 || n === 44) sampleName = 'drum_25693__walter_odington__hackney-hat-1';
                else if (n === 46) sampleName = 'drum_open_hh_top2';
                else if (n === 41 || n === 43) sampleName = 'drum_Sonor_Classix_Low_Tom';
                else if (n === 45 || n === 47) sampleName = 'drum_Sonor_Classix_High_Tom';
                else if (n === 49) sampleName = 'drum_crash2';
                else if (n === 51) sampleName = 'drum_ride_wetter';
                else sampleName = 'drum_perc-001';
            }

            if (!this.sampler.buffers.has(sampleName)) sampleName = sampleName.replace('drum_', '');
            if (!this.sampler.buffers.has(sampleName)) {
                if (sampleName.includes('kick')) sampleName = 'drum_foundry_quality';
                else if (sampleName.includes('snare')) sampleName = 'drum_snare';
                else if (sampleName.includes('hat')) sampleName = 'drum_25693__walter_odington__hackney-hat-1';
                else continue;
            }
            
            const absoluteTime = barStartTime + (event.time * beatDuration);
            if (!isFinite(absoluteTime)) continue;
            
            let velocity = event.weight;
            const isFill = event.params?.isFill === true;
            
            if (sampleName.startsWith('perc-') || sampleName.startsWith('tube-')) {
                velocity *= isFill ? 0.78 : 0.62;
            } else if (sampleName.includes('cymbal_bell') || sampleName.includes('cowbell')) {
                velocity *= isFill ? 0.72 : 0.58;
            } else if (sampleName.includes('open_hh')) {
                velocity *= 0.34;
            } else if (sampleName.includes('hat') || sampleName.includes('hh') || sampleName.includes('fastlinger')) {
                velocity *= 0.38;
            } else if (sampleName.includes('ride') || sampleName.includes('crash')) {
                velocity *= isFill ? 1.2 : 1.0;
            }
            
            const pan = event.pan || 0;
            this.sampler.triggerAttack(sampleName, absoluteTime, velocity, pan);
        }
    }

    public stop() {
        if (this.sampler) {
            this.sampler.stopAll();
        }
    }
}
