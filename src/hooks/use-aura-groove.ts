/**
 * @fileOverview Music Control Hook V42.1 — "Integrity & Start-up Sync".
 * #ЗАЧЕМ: Исправление 404 (пути импортов) и исключение рекурсивных обновлений.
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

  const handleEqChange = useCallback((idx: number, val: number) => {
    setEqSettings(prev => {
        const n = [...prev];
        n[idx] = val;
        return n;
    });
    setEQGain(idx, val);
  }, [setEQGain]);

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

  const handlePlayPause = useCallback(async () => { 
    if (!isInitialized) {
        // Cold Start Authority: Sync first item BEFORE starting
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
            // Apply mix for the target genre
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
  }, [isInitialized, isPlaying, initialize, setIsPlaying, route, activeRouteItemId, activeRouteIndex, genre, mood, bpm, score, instrumentSettings, drumSettings, textureSettings, density, composerControlsInstruments, useHeritage, introBars, selectedCompositionIds, currentSeed, updateSettings, mixerPresets, setCalibrationGain, setVolume]);

  // ───── HYDRATION (Run Once) ─────
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    // Set seed for hydration matching
    setCurrentSeed(Date.now());
    
    // 1. Load Routes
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

    // 2. Load Language
    const savedLang = localStorage.getItem(LANG_KEY) as Language;
    if (savedLang) setLanguage(savedLang);

    // 3. Load Presets (Internal hydration to avoid recursion)
    const savedMixes = localStorage.getItem(MIXER_PRESETS_KEY);
    if (savedMixes) { try { setUserMixerPresets(JSON.parse(savedMixes)); } catch(e) {} }
    
    const savedEqs = localStorage.getItem(EQ_PRESETS_KEY);
    if (savedEqs) { try { setEqPresets(JSON.parse(savedEqs)); } catch(e) {} }
    
    const activeMixerId = localStorage.getItem(ACTIVE_MIXER_ID_KEY);
    if (activeMixerId) setActiveMixerPresetId(activeMixerId);
    
    const activeEqId = localStorage.getItem(ACTIVE_EQ_ID_KEY);
    if (activeEqId) setActiveEqPresetId(activeEqId);

  }, []); // Strictly once on mount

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
    handleStartAlbumMode: () => { if (route.length === 0) { toast({ variant: "destructive", title: t('toast_action_blocked'), description: t('toast_album_error_queue') }); return; } setIsAlbumMode(true); startRecording('ALBUM'); if (!isPlaying) handlePlayPause(); },
    handleToggleBroadcast: () => toggleBroadcast(),
    handleSaveMasterpiece: () => { if (isInitialized) saveMasterpiece(db, { seed: currentSeed, mood, genre, density, bpm, instrumentSettings }); },
    handleToggleLayer: (part: string) => {
        if (part === 'master') setCalibrationGain('master', calibrationGains.master === 0 ? 0.75 : 0);
        else if (part === 'drums') { setDrumSettings(p => ({ ...p, enabled: !p.enabled })); setVolume('drums', !drumSettings.enabled ? drumSettings.volume : 0); }
        else if (['sparkles','sfx'].includes(part)) { setTextureSettings(p => ({ ...p, [part]: { ...(p as any)[part], enabled: !(p as any)[part].enabled } })); setVolume(part, !(textureSettings as any)[part].enabled ? (textureSettings as any)[part].volume : 0); }
        else { setInstrumentSettings(p => ({ ...p, [part]: { ...(p as any)[part], enabled: !(p as any)[part].enabled } })); setVolume(part, !(instrumentSettings as any)[part].enabled ? (instrumentSettings as any)[part].volume : 0); }
    },
    drumSettings, setDrumSettings, instrumentSettings, 
    setInstrumentSettings: (part: any, name: any) => { setInstrumentSettings(prev => ({ ...prev, [part]: { ...prev[part as keyof typeof prev], name } })); setInstrument(part as any, name as any); },
    handleBassTechniqueChange: () => {}, handleVolumeChange,
    textureSettings, handleTextureEnabledChange: (part: any, enabled: boolean) => setTextureSettings(prev => ({ ...prev, [part]: { ...prev[part as keyof typeof prev], enabled }})),
    bpm, handleBpmChange: setBpm, score, handleScoreChange: setScore, density, setDensity,
    composerControlsInstruments, setComposerControlsInstruments,
    useHeritage, setUseHeritage,
    setIsPlaying, stopAllSounds, handleGoHome,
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
    eqPresets, activeEqPresetId, saveEqPreset, updateActiveEqPreset, loadEqPreset, deleteEqPreset, setEqPresetGenre,
    mixerPresets, activeMixerPresetId, saveMixerPreset, updateActiveMixerPreset, loadMixerPreset, deleteMixerPreset, setMixerPresetGenre, resetMixerToSystem,
    useMelodyV2: true, toggleMelodyEngine: () => {}, language, toggleLanguage, t
  }), [
      isInitializing, isPlaying, isRegenerating, isRecording, isAlbumMode, isBroadcastActive, availableCompositions, selectedCompositionIds, refreshCloudAxioms, engineSyncDna,
      handlePlayPause, isInitialized, db, currentSeed, mood, genre, density, bpm, instrumentSettings,
      setInstrument, handleVolumeChange, textureSettings, score, setScore, composerControlsInstruments, 
      setComposerControlsInstruments, useHeritage, setUseHeritage, setIsPlaying, stopAllSounds, handleGoHome, eqSettings, handleEqChange,
      calibrationGains, setCalibrationGain, timerSettings, introBars, voiceLimit, setVoiceLimit, route, activeRouteIndex, isRepeat,
      savedRoutes, isShuffle, activeRouteItemId, currentBar, totalBars, currentTrackName, tension, eqPresets, activeEqPresetId, 
      saveEqPreset, updateActiveEqPreset, loadEqPreset, deleteEqPreset, mixerPresets, activeMixerPresetId, saveMixerPreset,
      updateActiveMixerPreset, deleteMixerPreset, setMixerPresetGenre, resetMixerToSystem,
      language, toggleLanguage, t, resetWorker, updateSettings, drumSettings, handleToggleLayer, startRecording, stopRecording, toggleBroadcast
  ]);
};
