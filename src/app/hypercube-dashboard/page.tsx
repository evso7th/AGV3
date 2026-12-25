'use client';

/**
 * @fileOverview DNA Auditor V17.17 — "Golden Standard".
 * #ЗАЧЕМ: Полное удаление SpectrumAnalyzer и Activity индикаторов.
 */

import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Database,
  Play,
  Square,
  Upload,
  Music,
  Wind,
  ShieldAlert,
  ArrowLeft,
  Search,
  Trash2,
  Globe,
  Edit2,
  Check,
  X,
  Dna,
  TrendingUp,
  LayoutGrid,
  RotateCcw,
  Download,
  FileJson,
  History,
  Heart,
  Star,
  Eye,
  EyeOff,
  Settings2,
  Mic2,
  Navigation,
  Volume2,
  Lock,
  RefreshCw,
  FileText,
  UserCheck,
  ShieldCheck,
  Wrench,
  AlertCircle,
  CloudLightning,
  Zap,
  BarChart3,
  PieChart as PieChartIcon,
  ListFilter,
  ArrowUpDown,
  CopyX,
  Activity
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid
} from 'recharts';
import { useFirestore, useCollection, useMemoFirebase, deleteDocumentNonBlocking, useAuth } from '@/firebase';
import { collection, doc, writeBatch, query, updateDoc, serverTimestamp, orderBy, limit, getDocs } from 'firebase/firestore';
import { useAudioEngine } from '@/contexts/audio-engine-context';
import { saveHeritageAxiom, saveProjectDocument } from '@/lib/firebase-service';
import { 
    decompressCompactPhrase, 
    repairLegacyPhrase, 
    DEGREE_KEYS, 
    TECHNIQUE_KEYS, 
    DEGREE_TO_SEMITONE, 
    keyToMidiRoot, 
    resolveSemanticTimbre,
    TICKS_PER_BAR,
    TICK_TO_BEAT,
    mergeIdenticalNotes,
    SEMITONE_TO_DEGREE,
    normalizeStr
} from '@/lib/music-theory';
import { initiateAnonymousSignIn } from '@/firebase/non-blocking-login';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { FractalEvent, InstrumentHints, Mood, CommonMood } from '@/types/fractal';
import type { Genre } from '@/types/music';

// ───── CONSTANTS ─────
const ROOT_OPERATOR_ID = "ER24LvlifBafiYPf5sLRkYW0aUD3";
const ROOT_MASTER_KEY = "96dmhwmnfgn";
const STORAGE_ACCESS_KEY = "AG_ROOT_ACCESS_V6.9.1";

const AVAILABLE_GENRES: Genre[] = [
  'ambient', 'blues', 'psybient', 'progressive', 'rock', 'house', 'rnb', 'ballad', 'reggae', 'celtic', 'foundry', 'cyber_blues', 'trance'
];

const AVAILABLE_MOODS: Mood[] = [
  'epic', 'joyful', 'enthusiastic', 'melancholic', 'dark', 'anxious', 'dreamy', 'contemplative', 'calm', 'gloomy'
];

const AVAILABLE_KEYS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
const AVAILABLE_SCALES = ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'];
const ROLE_OPTIONS = ['melody', 'accomp', 'bass', 'drums', 'pianoAccompaniment'];

const MOOD_TO_COMMON: Record<Mood, CommonMood> = {
  epic: 'light', joyful: 'light', enthusiastic: 'light',
  dreamy: 'neutral', contemplative: 'neutral', calm: 'neutral',
  melancholic: 'dark', dark: 'dark', anxious: 'dark', gloomy: 'dark'
};

const DYNASTY_CONFIG: Record<string, { color: string, label: string }> = {
  'slow-burn': { color: '#FF6B6B', label: 'Slow Burn' },
  'texas': { color: '#4D96FF', label: 'Texas' },
  'soul': { color: '#6BCB77', label: 'Soul' },
  'chromatic': { color: '#FFD93D', label: 'Chromatic' },
  'legacy': { color: '#9B59B6', label: 'Legacy' },
  'lyrical': { color: '#1ABC9C', label: 'Lyrical' },
  'moody-blues': { color: '#34495E', label: 'Moody Blues' },
  'fifth-dimension': { color: '#E67E22', label: '5th Dimension' }
};

const DISPLAY_NAMES: Record<string, string> = {
    'guitar': 'Dynamic Guitar',
    'telecaster': 'Telecaster Clean',
    'blackAcoustic': 'Black Acoustic',
    'darkTelecaster': 'Dark Telecaster',
    'cs80': 'CS-80 / Vangelis',
    'guitar_shineOn': 'Shine On Lead',
    'guitar_muffLead': 'Muff Lead',
    'reggae_guitar': 'Roots Skank Guitar',
    'organ': 'Cathedral Organ',
    'organ_soft_jazz': 'Soft Jazz Organ',
    'organ_jimmy_smith': 'Jimmy Smith B3',
    'organ_prog': 'Prog Rock B3',
    'reggae_organ': 'Roots Bubbler B3',
    'dynamicOrgan': '⚡ DYNAMIC ORGAN',
    'synth': 'Emerald Pad',
    'synth_ambient_pad_lush': 'Lush Pad',
    'synth_cave_pad': 'Cave Pad (Dark)',
    'dynamicPad': '⚡ DYNAMIC PAD',
    'theremin': 'Vocal Theremin',
    'mellotron': 'Mellotron Strings',
    'violin': 'Solo Violin',
    'flute': 'Silver Flute',
    'piano': 'Acoustic Piano',
    'guitarChords': 'Acoustic Chords',
    'bass_jazz_warm': 'Warm Jazz Bass',
    'bass_jazz_fretless': 'Fretless Jaco',
    'bass_blues': 'Blues Bass',
    'bass_ambient': 'Ambient Sub',
    'bass_ambient_dark': 'Abyssal Bass',
    'bass_trance_acid': 'Acid Bass',
    'bass_reggae': 'Reggae Bass',
    'bass_dub': 'Dub Bass',
    'bass_house': 'House Bass',
    'bass_808': '808 Sub Bass',
    'bass_deep_house': 'Deep House Bass',
    'bass_rock_pick': 'Rock Picked Bass',
    'bass_slap': 'Slap Funk Bass',
    'bass_cs80': 'CS80 Hybrid Bass',
    'none': 'No Override',
    'psybient': 'Psy-Ambient',
    'dynamic_lead': '⚡ SHINE ON / MUFF LEAD',
    'dynamic_hybrid_1': '⚡ BLACK / CS80 / TELE',
    'dynamic_hybrid_2': '⚡ TELE / CS80 / SHINE',
    'dynamic_black_shine': '⚡ BLACK / CS80 / SHINE',
    'dynamic_piano_dual': '⚡ RHODES / PIANO'
};

const CHART_COLORS = ['#8B5CF6', '#A78BFA', '#C4B5FD', '#DDD6FE', '#EDE9FE'];

const INSTRUMENT_GROUPS = [
  {
    label: 'Acoustic Guitars',
    color: 'bg-orange-500/10 text-orange-400',
    options: ['blackAcoustic', 'guitarChords']
  },
  {
    label: 'Electric Guitars',
    color: 'bg-blue-500/10 text-blue-400',
    options: ['telecaster', 'darkTelecaster', 'guitar_shineOn', 'guitar_muffLead', 'reggae_guitar', 'cs80']
  },
  {
    label: 'Dynamic Leads & Hybrids',
    color: 'bg-cyan-500/10 text-cyan-400',
    options: ['dynamic_lead', 'dynamic_hybrid_1', 'dynamic_hybrid_2', 'dynamic_black_shine']
  },
  {
    label: 'Bass Section',
    color: 'bg-red-500/10 text-red-400',
    options: ['bass_jazz_warm', 'bass_jazz_fretless', 'bass_blues', 'bass_ambient', 'bass_ambient_dark', 'bass_trance_acid', 'bass_reggae', 'bass_dub', 'bass_house', 'bass_808', 'bass_deep_house', 'bass_rock_pick', 'bass_slap', 'bass_cs80']
  },
  {
    label: 'Organs',
    color: 'bg-yellow-500/10 text-yellow-500',
    options: ['dynamicOrgan', 'organ', 'organ_soft_jazz', 'organ_jimmy_smith', 'organ_prog', 'reggae_organ']
  },
  {
    label: 'Atmospheric Pads',
    color: 'bg-purple-500/10 text-purple-400',
    options: ['dynamicPad', 'synth', 'synth_ambient_pad_lush', 'synth_cave_pad', 'mellotron']
  },
  {
    label: 'Piano & Keys',
    color: 'bg-emerald-500/10 text-emerald-400',
    options: ['piano', 'ep_rhodes_warm', 'dynamic_piano_dual']
  },
  {
    label: 'Others',
    color: 'bg-gray-500/10 text-gray-400',
    options: ['theremin', 'violin', 'flute', 'none']
  }
];

// ───── HELPER COMPONENTS ─────

function MultiSelector<T extends string>({ 
  options, 
  values, 
  onValuesChange, 
  placeholder,
  className 
}: { 
  options: T[], 
  values: T[], 
  onValuesChange: (vals: T[]) => void, 
  placeholder: string,
  className?: string
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={cn("h-8 text-xs bg-background justify-between font-normal", className)}>
          <span className="truncate pr-4">
            {values.length > 0 ? values.join(", ") : placeholder}
          </span>
          <LayoutGrid className="ml-2 h-3 w-3 opacity-50 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[200px] p-0" align="start">
        <ScrollArea className="h-48 p-2">
          {options.map(opt => (
            <div key={opt} className="flex items-center space-x-3 p-2 hover:bg-muted rounded-sm cursor-pointer group" 
                 onClick={() => {
                   const next = values.includes(opt) ? values.filter(v => v !== opt) : [...values, opt];
                   onValuesChange(next);
                 }}>
              <Checkbox checked={values.includes(opt)} onCheckedChange={() => {}} />
              <Label className="text-[11px] font-bold uppercase cursor-pointer flex-grow leading-none">{opt}</Label>
            </div>
          ))}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}

// ───── MAIN AUDITOR CONTENT ─────

function AuditorContent() {
  const db = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { isInitialized, isPlaying, setIsPlaying, initialize, playRawEvents, stopAllSounds } = useAudioEngine();
  
  const axiomsQuery = useMemoFirebase(() => query(collection(db, 'heritage_axioms')), [db]);
  const { data: globalAxioms, isLoading: isDbLoading } = useCollection(axiomsQuery);

  const masterpiecesQuery = useMemoFirebase(() => query(collection(db, 'masterpieces')), [db]);
  const { data: globalMasterpieces, isLoading: isMpiecesLoading } = useCollection(masterpiecesQuery);

  const docsQuery = useMemoFirebase(() => query(collection(db, 'project_documents')), [db]);
  const { data: projectDocs, isLoading: isDocsLoading } = useCollection(docsQuery);

  const telemetryQuery = useMemoFirebase(() => query(collection(db, 'telemetry_daily'), orderBy('timestamp', 'desc'), limit(31)), [db]);
  const { data: telemetryData, isLoading: isTelLoading } = useCollection(telemetryQuery);

  const [isProcessing, setIsProcessing] = useState(false);
  const [stagedAxioms, setStagedAxioms] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentFileName, setCurrentFileName] = useState<string>('');
  const [selectedGenre, setSelectedGenre] = useState<Genre[]>(['blues']);
  const [playingAxiomId, setPlayingAxiomId] = useState<string | null>(null);
  const [explorerSearch, setFilterSearchText] = useState("");
  
  const [selectedFilterGenres, setSelectedFilterGenres] = useState<Genre[]>([]);
  const [selectedFilterMoods, setSelectedFilterMoods] = useState<Mood[]>([]);
  const [selectedTrackGroups, setSelectedTrackGroups] = useState<Set<string>>(new Set());

  // ───── MASTERPIECE TAB STATE ─────
  const [mpFilterGenre, setMpFilterGenre] = useState<Genre | 'all'>('all');
  const [mpSortOrder, setMpSortOrder] = useState<'asc' | 'desc'>('desc');
  const [selectedMpIds, setSelectedMpIds] = useState<Set<string>>(new Set());

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmConfig, setConfirmAction] = useState<{ title: string, desc: string, action: () => void } | null>(null);

  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editNameValue, setEditNameValue] = useState("");
  const [editGenreValue, setEditGenreValue] = useState<Genre[]>([]);
  const [editMoodValue, setEditMoodValue] = useState<Mood[]>([]);
  const [editBpmValue, setEditBpmValue] = useState<string>("72");
  const [editKeyValue, setEditKeyValue] = useState<string>("E");
  const [editScaleValue, setEditScaleValue] = useState<string>("dorian");
  const [editTsValue, setEditTsValue] = useState<string>("4/4");

  const [editingAxiomId, setEditingAxiomId] = useState<string | null>(null);
  const [editAxiomData, setEditAxiomData] = useState<any>(null);

  const [viewingDocId, setViewingDocId] = useState<string | null>(null);
  const [editingDocContent, setEditingDocContent] = useState<string>("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  // ───── HANDLERS ─────

  const phraseBarCount = (phrase: any[]): number => {
    if (!phrase || phrase.length === 0) return 1;
    let maxT = 0;
    for (let i = 0; i < phrase.length; i += 4) {
      const t = phrase[i];
      if (t > maxT) maxT = t;
    }
    return Math.max(1, Math.ceil((maxT + 1) / TICKS_PER_BAR));
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const cleanFileName = file.name.replace(/\.[^/.]+$/, "");
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        let flattened: any[] = [];
        const processAxiom = (ax: any, idx: number, compId: string) => {
            const role = (ax.role || 'melody').toLowerCase();
            const phrase = ax.phrase || [];
            const repairedPhrase = repairLegacyPhrase(phrase);
            const calculatedBars = phraseBarCount(repairedPhrase);
            const calculatedNoteCount = Math.floor(repairedPhrase.length / 4);
            const moods = Array.isArray(ax.mood) ? ax.mood : (ax.mood ? [ax.mood] : ['melancholic']);
            return {
                ...ax, phrase: repairedPhrase, role: role, id: `${compId}_${idx}_${Math.random().toString(36).substr(2, 5)}`,
                compositionId: compId, genre: Array.isArray(ax.genre) ? ax.genre : (ax.genre ? [ax.genre] : ['blues']),
                mood: moods, commonMood: Array.isArray(ax.commonMood) ? ax.commonMood : [MOOD_TO_COMMON[moods[0] as Mood] || 'neutral'],
                vector: ax.vector || { t: 0.5, b: 0.5, e: 0.5, h: 0.5 }, narrative: ax.narrative || "Heritage component.",
                nativeBpm: ax.nativeBpm || ax.bpm || 72, nativeKey: ax.nativeKey || ax.key || 'E',
                barOffset: ax.barOffset ?? 0, bars: ax.bars || calculatedBars, noteCount: ax.noteCount || calculatedNoteCount,
                ignored: ax.ignored ?? false
            };
        };

        if (Array.isArray(json)) {
            json.forEach((ax, idx) => flattened.push(processAxiom(ax, idx, ax.compositionId || cleanFileName)));
        } else {
            Object.entries(json).forEach(([trackName, licks]) => {
                if (Array.isArray(licks)) licks.forEach((lick, idx) => flattened.push(processAxiom(lick, idx, trackName)));
                else if (typeof licks === 'object') flattened.push(processAxiom(licks, 0, trackName));
            });
        }
        
        setStagedAxioms(flattened);
        setSelectedIds(new Set(flattened.map(a => a.id)));
        setCurrentFileName(file.name);
      } catch (err) {
        toast({ variant: "destructive", title: "Parse Error", description: "Invalid JSON format." });
      }
    };
    reader.readAsText(file);
  };

  const handleCommitSelection = async () => {
    setIsProcessing(true);
    let addedCount = 0;
    try {
      const toInject = stagedAxioms.filter(a => selectedIds.has(a.id));
      for (const ax of toInject) {
        await saveHeritageAxiom(db, { ...ax, genre: selectedGenre });
        addedCount++;
      }
      toast({ title: "DNA Injected", description: `Committed ${addedCount} axioms.` });
      setStagedAxioms([]);
      setSelectedIds(new Set());
    } finally { setIsProcessing(false); }
  };

  const handleRepairMetadata = async (id: string, licks: any[]) => {
      setIsProcessing(true);
      try {
          const batch = writeBatch(db);
          const base = licks[0];
          licks.forEach(ax => {
              batch.update(doc(db, 'heritage_axioms', ax.id), {
                  genre: base.genre, mood: base.mood, commonMood: base.commonMood,
                  nativeBpm: base.nativeBpm, nativeKey: base.nativeKey,
                  nativeScale: base.nativeScale || 'dorian', timeSignature: base.timeSignature || '4/4'
              });
          });
          await batch.commit();
          toast({ title: "Metadata Repaired" });
      } finally { setIsProcessing(false); }
  };

  const handleToggleIgnore = async (axiom: any) => {
      setIsProcessing(true);
      try {
          await updateDoc(doc(db, 'heritage_axioms', axiom.id), { ignored: !axiom.ignored });
          toast({ title: axiom.ignored ? "Restored" : "Ignored" });
      } finally { setIsProcessing(false); }
  };

  const handleDeleteAxiom = (id: string) => {
      setConfirmAction({
          title: "Delete Axiom",
          desc: "Permanently remove this fragment from Cloud?",
          action: () => deleteDocumentNonBlocking(doc(db, 'heritage_axioms', id))
      });
      setConfirmOpen(true);
  };

  const handleDeleteTrack = (compId: string, licks: any[]) => {
      setConfirmAction({
          title: `Purge ${compId}`,
          desc: `Delete entire track and all ${licks.length} components?`,
          action: async () => {
              setIsProcessing(true);
              const batch = writeBatch(db);
              licks.forEach(ax => batch.delete(doc(db, 'heritage_axioms', ax.id)));
              await batch.commit();
              setIsProcessing(false);
          }
      });
      setConfirmOpen(true);
  };

  const toggleTrackSelection = (compId: string) => {
      const next = new Set(selectedTrackGroups);
      if (next.has(compId)) next.delete(compId); else next.add(compId);
      setSelectedTrackGroups(next);
  };

  const selectAllFiltered = () => {
      if (selectedTrackGroups.size === groupedAxioms.length) setSelectedTrackGroups(new Set());
      else setSelectedTrackGroups(new Set(groupedAxioms.map(([id]) => id)));
  };

  const invertSelection = () => {
      const shownIds = groupedAxioms.map(([id]) => id);
      const next = new Set<string>();
      shownIds.forEach(id => { if (!selectedTrackGroups.has(id)) next.add(id); });
      setSelectedTrackGroups(next);
  };

  const handleWipeSelected = () => {
      if (selectedTrackGroups.size === 0) return;
      const trackCount = selectedTrackGroups.size;
      setConfirmAction({
          title: `WIPE SELECTED (${trackCount} tracks)`,
          desc: `CRITICAL: Permanently delete all axioms associated with the ${trackCount} selected tracks?`,
          action: async () => {
              setIsProcessing(true);
              try {
                  const selectedAxioms = groupedAxioms
                      .filter(([compId]) => selectedTrackGroups.has(compId))
                      .flatMap(([, licks]) => licks);
                  const CHUNK_SIZE = 450;
                  for (let i = 0; i < selectedAxioms.length; i += CHUNK_SIZE) {
                      const chunk = selectedAxioms.slice(i, i + CHUNK_SIZE);
                      const batch = writeBatch(db);
                      chunk.forEach(ax => batch.delete(doc(db, 'heritage_axioms', ax.id)));
                      await batch.commit();
                  }
                  setSelectedTrackGroups(new Set());
                  toast({ title: "Selective Purge Complete", description: `Wiped ${selectedAxioms.length} axioms from ${trackCount} tracks.` });
              } catch (e) {
                  toast({ variant: "destructive", title: "Batch Purge Failed" });
              } finally {
                  setIsProcessing(false);
              }
          }
      });
      setConfirmOpen(true);
  };

  const getSortedLicks = (licks: any[]) => {
      return [...licks].sort((a, b) => (a.barOffset || 0) - (b.barOffset || 0));
  };

  const handlePlayPause = useCallback(async () => {
      setIsPlaying(!isPlaying);
  }, [isPlaying, setIsPlaying]);

  const handleDeduplicateMasterpieces = async () => {
    if (!globalMasterpieces || globalMasterpieces.length === 0) return;
    setIsProcessing(true);
    try {
      const seen = new Set<string>();
      const duplicates: string[] = [];
      globalMasterpieces.forEach(m => {
        const key = `${m.seed}_${m.genre}_${m.mood}`;
        if (seen.has(key)) duplicates.push(m.id);
        else seen.add(key);
      });
      if (duplicates.length > 0) {
        const batch = writeBatch(db);
        duplicates.forEach(id => batch.delete(doc(db, 'masterpieces', id)));
        await batch.commit();
        toast({ title: "Duplicates Purged", description: `Removed ${duplicates.length} redundant entries.` });
      } else {
        toast({ title: "No Duplicates Found" });
      }
    } finally { setIsProcessing(false); }
  };

  const handleDeleteSelectedMasterpieces = async () => {
    if (selectedMpIds.size === 0) return;
    setConfirmAction({
      title: `Delete ${selectedMpIds.size} Masterpieces`,
      desc: "This action will permanently remove selected likes/finds from the global pool.",
      action: async () => {
        setIsProcessing(true);
        try {
          const batch = writeBatch(db);
          selectedMpIds.forEach(id => batch.delete(doc(db, 'masterpieces', id)));
          await batch.commit();
          setSelectedMpIds(new Set());
          toast({ title: "Selection Purged" });
        } finally { setIsProcessing(false); }
      }
    });
    setConfirmOpen(true);
  };

  const handleUpdateTrackMetadata = async (oldId: string, newId: string, newGenres: Genre[], newMoods: Mood[], newBpm: number, newKey: string, newScale: string, newTs: string, licks: any[]) => {
    setIsProcessing(true);
    try {
        const batch = writeBatch(db);
        const newCommonMoods = Array.from(new Set(newMoods.map(m => MOOD_TO_COMMON[m])));
        licks.forEach(ax => {
            batch.update(doc(db, 'heritage_axioms', ax.id), {
                compositionId: newId, genre: newGenres, mood: newMoods, commonMood: newCommonMoods,
                nativeBpm: newBpm, nativeKey: newKey, nativeScale: newScale, timeSignature: newTs
            });
        });
        await batch.commit();
        toast({ title: "Track Metadata Updated" });
    } finally { setIsProcessing(false); setEditingGroupId(null); }
  };

  const handleSaveAxiomEdits = async () => {
    if (!editAxiomData) return;
    setIsProcessing(true);
    try {
        const ref = doc(db, 'heritage_axioms', editAxiomData.id);
        const newMoods = Array.isArray(editAxiomData.mood) ? editAxiomData.mood : [editAxiomData.mood];
        const newCommons = Array.from(new Set(newMoods.map((m: Mood) => MOOD_TO_COMMON[m] || 'neutral')));
        await updateDoc(ref, { 
            role: editAxiomData.role, 
            narrative: editAxiomData.narrative, 
            vector: editAxiomData.vector, 
            mood: newMoods, 
            commonMood: newCommons, 
            nativeBpm: editAxiomData.nativeBpm ? parseInt(editAxiomData.nativeBpm) : null,
            nativeKey: editAxiomData.nativeKey || 'C',
            nativeScale: editAxiomData.nativeScale || 'dorian',
            preferredInstrument: editAxiomData.preferredInstrument || null,
            noteCount: editAxiomData.noteCount || 0,
            barOffset: editAxiomData.barOffset || 0,
            bars: editAxiomData.bars || 1
        });
        toast({ title: "Axiom Updated" }); setEditingAxiomId(null); setEditAxiomData(null);
    } catch (e) { toast({ variant: "destructive", title: "Update Failed" }); }
    finally { setIsProcessing(false); }
  };

  const handleExportTrack = (compId: string, licks: any[]) => {
      const cleanLicks = licks.map(({ id, timestamp, ...rest }) => ({ ...rest }));
      const blob = new Blob([JSON.stringify(cleanLicks, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `${compId.replace(/\s+/g, '_')}-axiom.json`; a.click(); URL.revokeObjectURL(url);
      toast({ title: "DNA Exported" });
  };

  const handlePushRootToCloud = async () => {
      setIsProcessing(true);
      try {
          // Placeholder for real action
          toast({ title: "Sync Triggered" });
      } finally { setIsProcessing(false); }
  };

  const handleUpdateDocContent = async () => {
      if (!viewingDocId || !editingDocContent) return;
      setIsProcessing(true);
      try {
          const docRef = doc(db, 'project_documents', viewingDocId);
          await updateDoc(docRef, { content: editingDocContent, timestamp: serverTimestamp() });
          toast({ title: "Manifest Updated" }); setViewingDocId(null);
      } finally { setIsProcessing(false); }
  };

  const handlePlayAxiom = async (axiom: any) => {
    if (playingAxiomId === axiom.id) { stopAllSounds(); setPlayingAxiomId(null); return; }
    if (!isInitialized) await initialize();
    stopAllSounds();
    const phrase = decompressCompactPhrase(axiom.phrase);
    if (phrase.length === 0) return;
    
    const minTick = Math.min(...phrase.map(n => n.t));
    const role = (axiom.role || 'melody').toLowerCase();
    let channel: any = 'melody';
    if (role === 'bass') channel = 'bass';
    else if (role.startsWith('drums')) channel = 'drums';
    else if (role.includes('piano')) channel = 'pianoAccompaniment';
    else if (role.includes('accomp')) channel = 'accompaniment';

    const instrument = resolveSemanticTimbre(axiom.preferredInstrument || (channel === 'bass' ? 'bass_jazz_warm' : 'organ_soft_jazz'), 0.5, channel);
    
    const events: FractalEvent[] = phrase.map(n => ({
        type: channel,
        note: (channel === 'bass' ? 31 : (channel === 'drums' ? 36 : 60)) + (DEGREE_TO_SEMITONE[n.deg] || 0),
        time: (n.t - minTick) * TICK_TO_BEAT,
        duration: n.d * TICK_TO_BEAT,
        weight: 0.8, technique: n.tech as any, dynamics: 'p', phrasing: 'legate'
    }));
    
    playRawEvents(events, { [channel]: instrument }, axiom.nativeBpm || 72);
    setPlayingAxiomId(axiom.id);
    
    const maxDuration = Math.max(...events.map(e => e.time + e.duration));
    setTimeout(() => {
        setPlayingAxiomId(prev => prev === axiom.id ? null : prev);
    }, (maxDuration + 1) * 1000);
  };

  // ───── MEMOS ─────

  const globalStats = useMemo(() => {
    if (!globalAxioms) return { total: 0, genres: {}, moods: {}, commonMoods: {} };
    return globalAxioms.reduce((acc, ax) => {
      acc.total++;
      const genres = Array.isArray(ax.genre) ? ax.genre : [ax.genre];
      const moods = Array.isArray(ax.mood) ? ax.mood : [ax.mood];
      const commons = Array.isArray(ax.commonMood) ? ax.commonMood : [ax.commonMood];
      genres.forEach(g => { acc.genres[g] = (acc.genres[g] || 0) + 1; });
      moods.forEach(m => { acc.moods[m] = (acc.moods[m] || 0) + 1; });
      commons.forEach(cm => { acc.commonMoods[cm] = (acc.commonMoods[cm] || 0) + 1; });
      return acc;
    }, { total: 0, genres: {} as Record<string, number>, moods: {} as Record<string, number>, commonMoods: {} as Record<string, number> });
  }, [globalAxioms]);

  const groupedAxioms = useMemo(() => {
    if (!globalAxioms) return [];
    const groups = globalAxioms.reduce((acc, ax) => {
      const id = ax.compositionId || "Unknown_Track";
      if (!acc[id]) acc[id] = [];
      acc[id].push(ax);
      return acc;
    }, {} as Record<string, any[]>);

    return Object.entries(groups)
      .filter(([id, licks]) => {
        const searchLower = explorerSearch.toLowerCase();
        const matchesName = id.toLowerCase().includes(searchLower);
        const matchesUid = licks.some(ax => ax.id.toLowerCase().includes(searchLower));
        const matchesSearch = matchesName || matchesUid;
        
        const firstLick = licks[0];
        const lickGenres = Array.isArray(firstLick.genre) ? firstLick.genre : [firstLick.genre];
        const lickMoods = Array.isArray(firstLick.mood) ? firstLick.mood : [firstLick.mood];
        const matchesGenre = selectedFilterGenres.length === 0 || selectedFilterGenres.some(g => lickGenres.includes(g));
        const matchesMood = selectedFilterMoods.length === 0 || selectedFilterMoods.some(m => lickMoods.includes(m));
        return matchesSearch && matchesGenre && matchesMood;
      })
      .sort(([a], [b]) => a.localeCompare(b));
  }, [globalAxioms, explorerSearch, selectedFilterGenres, selectedFilterMoods]);

  const radarData = useMemo(() => {
    if (!globalAxioms) return [];
    return Object.keys(DYNASTY_CONFIG).map(dynasty => {
        const relatedAxioms = globalAxioms.filter(ax => ax.tags?.includes(dynasty));
        const count = relatedAxioms.length;
        const vector = relatedAxioms.reduce((acc, ax) => {
            acc.t += ax.vector?.t || 0; acc.b += ax.vector?.b || 0; acc.e += ax.vector?.e || 0; acc.h += ax.vector?.h || 0;
            return acc;
        }, { t: 0, b: 0, e: 0, h: 0 });
        if (count > 0) { vector.t /= count; vector.b /= count; vector.e /= count; vector.h /= count; }
        return { id: dynasty, label: DYNASTY_CONFIG[dynasty].label, color: DYNASTY_CONFIG[dynasty].color, count, vector };
    }).sort((a, b) => b.count - a.count);
  }, [globalAxioms]);

  const masterpieceStats = useMemo(() => {
      if (!globalMasterpieces) return { total: 0, userLikes: 0, arbiterFinds: 0 };
      return globalMasterpieces.reduce((acc, m) => {
          acc.total++;
          if (m.origin === 'AI_Arbiter') acc.arbiterFinds++;
          else acc.userLikes++;
          return acc;
      }, { total: 0, userLikes: 0, arbiterFinds: 0 });
  }, [globalMasterpieces]);

  const processedMasterpieces = useMemo(() => {
    if (!globalMasterpieces) return [];
    let list = [...globalMasterpieces];
    if (mpFilterGenre !== 'all') list = list.filter(m => m.genre === mpFilterGenre);
    list.sort((a, b) => {
      const timeA = a.timestamp?.seconds || 0;
      const timeB = b.timestamp?.seconds || 0;
      return mpSortOrder === 'desc' ? timeB - timeA : timeA - timeB;
    });
    return list;
  }, [globalMasterpieces, mpFilterGenre, mpSortOrder]);

  const pulseLineData = useMemo(() => {
      if (!telemetryData) return [];
      return [...telemetryData].reverse().map(d => ({
          date: d.id.split('-').slice(1).join('.'), 
          total: d.total_hits || 0,
          new: d.new_users || 0,
          returning: d.returning_users || 0
      }));
  }, [telemetryData]);

  const pulseLocaleData = useMemo(() => {
      if (!telemetryData || telemetryData.length === 0) return [];
      const latest = telemetryData[0];
      if (!latest.locales) return [];
      return Object.entries(latest.locales).map(([label, value]) => ({ name: label, value })).sort((a,b) => (b.value as number) - (a.value as number));
  }, [telemetryData]);

  const filtersActive = explorerSearch || selectedFilterGenres.length > 0 || selectedFilterMoods.length > 0;

  return (
    <div className="max-w-6xl mx-auto w-full space-y-8 flex-grow flex flex-col">
      <header className="flex items-center justify-between shrink-0">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
             <h1 className="text-4xl font-bold tracking-tight text-primary flex items-center gap-3"><Database className="h-10 w-10" /> DNA Auditor</h1>
             <Badge className="bg-green-500/10 text-green-500 border-green-500/20 uppercase font-black px-2 py-1 flex items-center gap-1.5 shadow-sm">
                <ShieldCheck className="h-3.5 w-3.5" /> Root Access: Full Control
             </Badge>
          </div>
          <p className="text-muted-foreground uppercase text-[10px] font-black tracking-widest opacity-60">Masterforge Root Terminal | Ver 17.17</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => toast({ title: "Operation Restricted" })} className="gap-2 text-primary border-primary/30"><RefreshCw className="h-4 w-4" /> Sync Registry</Button>
          <Button variant="outline" size="sm" onClick={() => { stopAllSounds(); setPlayingAxiomId(null); }} className="gap-2 text-destructive border-destructive/50"><Square className="h-4 w-4" /> Stop Audition</Button>
          <Button variant="ghost" onClick={() => router.push('/home')} className="gap-2"><ArrowLeft className="h-4 w-4" /> Return</Button>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="bg-primary/5 border-primary/20 shadow-lg"><CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase opacity-70">Cloud DNA Pool</CardTitle></CardHeader><CardContent><div className="text-3xl font-black text-primary font-mono">{isDbLoading ? '---' : globalStats.total}</div></CardContent></Card>
          <Card className="bg-primary/5 border-primary/20 shadow-lg"><CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase opacity-70">Masterpieces</CardTitle></CardHeader><CardContent><div className="text-3xl font-black text-primary font-mono">{isMpiecesLoading ? '---' : masterpieceStats.total}</div></CardContent></Card>
          <Card className="bg-primary/5 border-primary/20 shadow-lg"><CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase opacity-70">Total Hits (Today)</CardTitle></CardHeader><CardContent><div className="text-3xl font-black text-primary font-mono">{isTelLoading ? '---' : (telemetryData?.[0]?.total_hits || 0)}</div></CardContent></Card>
          <Card className="bg-primary/5 border-primary/20 shadow-lg"><CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase opacity-70">System Health</CardTitle></CardHeader><CardContent><div className="flex items-center gap-2 text-[10px] font-black uppercase text-green-500">Nominal <Activity className="h-3 w-3" /></div></CardContent></Card>
      </div>

      <Tabs defaultValue="explore" className="flex-grow flex flex-col space-y-6">
        <TabsList className="grid grid-cols-6 h-12 bg-muted/30 p-1 border border-border/50 shrink-0">
          <TabsTrigger value="explore" className="text-xs font-bold uppercase tracking-wider">Explore DNA</TabsTrigger>
          <TabsTrigger value="pulse" className="text-xs font-bold uppercase tracking-wider text-green-500"><Zap className="h-3.5 w-3.5 mr-1.5" /> System Pulse</TabsTrigger>
          <TabsTrigger value="genetic" className="text-xs font-bold uppercase tracking-wider">Genetic Map</TabsTrigger>
          <TabsTrigger value="masterpieces" className="text-xs font-bold uppercase tracking-wider">Masterpieces</TabsTrigger>
          <TabsTrigger value="documents" className="text-xs font-bold uppercase tracking-wider">Manifest</TabsTrigger>
          <TabsTrigger value="inject" className="text-xs font-bold uppercase tracking-wider">Inject DNA</TabsTrigger>
        </TabsList>

        <TabsContent value="pulse" className="flex-grow space-y-6 m-0 flex flex-col overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-grow overflow-hidden">
                <Card className="lg:col-span-2 border-border/50 shadow-xl bg-card/50 flex flex-col overflow-hidden">
                    <CardHeader className="pb-2 shrink-0">
                        <CardTitle className="text-lg font-bold flex items-center gap-2 text-primary"><BarChart3 className="h-5 w-5" /> Visit Dynamics</CardTitle>
                        <CardDescription className="text-[10px] uppercase font-bold tracking-widest">Traffic flow over the last 30 days</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-grow p-6 pt-0">
                        {isTelLoading ? <div className="h-full flex items-center justify-center animate-pulse opacity-40">Scanning Pulse...</div> : (
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={pulseLineData}>
                                    <defs>
                                        <linearGradient id="colorTotal" x1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.3}/>
                                            <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ffffff10" />
                                    <XAxis dataKey="date" stroke="#ffffff40" fontSize={10} axisLine={false} tickLine={false} />
                                    <YAxis stroke="#ffffff40" fontSize={10} axisLine={false} tickLine={false} />
                                    <Tooltip contentStyle={{ backgroundColor: "#000", border: "1px solid #ffffff20", borderRadius: "8px", fontSize: "10px" }} />
                                    <Area type="monotone" dataKey="total" stroke="#8B5CF6" fillOpacity={1} fill="url(#colorTotal)" strokeWidth={3} />
                                    <Area type="monotone" dataKey="new" stroke="#10B981" fillOpacity={0} strokeWidth={2} strokeDasharray="5 5" />
                                </AreaChart>
                            </ResponsiveContainer>
                        )}
                    </CardContent>
                </Card>
                <Card className="border-border/50 shadow-xl bg-card/50 flex flex-col overflow-hidden">
                    <CardHeader className="pb-2 shrink-0">
                        <CardTitle className="text-lg font-bold flex items-center gap-2 text-primary"><PieChartIcon className="h-5 w-5" /> Regional Spread</CardTitle>
                        <CardDescription className="text-[10px] uppercase font-bold tracking-widest">Top Locales (Last 24h)</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-grow overflow-hidden flex flex-col">
                        <div className="h-48 shrink-0">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={pulseLocaleData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={60} paddingAngle={5}>
                                        {pulseLocaleData.map((entry, index) => <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />)}
                                    </Pie>
                                    <Tooltip />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                        <ScrollArea className="flex-grow px-4 mt-4">
                            <div className="space-y-2 pb-4">
                                {pulseLocaleData.map((loc, idx) => (
                                    <div key={loc.name} className="flex items-center justify-between py-1.5 border-b border-white/5 last:border-0">
                                        <div className="flex items-center gap-2">
                                            <div className="h-2 w-2 rounded-full" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                                            <span className="text-[10px] font-black uppercase">{loc.name}</span>
                                        </div>
                                        <span className="text-[10px] font-mono font-bold text-primary">{loc.value} hits</span>
                                    </div>
                                ))}
                            </div>
                        </ScrollArea>
                    </CardContent>
                </Card>
            </div>
        </TabsContent>

        <TabsContent value="explore" className="flex-grow flex flex-col overflow-hidden space-y-4 m-0">
          <Card className="border-border/50 shadow-xl bg-card/50 flex-grow flex flex-col overflow-hidden">
            <CardHeader className="pb-4 shrink-0">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                    <CardTitle className="text-lg font-bold flex items-center gap-2 text-primary"><Search className="h-5 w-5" /> Cloud Inventory</CardTitle>
                    <CardDescription className="text-[10px] uppercase font-bold tracking-widest">Axiom Search: Track Name or UID Match</CardDescription>
                </div>
                <div className="flex wrap items-center gap-2">
                  <Input placeholder="Search tracks or UIDs..." className="h-9 w-[240px] text-xs" value={explorerSearch} onChange={(e) => setFilterSearchText(e.target.value)} />
                  <MultiSelector options={AVAILABLE_GENRES} values={selectedFilterGenres} onValuesChange={setSelectedFilterGenres} placeholder="Genre" className="w-[120px]" />
                  <MultiSelector options={AVAILABLE_MOODS} values={selectedFilterMoods} onValuesChange={setSelectedFilterMoods} placeholder="Mood" className="w-[120px]" />
                  {selectedTrackGroups.size > 0 && (
                      <div className="flex gap-1 animate-in slide-in-from-right-2">
                        <Button variant="destructive" size="sm" onClick={handleWipeSelected} className="h-9 text-[10px] font-black uppercase"><Trash2 className="h-4 w-4 mr-1" /> Wipe ({selectedTrackGroups.size})</Button>
                      </div>
                  )}
                </div>
              </div>
              {groupedAxioms.length > 0 && (
                  <div className="flex items-center justify-between pt-2 px-1">
                      <div className="flex items-center gap-2">
                          <Button variant="ghost" size="sm" onClick={selectAllFiltered} className="h-7 text-[10px] uppercase font-black tracking-tighter gap-1.5"><Check className="h-3 w-3" /> Select Filtered</Button>
                          <Button variant="ghost" size="sm" onClick={invertSelection} className="h-7 text-[10px] uppercase font-black tracking-tighter gap-1.5"><RotateCcw className="h-3 w-3" /> Invert</Button>
                      </div>
                  </div>
              )}
            </CardHeader>
            <CardContent className="p-0 border-t flex-grow overflow-hidden relative">
              <ScrollArea className="h-full px-4 py-2">
                {isDbLoading ? <div className="py-20 text-center animate-pulse text-xs font-black uppercase tracking-widest">Scanning Repository...</div> : (
                  <Accordion type="multiple" className="space-y-2 pb-24">
                    {groupedAxioms.map(([compId, licks]) => (
                      <AccordionItem key={compId} value={compId} className="border border-border/50 rounded-lg overflow-hidden bg-background/30">
                        <div className="flex items-center justify-between py-3 px-4 bg-card/95 hover:bg-primary/5 transition-colors group">
                          <div className="flex items-center gap-4 flex-grow">
                            <Checkbox checked={selectedTrackGroups.has(compId)} onCheckedChange={() => toggleTrackSelection(compId)} />
                            <AccordionTrigger className="hover:no-underline p-0 border-none bg-transparent">
                              <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20 px-2 py-0.5 text-[10px] font-black">{licks.length}</Badge>
                            </AccordionTrigger>
                            {editingGroupId === compId ? (
                                <div className="flex flex-col gap-3 w-full max-w-2xl bg-background/80 p-4 rounded-lg border border-primary/20" onClick={(e) => e.stopPropagation()}>
                                    <div className="space-y-1.5"><Label className="text-[10px] uppercase font-black opacity-70">Track Name</Label><Input value={editNameValue} onChange={(e) => setEditNameValue(e.target.value)} className="h-8 text-sm" autoFocus /></div>
                                    <div className="grid grid-cols-2 gap-4"><div className="space-y-1.5"><Label className="text-[10px] uppercase font-black opacity-70">Genre</Label><MultiSelector options={AVAILABLE_GENRES} values={editGenreValue} onValuesChange={setEditGenreValue} placeholder="Select genres..." className="w-full" /></div><div className="space-y-1.5"><Label className="text-[10px] uppercase font-black opacity-70">Mood</Label><MultiSelector options={AVAILABLE_MOODS} values={editMoodValue} onValuesChange={setEditMoodValue} placeholder="Select moods..." className="w-full" /></div></div>
                                    <div className="grid grid-cols-3 gap-4"><div className="space-y-1.5"><Label className="text-[10px] uppercase font-black opacity-70">BPM</Label><Input value={editBpmValue} onChange={(e) => setEditBpmValue(e.target.value)} className="h-8 text-xs bg-background" /></div><div className="space-y-1.5"><Label className="text-[10px] uppercase font-black opacity-70">Key</Label><Select value={editKeyValue} onValueChange={setEditKeyValue}><SelectTrigger className="h-8 text-xs bg-background"><SelectValue /></SelectTrigger><SelectContent>{AVAILABLE_KEYS.map(k => <SelectItem key={k} value={k} className="text-xs">{k}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1.5"><Label className="text-[10px] uppercase font-black opacity-70">Scale</Label><Select value={editScaleValue} onValueChange={setEditScaleValue}><SelectTrigger className="h-8 text-xs bg-background"><SelectValue /></SelectTrigger><SelectContent>{AVAILABLE_SCALES.map(s => <SelectItem key={s} value={s} className="text-xs uppercase">{s}</SelectItem>)}</SelectContent></Select></div></div>
                                    <div className="flex items-center gap-2 pt-2"><Button size="sm" className="gap-2 font-black uppercase text-[10px]" onClick={() => handleUpdateTrackMetadata(compId, editNameValue, editGenreValue, editMoodValue, parseInt(editBpmValue) || 72, editKeyValue, editScaleValue, editTsValue, licks)}><Check className="h-3.5 w-3.5" /> Save Changes</Button><Button size="sm" variant="ghost" className="gap-2 font-black uppercase text-[10px]" onClick={() => setEditingGroupId(null)}><X className="h-3.5 w-3.5" /> Cancel</Button></div>
                                </div>
                            ) : (
                                <div className="flex-grow cursor-pointer" onClick={() => { setEditingGroupId(compId); setEditNameValue(compId); setEditGenreValue(Array.isArray(licks[0].genre) ? licks[0].genre : [licks[0].genre]); setEditMoodValue(Array.isArray(licks[0].mood) ? licks[0].mood : [licks[0].mood]); setEditBpmValue(String(licks[0].nativeBpm || 72)); setEditKeyValue(licks[0].nativeKey || "E"); setEditScaleValue(licks[0].nativeScale || "dorian"); setEditTsValue(licks[0].timeSignature || "4/4"); }}>
                                    <div className="text-sm font-black text-foreground group-hover:text-primary transition-colors flex items-center gap-2">{compId.replace(/_/g, ' ')} <Edit2 className="h-3 w-3" /></div>
                                    <div className="text-[9px] uppercase font-bold opacity-50">{(Array.isArray(licks[0].genre) ? licks[0].genre : [licks[0].genre]).join(', ')} | {(Array.isArray(licks[0].mood) ? licks[0].mood : [licks[0].mood]).join(', ')} | {licks[0].nativeKey} {licks[0].nativeScale}</div>
                                </div>
                            )}
                          </div>
                          <div className="flex gap-1 pr-2">
                             <Button variant="ghost" size="icon" onClick={() => handleRepairMetadata(compId, licks)} className="h-8 w-8 hover:text-amber-500"><Wrench className="h-4 w-4" /></Button>
                             <Button variant="ghost" size="icon" onClick={() => handleExportTrack(compId, licks)} className="h-8 w-8"><Download className="h-4 w-4" /></Button>
                             <Button variant="ghost" size="icon" onClick={() => handleDeleteTrack(compId, licks)} className="h-8 w-8 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
                          </div>
                        </div>
                        <AccordionContent className="p-0 bg-muted/10 border-t overflow-visible bg-background/20">
                            <table className="w-full text-left text-sm border-collapse min-w-[1000px]">
                                <thead className="bg-muted/50 border-b border-border/10">
                                    <tr className="text-[10px] uppercase font-black opacity-60">
                                        <th className="p-3 pl-12 w-32">UID (Hash)</th>
                                        <th className="p-3 w-32">Role</th>
                                        <th className="p-3 w-56">Preferred Instrument</th>
                                        <th className="p-3 w-32">Struct (O/B/N)</th>
                                        <th className="p-3">Narrative</th>
                                        <th className="p-3 text-right w-40">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/10">
                                  {licks.map((ax: any) => (
                                    <tr key={ax.id} className={cn("hover:bg-primary/5 transition-colors group/row", ax.ignored && "opacity-40")}>
                                      <td className="p-3 pl-12 font-mono text-[10px] opacity-70">
                                          {ax.id.split('_').pop()}
                                      </td>
                                      <td className="p-3">
                                        {editingAxiomId === ax.id ? (
                                            <Select value={editAxiomData.role} onValueChange={(v) => setEditAxiomData({...editAxiomData, role: v})}><SelectTrigger className="h-7 text-[10px] uppercase font-black px-2 bg-background"><SelectValue /></SelectTrigger><SelectContent>{ROLE_OPTIONS.map(r => <SelectItem key={r} value={r} className="text-[10px] uppercase font-black">{r}</SelectItem>)}</SelectContent></Select>
                                        ) : <Badge variant="outline" className="text-[9px] uppercase font-black px-1.5">{ax.role}</Badge>}
                                      </td>
                                      <td className="p-3">
                                        {editingAxiomId === ax.id ? (
                                            <Select value={editAxiomData.preferredInstrument || "none"} onValueChange={(v) => setEditAxiomData({...editAxiomData, preferredInstrument: v === "none" ? null : v})}>
                                              <SelectTrigger className="h-7 text-[10px] uppercase font-black px-2 bg-background w-full"><SelectValue /></SelectTrigger>
                                              <SelectContent className="max-h-[300px]">
                                                {INSTRUMENT_GROUPS.map((group) => (
                                                    <SelectGroup key={group.label}>
                                                        <SelectLabel className={cn("text-[9px] uppercase font-black px-2 py-1 mb-1 rounded-sm", group.color)}>
                                                            {group.label}
                                                        </SelectLabel>
                                                        {group.options.map(opt => (
                                                            <SelectItem key={opt} value={opt} className="text-[10px] font-black pl-4 uppercase">
                                                                {DISPLAY_NAMES[opt] || opt}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectGroup>
                                                ))}
                                              </SelectContent>
                                            </Select>
                                        ) : (
                                            ax.preferredInstrument ? (
                                                <Badge variant="secondary" className="bg-cyan-500/10 text-cyan-500 border-cyan-500/20 text-[9px] font-black uppercase px-2">
                                                    {DISPLAY_NAMES[ax.preferredInstrument] || ax.preferredInstrument.toUpperCase()}
                                                </Badge>
                                            ) : <span className="text-[9px] font-black uppercase opacity-30">Blueprint Default</span>
                                        )}
                                      </td>
                                      <td className="p-3 font-mono text-[10px] opacity-60">
                                         {editingAxiomId === ax.id ? (
                                            <div className="flex gap-1">
                                                <Input type="number" value={editAxiomData.barOffset || 0} onChange={e => setEditAxiomData({...editAxiomData, barOffset: parseInt(e.target.value)})} className="h-7 w-10 text-[9px] p-1" title="Offset" />
                                                <Input type="number" value={editAxiomData.bars || 1} onChange={e => setEditAxiomData({...editAxiomData, bars: parseInt(e.target.value)})} className="h-7 w-10 text-[9px] p-1" title="Bars" />
                                                <Input type="number" value={editAxiomData.noteCount || 0} onChange={e => setEditAxiomData({...editAxiomData, noteCount: parseInt(e.target.value)})} className="h-7 w-10 text-[9px] p-1" title="Note Count" />
                                            </div>
                                         ) : (
                                            <span>O:{ax.barOffset || 0} / B:{ax.bars || 1} / N:{ax.noteCount || 0}</span>
                                         )}
                                      </td>
                                      <td className="p-3 text-xs italic text-muted-foreground">
                                         {editingAxiomId === ax.id ? <Input value={editAxiomData.narrative} onChange={e => setEditAxiomData({...editAxiomData, narrative: e.target.value})} className="h-7 text-xs w-full" /> : <div className="line-clamp-1">{ax.narrative}</div>}
                                      </td>
                                      <td className="p-3 text-right">
                                        <div className="flex justify-end gap-1">
                                          {editingAxiomId === ax.id ? (
                                              <>
                                                <Button size="icon" variant="ghost" onClick={handleSaveAxiomEdits} className="h-7 w-7 text-primary" disabled={isProcessing}><Check className="h-4 w-4" /></Button>
                                                <Button size="icon" variant="ghost" onClick={() => { setEditingAxiomId(null); setEditAxiomData(null); }} className="h-7 w-7 text-muted-foreground"><X className="h-4 w-4" /></Button>
                                              </>
                                          ) : (
                                              <>
                                                <Button size="icon" variant="ghost" className="h-7 w-7 text-primary" onClick={() => { setEditingAxiomId(ax.id); setEditAxiomData({...ax}); }}><Edit2 className="h-3.5 w-3.5" /></Button>
                                                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handlePlayAxiom(ax)}>{playingAxiomId === ax.id ? <Square className="h-3.5 w-3.5 fill-current text-destructive animate-pulse" /> : <Play className="h-3.5 w-3.5 fill-current" />}</Button>
                                                <Button size="icon" variant="ghost" onClick={() => handleToggleIgnore(ax)} className={cn("h-7 w-7", ax.ignored ? "text-destructive" : "text-muted-foreground")}>{ax.ignored ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</Button>
                                                <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => handleDeleteAxiom(ax.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                                              </>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                            </table>
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                )}
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pulse" className="flex-grow space-y-6 m-0 flex flex-col overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-grow overflow-hidden">
                <Card className="lg:col-span-2 border-border/50 shadow-xl bg-card/50 flex flex-col overflow-hidden">
                    <CardHeader className="pb-2 shrink-0">
                        <CardTitle className="text-lg font-bold flex items-center gap-2 text-primary"><BarChart3 className="h-5 w-5" /> Visit Dynamics</CardTitle>
                        <CardDescription className="text-[10px] uppercase font-bold tracking-widest">Traffic flow over the last 30 days</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-grow p-6 pt-0">
                        {isTelLoading ? <div className="h-full flex items-center justify-center animate-pulse opacity-40">Scanning Pulse...</div> : (
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={pulseLineData}>
                                    <defs>
                                        <linearGradient id="colorTotal" x1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.3}/>
                                            <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ffffff10" />
                                    <XAxis dataKey="date" stroke="#ffffff40" fontSize={10} axisLine={false} tickLine={false} />
                                    <YAxis stroke="#ffffff40" fontSize={10} axisLine={false} tickLine={false} />
                                    <Tooltip contentStyle={{ backgroundColor: "#000", border: "1px solid #ffffff20", borderRadius: "8px", fontSize: "10px" }} />
                                    <Area type="monotone" dataKey="total" stroke="#8B5CF6" fillOpacity={1} fill="url(#colorTotal)" strokeWidth={3} />
                                    <Area type="monotone" dataKey="new" stroke="#10B981" fillOpacity={0} strokeWidth={2} strokeDasharray="5 5" />
                                </AreaChart>
                            </ResponsiveContainer>
                        )}
                    </CardContent>
                </Card>
                <Card className="border-border/50 shadow-xl bg-card/50 flex flex-col overflow-hidden">
                    <CardHeader className="pb-2 shrink-0">
                        <CardTitle className="text-lg font-bold flex items-center gap-2 text-primary"><PieChartIcon className="h-5 w-5" /> Regional Spread</CardTitle>
                        <CardDescription className="text-[10px] uppercase font-bold tracking-widest">Top Locales (Last 24h)</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-grow overflow-hidden flex flex-col">
                        <div className="h-48 shrink-0">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={pulseLocaleData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={60} paddingAngle={5}>
                                        {pulseLocaleData.map((entry, index) => <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />)}
                                    </Pie>
                                    <Tooltip />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                        <ScrollArea className="flex-grow px-4 mt-4">
                            <div className="space-y-2 pb-4">
                                {pulseLocaleData.map((loc, idx) => (
                                    <div key={loc.name} className="flex items-center justify-between py-1.5 border-b border-white/5 last:border-0">
                                        <div className="flex items-center gap-2">
                                            <div className="h-2 w-2 rounded-full" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                                            <span className="text-[10px] font-black uppercase">{loc.name}</span>
                                        </div>
                                        <span className="text-[10px] font-mono font-bold text-primary">{loc.value} hits</span>
                                    </div>
                                ))}
                            </div>
                        </ScrollArea>
                    </CardContent>
                </Card>
            </div>
        </TabsContent>

        <TabsContent value="genetic" className="flex-grow space-y-6 m-0 overflow-hidden flex flex-col">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-grow overflow-hidden">
                <Card className="lg:col-span-2 border-border/50 shadow-xl bg-card/50 flex flex-col overflow-hidden">
                    <CardHeader className="pb-2 shrink-0">
                        <CardTitle className="text-lg font-bold flex items-center gap-2 text-primary"><TrendingUp className="h-5 w-5" /> Genetic Spectrum</CardTitle>
                    </CardHeader>
                    <CardContent className="flex-grow p-4 pt-0">
                        <ResponsiveContainer width="100%" height="100%">
                            <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                                <PolarGrid stroke="hsl(var(--muted-foreground))" opacity={0.3} />
                                <PolarAngleAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10, fontWeight: 900 }} />
                                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                                {radarData.map(dyn => (dyn.count > 0 && (<Radar key={dyn.id} name={dyn.label} dataKey="vector.t" stroke={dyn.color} fill={dyn.color} fillOpacity={0.15} strokeWidth={2} />)))}
                                <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", borderRadius: "8px", fontSize: "10px" }} />
                                <Legend iconType="circle" wrapperStyle={{ fontSize: '10px', fontWeight: 900, textTransform: 'uppercase' }} />
                            </RadarChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>
                <Card className="border-border/50 shadow-xl bg-card/50 flex flex-col overflow-hidden">
                    <CardHeader className="pb-2 shrink-0">
                        <CardTitle className="text-xs font-black uppercase tracking-tighter text-muted-foreground">Genotype Distribution</CardTitle>
                    </CardHeader>
                    <CardContent className="flex-grow overflow-hidden"><ScrollArea className="h-full px-4"><div className="space-y-3 pb-4">{radarData.map(dyn => (<div key={dyn.id} className="space-y-1"><div className="flex items-center justify-between"><div className="flex items-center gap-2"><div className="h-2 w-2 rounded-full" style={{ backgroundColor: dyn.color }} /><span className="text-[10px] font-black uppercase">{dyn.label}</span></div><span className="text-[10px] font-mono opacity-60">{dyn.count}</span></div><Progress value={(dyn.count / (globalStats.total || 1)) * 100} className="h-1 bg-muted" style={{ "--progress-color": dyn.color } as any} /></div>))}</div></ScrollArea></CardContent>
                </Card>
            </div>
        </TabsContent>

        <TabsContent value="masterpieces" className="flex-grow m-0 overflow-hidden flex flex-col">
          <Card className="border-border/50 shadow-xl bg-card/50 flex-grow overflow-hidden flex flex-col">
              <CardHeader className="shrink-0 space-y-4">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <CardTitle className="text-lg font-bold flex items-center gap-2 text-primary"><Heart className="h-5 w-5" /> Masterpieces Collection</CardTitle>
                        <CardDescription className="text-[10px] uppercase font-black opacity-50 tracking-widest">Global Genetic Memory Pool: {processedMasterpieces.length} Entries</CardDescription>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                          <Select value={mpFilterGenre} onValueChange={(v) => setMpFilterGenre(v as any)}>
                              <SelectTrigger className="h-9 w-[140px] text-[10px] font-black uppercase bg-background/50 border-primary/10">
                                  <ListFilter className="h-3.5 w-3.5 mr-2 opacity-50" />
                                  <SelectValue placeholder="Genre" />
                              </SelectTrigger>
                              <SelectContent>
                                  <SelectItem value="all" className="text-[10px] font-black uppercase">All Genres</SelectItem>
                                  {AVAILABLE_GENRES.map(g => <SelectItem key={g} value={g} className="text-[10px] font-black uppercase">{g}</SelectItem>)}
                              </SelectContent>
                          </Select>
                          
                          <button 
                            title="Sort by Date" className="h-9 w-9 flex items-center justify-center rounded border border-primary/10 bg-background/50 hover:bg-muted transition-colors"
                            onClick={() => setMpSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
                          >
                              <ArrowUpDown className={cn("h-4 w-4 transition-transform", mpSortOrder === 'asc' && "rotate-180")} />
                          </button>

                          <div className="w-[1px] h-6 bg-white/10 mx-1" />

                          <Button 
                            variant="outline" size="sm" onClick={handleDeduplicateMasterpieces} disabled={isProcessing}
                            className="h-9 text-[10px] font-black uppercase text-amber-500 border-amber-500/20 hover:bg-amber-500/10 gap-1.5"
                          >
                              <CopyX className="h-3.5 w-3.5" /> Purge Duplicates
                          </Button>

                          {selectedMpIds.size > 0 && (
                            <Button 
                              variant="destructive" size="sm" onClick={handleDeleteSelectedMasterpieces} disabled={isProcessing}
                              className="h-9 text-[10px] font-black uppercase animate-in slide-in-from-right-2"
                            >
                                <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Wipe ({selectedMpIds.size})
                            </Button>
                          )}
                      </div>
                  </div>
                  <div className="flex items-center gap-3 pt-2 border-t border-primary/5">
                      <div className="flex items-center space-x-2">
                        <Checkbox 
                            id="sel-all-mp" 
                            checked={selectedMpIds.size === processedMasterpieces.length && processedMasterpieces.length > 0} 
                            onCheckedChange={(c) => {
                                if (c) setSelectedMpIds(new Set(processedMasterpieces.map(m => m.id)));
                                else setSelectedMpIds(new Set());
                            }}
                        />
                        <Label htmlFor="sel-all-mp" className="text-[9px] font-black uppercase opacity-40 cursor-pointer">Select All Filtered</Label>
                      </div>
                  </div>
              </CardHeader>
              <CardContent className="flex-grow overflow-hidden p-6 pt-2">
                <ScrollArea className="h-full">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 p-1 pb-20">
                  {isMpiecesLoading ? (
                      <div className="col-span-full py-20 text-center animate-pulse uppercase text-xs font-black opacity-30">Accessing Masterpieces...</div>
                  ) : processedMasterpieces.length === 0 ? (
                      <div className="col-span-full py-20 text-center uppercase text-xs font-black opacity-20">No matching masterpieces found</div>
                  ) : processedMasterpieces.map((m: any) => (
                    <Card 
                      key={m.id} 
                      className={cn(
                        "bg-background/40 border-border/50 p-4 space-y-3 group relative hover:border-primary/40 transition-all",
                        selectedMpIds.has(m.id) && "ring-2 ring-primary border-primary/60 bg-primary/5"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <Badge variant="outline" className="text-[9px] font-black uppercase text-primary border-primary/20">{m.genre}</Badge>
                        <Checkbox 
                            checked={selectedMpIds.has(m.id)} 
                            onCheckedChange={() => {
                                const n = new Set(selectedMpIds);
                                if (n.has(m.id)) n.delete(m.id); else n.add(m.id);
                                setSelectedMpIds(n);
                            }}
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="text-xs font-black uppercase truncate">{m.mood}</div>
                        <div className="text-[10px] font-mono opacity-50">Seed: {m.seed} | BPM: {m.bpm}</div>
                        <div className="text-[8px] font-mono opacity-30 uppercase">{new Date(m.timestamp?.seconds * 1000).toLocaleDateString()}</div>
                      </div>
                      <Button variant="ghost" size="icon" className="absolute bottom-2 right-2 h-6 w-6 text-destructive opacity-0 group-hover:opacity-100" onClick={() => deleteDocumentNonBlocking(doc(db, 'masterpieces', m.id))}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </Card>
                  ))}</div>
                </ScrollArea>
              </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="documents" className="flex-grow flex flex-col overflow-hidden space-y-4 m-0">
          <Card className="border-border/50 shadow-xl bg-card/50 flex-grow flex flex-col overflow-hidden">
            <CardHeader className="pb-4 shrink-0">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <CardTitle className="text-lg font-bold flex items-center gap-2 text-primary"><FileText className="h-5 w-5" /> Project Root Manifests</CardTitle>
                </div>
                <div className="flex items-center gap-2">
                  <Button onClick={handlePushRootToCloud} disabled={isProcessing} className="bg-primary hover:bg-primary/90 font-black h-10 px-6 shadow-lg uppercase tracking-wider gap-2">
                    <CloudLightning className={cn("h-4 w-4", isProcessing && "animate-pulse")} /> Sync Manifests
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0 border-t flex-grow overflow-hidden">
              <ScrollArea className="h-full">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-muted/50 text-[10px] uppercase font-black opacity-60 sticky top-0 z-10 border-b">
                    <tr>
                      <th className="p-4 pl-8">Manifest File</th>
                      <th className="p-4">Category</th>
                      <th className="p-4 text-center">Version</th>
                      <th className="p-4 text-right pr-8">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/20">
                    {[...(projectDocs || [])].sort((a,b) => a.filename.localeCompare(b.filename)).map((d: any) => (
                      <tr key={d.id} className="hover:bg-primary/5 transition-colors group">
                        <td className="p-4 pl-8"><div className="flex items-center gap-3"><FileText className="h-4 w-4 text-primary opacity-70" /><span className="font-bold">{d.filename}</span></div></td>
                        <td className="p-4"><Badge variant="outline" className="text-[9px] uppercase font-black">{d.category || 'general'}</Badge></td>
                        <td className="p-4 text-center font-mono text-[10px] opacity-60">v{d.version || '1.0'}</td>
                        <td className="p-4 text-right pr-8">
                          <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-primary" onClick={() => { setViewingDocId(d.id); setEditingDocContent(d.content); }}><Edit2 className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => deleteDocumentNonBlocking(doc(db, 'project_documents', d.id))}><Trash2 className="h-4 w-4" /></Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="inject" className="flex-grow flex flex-col overflow-hidden space-y-6 m-0">
          <div className="flex wrap items-center gap-4 bg-muted/20 p-6 rounded-xl border border-border/50 shrink-0">
            <input type="file" ref={fileInputRef} onChange={handleFileSelect} className="hidden" />
            <Button onClick={() => fileInputRef.current?.click()} disabled={isProcessing} className="bg-primary hover:bg-primary/90 font-black h-12 px-8 shadow-lg uppercase tracking-wider"><Upload className="mr-3 h-5 w-5" /> Load Local DNA</Button>
            <div className="flex items-center gap-3 pl-6 border-l border-border/50"><Label htmlFor="genre-inject" className="text-[10px] uppercase font-black text-muted-foreground tracking-widest">Target Genres:</Label><MultiSelector options={AVAILABLE_GENRES} values={selectedGenre} onValuesChange={setSelectedGenre} placeholder="Select genres..." className="w-[240px] h-10 font-bold" /></div>
          </div>
          {stagedAxioms.length > 0 && (
            <Card className="border-primary/30 shadow-2xl overflow-hidden flex-grow flex flex-col m-0">
              <CardHeader className="bg-primary/5 border-b flex flex-row items-center justify-between py-4 shrink-0">
                <div><CardTitle className="text-xl font-bold flex items-center gap-2"><Wind className="h-6 w-6 text-primary" /> Staging Buffer: {currentFileName}</CardTitle></div>
                <div className="flex gap-3"><Button variant="ghost" size="sm" onClick={() => setStagedAxioms([])} className="text-muted-foreground uppercase text-[10px] font-bold">Clear Buffer</Button><Button onClick={handleCommitSelection} disabled={isProcessing || selectedIds.size === 0} className="gap-3 font-black uppercase tracking-widest px-8 h-11"><Check className={cn("h-5 w-5", isProcessing && "animate-spin")} />Inject {selectedIds.size} Axioms</Button></div>
              </CardHeader>
              <CardContent className="p-0 flex-grow overflow-hidden">
                  <ScrollArea className="h-full">
                      <table className="w-full text-left text-sm border-collapse">
                          <thead className="bg-muted sticky top-0 z-10 text-[10px] uppercase font-black border-b border-border/20">
                              <tr><th className="p-4 w-12 text-center"><Checkbox checked={selectedIds.size === stagedAxioms.length} onCheckedChange={c => { if(c) setSelectedIds(new Set(stagedAxioms.map(a => a.id))); else setSelectedIds(new Set()); }} /></th><th className="p-4">Source</th><th className="p-4">Role</th><th className="p-4">Struct</th><th className="p-4 text-right w-24">Preview</th></tr>
                          </thead>
                          <tbody className="divide-y divide-border/10">
                              {getSortedLicks(stagedAxioms).map(ax => (
                                  <tr key={ax.id} className="hover:bg-primary/5 transition-colors group">
                                      <td className="p-4 text-center"><Checkbox checked={selectedIds.has(ax.id)} onCheckedChange={() => { const n = new Set(selectedIds); if (n.has(ax.id)) n.delete(ax.id); else n.add(ax.id); setSelectedIds(n); }} /></td>
                                      <td className="p-4 font-bold text-primary text-[11px] uppercase tracking-tight">{ax.compositionId}</td>
                                      <td className="p-4"><Badge variant="outline" className="text-[9px] uppercase font-black">{ax.role}</Badge></td>
                                      <td className="p-4 text-[10px] font-mono opacity-60">O:{ax.barOffset} / B:{ax.bars} / N:{ax.noteCount}</td>
                                      <td className="p-4 text-right"><Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => handlePlayAxiom(ax)}>{playingAxiomId === ax.id ? <Square className="h-4 w-4 fill-current text-destructive" /> : <Play className="h-4 w-4 fill-current" />}</Button></td>
                                  </tr>
                              ))}
                          </tbody>
                      </table>
                  </ScrollArea>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="border-primary/20 bg-card">
          <AlertDialogHeader>
              <AlertDialogTitle className="text-primary font-black uppercase tracking-tight">{confirmConfig?.title || "Confirm Execution"}</AlertDialogTitle>
              <AlertDialogDescription className="text-muted-foreground font-bold">{confirmConfig?.desc || "This action is critical and permanent."}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel className="uppercase text-[10px] font-black">Abort</AlertDialogCancel><AlertDialogAction onClick={() => { confirmConfig?.action(); setConfirmOpen(false); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90 uppercase text-[10px] font-black">Execute Purge</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!viewingDocId} onOpenChange={(open) => !open && setViewingDocId(null)}>
          <DialogContent className="max-w-4xl h-[80vh] flex flex-col border-primary/20 bg-card shadow-2xl">
              <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-primary font-black uppercase tracking-tight text-xl"><FileText className="h-6 w-6" /> Manifest Editor</DialogTitle>
              </DialogHeader>
              <div className="flex-grow overflow-hidden mt-4 bg-background/30 rounded-lg p-1"><Textarea value={editingDocContent} onChange={(e) => setEditingDocContent(e.target.value)} className="h-full font-mono text-[13px] leading-relaxed bg-transparent resize-none p-4" /></div>
              <DialogFooter className="pt-4 border-t border-primary/10 flex flex-row justify-between items-center w-full"><div className="text-[10px] uppercase font-black opacity-40">Sync: Firestore Overwrite</div><div className="flex gap-2"><Button variant="ghost" onClick={() => setViewingDocId(null)} className="uppercase text-[10px] font-black h-10 px-6">Cancel</Button><Button onClick={handleUpdateDocContent} disabled={isProcessing} className="gap-2 uppercase text-[10px] font-black h-10 px-8 shadow-xl bg-primary hover:bg-primary/90"><Check className="h-4 w-4" /> Push Changes to Cloud</Button></div></DialogFooter>
          </DialogContent>
      </Dialog>
    </div>
  );
}

function Gatekeeper({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);
  const [idInput, setIdInput] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_ACCESS_KEY);
    if (saved === "true") {
        setIsAuthorized(true);
        if (auth && !auth.currentUser) initiateAnonymousSignIn(auth);
    } else {
        setIsAuthorized(false);
    }
  }, [auth]);

  const handleLogin = async () => {
    if (idInput === ROOT_OPERATOR_ID && keyInput === ROOT_MASTER_KEY) {
      setLoading(true);
      try {
          if (auth && !auth.currentUser) await initiateAnonymousSignIn(auth);
          localStorage.setItem(STORAGE_ACCESS_KEY, "true");
          setIsAuthorized(true);
          setError(false);
      } finally { setLoading(false); }
    } else {
      setError(true);
      setKeyInput("");
    }
  };

  if (isAuthorized === null) return null;

  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 font-body overflow-hidden">
        <Card className="w-full max-w-sm border-primary/20 bg-card shadow-2xl overflow-hidden relative">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-accent animate-pulse" />
          <CardHeader className="bg-primary/5 border-b border-primary/10 text-center space-y-2 py-8">
            <div className="mx-auto bg-primary/10 h-16 w-16 rounded-full flex items-center justify-center text-primary mb-2 shadow-inner"><Lock className="h-8 w-8" /></div>
            <CardTitle className="text-2xl font-black uppercase tracking-tighter">DNA Auditor</CardTitle>
            <CardDescription className="text-[10px] uppercase font-black opacity-60 tracking-[0.3em]">Masterforge Root Terminal</CardDescription>
          </CardHeader>
          <CardContent className="p-8 space-y-6">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-[9px] font-black uppercase opacity-40 ml-1 tracking-widest">Operator ID</Label>
                <Input value={idInput} onChange={(e) => setIdInput(e.target.value)} placeholder="ID..." className="h-10 bg-background/50 text-xs border-primary/10" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[9px] font-black uppercase opacity-40 ml-1 tracking-widest">Master Key</Label>
                <Input type="password" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleLogin()} placeholder="••••••••" className={cn("h-10 bg-background/50 text-sm border-primary/10 text-center tracking-[0.4em]", error && "border-destructive")} />
              </div>
              {error && <p className="text-[9px] text-destructive font-black uppercase text-center mt-3 animate-bounce">Access Denied: Terminal Locked</p>}
            </div>
          </CardContent>
          <CardFooter className="p-8 pt-0">
            <Button onClick={handleLogin} disabled={loading} className="w-full h-12 font-black uppercase tracking-[0.2em] shadow-xl">
               {loading ? "Establishing Link..." : "Establish Link"} <UserCheck className="ml-2 h-4 w-4" />
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }
  return <>{children}</>;
}

export default function HypercubeDashboard() {
    return (
        <div className="min-h-screen bg-background p-4 sm:p-8 font-body overflow-x-hidden flex flex-col selection:bg-primary/30">
            <Gatekeeper>
                <AuditorContent />
            </Gatekeeper>
        </div>
    );
}
