/**
 * @fileOverview Music Control Hook V43.2 — "Linguistic Stability Protocol".
 * #ЗАЧЕМ: ПЛАН №1.7.23. Глобальная синхронизация языка между страницами.
 */
'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import type { 
    DrumSettings, InstrumentSettings, ScoreName, WorkerSettings, 
    InstrumentPart, BassTechnique, TextureSettings, TimerSettings, 
    Mood, Genre, RouteItem, SavedRoute
} from '@/types/music';
import { useAudioEngine } from "@/contexts/audio-engine-context";
import { useToast } from "@/hooks/use-toast";
import { arrayMove } from "@dnd-kit/sortable";
import { useFirestore } from "@/firebase/provider";
import { TRANSLATIONS, type Language } from "@/lib/translations";
import { saveMasterpiece } from "@/lib/firebase-service";
import { MIXER_SETTINGS } from "@/lib/mixer-settings";
import { V2_PRESETS, V1_TO_V2_PRESET_MAP, BASS_PRESET_MAP, UNIFIED_V2_REGISTRY } from '@/lib/presets-v2';
import { BASS_PRESETS } from '@/lib/bass-presets';

const SAVED_JOURNEYS_KEY = 'AuraGroove_SavedJourneys';
const CURRENT_ROUTE_KEY = 'AuraGroove_CurrentRoute';
const EQ_PRESETS_KEY = 'AuraGroove_EQPresets';
const MIXER_PRESETS_KEY = 'AuraGroove_MixerPresets';
const ACTIVE_EQ_ID_KEY = 'AuraGroove_ActiveEqPresetId';
const ACTIVE_MIXER_ID_KEY = 'AuraGroove_ActiveMixerPresetId';
const LANG_KEY = 'AuraGroove_Language';

export type PresetItem = { id: string; name: string; values: any; genre?: string; isFactory?: boolean };

export const useAuraGroove = () => {
  const router = useRouter();
  const { 
    isInitialized, isInitializing, isPlaying, isRecording, isBroadcastActive, availableCompositions, initialize, 
    setIsPlaying, updateSettings, refreshCloudAxioms, syncDna: engineSyncDna, setVolume, setInstrument, stopAllSounds,
    setTextureSettings: setEngineTextureSettings, toggleBroadcast, startRecording, stopRecording, triggerVinyl,
    setEQGain, setCalibrationGain, calibrationGains, voiceLimit, setVoiceLimit, currentBar, totalBars, currentTrackName,
    tension, resetWorker
  } = useAudioEngine(); 
  
  const { toast } = useToast();
  const db = useFirestore();
  
  const [drumSettings, setDrumSettings] = useState<DrumSettings>({ pattern: 'composer', volume: 0.5, kickVolume: 1.0, enabled: true });
  const [instrumentSettings, setInstrumentSettings] = useState<InstrumentSettings>({
    bass: { name: "bass_jazz_warm" as any, volume: 0.5, technique: 'walking' as any, enabled: true },
    melody: { name: "blackAcoustic" as any, volume: 0.5, enabled: true },
    accompaniment: { name: "organ_soft_jazz" as any, volume: 0.5, enabled: true },
    harmony: { name: "guitarChords", volume: 0.5, enabled: true }, 
    pianoAccompaniment: { name: "piano", volume: 0.5, enabled: true },
  });
  const [textureSettings, setTextureSettings] = useState<TextureSettings>({
      sparkles: { enabled: true, volume: 0.65 }, 
      sfx: { enabled: true, volume: 0.65 },      
  });
  
  const [bpm, setBpm] = useState(75);
  const [score, setScore] = useState<ScoreName>('neuro_f_matrix');
  const [genre, setGenreState] = useState<Genre>('ambient');
  const [density, setDensity] = useState(0.5);
  const [composerControlsInstruments, setComposerControlsInstruments] = useState(true);
  const [useHeritage, setUseHeritage] = useState(true); 
  const [mood, setMoodState] = useState<Mood>('melancholic');
  const [introBars, setIntroBars] = useState(8); 
  const [currentSeed, setCurrentSeed] = useState<number>(0);
  const [timerSettings, setTimerSettings] = useState<TimerSettings>({ duration: 0, timeLeft: 0, isActive: false });
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [eqSettings, setEqSettings] = useState<number[]>(new Array(7).fill(0));
  const [selectedCompositionIds, setSelectedCompositionIds] = useState<string[]>([]);
  
  const [route, setRoute] = useState<RouteItem[]>([]);
  const [activeRouteItemId, setActiveRouteItemId] = useState<string | null>(null);
  const [isShuffle, setShuffle] = useState(false);
  const [isRepeat, setRepeat] = useState(true);
  const [showAdvancedUI, setShowAdvancedUI] = useState(false);
  const [savedRoutes, setSavedRoutes] = useState<SavedRoute[]>([]);
  
  const [eqPresets, setEqPresets] = useState<PresetItem[]>([]);
  const [activeEqPresetId, setActiveEqPresetId] = useState<string | null>(null);
  const [userMixerPresets, setUserMixerPresets] = useState<PresetItem[]>([]);
  const [activeMixerPresetId, setActiveMixerPresetId] = useState<string | null>(null);
  const [isAlbumMode, setIsAlbumMode] = useState(false);

  // #ЗАЧЕМ: ПЛАН №1.7.23. Умная инициализация языка.
  const [language, setLanguage] = useState<Language>(() => {
      if (typeof window === 'undefined') return 'en';
      const saved = localStorage.getItem(LANG_KEY);
      if (saved === 'ru' || saved === 'en') return saved as Language;
      return navigator.language.startsWith('ru') ? 'ru' : 'en';
  });

  // #ЗАЧЕМ: ПЛАН №1.7.23. Протокол синхронизации языка.
  useEffect(() => {
    const handleLangSync = () => {
        const updated = localStorage.getItem(LANG_KEY) as Language;
        if (updated && updated !== language) setLanguage(updated);
    };
    window.addEventListener('AG_LANG_CHANGE', handleLangSync);
    return () => window.removeEventListener('AG_LANG_CHANGE', handleLangSync);
  }, [language]);

  const activeRouteIndex = useMemo(() => {
      return route.findIndex(it => it.id === activeRouteItemId);
  }, [route, activeRouteItemId]);

  const t = useCallback((key: keyof typeof TRANSLATIONS) => {
    const entry = (TRANSLATIONS as any)[key];
    if (!entry) return String(key);
    return entry[language] || String(key);
  }, [language]);

  const handleVolumeChange = useCallback((part: any, value: number) => {
    setVolume(part, value);
    if (part === 'bass' || part === 'melody' || part === 'accompaniment' || part === 'harmony' || part === 'pianoAccompaniment') {
        setInstrumentSettings(prev => ({ ...prev, [part]: { ...prev[part as keyof typeof prev], volume: value } }));
    } else if (part === 'drums') {
        setDrumSettings(prev => ({ ...prev, volume: value }));
    } else if (part === 'sparkles' || part === 'sfx') {
        setTextureSettings(prev => ({ ...prev, [part]: { ...prev[part as keyof typeof prev], volume: value } }));
    }
  }, [setVolume]);

  const handleToggleLayer = useCallback((part: string) => {
    if (part === 'master') {
        const nextVal = calibrationGains.master === 0 ? MIXER_SETTINGS.samplerDefaults.master : 0;
        setCalibrationGain('master', nextVal);
    } else if (part === 'drums') {
        setDrumSettings(prev => {
            const nextEnabled = !prev.enabled;
            setVolume('drums', nextEnabled ? prev.volume : 0);
            return { ...prev, enabled: nextEnabled };
        });
    } else if (part === 'sparkles' || part === 'sfx') {
        setTextureSettings(prev => {
            const p = part as 'sparkles' | 'sfx';
            const nextEnabled = !prev[p].enabled;
            setVolume(part, nextEnabled ? prev[p].volume : 0);
            return { ...prev, [p]: { ...prev[p], enabled: nextEnabled } };
        });
    } else {
        setInstrumentSettings(prev => {
            const p = part as keyof InstrumentSettings;
            if (!prev[p]) return prev;
            const nextEnabled = !prev[p].enabled;
            setVolume(part, nextEnabled ? prev[p].volume : 0);
            return { ...prev, [p]: { ...prev[p], enabled: nextEnabled } };
        });
    }
  }, [calibrationGains.master, setCalibrationGain, setVolume]);

  const handleEqChange = useCallback((idx: number, val: number) => {
    setEqSettings(prev => {
        const n = [...prev];
        n[idx] = val;
        return n;
    });
    setEQGain(idx, val);
  }, [setEQGain]);

  const handleGoHome = useCallback(() => {
      stopAllSounds();
      router.push('/');
  }, [router, stopAllSounds]);

  const handleExit = useCallback(() => {
      stopAllSounds();
      router.push('/');
  }, [router, stopAllSounds]);

  const factoryMixerPresets = useMemo((): PresetItem[] => {
      return Object.entries(MIXER_SETTINGS.genreBalance).map(([g, mix]) => ({
          id: `factory-${g}`,
          name: `FACTORY: ${g.toUpperCase()}`,
          values: {
              master: MIXER_SETTINGS.samplerDefaults.master,
              ...mix
          },
          genre: g,
          isFactory: true
      }));
  }, []);

  const mixerPresets = useMemo(() => {
      return [...factoryMixerPresets, ...userMixerPresets];
  }, [factoryMixerPresets, userMixerPresets]);

  const loadMixerPreset = useCallback((id: string) => {
    const target = mixerPresets.find(p => p.id === id);
    if (target && target.values) {
        const v = target.values;
        if (v.master !== undefined) handleVolumeChange('master', v.master);
        if (v.bass !== undefined) handleVolumeChange('bass', v.bass);
        if (v.melody !== undefined) handleVolumeChange('melody', v.melody);
        if (v.accompaniment !== undefined) handleVolumeChange('accompaniment', v.accompaniment);
        if (v.pianoAccompaniment !== undefined) handleVolumeChange('pianoAccompaniment', v.pianoAccompaniment);
        if (v.harmony !== undefined) handleVolumeChange('harmony', v.harmony);
        if (v.sparkles !== undefined) handleVolumeChange('sparkles', v.sparkles);
        if (v.sfx !== undefined) handleVolumeChange('sfx', v.sfx);
        if (v.drums !== undefined) handleVolumeChange('drums', v.drums);
        setActiveMixerPresetId(id);
        localStorage.setItem(ACTIVE_MIXER_ID_KEY, id);
    }
  }, [mixerPresets, handleVolumeChange]);

  const loadEqPreset = useCallback((id: string) => {
    const target = eqPresets.find(p => p.id === id);
    if (target && Array.isArray(target.values)) {
        target.values.forEach((val: number, idx: number) => {
            handleEqChange(idx, val);
        });
        setActiveEqPresetId(id);
        localStorage.setItem(ACTIVE_EQ_ID_KEY, id);
    }
  }, [eqPresets, handleEqChange]);

  const saveEqPreset = useCallback((name: string) => {
    const id = `eq-${Date.now()}`;
    const newPreset: PresetItem = { id, name, values: [...eqSettings] };
    setEqPresets(prev => {
        const next = [newPreset, ...prev];
        localStorage.setItem(EQ_PRESETS_KEY, JSON.stringify(next));
        return next;
    });
    setActiveEqPresetId(id);
    localStorage.setItem(ACTIVE_EQ_ID_KEY, id);
  }, [eqSettings]);

  const updateActiveEqPreset = useCallback(() => {
    if (!activeEqPresetId) return;
    setEqPresets(prev => {
        const next = prev.map(p => p.id === activeEqPresetId ? { ...p, values: [...eqSettings] } : p);
        localStorage.setItem(EQ_PRESETS_KEY, JSON.stringify(next));
        return next;
    });
  }, [activeEqPresetId, eqSettings]);

  const deleteEqPreset = useCallback((id: string) => {
    setEqPresets(prev => {
        const next = prev.filter(p => p.id !== id);
        localStorage.setItem(EQ_PRESETS_KEY, JSON.stringify(next));
        return next;
    });
    if (activeEqPresetId === id) {
        setActiveEqPresetId(null);
        localStorage.removeItem(ACTIVE_EQ_ID_KEY);
    }
  }, [activeEqPresetId]);

  const saveMixerPreset = useCallback((name: string) => {
    const id = `mixer-${Date.now()}`;
    const values = {
        master: calibrationGains.master,
        bass: instrumentSettings.bass.volume,
        melody: instrumentSettings.melody.volume,
        accompaniment: instrumentSettings.accompaniment.volume,
        pianoAccompaniment: instrumentSettings.pianoAccompaniment.volume,
        harmony: instrumentSettings.harmony.volume,
        sparkles: textureSettings.sparkles.volume,
        sfx: textureSettings.sfx.volume,
        drums: drumSettings.volume
    };
    const newPreset: PresetItem = { id, name, values };
    setUserMixerPresets(prev => {
        const next = [newPreset, ...prev];
        localStorage.setItem(MIXER_PRESETS_KEY, JSON.stringify(next));
        return next;
    });
    setActiveMixerPresetId(id);
    localStorage.setItem(ACTIVE_MIXER_ID_KEY, id);
  }, [calibrationGains, instrumentSettings, textureSettings, drumSettings]);

  const updateActiveMixerPreset = useCallback(() => {
    if (!activeMixerPresetId || activeMixerPresetId.startsWith('factory-')) return;
    const values = {
        master: calibrationGains.master,
        bass: instrumentSettings.bass.volume,
        melody: instrumentSettings.melody.volume,
        accompaniment: instrumentSettings.accompaniment.volume,
        pianoAccompaniment: instrumentSettings.pianoAccompaniment.volume,
        harmony: instrumentSettings.harmony.volume,
        sparkles: textureSettings.sparkles.volume,
        sfx: textureSettings.sfx.volume,
        drums: drumSettings.volume
    };
    setUserMixerPresets(prev => {
        const next = prev.map(p => p.id === activeMixerPresetId ? { ...p, values } : p);
        localStorage.setItem(MIXER_PRESETS_KEY, JSON.stringify(next));
        return next;
    });
  }, [activeMixerPresetId, calibrationGains, instrumentSettings, textureSettings, drumSettings]);

  const deleteMixerPreset = useCallback((id: string) => {
    setUserMixerPresets(prev => {
        const next = prev.filter(p => p.id !== id);
        localStorage.setItem(MIXER_PRESETS_KEY, JSON.stringify(next));
        return next;
    });
    if (activeMixerPresetId === id) {
        setActiveMixerPresetId(null);
        localStorage.removeItem(ACTIVE_MIXER_ID_KEY);
    }
  }, [activeMixerPresetId]);

  const handlePlayPause = useCallback(async () => { 
    if (!isInitialized) {
        let targetG = genre;
        let targetM = mood;
        let targetIdx = 0;
        
        if (route.length > 0) {
            const foundIdx = route.findIndex(it => it.id === activeRouteItemId);
            const active = foundIdx >= 0 ? route[foundIdx] : route[0];
            targetIdx = foundIdx >= 0 ? foundIdx : 0;
            if (active.genre && active.genre !== 'random') targetG = active.genre as Genre;
            if (active.mood && active.mood !== 'random') targetM = active.mood as Mood;
            if (!activeRouteItemId) setActiveRouteItemId(active.id);
            setGenreState(targetG);
            setMoodState(targetM);
        }

        updateSettings({
            bpm, score, genre: targetG, mood: targetM, instrumentSettings,
            drumSettings: { ...drumSettings, enabled: drumSettings.pattern !== 'none' && drumSettings.enabled },
            textureSettings: {
                sparkles: { enabled: textureSettings.sparkles.enabled, volume: textureSettings.sparkles.volume },
                sfx: { enabled: textureSettings.sfx.enabled, volume: textureSettings.sfx.volume },
            },
            density, composerControlsInstruments, useHeritage, introBars,
            selectedCompositionIds, seed: currentSeed || Date.now(),
            route, activeRouteIndex: targetIdx
        });

        const success = await initialize();
        if (success) {
            const mixId = `factory-${targetG}`;
            const targetMix = mixerPresets.find(p => p.id === mixId);
            if (targetMix) {
                const v = targetMix.values;
                if (v.master !== undefined) setCalibrationGain('master', v.master);
                if (v.bass !== undefined) setVolume('bass', v.bass);
                if (v.melody !== undefined) setVolume('melody', v.melody);
                if (v.accompaniment !== undefined) setVolume('accompaniment', v.accompaniment);
                if (v.pianoAccompaniment !== undefined) setVolume('pianoAccompaniment', v.pianoAccompaniment);
                if (v.harmony !== undefined) setVolume('harmony', v.harmony);
                if (v.sparkles !== undefined) setVolume('sparkles', v.sparkles);
                if (v.sfx !== undefined) setVolume('sfx', v.sfx);
                if (v.drums !== undefined) setVolume('drums', v.drums);
            }
            setIsPlaying(true);
        }
    } else { 
        setIsPlaying(!isPlaying); 
    }
  }, [isInitialized, isPlaying, initialize, setIsPlaying, route, activeRouteItemId, genre, mood, bpm, score, instrumentSettings, drumSettings, textureSettings, density, composerControlsInstruments, useHeritage, introBars, selectedCompositionIds, currentSeed, updateSettings, mixerPresets, setCalibrationGain, setVolume]);

  // #ЗАЧЕМ: ПЛАН №1.7.23. Переключение с системным оповещением.
  const toggleLanguage = useCallback(() => {
      const next = language === 'ru' ? 'en' : 'ru';
      setLanguage(next);
      localStorage.setItem(LANG_KEY, next);
      window.dispatchEvent(new CustomEvent('AG_LANG_CHANGE'));
  }, [language]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    setCurrentSeed(Date.now());
    
    const sJ = localStorage.getItem(SAVED_JOURNEYS_KEY);
    if (sJ) { try { setSavedRoutes(JSON.parse(sJ)); } catch (e) {} }
    
    const lR = localStorage.getItem(CURRENT_ROUTE_KEY);
    if (lR) { 
        try { 
            const parsed = JSON.parse(lR);
            setRoute(parsed); 
            if (parsed.length > 0) setActiveRouteItemId(parsed[0].id);
        } catch (e) {} 
    }

    const savedMixes = localStorage.getItem(MIXER_PRESETS_KEY);
    if (savedMixes) { try { setUserMixerPresets(JSON.parse(savedMixes)); } catch(e) {} }
    
    const savedEqs = localStorage.getItem(EQ_PRESETS_KEY);
    if (savedEqs) { try { setEqPresets(JSON.parse(savedEqs)); } catch(e) {} }
    
    const activeMixerId = localStorage.getItem(ACTIVE_MIXER_ID_KEY);
    if (activeMixerId) setActiveMixerPresetId(activeMixerId);
    
    const activeEqId = localStorage.getItem(ACTIVE_EQ_ID_KEY);
    if (activeEqId) setActiveEqPresetId(activeEqId);

  }, []);

  return useMemo(() => ({
    isInitializing, isPlaying, isRegenerating, isRecording, isAlbumMode, isBroadcastActive, isWarmingUp: false, warmUpTimeLeft: 0,
    loadingText: isInitializing ? 'Igniting Engine...' : 'Ready',
    availableCompositions, selectedCompositionIds, 
    toggleCompositionFilter: (id: string) => setSelectedCompositionIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]),
    clearCompositionFilters: () => setSelectedCompositionIds([]),
    refreshCloudAxioms: async () => { await refreshCloudAxioms(); }, 
    syncDna: async () => { await engineSyncDna(); },
    handlePlayPause,
    handleRegenerate: () => { resetWorker(); setCurrentSeed(Date.now()); setIsRegenerating(true); setTimeout(() => setIsRegenerating(false), 1000); },
    handleToggleRecording: () => isRecording ? stopRecording() : startRecording(),
    handleStartAlbumMode: () => { if (route.length === 0) return; setIsAlbumMode(true); startRecording('ALBUM'); if (!isPlaying) handlePlayPause(); },
    handleToggleBroadcast: () => toggleBroadcast(),
    handleSaveMasterpiece: () => { if (isInitialized) saveMasterpiece(db, { seed: currentSeed, mood, genre, density, bpm, instrumentSettings }); },
    handleToggleLayer,
    drumSettings, setDrumSettings, instrumentSettings, 
    setInstrumentSettings: (part: any, name: any) => { setInstrumentSettings(prev => ({ ...prev, [part]: { ...prev[part as keyof typeof prev], name } })); setInstrument(part as any, name as any); },
    handleBassTechniqueChange: () => {}, handleVolumeChange,
    textureSettings, handleTextureEnabledChange: (part: any, enabled: boolean) => setTextureSettings(prev => ({ ...prev, [part]: { ...prev[part as keyof typeof prev], enabled }})),
    bpm, handleBpmChange: setBpm, score, handleScoreChange: setScore, density, setDensity,
    composerControlsInstruments, setComposerControlsInstruments,
    useHeritage, setUseHeritage,
    setIsPlaying, stopAllSounds, handleGoHome, handleExit,
    isEqModalOpen: false, setIsEqModalOpen: () => {}, eqSettings, handleEqChange,
    isCalibrationModalOpen: false, setIsCalibrationModalOpen: () => {}, calibrationGains, handleCalibrationChange: setCalibrationGain,
    timerSettings, handleTimerDurationChange: (m: number) => setTimerSettings(p => ({ ...p, duration: m*60, timeLeft: m*60 })),
    handleToggleTimer: () => setTimerSettings(p => ({ ...p, isActive: !p.isActive, timeLeft: p.duration })),
    mood, setMood: setMoodState, genre, setGenre: setGenreState, introBars, setIntroBars,
    voiceLimit, setVoiceLimit,
    route, addToRoute: (g: any, m: any) => { const id = `route-${Date.now()}`; setRoute(prev => { const n = [...prev, { id, genre: g, mood: m, status: 'pending' as const }]; localStorage.setItem(CURRENT_ROUTE_KEY, JSON.stringify(n)); if (n.length === 1) setActiveRouteItemId(id); return n; }); },
    removeFromRoute: (id: string) => setRoute(prev => { const n = prev.filter(it => it.id !== id); localStorage.setItem(CURRENT_ROUTE_KEY, JSON.stringify(n)); return n; }),
    clearRoute: () => { stopAllSounds(); setRoute([]); localStorage.removeItem(CURRENT_ROUTE_KEY); setActiveRouteItemId(null); toast({ title: t('toast_queue_cleared') }); },
    selectRouteItem: (id: string) => { const item = route.find(it => it.id === id); if (item) { setActiveRouteItemId(id); setCurrentSeed(Date.now()); } },
    refreshRoute: () => { stopAllSounds(); if (route.length > 0) { const f = route[0]; setGenreState(f.genre as Genre); setMoodState(f.mood as Mood); setActiveRouteItemId(f.id); } setCurrentSeed(Date.now()); resetWorker(); toast({ title: t('toast_queue_refreshed'), description: t('toast_queue_refreshed_desc') }); },
    moveRouteItem: () => {}, reorderRoute: (a: any, o: any) => setRoute(p => { const n = arrayMove(p, p.findIndex(i => i.id === a), p.findIndex(i => i.id === o)); localStorage.setItem(CURRENT_ROUTE_KEY, JSON.stringify(n)); return n; }),
    saveRoute: (name: string) => { const n = { id: `r-${Date.now()}`, userId: 'l', name, items: route.map(i => ({ genre: i.genre, mood: i.mood })), createdAt: new Date().toISOString() }; const u = [n, ...savedRoutes]; setSavedRoutes(u); localStorage.setItem(SAVED_JOURNEYS_KEY, JSON.stringify(u)); },
    loadRoute: (s: any) => { const n: RouteItem[] = s.items.map((it: any, idx: number) => ({ id: `route-${Date.now()}-${idx}`, genre: it.genre, mood: it.mood, status: 'pending' })); setRoute(n); localStorage.setItem(CURRENT_ROUTE_KEY, JSON.stringify(n)); if (n.length > 0) setActiveRouteItemId(n[0].id); toast({ title: t('toast_journey_loaded') }); },
    deleteSavedRoute: (id: string) => { const u = savedRoutes.filter(r => r.id !== id); setSavedRoutes(u); localStorage.setItem(SAVED_JOURNEYS_KEY, JSON.stringify(u)); },
    savedRoutes, isShuffle, setShuffle, isRepeat, setRepeat, activeRouteIndex, showAdvancedUI, setShowAdvancedUI,
    currentBar, totalBars, currentTrackName, tension,
    eqPresets, activeEqPresetId, saveEqPreset, updateActiveEqPreset, loadEqPreset, deleteEqPreset, 
    setEqPresetGenre: (id: string, g: string) => { setEqPresets(prev => prev.map(p => p.id === id ? { ...p, genre: g } : p)); },
    mixerPresets, activeMixerPresetId, saveMixerPreset, updateActiveMixerPreset, loadMixerPreset, deleteMixerPreset, 
    setMixerPresetGenre: (id: string, g: string) => { setUserMixerPresets(prev => prev.map(p => p.id === id ? { ...p, genre: g } : p)); },
    resetMixerToSystem: () => { stopAllSounds(); setActiveMixerPresetId(null); localStorage.removeItem(ACTIVE_MIXER_ID_KEY); },
    useMelodyV2: true, toggleMelodyEngine: () => {}, language, toggleLanguage, t
  }), [
      isInitializing, isPlaying, isRegenerating, isRecording, isAlbumMode, isBroadcastActive, availableCompositions, selectedCompositionIds, refreshCloudAxioms, engineSyncDna,
      handlePlayPause, isInitialized, db, currentSeed, mood, genre, density, bpm, instrumentSettings,
      setInstrument, handleVolumeChange, textureSettings, score, setScore, composerControlsInstruments, 
      setComposerControlsInstruments, useHeritage, setUseHeritage, setIsPlaying, stopAllSounds, handleGoHome, handleExit, eqSettings, handleEqChange,
      calibrationGains, setCalibrationGain, timerSettings, introBars, voiceLimit, setVoiceLimit, route, activeRouteIndex, isRepeat,
      savedRoutes, isShuffle, activeRouteItemId, currentBar, totalBars, currentTrackName, tension, eqPresets, activeEqPresetId, 
      saveEqPreset, updateActiveEqPreset, loadEqPreset, deleteEqPreset, mixerPresets, activeMixerPresetId, saveMixerPreset,
      updateActiveMixerPreset, deleteMixerPreset,
      language, toggleLanguage, t, resetWorker, updateSettings, drumSettings, handleToggleLayer, startRecording, stopRecording, toggleBroadcast
  ]);
};
