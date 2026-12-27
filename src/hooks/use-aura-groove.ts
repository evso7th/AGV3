
/**
 * @fileOverview Music Control Hook V41.1 — "Golden Standard Debug".
 * #ЗАЧЕМ: Исправление ReferenceError в saveMixerPreset.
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

const SAVED_JOURNEYS_KEY = 'AuraGroove_SavedJourneys';
const CURRENT_ROUTE_KEY = 'AuraGroove_CurrentRoute';
const EQ_PRESETS_KEY = 'AuraGroove_EQPresets';
const MIXER_PRESETS_KEY = 'AuraGroove_MixerPresets';
const ACTIVE_EQ_ID_KEY = 'AuraGroove_ActiveEqPresetId';
const ACTIVE_MIXER_ID_KEY = 'AuraGroove_ActiveMixerPresetId';
const LAST_MIX_BY_GENRE_KEY = 'AuraGroove_LastMixByGenre';
const LAST_EQ_BY_GENRE_KEY = 'AuraGroove_LastEqByGenre';
const LANG_KEY = 'AuraGroove_Language';

export type PresetItem = { id: string; name: string; values: any; genre?: string; isFactory?: boolean };

export interface AuraGrooveProps {
  isPlaying: boolean;
  isInitializing: boolean;
  isRegenerating: boolean;
  isRecording: boolean;
  isAlbumMode: boolean;
  isBroadcastActive: boolean;
  isWarmingUp: boolean;
  warmUpTimeLeft: number;
  loadingText: string;
  availableCompositions: { id: string; count: number; genres: string[]; moods: string[] }[];
  selectedCompositionIds: string[];
  toggleCompositionFilter: (id: string) => void;
  clearCompositionFilters: () => void;
  refreshCloudAxioms: () => Promise<void>;
  syncDna: () => Promise<void>;
  handlePlayPause: () => void;
  handleRegenerate: () => void;
  handleToggleRecording: () => void;
  handleStartAlbumMode: () => void;
  handleToggleBroadcast: () => void;
  handleSaveMasterpiece: () => void;
  handleToggleLayer: (part: string) => void;
  drumSettings: DrumSettings;
  setDrumSettings: React.Dispatch<React.SetStateAction<DrumSettings>>;
  instrumentSettings: InstrumentSettings;
  setInstrumentSettings: (part: keyof InstrumentSettings, name: any) => void;
  handleBassTechniqueChange: (technique: BassTechnique) => void;
  handleVolumeChange: (part: InstrumentPart | 'sparkles' | 'sfx' | 'drums' | 'master', value: number) => void;
  textureSettings: TextureSettings;
  handleTextureEnabledChange: (part: 'sparkles' | 'sfx', enabled: boolean) => void;
  bpm: number;
  handleBpmChange: (value: number) => void;
  score: ScoreName;
  handleScoreChange: (value: ScoreName) => void;
  density: number;
  setDensity: (value: number) => void;
  composerControlsInstruments: boolean;
  setComposerControlsInstruments: (value: boolean) => void;
  useHeritage: boolean;
  setUseHeritage: (value: boolean) => void;
  setIsPlaying: (playing: boolean) => void;
  stopAllSounds: () => void;
  handleGoHome: () => void;
  isEqModalOpen: boolean;
  setIsEqModalOpen: (isOpen: boolean) => void;
  eqSettings: number[];
  handleEqChange: (idx: number, val: number) => void;
  isCalibrationModalOpen: boolean;
  setIsCalibrationModalOpen: (isOpen: boolean) => void;
  calibrationGains: Record<string, number>;
  handleCalibrationChange: (key: string, val: number) => void;
  timerSettings: TimerSettings;
  handleTimerDurationChange: (minutes: number) => void;
  handleToggleTimer: () => void;
  mood: Mood;
  setMood: (mood: Mood) => void;
  genre: Genre;
  setGenre: (genre: Genre) => void;
  introBars: number;
  setIntroBars: (bars: number) => void;
  voiceLimit: number;
  setVoiceLimit: (limit: number) => void;
  route: RouteItem[];
  addToRoute: (g: Genre | 'random', m: Mood | 'random') => void;
  removeFromRoute: (id: string) => void;
  clearRoute: () => void;
  selectRouteItem: (id: string) => void;
  refreshRoute: () => void;
  moveRouteItem: () => void;
  reorderRoute: (activeId: string, overId: string) => void;
  saveRoute: (name: string) => void;
  loadRoute: (saved: SavedRoute) => void;
  deleteSavedRoute: (id: string) => void;
  savedRoutes: SavedRoute[];
  isShuffle: boolean;
  setShuffle: (val: boolean) => void;
  isRepeat: boolean;
  setRepeat: (val: boolean) => void;
  activeRouteIndex: number;
  showAdvancedUI: boolean;
  setShowAdvancedUI: (val: boolean) => void;
  currentBar: number;
  totalBars: number;
  currentTrackName: string;
  tension: number;
  eqPresets: PresetItem[];
  activeEqPresetId: string | null;
  saveEqPreset: (name: string) => void;
  updateActiveEqPreset: () => void;
  loadEqPreset: (id: string) => void;
  deleteEqPreset: (id: string) => void;
  setEqPresetGenre: (id: string, genre: string) => void;
  mixerPresets: PresetItem[];
  activeMixerPresetId: string | null;
  saveMixerPreset: (name: string) => void;
  updateActiveMixerPreset: () => void;
  loadMixerPreset: (id: string) => void;
  deleteMixerPreset: (id: string) => void;
  setMixerPresetGenre: (id: string, genre: string) => void;
  resetMixerToSystem: () => void;
  useMelodyV2: boolean;
  toggleMelodyEngine: (val: boolean) => void;
  language: Language;
  toggleLanguage: () => void;
  t: (key: keyof typeof TRANSLATIONS) => string;
}

export const useAuraGroove = (): AuraGrooveProps => {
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

  const [language, setLanguage] = useState<Language>('en');

  const routeRef = useRef(route);
  const activeRouteIndexRef = useRef(0);
  const isAlbumModeRef = useRef(isAlbumMode);

  useEffect(() => { routeRef.current = route; }, [route]);
  useEffect(() => { activeRouteIndexRef.current = route.findIndex(it => it.id === activeRouteItemId); }, [route, activeRouteItemId]);
  useEffect(() => { isAlbumModeRef.current = isAlbumMode; }, [isAlbumMode]);
  
  const activeRouteIndex = useMemo(() => {
      return route.findIndex(it => it.id === activeRouteItemId);
  }, [route, activeRouteItemId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedLang = localStorage.getItem(LANG_KEY) as Language;
    if (savedLang && (savedLang === 'ru' || savedLang === 'en')) {
        setLanguage(savedLang);
    } else {
        const browserLang = navigator.language.split('-')[0];
        if (browserLang === 'ru') setLanguage('ru');
        else setLanguage('en');
    }
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(prev => {
        const next = prev === 'ru' ? 'en' : 'ru';
        localStorage.setItem(LANG_KEY, next);
        return next;
    });
  }, []);

  const t = useCallback((key: keyof typeof TRANSLATIONS) => {
    const entry = (TRANSLATIONS as any)[key];
    if (!entry) return String(key);
    return entry[language] || String(key);
  }, [language]);

  const sessionStartTimeRef = useRef<number>(0);

  const handleGoHome = useCallback(async () => {
    if (isPlaying) await setIsPlaying(false);
    stopAllSounds();
    router.push('/');
  }, [isPlaying, setIsPlaying, stopAllSounds, router]);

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

  const handleEqChange = useCallback((idx: number, val: number) => {
    setEqSettings(prev => {
        const n = [...prev];
        n[idx] = val;
        return n;
    });
    setEQGain(idx, val);
  }, [setEQGain]);

  const applyCurrentMixToEngine = useCallback(() => {
      setVolume('master', calibrationGains.master);
      
      const parts = ['bass', 'melody', 'accompaniment', 'pianoAccompaniment', 'harmony'];
      parts.forEach(part => {
          const s = (instrumentSettings as any)[part];
          setVolume(part, s.enabled ? s.volume : 0);
      });

      setVolume('sparkles', textureSettings.sparkles.enabled ? textureSettings.sparkles.volume : 0);
      setVolume('sfx', textureSettings.sfx.enabled ? textureSettings.sfx.volume : 0);
      setVolume('drums', drumSettings.enabled ? drumSettings.volume : 0);
  }, [setVolume, instrumentSettings, textureSettings, drumSettings, calibrationGains.master]);

  // ───── MIXER PRESET LOGIC ─────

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

  const saveMixerPreset = useCallback((name: string) => {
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
    const newPreset: PresetItem = { id: `mix-${Date.now()}`, name, values };
    setUserMixerPresets(prev => {
        const next = [newPreset, ...prev];
        localStorage.setItem(MIXER_PRESETS_KEY, JSON.stringify(next));
        return next;
    });
    setActiveMixerPresetId(newPreset.id);
    localStorage.setItem(ACTIVE_MIXER_ID_KEY, newPreset.id);
    toast({ title: "Mixer Preset Saved" });
  }, [instrumentSettings, textureSettings, drumSettings, calibrationGains.master, toast]);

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
    toast({ title: "Mixer Preset Updated" });
  }, [activeMixerPresetId, instrumentSettings, textureSettings, drumSettings, calibrationGains.master, toast]);

  const deleteMixerPreset = useCallback((id: string) => {
    if (id.startsWith('factory-')) return;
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

  const setMixerPresetGenre = useCallback((id: string, g: string) => {
    if (id.startsWith('factory-')) return;
    setUserMixerPresets(prev => {
        const next = prev.map(p => p.id === id ? { ...p, genre: g || undefined } : p);
        localStorage.setItem(MIXER_PRESETS_KEY, JSON.stringify(next));
        return next;
    });
  }, []);

  const resetMixerToSystem = useCallback(() => {
    const mix = MIXER_SETTINGS.genreBalance[genre] ?? MIXER_SETTINGS.genreBalance.default;
    handleVolumeChange('master', MIXER_SETTINGS.samplerDefaults.master);
    Object.entries(mix).forEach(([part, vol]) => handleVolumeChange(part, vol as number));
    setActiveMixerPresetId(null);
    localStorage.removeItem(ACTIVE_MIXER_ID_KEY);
  }, [handleVolumeChange, genre]);

  // ───── EQ PRESET LOGIC ─────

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
    const newPreset: PresetItem = { id: `eq-${Date.now()}`, name, values: [...eqSettings] };
    setEqPresets(prev => {
        const next = [newPreset, ...prev];
        localStorage.setItem(EQ_PRESETS_KEY, JSON.stringify(next));
        return next;
    });
    setActiveEqPresetId(newPreset.id);
    localStorage.setItem(ACTIVE_EQ_ID_KEY, newPreset.id);
    toast({ title: "EQ Preset Saved" });
  }, [eqSettings, toast]);

  const updateActiveEqPreset = useCallback(() => {
    if (!activeEqPresetId) return;
    setEqPresets(prev => {
        const next = prev.map(p => p.id === activeEqPresetId ? { ...p, values: [...eqSettings] } : p);
        localStorage.setItem(EQ_PRESETS_KEY, JSON.stringify(next));
        return next;
    });
    toast({ title: "EQ Preset Updated" });
  }, [activeEqPresetId, eqSettings, toast]);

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

  const setEqPresetGenre = useCallback((id: string, genre: string) => {
    setEqPresets(prev => {
        const next = prev.map(p => p.id === id ? { ...p, genre: genre || undefined } : p);
        localStorage.setItem(EQ_PRESETS_KEY, JSON.stringify(next));
        return next;
    });
  }, []);

  const applyGenreMix = useCallback((g: Genre) => {
    let lastMap: Record<string, string> = {};
    try { lastMap = JSON.parse(localStorage.getItem(LAST_MIX_BY_GENRE_KEY) || '{}'); } catch (e) {}
    
    const userChoice = userMixerPresets.find(p => p.id === lastMap[g] && p.genre === g) || userMixerPresets.find(p => p.genre === g);
    
    if (userChoice) {
        loadMixerPreset(userChoice.id);
    } else {
        const factoryId = `factory-${g}`;
        loadMixerPreset(factoryId);
    }
  }, [userMixerPresets, loadMixerPreset]);

  const applyGenreEq = useCallback((g: Genre) => {
    let lastMap: Record<string, string> = {};
    try { lastMap = JSON.parse(localStorage.getItem(LAST_EQ_BY_GENRE_KEY) || '{}'); } catch (e) {}
    const chosen = eqPresets.find(p => p.id === lastMap[g] && p.genre === g) || eqPresets.find(p => p.genre === g);
    if (chosen && Array.isArray(chosen.values)) {
        loadEqPreset(chosen.id);
    }
  }, [eqPresets, loadEqPreset]);

  // ───── INITIALIZATION ─────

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
            if (parsed.length > 0) {
                setActiveRouteItemId(parsed[0].id);
                if (parsed[0].genre && parsed[0].genre !== 'random') {
                    setGenreState(parsed[0].genre as Genre);
                }
                if (parsed[0].mood && parsed[0].mood !== 'random') {
                    setMoodState(parsed[0].mood as Mood);
                }
            }
        } catch (e) {} 
    }

    const savedMixes = localStorage.getItem(MIXER_PRESETS_KEY);
    if (savedMixes) {
        try { setUserMixerPresets(JSON.parse(savedMixes)); } catch(e) {}
    }
    
    const activeMixerId = localStorage.getItem(ACTIVE_MIXER_ID_KEY);
    if (activeMixerId) {
        loadMixerPreset(activeMixerId);
    }

    const savedEqs = localStorage.getItem(EQ_PRESETS_KEY);
    if (savedEqs) {
        try {
            const list = JSON.parse(savedEqs);
            setEqPresets(list);
            const activeId = localStorage.getItem(ACTIVE_EQ_ID_KEY);
            if (activeId) {
                loadEqPreset(activeId);
            }
        } catch(e) {}
    }
  }, []);

  useEffect(() => {
    if (isInitialized) {
        let effectiveGenre = genre;
        let effectiveMood = mood;
        let effectiveRouteIndex = activeRouteIndex;
        if (route.length > 0) {
            const foundIdx = route.findIndex(it => it.id === activeRouteItemId);
            const active = foundIdx >= 0 ? route[foundIdx] : route[0];
            effectiveRouteIndex = foundIdx >= 0 ? foundIdx : 0;
            if (active.genre && active.genre !== 'random') effectiveGenre = active.genre as Genre;
            if (active.mood && active.mood !== 'random') effectiveMood = active.mood as Mood;
        }
        updateSettings({
          bpm, score, genre: effectiveGenre, instrumentSettings,
          drumSettings: { ...drumSettings, enabled: drumSettings.pattern !== 'none' && drumSettings.enabled },
          textureSettings: {
              sparkles: { enabled: textureSettings.sparkles.enabled, volume: textureSettings.sparkles.volume },
              sfx: { enabled: textureSettings.sfx.enabled, volume: textureSettings.sfx.volume },
          },
          density, composerControlsInstruments, useHeritage, mood: effectiveMood, introBars, 
          selectedCompositionIds, seed: currentSeed,
          route, activeRouteIndex: effectiveRouteIndex
        });
    }
  }, [isInitialized, bpm, score, genre, instrumentSettings, drumSettings, textureSettings, density, composerControlsInstruments, useHeritage, mood, introBars, selectedCompositionIds, currentSeed, updateSettings, route, activeRouteIndex, activeRouteItemId]);

  useEffect(() => {
    if (isInitialized) {
        applyCurrentMixToEngine();
    }
  }, [isInitialized, instrumentSettings, textureSettings, drumSettings, calibrationGains.master, applyCurrentMixToEngine]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('mediaSession' in navigator)) return;
    
    const version = `${genre}_${mood}`;
    const origin = window.location.origin;

    navigator.mediaSession.metadata = new MediaMetadata({
        title: `${genre.toUpperCase()} / ${mood.toUpperCase()}`,
        artist: 'AuraGroove',
        album: 'The Infinite Take Orchestra',
        artwork: [
            { src: `${origin}/assets/cover/cover96.jpg?v=${version}`, sizes: '96x96', type: 'image/jpeg' },
            { src: `${origin}/assets/cover/cover128.jpg?v=${version}`, sizes: '128x128', type: 'image/jpeg' },
            { src: `${origin}/assets/cover/cover192.jpg?v=${version}`, sizes: '192x192', type: 'image/jpeg' },
            { src: `${origin}/assets/cover/cover256.jpg?v=${version}`, sizes: '256x256', type: 'image/jpeg' },
            { src: `${origin}/assets/cover/cover512.jpg?v=${version}`, sizes: '512x512', type: 'image/jpeg' }
        ]
    });

    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

    const updatePosition = () => {
        if (!navigator.mediaSession.setPositionState) return;
        if (isPlaying) {
            const position = (Date.now() - sessionStartTimeRef.current) / 1000;
            try { 
                navigator.mediaSession.setPositionState({ 
                    duration: 7200, 
                    playbackRate: 1.0, 
                    position: Math.min(position, 7199) 
                }); 
            } catch(e) {}
        }
    };
    
    const interval = setInterval(updatePosition, 5000);
    return () => clearInterval(interval);
  }, [genre, mood, isPlaying]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('mediaSession' in navigator)) return;
    
    const actions: [MediaSessionAction, () => void][] = [
        ['play', () => setIsPlaying(true)],
        ['pause', () => setIsPlaying(false)],
        ['stop', () => { setIsPlaying(false); stopAllSounds(); }],
        ['nexttrack', () => { 
            setIsRegenerating(true); 
            setCurrentSeed(Date.now());
            setTimeout(() => setIsRegenerating(false), 500);
        }],
        ['previoustrack', () => { resetWorker(); }]
    ];

    actions.forEach(([action, handler]) => {
        try {
            navigator.mediaSession.setActionHandler(action, handler);
        } catch (error) {
            console.warn(`[MediaSession] Action ${action} not supported`);
        }
    });

    return () => {
        actions.forEach(([action]) => {
            try { navigator.mediaSession.setActionHandler(action, null); } catch(e) {}
        });
    };
  }, [setIsPlaying, stopAllSounds, resetWorker]);

  const prevAppliedGenreRef = useRef<Genre | null>(null);
  useEffect(() => {
    if (activeRouteItemId) {
        const activeItem = route.find(it => it.id === activeRouteItemId);
        if (activeItem) {
            if (activeItem.genre && activeItem.genre !== 'random') {
                const g = activeItem.genre as Genre;
                setGenreState(g);
                if (g !== prevAppliedGenreRef.current) {
                    prevAppliedGenreRef.current = g;
                    applyGenreMix(g);
                    applyGenreEq(g);
                }
            }
            if (activeItem.mood && activeItem.mood !== 'random') {
                setMoodState(activeItem.mood as Mood);
            }
        }
    }
  }, [activeRouteItemId, route, applyGenreMix, applyGenreEq]);

  useEffect(() => {
    const onTransition = () => {
        if (isAlbumModeRef.current) {
            stopRecording();
            setIsPlaying(false);
            stopAllSounds();
            setIsAlbumMode(false);
            toast({ title: t('toast_album_exported'), description: "Full Track Record complete." });
            return;
        }

        const currentRoute = routeRef.current;
        const currentIndex = activeRouteIndexRef.current;

        if (currentRoute.length > 0) {
            const nextIndex = (currentIndex + 1) % currentRoute.length;
            setActiveRouteItemId(currentRoute[nextIndex].id);
            setCurrentSeed(Date.now()); 
            return;
        }

        setCurrentSeed(Date.now());
    };
    window.addEventListener('AG_SUITE_TRANSITION', onTransition);
    return () => window.removeEventListener('AG_SUITE_TRANSITION', onTransition);
  }, [stopRecording, stopAllSounds, setIsPlaying, t, toast]);

  const handlePlayPause = useCallback(async () => { 
    if (!isInitialized) {
        let targetG = genre;
        let targetM = mood;
        let targetIdx = activeRouteIndex >= 0 ? activeRouteIndex : 0;
        if (route.length > 0) {
            const foundIdx = route.findIndex(it => it.id === activeRouteItemId);
            const active = foundIdx >= 0 ? route[foundIdx] : route[0];
            targetIdx = foundIdx >= 0 ? foundIdx : 0;
            if (active.genre && active.genre !== 'random') targetG = active.genre as Genre;
            if (active.mood && active.mood !== 'random') targetM = active.mood as Mood;
            if (!activeRouteItemId) {
                setActiveRouteItemId(active.id);
            }
            if (targetG !== genre) setGenreState(targetG);
            if (targetM !== mood) setMoodState(targetM);
        }

        // Cache initial settings before initialize() creates the worker and loads DNA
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
            applyGenreMix(targetG);
            applyGenreEq(targetG);
            
            eqSettings.forEach((v, i) => setEQGain(i, v));
            sessionStartTimeRef.current = Date.now();
            setIsPlaying(true);
        }
    } else { 
        if (!isPlaying) {
            let targetG = genre;
            const active = route.find(it => it.id === activeRouteItemId) || route[0];
            if (active && active.genre !== 'random') targetG = active.genre as Genre;
            
            applyGenreMix(targetG);
            applyGenreEq(targetG);
            
            if (route.length > 0 && !activeRouteItemId) {
                const first = route[0];
                const g = first.genre === 'random' ? genre : (first.genre as Genre);
                const m = first.mood === 'random' ? mood : (first.mood as Mood);
                setGenreState(g); setMoodState(m); setActiveRouteItemId(first.id);
                updateSettings({ genre: g, mood: m, route, activeRouteIndex: 0 });
            }
            sessionStartTimeRef.current = Date.now();
        }
        setIsPlaying(!isPlaying); 
    }
  }, [isInitialized, isPlaying, initialize, setIsPlaying, route, activeRouteItemId, activeRouteIndex, eqSettings, setEQGain, genre, mood, bpm, score, instrumentSettings, drumSettings, textureSettings, density, composerControlsInstruments, useHeritage, introBars, selectedCompositionIds, currentSeed, updateSettings, applyGenreMix, applyGenreEq]);

  const handleStartAlbumMode = useCallback(async () => {
    if (!isInitialized) {
        const success = await initialize();
        if (!success) return;
    }
    
    setIsAlbumMode(true);
    applyCurrentMixToEngine();
    
    stopAllSounds();
    triggerVinyl(); 
    
    setTimeout(() => {
        sessionStartTimeRef.current = Date.now();
        setIsPlaying(true);
        startRecording('FTR'); 
        toast({ title: t('toast_album_mode_started'), description: `Recording full track: ${genre}/${mood}` });
    }, 200);
  }, [isInitialized, initialize, t, toast, triggerVinyl, setIsPlaying, startRecording, stopAllSounds, applyCurrentMixToEngine, genre, mood]);

  const loadRoute = useCallback((saved: SavedRoute) => {
    const next: RouteItem[] = saved.items.map((it, idx) => ({
      id: `route-${Date.now()}-${idx}`,
      genre: it.genre,
      mood: it.mood,
      status: 'pending' as const
  }));
    setRoute(next);
    localStorage.setItem(CURRENT_ROUTE_KEY, JSON.stringify(next));
    if (next.length > 0) setActiveRouteItemId(next[0].id);
    toast({ title: t('toast_journey_loaded'), description: saved.name });
  }, [toast, t]);

  const clearRoute = useCallback(() => {
    stopAllSounds();
    setRoute([]);
    localStorage.removeItem(CURRENT_ROUTE_KEY);
    setActiveRouteItemId(null);
    toast({ title: t('toast_queue_cleared' as any) });
  }, [toast, t, stopAllSounds]);

  const handleToggleLayer = useCallback((part: string) => {
    if (part === 'master') {
        const isMuted = calibrationGains.master === 0;
        setCalibrationGain('master', isMuted ? 0.75 : 0);
        return;
    }

    if (part === 'drums') {
        setDrumSettings(prev => {
            const next = !prev.enabled;
            setVolume('drums', next ? prev.volume : 0);
            return { ...prev, enabled: next };
        });
    } else if (part === 'sparkles' || part === 'sfx') {
        setTextureSettings(prev => {
            const current = (prev as any)[part];
            const next = !current.enabled;
            setVolume(part, next ? current.volume : 0);
            return { ...prev, [part]: { ...current, enabled: next } };
        });
    } else {
        setInstrumentSettings(prev => {
            const current = (prev as any)[part];
            const next = !current.enabled;
            setVolume(part, next ? current.volume : 0);
            return { ...prev, [part]: { ...current, enabled: next } };
        });
    }
  }, [calibrationGains.master, setCalibrationGain, setVolume]);

  const useMelodyV2 = true;
  const toggleMelodyEngine = () => {};

  return useMemo(() => ({
    isInitializing, isPlaying, isRegenerating, isRecording, isAlbumMode, isBroadcastActive, isWarmingUp: false, warmUpTimeLeft: 0,
    loadingText: isInitializing ? 'Igniting Engine...' : 'Ready',
    availableCompositions,
    selectedCompositionIds: [], toggleCompositionFilter: () => {}, clearCompositionFilters: () => {}, 
    refreshCloudAxioms: async () => {}, syncDna: async () => {},
    handlePlayPause,
    handleRegenerate: () => { 
        resetWorker();
        setCurrentSeed(Date.now()); 
        setIsRegenerating(true); 
        setTimeout(() => setIsRegenerating(false), 1000); 
    },
    handleToggleRecording: () => {
        if (isRecording || isAlbumMode) {
            stopRecording();
            setIsAlbumMode(false);
        } else {
            startRecording();
        }
    },
    handleStartAlbumMode,
    handleToggleBroadcast: () => toggleBroadcast(),
    handleSaveMasterpiece: () => { 
        if (isInitialized) { 
            saveMasterpiece(db, { seed: currentSeed, mood, genre, density, bpm, instrumentSettings }); 
        } 
    },
    handleToggleLayer,
    drumSettings, setDrumSettings, instrumentSettings, 
    setInstrumentSettings: (part: any, name: any) => { setInstrumentSettings(prev => ({ ...prev, [part]: { ...prev[part as keyof typeof prev], name } })); setInstrument(part as any, name as any); },
    handleBassTechniqueChange: () => {}, handleVolumeChange,
    textureSettings, handleTextureEnabledChange: (part: any, enabled: boolean) => setTextureSettings(prev => ({ ...prev, [part]: { ...prev[part as keyof typeof prev], enabled }})),
    bpm, handleBpmChange: setBpm, score, handleScoreChange: setScore, density, setDensity,
    composerControlsInstruments, setComposerControlsInstruments,
    useHeritage, setUseHeritage,
    setIsPlaying, stopAllSounds,
    handleGoHome,
    isEqModalOpen: false, setIsEqModalOpen: () => {}, eqSettings, handleEqChange,
    isCalibrationModalOpen: false, setIsCalibrationModalOpen: () => {}, calibrationGains, handleCalibrationChange: setCalibrationGain,
    timerSettings, handleTimerDurationChange: (m: number) => setTimerSettings(p => ({ ...p, duration: m*60, timeLeft: m*60 })),
    handleToggleTimer: () => setTimerSettings(p => ({ ...p, isActive: !p.isActive, timeLeft: p.duration })),
    mood, setMood: setMoodState, genre, setGenre: setGenreState, introBars, setIntroBars,
    voiceLimit, setVoiceLimit,
    route, addToRoute: (g: any, m: any) => { const id = `route-${Date.now()}`; setRoute(prev => { 
        const next = [...prev, { id, genre: g, mood: m, status: 'pending' as const }]; 
        localStorage.setItem(CURRENT_ROUTE_KEY, JSON.stringify(next)); 
        if (next.length === 1) setActiveRouteItemId(id);
        return next; 
    }); },
    removeFromRoute: (id: string) => setRoute(prev => { const next = prev.filter(it => it.id !== id); localStorage.setItem(CURRENT_ROUTE_KEY, JSON.stringify(next)); return next; }),
    clearRoute,
    selectRouteItem: (id: string) => { 
        const item = route.find(it => it.id === id); 
        if (item) {
            setActiveRouteItemId(id);
            setCurrentSeed(Date.now()); 
        }
    },
    refreshRoute: () => { 
        stopAllSounds(); 
        if (route.length > 0) { 
            const firstItem = route[0];
            const g = firstItem.genre === 'random' ? genre : (firstItem.genre as Genre);
            const m = firstItem.mood === 'random' ? mood : (firstItem.mood as Mood);
            setGenreState(g); setMoodState(m); setActiveRouteItemId(firstItem.id);
            updateSettings({ genre: g, mood: m, route: route, activeRouteIndex: 0 });
        }
        resetWorker(); 
        toast({ title: t('toast_queue_refreshed'), description: t('toast_queue_refreshed_desc') });
    },
    moveRouteItem: () => {}, reorderRoute: (a: any, o: any) => setRoute(p => { const next = arrayMove(p, p.findIndex(i => i.id === a), p.findIndex(i => i.id === o)); localStorage.setItem(CURRENT_ROUTE_KEY, JSON.stringify(next)); return next; }),
    saveRoute: (name: string) => { const n = { id: `r-${Date.now()}`, userId: 'l', name, items: route.map(i => ({ genre: i.genre, mood: i.mood })), createdAt: new Date().toISOString() }; const u = [n, ...savedRoutes]; setSavedRoutes(u); localStorage.setItem(SAVED_JOURNEYS_KEY, JSON.stringify(u)); },
    loadRoute, deleteSavedRoute: (id: string) => { const u = savedRoutes.filter(r => r.id !== id); setSavedRoutes(u); localStorage.setItem(SAVED_JOURNEYS_KEY, JSON.stringify(u)); },
    savedRoutes, isShuffle, setShuffle, isRepeat, setRepeat, activeRouteIndex, showAdvancedUI, setShowAdvancedUI,
    currentBar, totalBars, currentTrackName, tension,
    eqPresets, activeEqPresetId, saveEqPreset, updateActiveEqPreset, loadEqPreset, deleteEqPreset, setEqPresetGenre,
    mixerPresets, activeMixerPresetId, saveMixerPreset, updateActiveMixerPreset, loadMixerPreset, deleteMixerPreset, setMixerPresetGenre, resetMixerToSystem, loadMixerPreset,
    useMelodyV2, language, toggleLanguage, t
  }), [
      isInitializing, isPlaying, isRegenerating, isRecording, isAlbumMode, isBroadcastActive, availableCompositions, refreshCloudAxioms, engineSyncDna,
      handlePlayPause, isRecording, stopRecording, startRecording, handleStartAlbumMode, toggleBroadcast, isInitialized, db, currentSeed, mood, genre, density, bpm, instrumentSettings,
      setInstrument, handleVolumeChange, textureSettings, score, setScore, composerControlsInstruments, 
      setComposerControlsInstruments, useHeritage, setUseHeritage, setIsPlaying, stopAllSounds, handleGoHome, eqSettings, handleEqChange,
      calibrationGains, setCalibrationGain, timerSettings, introBars, voiceLimit, setVoiceLimit, route, activeRouteIndex, isRepeat,
      savedRoutes, isShuffle, activeRouteItemId, loadRoute, clearRoute, currentBar, totalBars, currentTrackName, tension, eqPresets, activeEqPresetId, 
      saveEqPreset, updateActiveEqPreset, loadEqPreset, deleteEqPreset, mixerPresets, activeMixerPresetId, saveMixerPreset,
      updateActiveMixerPreset, deleteMixerPreset, setMixerPresetGenre, resetMixerToSystem, loadMixerPreset,
      useMelodyV2, language, toggleLanguage, t, resetWorker, updateSettings, setEngineTextureSettings, applyCurrentMixToEngine, handleToggleLayer
  ]);
};
