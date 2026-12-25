/**
 * @fileOverview Audio Engine Context V105.8 — "Type Sovereignty".
 * #ЗАЧЕМ: Добавление analyser в AudioEngineContextType для исправления TS-ошибки.
 */
'use client';

import React, { createContext, useContext, useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { useToast } from "@/hooks/use-toast";
import type { WorkerSettings, InstrumentPart, BassTechnique, TextureSettings, InstrumentHints } from '@/types/music';
import { DrumMachine } from '@/lib/drum-machine';
import { AccompanimentSynthManagerV2 } from '@/lib/accompaniment-synth-manager-v2';
import { MelodySynthManagerV2 } from '@/lib/melody-synth-manager-v2';
import { HarmonySynthManager } from '@/lib/harmony-synth-manager';
import { PianoAccompanimentManager } from '@/lib/piano-accompaniment-manager';
import { SparklePlayer } from '@/lib/sparkle-player';
import { SfxSynthManager } from '@/lib/sfx-synth-manager';
import { BlackGuitarSampler } from '@/lib/black-guitar-sampler';
import { TelecasterGuitarSampler } from '@/lib/telecaster-guitar-sampler';
import { DarkTelecasterSampler } from '@/lib/dark-telecaster-sampler';
import { CS80GuitarSampler } from '@/lib/cs80-guitar-sampler';
import { GUITAR_LOUDNESS_TRIM_DB } from '@/lib/guitar-loudness';
import { loadDnaCache } from '@/lib/dna-cache';
import { BroadcastEngine } from '@/lib/broadcast-engine';
import { backgroundMediaService } from '@/lib/background-media-service';
import { 
    buildMultiInstrument, 
    type InstrumentAPI, 
    setGlobalVoiceLimit, 
    globalAllNotesOff, 
    collectExpiredVoices,
    globalPurge,
    setMobileMode
} from '@/lib/instrument-factory';
import type { FractalEvent } from '@/types/fractal';
import { collection, getDocs, query } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { V1_TO_V2_PRESET_MAP } from '@/lib/presets-v2';
import { BASS_PRESETS } from '@/lib/bass-presets';
import { MIXER_SETTINGS } from '@/lib/mixer-settings';

const VOICE_LIMIT_KEY = 'AuraGroove_VoiceLimit';
const isMobile = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

interface AudioEngineContextType {
  isInitialized: boolean;
  isInitializing: boolean;
  isPlaying: boolean;
  isRecording: boolean;
  isBroadcastActive: boolean;
  isPreviewPlaying: boolean;
  isPreviewLooping: boolean;
  backgroundLoadInProgress: boolean;
  backgroundLoadComplete: boolean;
  availableCompositions: { id: string; count: number; genres: string[]; moods: string[] }[];
  currentBar: number;
  totalBars: number;
  currentTrackName: string;
  tension: number;
  dnaSourcePreference: 'cache' | 'network';
  setDnaSourcePreference: (pref: 'cache' | 'network') => void;
  initialize: () => Promise<boolean>;
  setIsPlaying: (playing: boolean) => void;
  updateSettings: (settings: Partial<WorkerSettings>) => void;
  refreshCloudAxioms: () => Promise<void>;
  syncDna: () => Promise<void>;
  resetWorker: () => void;
  setVolume: (part: string, volume: number) => void;
  setInstrument: (part: 'bass' | 'melody' | 'accompaniment' | 'harmony' | 'pianoAccompaniment', name: any) => void;
  setBassTechnique: (technique: BassTechnique) => void;
  setTextureSettings: (settings: Omit<TextureSettings, 'pads' | 'sfx'>) => void;
  setEQGain: (bandIndex: number, gain: number) => void;
  setCalibrationGain: (key: string, value: number) => void;
  calibrationGains: Record<string, number>;
  voiceLimit: number;
  setVoiceLimit: (limit: number) => void;
  startMasterFadeOut: (durationInSeconds: number) => void;
  cancelMasterFadeOut: () => void;
  startRecording: (prefix?: string) => void;
  stopRecording: () => void;
  toggleBroadcast: () => void;
  triggerVinyl: () => void;
  getWorker: () => Worker | null;
  playRawEvents: (events: FractalEvent[], instrumentHints?: InstrumentHints, tempo?: number) => void;
  stopAllSounds: () => void;
  startPreview: (preset: any, type: string, loop: boolean) => Promise<void>;
  stopPreview: () => void;
  updatePreviewPreset: (preset: any) => void;
  togglePreviewLoop: () => void;
  applyFullMix: () => void;
  analyser: AnalyserNode | null;
}

const AudioEngineContext = createContext<AudioEngineContextType | null>(null);

export const useAudioEngine = () => {
  const context = useContext(AudioEngineContext);
  if (!context) throw new Error('useAudioEngine must be used within an AudioEngineProvider');
  return context;
};

export const AudioEngineProvider = ({ children }: { children: React.ReactNode }) => {
  const db = useFirestore();
  const { toast } = useToast();

  const [isInitialized, setIsInitialized] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const isPlayingRef = useRef(false); 
  const [isPlaying, setIsPlayingState] = useState(false);
  
  const [isRecording, setIsRecordingState] = useState(false);
  const [isBroadcastActive, setIsBroadcastActive] = useState(false);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [isPreviewLooping, setIsPreviewLooping] = useState(false);
  const [availableCompositions, setAvailableCompositions] = useState<{ id: string; count: number; genres: string[]; moods: string[] }[]>([]);
  const [backgroundLoadInProgress, setBackgroundLoadInProgress] = useState(false);
  const [backgroundLoadComplete, setBackgroundLoadComplete] = useState(false);
  const [tension, setTension] = useState(0.5);

  const voiceLimitRef = useRef(64);
  const [voiceLimit, setVoiceLimitState] = useState<number>(64);
  
  const [dnaSourcePreference, setDnaSourcePreference] = useState<'cache' | 'network'>('cache');
  const [currentBar, setCurrentBar] = useState(0);
  const [totalBars, setTotalBars] = useState(144);
  const [currentTrackName, setCurrentTrackName] = useState('Generative Suite');

  const initializationInFlightRef = useRef(false);
  const workerRef = useRef<Worker | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const settingsRef = useRef<WorkerSettings | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  
  const drumMachineRef = useRef<DrumMachine | null>(null);
  const foundryDrumMachineRef = useRef<DrumMachine | null>(null); 
  const foundryDrumsGainNodeRef = useRef<GainNode | null>(null);

  const accompanimentManagerV2Ref = useRef<AccompanimentSynthManagerV2 | null>(null);
  const melodyManagerV2Ref = useRef<MelodySynthManagerV2 | null>(null);
  const bassManagerV2Ref = useRef<MelodySynthManagerV2 | null>(null);
  const harmonyManagerRef = useRef<HarmonySynthManager | null>(null);
  const pianoAccompanimentManagerRef = useRef<PianoAccompanimentManager | null>(null);
  const sparklePlayerRef = useRef<SparklePlayer | null>(null);
  const sfxSynthManagerRef = useRef<SfxSynthManager | null>(null);
  const blackGuitarSamplerRef = useRef<BlackGuitarSampler | null>(null);
  const telecasterSamplerRef = useRef<TelecasterGuitarSampler | null>(null);
  const darkTelecasterSamplerRef = useRef<DarkTelecasterSampler | null>(null);
  const iCs80SamplerRef = useRef<CS80GuitarSampler | null>(null);
  
  const masterGainNodeRef = useRef<GainNode | null>(null);
  const samplersMasterGainRef = useRef<GainNode | null>(null);
  const speakerGainNodeRef = useRef<GainNode | null>(null);
  const broadcastEngineRef = useRef<BroadcastEngine | null>(null);
  const masterLimiterRef = useRef<DynamicsCompressorNode | null>(null);

  const gainNodesRef = useRef<Record<string, GainNode | null>>({
    bass: null, melody: null, accompaniment: null, sfx: null, drums: null, sparkles: null, pianoAccompaniment: null, harmony: null
  });
  const eqNodesRef = useRef<BiquadFilterNode[]>([]);
  const nextBarTimeRef = useRef<number>(0);
  const previewInstrumentRef = useRef<InstrumentAPI | null>(null);
  const previewTimeoutRef = useRef<any>(null);
  const initTimeoutRef = useRef<any>(null);
  const loopingRef = useRef(false);

  const [calibrationGains, setCalibrationGains] = useState<Record<string, number>>({ 
      master: MIXER_SETTINGS.samplerDefaults.master, 
      acoustic: MIXER_SETTINGS.samplerDefaults.acoustic, 
      electric: MIXER_SETTINGS.samplerDefaults.electric, 
      piano: MIXER_SETTINGS.samplerDefaults.piano, 
      orchestral: MIXER_SETTINGS.samplerDefaults.orchestral, 
      chords: MIXER_SETTINGS.samplerDefaults.chords, 
      bass: MIXER_SETTINGS.samplerDefaults.bass, 
      cs80: MIXER_SETTINGS.samplerDefaults.cs80 
  });

  const calibrationGainsRef = useRef(calibrationGains);
  useEffect(() => { calibrationGainsRef.current = calibrationGains; }, [calibrationGains]);

  const stopAllSounds = useCallback(() => {
    globalAllNotesOff();
    const managers = [
        melodyManagerV2Ref.current, bassManagerV2Ref.current, accompanimentManagerV2Ref.current, 
        harmonyManagerRef.current, pianoAccompanimentManagerRef.current, sfxSynthManagerRef.current,
        sparklePlayerRef.current, drumMachineRef.current, foundryDrumMachineRef.current,
        blackGuitarSamplerRef.current, telecasterSamplerRef.current, darkTelecasterSamplerRef.current, iCs80SamplerRef.current
    ];
    for (let i = 0; i < managers.length; i++) {
        const m = managers[i];
        try {
            if (m && (m as any).stop) (m as any).stop();
            if (m && (m as any).allNotesOff) (m as any).allNotesOff();
            if (m && (m as any).stopAll) (m as any).stopAll();
        } catch (e) {}
    }
    globalPurge(); 
  }, []);

  const triggerVinyl = useCallback(() => {
      if (sfxSynthManagerRef.current && audioContextRef.current) sfxSynthManagerRef.current.triggerManual('vinyl', audioContextRef.current.currentTime + 0.1, 0.4);
  }, []);

  const triggerStreamPulse = useCallback(() => {
      const ctx = audioContextRef.current;
      if (!ctx || !masterGainNodeRef.current) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const pulseGain = ctx.createGain();
      osc.connect(pulseGain).connect(masterGainNodeRef.current);
      pulseGain.gain.setValueAtTime(0, now);
      pulseGain.gain.linearRampToValueAtTime(0.01, now + 0.01); 
      pulseGain.gain.linearRampToValueAtTime(0, now + 0.2);
      osc.onended = () => { osc.disconnect(); pulseGain.disconnect(); };
      osc.start(now); osc.stop(now + 0.25);
  }, []);

  const applyCalibration = useCallback((gains: Record<string, number>) => {
      if (!audioContextRef.current) return;
      const now = audioContextRef.current.currentTime;
      const m = gains.master ?? MIXER_SETTINGS.samplerDefaults.master;
      if (masterGainNodeRef.current) { masterGainNodeRef.current.gain.cancelScheduledValues(now); masterGainNodeRef.current.gain.setTargetAtTime(m, now, 0.05); }
      const defaults = MIXER_SETTINGS.samplerDefaults;
      blackGuitarSamplerRef.current?.setPreampGain(gains.acoustic || defaults.acoustic);
      telecasterSamplerRef.current?.setPreampGain(gains.electric || defaults.electric);
      darkTelecasterSamplerRef.current?.setPreampGain(gains.electric || defaults.electric); 
      iCs80SamplerRef.current?.setPreampGain(defaults.cs80 * (gains.cs80 || defaults.cs80));
      melodyManagerV2Ref.current?.setPreampGain(gains.electric || defaults.electric); 
      accompanimentManagerV2Ref.current?.setPreampGain(gains.piano || defaults.piano);
      bassManagerV2Ref.current?.setPreampGain(gains.bass || defaults.bass);
      pianoAccompanimentManagerRef.current?.setVolume(gains.piano || defaults.piano); 
      harmonyManagerRef.current?.setPreampGains(defaults.orchestral * (gains.orchestral || defaults.orchestral), defaults.chords * (gains.chords || defaults.chords));
  }, []);

  const setCalibrationGain = useCallback((key: string, val: number) => {
      setCalibrationGains(prev => {
          const next = { ...prev, [key]: val };
          localStorage.setItem('AuraGroove_Calibration', JSON.stringify(next));
          applyCalibration(next);
          return next;
      });
  }, [applyCalibration]);

  const setVolumeCallback = useCallback((part: string, volume: number) => {
    if (!isFinite(volume)) return;
    if (part === 'master') { setCalibrationGain('master', volume); return; }
    const now = audioContextRef.current?.currentTime || 0;
    const gainNode = gainNodesRef.current[part];
    if (gainNode && audioContextRef.current) {
        const roleMult = (MIXER_SETTINGS.roleBalance as any)[part] ?? 1.0;
        gainNode.gain.cancelScheduledValues(now); gainNode.gain.setTargetAtTime(volume * roleMult, now, 0.015);
    }
    if (part === 'drums' && foundryDrumsGainNodeRef.current && audioContextRef.current) {
        foundryDrumsGainNodeRef.current.gain.cancelScheduledValues(now); foundryDrumsGainNodeRef.current.gain.setTargetAtTime(volume * 0.57, now, 0.015);
    }
  }, [setCalibrationGain]);

  const setEQGainCallback = useCallback((idx: number, val: number) => {
    if (eqNodesRef.current[idx] && audioContextRef.current) eqNodesRef.current[idx].gain.setTargetAtTime(val, audioContextRef.current.currentTime, 0.02);
  }, []);

  const scheduleEvents = useCallback((events: FractalEvent[], barStartTime: number, tempo: number, barCount: number, totalBars: number, instrumentHints?: InstrumentHints) => {
    if (!Array.isArray(events) || !masterGainNodeRef.current || !audioContextRef.current) return;
    const ctx = audioContextRef.current;
    const targetMasterGain = calibrationGainsRef.current.master;
    const barDuration = (60 / tempo) * 4;
    
    if (gainNodesRef.current.bass) gainNodesRef.current.bass.gain.cancelScheduledValues(barStartTime);
    
    if (barCount === 0) { 
        masterGainNodeRef.current.gain.cancelScheduledValues(barStartTime); 
        masterGainNodeRef.current.gain.setValueAtTime(0, barStartTime); 
        masterGainNodeRef.current.gain.linearRampToValueAtTime(targetMasterGain, barStartTime + (6 * barDuration)); 
    }
    else if (barCount === totalBars - 2) { 
        masterGainNodeRef.current.gain.cancelScheduledValues(barStartTime); 
        masterGainNodeRef.current.gain.setValueAtTime(targetMasterGain, barStartTime); 
        masterGainNodeRef.current.gain.linearRampToValueAtTime(0.0001, barStartTime + (2 * barDuration)); 
    }

    const duckBass = (hitTime: number) => {
        if (!audioContextRef.current || !gainNodesRef.current.bass || !settingsRef.current) return;
        const baseVol = (settingsRef.current.instrumentSettings.bass.volume || 0.5) * MIXER_SETTINGS.roleBalance.bass;
        gainNodesRef.current.bass.gain.setTargetAtTime(baseVol * 0.7, hitTime, 0.015); 
        gainNodesRef.current.bass.gain.setTargetAtTime(baseVol, hitTime + 0.08, 0.05); 
    };

    for (let i = 0; i < events.length; i++) {
        const et = Array.isArray(events[i].type) ? events[i].type[0] : events[i].type;
        if (String(et).toLowerCase().includes('kick')) duckBass(barStartTime + (events[i].time * (60/tempo)));
    }

    const isFoundry = settingsRef.current?.genre === 'foundry';
    if (isFoundry && foundryDrumMachineRef.current) foundryDrumMachineRef.current.schedule(events, barStartTime, tempo);
    else if (drumMachineRef.current) drumMachineRef.current.schedule(events, barStartTime, tempo);
    if (bassManagerV2Ref.current) bassManagerV2Ref.current.schedule(events, barStartTime, tempo, instrumentHints?.bass, barCount);
    if (accompanimentManagerV2Ref.current) accompanimentManagerV2Ref.current.schedule(events, barStartTime, tempo, barCount, instrumentHints?.accompaniment);
    if (melodyManagerV2Ref.current) melodyManagerV2Ref.current.schedule(events, barStartTime, tempo, instrumentHints?.melody, barCount);
    if (harmonyManagerRef.current) harmonyManagerRef.current.schedule(events, barStartTime, tempo, instrumentHints?.harmony as any, barCount);
    if (pianoAccompanimentManagerRef.current) { pianoAccompanimentManagerRef.current.setInstrumentType(instrumentHints?.pianoAccompaniment === 'piano' ? 'acoustic' : 'rhodes'); pianoAccompanimentManagerRef.current.schedule(events, barStartTime, tempo, barCount); }
    if (sparklePlayerRef.current) { for (let i = 0; i < events.length; i++) if (events[i].type === 'sparkles') sparklePlayerRef.current.playRandomSparkle(barStartTime + (events[i].time * (60/tempo))); }
    if (sfxSynthManagerRef.current) sfxSynthManagerRef.current.trigger(events, barStartTime, tempo);
  }, []);

  const applyAxiomsToEngine = useCallback((rawAxioms: any[]) => {
    workerRef.current?.postMessage({ command: 'update_cloud_axioms', data: rawAxioms });
    const compMeta: Record<string, { count: number, genres: Set<string>, moods: Set<string> }> = {};
    rawAxioms.forEach(data => {
        const compId = data.compositionId;
        if (compId) {
            if (!compMeta[compId]) compMeta[compId] = { count: 0, genres: new Set(), moods: new Set() };
            compMeta[compId].count++;
            (Array.isArray(data.genre) ? data.genre : [data.genre]).forEach((g: string) => compMeta[compId].genres.add(g));
            (Array.isArray(data.mood) ? data.mood : [data.mood]).forEach((m: string) => compMeta[compId].moods.add(m));
        }
    });
    setAvailableCompositions(Object.entries(compMeta).map(([id, info]) => ({ id, count: info.count, genres: Array.from(info.genres), moods: Array.from(info.moods) })).sort((a,b) => a.id.localeCompare(b.id)));
  }, []);

  const refreshCloudAxioms = useCallback(async () => {
    if (!db) return;
    try {
      const axSnap = await getDocs(query(collection(db, 'heritage_axioms')));
      applyAxiomsToEngine(axSnap.docs.map(d => ({ ...d.data(), id: d.id })));
    } catch (e) {}
  }, [db, applyAxiomsToEngine]);

  const loadDnaFromCache = useCallback(async (): Promise<boolean> => {
    const cache = await loadDnaCache();
    if (cache.axioms && cache.axioms.length > 0) { applyAxiomsToEngine(cache.axioms); return true; }
    return false;
  }, [applyAxiomsToEngine]);

  const applyFullMix = useCallback(() => {
    if (!isInitialized || !settingsRef.current) return;
    const s = settingsRef.current;
    setVolumeCallback('master', calibrationGains.master);
    ['bass', 'melody', 'accompaniment', 'pianoAccompaniment', 'harmony'].forEach(p => setVolumeCallback(p, (s.instrumentSettings as any)[p].volume));
    setVolumeCallback('sparkles', s.textureSettings.sparkles.enabled ? s.textureSettings.sparkles.volume : 0);
    setVolumeCallback('sfx', s.textureSettings.sfx.enabled ? s.textureSettings.sfx.volume : 0);
    setVolumeCallback('drums', s.drumSettings.enabled ? s.drumSettings.volume : 0);
  }, [isInitialized, setVolumeCallback, calibrationGains.master]);

  const startBackgroundAssetLoad = useCallback(async () => {
      if (backgroundLoadInProgress || backgroundLoadComplete) return;
      setBackgroundLoadInProgress(true);
      try {
          await iCs80SamplerRef.current?.init(false); await new Promise(r => setTimeout(r, 1000));
          await drumMachineRef.current?.init(false); await new Promise(r => setTimeout(r, 1000));
          await sparklePlayerRef.current?.init(-1); setBackgroundLoadComplete(true);
      } catch (e) {} finally { setBackgroundLoadInProgress(false); }
  }, [backgroundLoadInProgress, backgroundLoadComplete]);

  const initialize = useCallback(async () => {
    if (isInitialized || initializationInFlightRef.current) return true;
    initializationInFlightRef.current = true; setIsInitializing(true);
    try {
        const AudioCtx = (typeof window !== 'undefined') ? (window.AudioContext || (window as any).webkitAudioContext) : null;
        if (!AudioCtx) throw new Error("No AudioContext support");
        if (!audioContextRef.current) audioContextRef.current = new AudioCtx({ latencyHint: 'playback' });
        const context = audioContextRef.current!; 
        if (context.state === 'suspended') await context.resume();
        context.onstatechange = () => { if ((context.state === 'suspended' || (context.state as string) === 'interrupted') && isPlayingRef.current) context.resume().catch(() => {}); };
        if (isMobile) setMobileMode(true);
        setGlobalVoiceLimit(voiceLimitRef.current);
        masterGainNodeRef.current = context.createGain(); samplersMasterGainRef.current = context.createGain(); speakerGainNodeRef.current = context.createGain(); speakerGainNodeRef.current.gain.value = 1.0; 
        
        analyserRef.current = context.createAnalyser();
        analyserRef.current.fftSize = 256;

        const masterHPF = context.createBiquadFilter(); masterHPF.type = 'highpass'; masterHPF.frequency.value = 35; masterHPF.Q.value = 0.707;
        const eqFrequencies = [60, 125, 250, 500, 1000, 2000, 4000];
        let lastNode: AudioNode = samplersMasterGainRef.current;
        eqFrequencies.forEach((freq, i) => { const filter = context.createBiquadFilter(); filter.type = (i === 0) ? 'lowshelf' : (i === eqFrequencies.length - 1 ? 'highshelf' : 'peaking'); filter.frequency.value = freq; filter.gain.value = 0; lastNode.connect(filter); lastNode = filter; eqNodesRef.current.push(filter); });
        lastNode.connect(masterGainNodeRef.current); masterGainNodeRef.current.connect(masterHPF);
        const masterLimiter = context.createDynamicsCompressor(); masterLimiter.threshold.value = -6; masterLimiter.knee.value = 0; masterLimiter.ratio.value = 20; masterLimiter.attack.value = 0.003; masterLimiter.release.value = 0.25;
        masterLimiterRef.current = masterLimiter; masterHPF.connect(masterLimiter); 
        masterLimiter.connect(analyserRef.current);
        analyserRef.current.connect(speakerGainNodeRef.current);
        speakerGainNodeRef.current.connect(context.destination);
        const recDest = context.createMediaStreamDestination(); masterLimiter.connect(recDest); recDestRef.current = recDest;
        broadcastEngineRef.current = new BroadcastEngine(context, recDest.stream);
        foundryDrumsGainNodeRef.current = context.createGain(); foundryDrumsGainNodeRef.current.gain.value = 0.5 * 0.65 * 0.57; foundryDrumsGainNodeRef.current.connect(masterGainNodeRef.current!);
        ['bass', 'melody', 'accompaniment', 'drums', 'sparkles', 'sfx', 'harmony', 'pianoAccompaniment'].forEach(p => { gainNodesRef.current[p] = context.createGain(); gainNodesRef.current[p]!.connect(['melody', 'harmony'].includes(p) ? samplersMasterGainRef.current! : masterGainNodeRef.current!); });

        drumMachineRef.current = new DrumMachine(context, gainNodesRef.current.drums!);
        foundryDrumMachineRef.current = new DrumMachine(context, foundryDrumsGainNodeRef.current!);
        blackGuitarSamplerRef.current = new BlackGuitarSampler(context, gainNodesRef.current.melody);
        telecasterSamplerRef.current = new TelecasterGuitarSampler(context, gainNodesRef.current.melody);
        darkTelecasterSamplerRef.current = new DarkTelecasterSampler(context, gainNodesRef.current.melody);
        iCs80SamplerRef.current = new CS80GuitarSampler(context, gainNodesRef.current.melody);
        accompanimentManagerV2Ref.current = new AccompanimentSynthManagerV2(context, gainNodesRef.current.accompaniment, telecasterSamplerRef.current!, blackGuitarSamplerRef.current!);
        melodyManagerV2Ref.current = new MelodySynthManagerV2(context, gainNodesRef.current.melody, telecasterSamplerRef.current!, blackGuitarSamplerRef.current!, darkTelecasterSamplerRef.current!, iCs80SamplerRef.current!, 'melody');
        bassManagerV2Ref.current = new MelodySynthManagerV2(context, gainNodesRef.current.bass, telecasterSamplerRef.current!, blackGuitarSamplerRef.current!, darkTelecasterSamplerRef.current!, iCs80SamplerRef.current!, 'bass');
        harmonyManagerRef.current = new HarmonySynthManager(context, gainNodesRef.current.harmony);
        pianoAccompanimentManagerRef.current = new PianoAccompanimentManager(context, gainNodesRef.current.pianoAccompaniment);
        sparklePlayerRef.current = new SparklePlayer(context, gainNodesRef.current.sparkles!);
        sfxSynthManagerRef.current = new SfxSynthManager(context, gainNodesRef.current.sfx!);

        blackGuitarSamplerRef.current.setOutputTrim(GUITAR_LOUDNESS_TRIM_DB.blackAcoustic);
        telecasterSamplerRef.current.setOutputTrim(GUITAR_LOUDNESS_TRIM_DB.telecaster);
        darkTelecasterSamplerRef.current.setOutputTrim(GUITAR_LOUDNESS_TRIM_DB.darkTelecaster);
        iCs80SamplerRef.current.setOutputTrim(GUITAR_LOUDNESS_TRIM_DB.cs80);

        await Promise.all([drumMachineRef.current.init(true), foundryDrumMachineRef.current.init(true), blackGuitarSamplerRef.current.init(true), telecasterSamplerRef.current.init(), darkTelecasterSamplerRef.current.init(), iCs80SamplerRef.current.init(true), accompanimentManagerV2Ref.current.init(), melodyManagerV2Ref.current.init(), bassManagerV2Ref.current.init(), harmonyManagerRef.current.init(true), pianoAccompanimentManagerRef.current.init(), sparklePlayerRef.current.init(5), sfxSynthManagerRef.current.init(5)]);

        workerRef.current = new Worker(new URL('@/app/ambient.worker.ts', import.meta.url), { type: 'module' });
        workerRef.current.onmessage = (e) => {
            const { type, payload } = e.data;
            if (type === 'SCORE_READY' && payload) {
                if (!isPlayingRef.current) return;
                const ctx = audioContextRef.current!;
                setCurrentBar(payload.barCount); setTotalBars(payload.totalBars);
                if (payload.trackName) setCurrentTrackName(payload.trackName);
                if (isFinite(payload.tension)) setTension(payload.tension); 
                let scheduleTime = nextBarTimeRef.current;
                const lookahead = isMobile ? 2.0 : (typeof document !== 'undefined' && document.hidden ? 1.0 : 0.45); 
                if (payload.barCount === 0 || scheduleTime < ctx.currentTime + (isMobile ? 0.5 : 0.1)) scheduleTime = ctx.currentTime + lookahead;
                collectExpiredVoices(ctx.currentTime);
                scheduleEvents(payload.events, scheduleTime, payload.actualBpm || 75, payload.barCount, payload.totalBars, payload.instrumentHints);
                nextBarTimeRef.current = scheduleTime + payload.barDuration;
            } else if (type === 'SUITE_TRANSITION') { stopAllSounds(); triggerVinyl(); nextBarTimeRef.current = 0; window.dispatchEvent(new CustomEvent('AG_SUITE_TRANSITION')); }
            else if (type === 'HISTORY_UPDATE' && payload) localStorage.setItem('AuraGroove_History', JSON.stringify(payload));
            else if (type === 'sparkles' && e.data.time !== undefined) sparklePlayerRef.current?.playRandomSparkle(nextBarTimeRef.current + e.data.time);
        };
        if (dnaSourcePreference === 'network' && typeof navigator !== 'undefined' && navigator.onLine) await refreshCloudAxioms();
        else { const i = await loadDnaFromCache(); if (!i) void refreshCloudAxioms(); }
        applyCalibration(calibrationGainsRef.current);
        setIsInitialized(true); setIsInitializing(false); initializationInFlightRef.current = false;
        initTimeoutRef.current = setTimeout(() => { applyFullMix(); startBackgroundAssetLoad(); }, 100);
        return true;
    } catch (e) { setIsInitializing(false); initializationInFlightRef.current = false; return false; }
  }, [refreshCloudAxioms, loadDnaFromCache, applyCalibration, applyFullMix, triggerVinyl, dnaSourcePreference, scheduleEvents, stopAllSounds, startBackgroundAssetLoad]);

  const handleTogglePlay = useCallback(async (playing: boolean) => {
      if (playing && !isInitialized) await initialize();
      const context = audioContextRef.current; if (!context || !workerRef.current) return;
      if (playing) { 
          if (context.state === 'suspended') await context.resume(); 
          setIsPlayingState(true); isPlayingRef.current = true;
          await backgroundMediaService.enableSilentPlayback(); await backgroundMediaService.requestWakeLock();
          if (masterGainNodeRef.current) { masterGainNodeRef.current.gain.cancelScheduledValues(context.currentTime); masterGainNodeRef.current.gain.setTargetAtTime(calibrationGainsRef.current.master, context.currentTime, 0.05); }
          
          if (broadcastEngineRef.current && !broadcastEngineRef.current.isActive()) { 
              triggerStreamPulse(); 
              broadcastEngineRef.current.start().then(() => {
                  if (broadcastEngineRef.current?.isActive()) {
                      speakerGainNodeRef.current?.gain.setTargetAtTime(0.0, context.currentTime, 0.05);
                      setIsBroadcastActive(true);
                  }
              });
          } else if (broadcastEngineRef.current) { 
              broadcastEngineRef.current.poke(); 
              if (broadcastEngineRef.current.isActive()) setIsBroadcastActive(true); 
          }
          stopAllSounds(); nextBarTimeRef.current = 0; workerRef.current.postMessage({ command: 'start' }); 
      } else { 
          setIsPlayingState(false); isPlayingRef.current = false;
          backgroundMediaService.disable(); backgroundMediaService.releaseWakeLock();
          if (masterGainNodeRef.current) { masterGainNodeRef.current.gain.cancelScheduledValues(context.currentTime); masterGainNodeRef.current.gain.setValueAtTime(0, context.currentTime); }
          workerRef.current.postMessage({ command: 'stop' }); stopAllSounds(); 
          if (broadcastEngineRef.current?.isActive()) { 
              broadcastEngineRef.current.stop(); 
              speakerGainNodeRef.current?.gain.setTargetAtTime(1.0, context.currentTime, 0.05);
              setIsBroadcastActive(false); 
          }
      }
  }, [isInitialized, initialize, stopAllSounds, triggerStreamPulse]);

  useEffect(() => {
    if (isPlaying && isInitialized) {
        const interval = setInterval(() => { if (audioContextRef.current) collectExpiredVoices(audioContextRef.current.currentTime); }, isMobile ? 250 : 100);
        return () => clearInterval(interval);
    }
  }, [isPlaying, isInitialized]);

  useEffect(() => {
    return () => {
        if (workerRef.current) workerRef.current.terminate();
        if (initTimeoutRef.current) clearTimeout(initTimeoutRef.current);
        globalPurge(); 
        if (audioContextRef.current) { audioContextRef.current.close().catch(() => {}); audioContextRef.current = null; }
        backgroundMediaService.disable(); backgroundMediaService.releaseWakeLock();
    };
  }, []);

  const startRecordingCallback = (prefix?: string) => {
    if (!recDestRef.current || isRecording) return;
    recordedChunksRef.current = [];
    const mediaRecorder = new MediaRecorder(recDestRef.current.stream);
    mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunksRef.current.push(e.data); };
    mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = `${prefix ? prefix + '_' : ''}AuraGroove_${new Date().toISOString().split('T')[0]}.webm`; a.click();
        URL.revokeObjectURL(url); recordedChunksRef.current = [];
    };
    mediaRecorder.start(); mediaRecorderRef.current = mediaRecorder; setIsRecordingState(true);
  };

  const contextValue = useMemo(() => ({
      isInitialized, isInitializing, isPlaying, isRecording, isBroadcastActive, isPreviewPlaying, isPreviewLooping, backgroundLoadInProgress, backgroundLoadComplete, availableCompositions, initialize,
      voiceLimit, setVoiceLimit: (l: number) => { setVoiceLimitState(l); voiceLimitRef.current = l; setGlobalVoiceLimit(l); localStorage.setItem(VOICE_LIMIT_KEY, l.toString()); }, currentBar, totalBars, currentTrackName, tension,
      dnaSourcePreference, setDnaSourcePreference, setIsPlaying: handleTogglePlay,
      updateSettings: (s: any) => { if (workerRef.current) { settingsRef.current = { ...settingsRef.current, ...s } as WorkerSettings; workerRef.current.postMessage({ command: 'update_settings', data: s }); } },
      refreshCloudAxioms, syncDna: refreshCloudAxioms, getWorker: () => workerRef.current, resetWorker: () => { stopAllSounds(); nextBarTimeRef.current = 0; setCurrentBar(0); workerRef.current?.postMessage({ command: 'reset' }); },
      setVolume: setVolumeCallback, setInstrument: async (part: any, name: any) => { if (!isInitialized) return; const p = (V1_TO_V2_PRESET_MAP as any)[name] || name; if (part === 'bass' && bassManagerV2Ref.current) await bassManagerV2Ref.current.setInstrument(p || name); else if (part === 'melody' && melodyManagerV2Ref.current) await melodyManagerV2Ref.current.setInstrument(p || name); else if (part === 'accompaniment' && accompanimentManagerV2Ref.current) await accompanimentManagerV2Ref.current.setInstrument(p || name); else if (part === 'harmony' && harmonyManagerRef.current) await harmonyManagerRef.current.setInstrument(p || name); },
      setBassTechnique: () => {}, setTextureSettings: (s: any) => { setVolumeCallback('sparkles', s.sparkles.enabled ? s.sparkles.volume : 0); setVolumeCallback('sfx', s.sfx.enabled ? s.sfx.volume : 0); },
      setEQGain: setEQGainCallback, setCalibrationGain, calibrationGains, startMasterFadeOut: () => {}, cancelMasterFadeOut: () => {}, 
      startRecording: startRecordingCallback, stopRecording: () => { if (mediaRecorderRef.current?.state !== 'inactive') mediaRecorderRef.current?.stop(); setIsRecordingState(false); }, 
      toggleBroadcast: () => { if (broadcastEngineRef.current && audioContextRef.current) { if (isBroadcastActive) { broadcastEngineRef.current.stop(); setIsBroadcastActive(false); } else { triggerStreamPulse(); broadcastEngineRef.current.start(); setIsBroadcastActive(true); } } },
      triggerVinyl, playRawEvents: (ev: any, h: any, t: any) => { if(audioContextRef.current) scheduleEvents(ev, audioContextRef.current.currentTime + 0.1, t || 72, 0, 144, h); },
      stopAllSounds, startPreview: async (p: any, t: any, l: any) => { if (!isInitialized) await initialize(); setIsPreviewPlaying(true); const pi = await buildMultiInstrument(audioContextRef.current!, { type: t, preset: p, output: masterGainNodeRef.current! }); previewInstrumentRef.current = pi; const ss = () => { if (!previewInstrumentRef.current) return; const n = audioContextRef.current!.currentTime + 0.1; [{m:60,t:0,d:0.5},{m:64,t:0.5,d:0.5},{m:67,t:1,d:1},{m:72,t:2,d:2}].forEach(note => { pi.noteOn(note.m, n + note.t, 0.8, note.d); }); if (loopingRef.current) previewTimeoutRef.current = setTimeout(ss, 4000); else previewTimeoutRef.current = setTimeout(() => setIsPreviewPlaying(false), 4000); }; ss(); }, 
      stopPreview: () => { if (previewTimeoutRef.current) clearTimeout(previewTimeoutRef.current); if (previewInstrumentRef.current) { previewInstrumentRef.current.allNotesOff(); previewInstrumentRef.current.dispose(); previewInstrumentRef.current = null; } setIsPreviewPlaying(false); }, 
      updatePreviewPreset: (p: any) => { previewInstrumentRef.current?.setPreset(p); }, togglePreviewLoop: () => { loopingRef.current = !loopingRef.current; setIsPreviewLooping(loopingRef.current); }, applyFullMix,
      analyser: analyserRef.current
  }), [isInitialized, isInitializing, isPlaying, isRecording, isBroadcastActive, availableCompositions, initialize, voiceLimit, handleTogglePlay, refreshCloudAxioms, setVolumeCallback, calibrationGains, setCalibrationGain, triggerVinyl, stopAllSounds, currentBar, totalBars, currentTrackName, tension, scheduleEvents, dnaSourcePreference, isPreviewPlaying, isPreviewLooping, setEQGainCallback, applyFullMix, backgroundLoadInProgress, backgroundLoadComplete]);

  return <AudioEngineContext.Provider value={contextValue}>{children}</AudioEngineContext.Provider>;
};
