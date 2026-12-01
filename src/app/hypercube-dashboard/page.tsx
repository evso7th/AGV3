/**
 * @fileOverview DNA Auditor V7.2.1 — "Relative Import Protocol".
 * #ЗАЧЕМ: ПЛАН №1280. Исправление пауз через Relative Tick Normalization при импорте.
 */

'use client';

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
  Activity,
  Navigation,
  Volume2,
  Lock,
  Unlock,
  Plus,
  RefreshCw,
  FileText,
  UserCheck,
  ShieldCheck,
  Layers,
  Wrench,
  AlertCircle,
  CloudLightning,
  UploadCloud,
  ClipboardCheck,
  Zap,
  BarChart3,
  PieChart as PieChartIcon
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
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  Legend as RechartsLegend,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area
} from 'recharts';
import { useFirestore, useCollection, useMemoFirebase, deleteDocumentNonBlocking, useUser, useAuth } from '@/firebase';
import { collection, doc, writeBatch, query, updateDoc, serverTimestamp, limit, orderBy } from 'firebase/firestore';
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

// ───── ROOT ACCESS CONSTANTS ─────
const ROOT_OPERATOR_ID = "ER24LvlifBafiYPf5sLRkYW0aUD3";
const ROOT_MASTER_KEY = "96dmhwmnfgn";
const STORAGE_ACCESS_KEY = "AG_ROOT_ACCESS_V6.9.1";

const AVAILABLE_GENRES: Genre[] = [
  'ambient', 'blues', 'psybient', 'progressive', 'rock', 'house', 'rnb', 'ballad', 'reggae', 'celtic', 'foundry'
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

const INSTRUMENT_GROUPS = [
  { label: 'Acoustic Guitars', color: 'bg-orange-500/10 text-orange-400', options: ['blackAcoustic', 'guitarChords'] },
  { label: 'Electric Guitars', color: 'bg-blue-500/10 text-blue-400', options: ['telecaster', 'darkTelecaster', 'guitar_shineOn', 'guitar_muffLead', 'reggae_guitar', 'cs80'] },
  { label: 'Dynamic Leads & Hybrids', color: 'bg-cyan-500/10 text-cyan-400', options: ['dynamic_lead', 'dynamic_hybrid_1', 'dynamic_hybrid_2', 'dynamic_black_shine'] },
  { label: 'Bass Section', color: 'bg-red-500/10 text-red-400', options: ['bass_jazz_warm', 'bass_jazz_fretless', 'bass_blues', 'bass_ambient', 'bass_ambient_dark', 'bass_trance_acid', 'bass_reggae', 'bass_dub', 'bass_house', 'bass_808', 'bass_deep_house', 'bass_rock_pick', 'bass_slap', 'bass_cs80'] },
  { label: 'Organs', color: 'bg-yellow-500/10 text-yellow-500', options: ['dynamicOrgan', 'organ', 'organ_soft_jazz', 'organ_jimmy_smith', 'organ_prog', 'reggae_organ'] },
  { label: 'Atmospheric Pads', color: 'bg-purple-500/10 text-purple-400', options: ['dynamicPad', 'synth', 'synth_ambient_pad_lush', 'synth_cave_pad', 'mellotron'] },
  { label: 'Piano & Keys', color: 'bg-emerald-500/10 text-emerald-400', options: ['piano', 'ep_rhodes_warm', 'dynamic_piano_dual'] },
  { label: 'Others', color: 'bg-gray-500/10 text-gray-400', options: ['theremin', 'violin', 'flute', 'none'] }
];

const DISPLAY_NAMES: Record<string, string> = {
    'guitar': 'Dynamic Guitar', 'telecaster': 'Telecaster Clean', 'blackAcoustic': 'Black Acoustic', 'darkTelecaster': 'Dark Telecaster', 'cs80': 'CS-80 / Vangelis', 'guitar_shineOn': 'Shine On Lead', 'guitar_muffLead': 'Muff Lead', 'reggae_guitar': 'Roots Skank Guitar', 'organ': 'Cathedral Organ', 'organ_soft_jazz': 'Soft Jazz Organ', 'organ_jimmy_smith': 'Jimmy Smith B3', 'organ_prog': 'Prog Rock B3', 'reggae_organ': 'Roots Bubbler B3', 'dynamicOrgan': '⚡ DYNAMIC ORGAN', 'synth': 'Emerald Pad', 'synth_ambient_pad_lush': 'Lush Pad', 'synth_cave_pad': 'Cave Pad (Dark)', 'dynamicPad': '⚡ DYNAMIC PAD', 'theremin': 'Vocal Theremin', 'mellotron': 'Majestic Strings', 'violin': 'Solo Violin', 'flute': 'Silver Flute', 'piano': 'Rhodes EPiano', 'bass_jazz_warm': 'Warm Jazz Bass', 'cyber_blues': 'CYBER BLUES', 'guitarChords': 'Telecaster Chords', 'yamahaChords': 'Yamaha Acoustic Chords'
};

const CHART_COLORS = ['#8B5CF6', '#A78BFA', '#C4B5FD', '#DDD6FE', '#EDE9FE'];

function MultiSelector<T extends string>({ options, values, onValuesChange, placeholder, className }: { options: T[], values: T[], onValuesChange: (vals: T[]) => void, placeholder: string, className?: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={cn("h-8 text-xs bg-background justify-between font-normal", className)}>
          <span className="truncate pr-4">{values.length > 0 ? values.join(", ") : placeholder}</span>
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

function AuditorContent() {
  const db = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { isInitialized, initialize, playRawEvents, stopAllSounds } = useAudioEngine();
  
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
    return Object.entries(groups).filter(([id, licks]) => {
        const searchLower = explorerSearch.toLowerCase();
        const matchesTrackName = id.toLowerCase().includes(searchLower);
        const matchesAnyAxiomId = licks.some(ax => ax.id.toLowerCase().includes(searchLower));
        const matchesSearch = matchesTrackName || matchesAnyAxiomId;
        const firstLick = licks[0];
        const lickGenres = Array.isArray(firstLick.genre) ? firstLick.genre : [firstLick.genre];
        const lickMoods = Array.isArray(firstLick.mood) ? firstLick.mood : [firstLick.mood];
        const matchesGenre = selectedFilterGenres.length === 0 || selectedFilterGenres.some(g => lickGenres.includes(g));
        const matchesMood = selectedFilterMoods.length === 0 || selectedFilterMoods.some(m => lickMoods.includes(m));
        return matchesSearch && matchesGenre && matchesMood;
    }).sort(([a], [b]) => a.localeCompare(b));
  }, [globalAxioms, explorerSearch, selectedFilterGenres, selectedFilterMoods]);

  const pulseLineData = useMemo(() => {
      if (!telemetryData) return [];
      return [...telemetryData].reverse().map(d => ({ date: d.id.split('-').slice(1).join('.'), total: d.total_hits || 0, new: d.new_users || 0, returning: d.returning_users || 0 }));
  }, [telemetryData]);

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

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    setStagedAxioms([]); setSelectedIds(new Set());
    const cleanFileName = file.name.replace(/\.[^/.]+$/, "").replace(/-axiom.*$/, "").trim();
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        let flattened: any[] = [];
        const processAxiom = (ax: any, idx: number, compId: string) => {
            const role = (ax.role || 'melody').toLowerCase();
            const phrase = repairLegacyPhrase(ax.phrase || []);
            let minT = Infinity;
            for(let i=0; i<phrase.length; i+=4) if(phrase[i] < minT) minT = phrase[i];
            if(minT !== Infinity && minT > 0) {
                const barShift = Math.floor(minT / TICKS_PER_BAR);
                for(let i=0; i<phrase.length; i+=4) phrase[i] -= minT;
                ax.barOffset = (ax.barOffset || 0) + barShift;
            }
            let maxTick = 0;
            for(let i=0; i<phrase.length; i+=4) { const end = (phrase[i] || 0) + (phrase[i+1] || 0); if (end > maxTick) maxTick = end; }
            const calculatedBars = Math.max(1, Math.ceil(maxTick / TICKS_PER_BAR));
            const calculatedNoteCount = Math.floor(phrase.length / 4);
            const moods = Array.isArray(ax.mood) ? ax.mood : (ax.mood ? [ax.mood] : []);
            const defaultMood = moods.length > 0 ? moods[0] : 'melancholic';
            return {
                ...ax, phrase, role: role, id: `${compId}_${role}_${idx}_${Math.random().toString(36).substr(2, 5)}`,
                compositionId: compId, genre: Array.isArray(ax.genre) ? ax.genre : (ax.genre ? [ax.genre] : []),
                mood: moods, commonMood: Array.isArray(ax.commonMood) ? ax.commonMood : (ax.commonMood ? [ax.commonMood] : [MOOD_TO_COMMON[defaultMood as Mood] || 'neutral']),
                vector: ax.vector || { t: 0.5, b: 0.5, e: 0.5, h: 0.5 }, tags: ax.tags || [], narrative: ax.narrative || "Heritage component.",
                nativeBpm: ax.nativeBpm || ax.bpm || null, nativeKey: ax.nativeKey || ax.key || 'C', timeSignature: ax.timeSignature || ax.ts || '4/4',
                barOffset: ax.barOffset ?? 0, bars: ax.bars || calculatedBars, noteCount: ax.noteCount || calculatedNoteCount,
                ignored: ax.ignored ?? false, preferredInstrument: ax.preferredInstrument || null
            };
        };
        if (json.header && json.tracks && Array.isArray(json.tracks)) {
            const targetId = json.header.name || cleanFileName;
            const bpm = Math.round(json.header.tempos?.[0]?.bpm || 120);
            json.tracks.forEach((track: any, tIdx: number) => {
                if (!track.notes || track.notes.length === 0) return;
                const phrase: number[] = [];
                track.notes.forEach((note: any) => {
                    const tick = Math.round(note.time * (bpm / 60) * 3);
                    const duration = Math.max(1, Math.round(note.duration * (bpm / 60) * 3));
                    const semitone = note.midi % 12;
                    const degIdx = DEGREE_KEYS.indexOf(SEMITONE_TO_DEGREE[semitone] || 'R');
                    phrase.push(tick, duration, degIdx, TECHNIQUE_KEYS.indexOf('pick'));
                });
                const name = (track.name || "").toLowerCase();
                let role = 'melody';
                if (name.includes('bass')) role = 'bass';
                else if (name.includes('drum') || tIdx === 9) role = 'drums';
                else if (name.includes('piano') || phrase.length > 100) role = 'accomp';
                flattened.push(processAxiom({ phrase, role, nativeBpm: bpm, narrative: `Imported: ${track.name || 'Unnamed'}` }, tIdx, targetId));
            });
        } else if (Array.isArray(json)) {
            json.forEach((ax, idx) => flattened.push(processAxiom(ax, idx, ax.compositionId || cleanFileName)));
        } else {
            Object.entries(json).forEach(([compId, licks]: [string, any]) => {
                if (Array.isArray(licks)) licks.forEach((l, i) => flattened.push(processAxiom(l, i, compId)));
                else if (licks && licks.phrase) flattened.push(processAxiom(licks, 0, compId));
            });
        }
        if (flattened.length === 0) { toast({ variant: "destructive", title: "Empty Payload" }); return; }
        setStagedAxioms(flattened); setSelectedIds(new Set(flattened.map(a => a.id))); setCurrentFileName(file.name);
      } catch (err) { toast({ variant: "destructive", title: "Parse Failed" }); }
    };
    reader.readAsText(file);
  };

  const handleUpdateTrackMetadata = async (oldId: string, newId: string, newG: Genre[], newM: Mood[], newBpm: number, newKey: string, newScale: string, newTs: string, licks: any[]) => {
    setIsProcessing(true);
    try {
        const batch = writeBatch(db); const newCommonMoods = Array.from(new Set(newM.map(m => MOOD_TO_COMMON[m])));
        licks.forEach(ax => { batch.update(doc(db, 'heritage_axioms', ax.id), { compositionId: newId, genre: newG, mood: newM, commonMood: newCommonMoods, nativeBpm: newBpm, nativeKey: newKey, nativeScale: newScale, timeSignature: newTs }); });
        await batch.commit(); toast({ title: "Track Updated" });
    } finally { setIsProcessing(false); setEditingGroupId(null); }
  };

  const handleDeleteTrack = (compId: string, licks: any[]) => {
    setConfirmAction({ title: `Purge Track: ${compId}`, desc: `Delete all ${licks.length} axioms?`, action: async () => {
        setIsProcessing(true);
        try { const batch = writeBatch(db); licks.forEach(ax => batch.delete(doc(db, 'heritage_axioms', ax.id))); await batch.commit(); toast({ title: "Track Purged" }); } finally { setIsProcessing(false); }
    }});
    setConfirmOpen(true);
  };

  const handleWipeSelected = async () => {
    setConfirmAction({ title: `WIPE SELECTED (${selectedTrackGroups.size} tracks)`, desc: "Permanently delete?", action: async () => {
        setIsProcessing(true);
        try { const batch = writeBatch(db); groupedAxioms.filter(([id]) => selectedTrackGroups.has(id)).flatMap(([, l]) => l).forEach(ax => batch.delete(doc(db, 'heritage_axioms', ax.id))); await batch.commit(); setSelectedTrackGroups(new Set()); toast({ title: "Purged" }); } finally { setIsProcessing(false); }
    }});
    setConfirmOpen(true);
  };

  const handleSaveAxiomEdits = async () => {
    if (!editAxiomData) return; setIsProcessing(true);
    try { await updateDoc(doc(db, 'heritage_axioms', editAxiomData.id), { role: editAxiomData.role, narrative: editAxiomData.narrative, vector: editAxiomData.vector, nativeBpm: parseInt(editAxiomData.nativeBpm) || null, nativeKey: editAxiomData.nativeKey, preferredInstrument: editAxiomData.preferredInstrument || null }); toast({ title: "Updated" }); setEditingAxiomId(null); } finally { setIsProcessing(false); }
  };

  const handleCommitSelection = async () => {
    setIsProcessing(true);
    try {
      const toInject = stagedAxioms.filter(a => selectedIds.has(a.id));
      for (const ax of toInject) await saveHeritageAxiom(db, { ...ax, genre: selectedGenre });
      toast({ title: "DNA Injected" }); setStagedAxioms([]);
    } finally { setIsProcessing(false); }
  };

  const getSortedLicks = (licks: any[]) => [...licks].sort((a, b) => (a.barOffset || 0) - (b.barOffset || 0));

  const handlePlayAxiom = async (axiom: any) => {
    if (playingAxiomId === axiom.id) { stopAllSounds(); setPlayingAxiomId(null); return; }
    if (!isInitialized) await initialize(); stopAllSounds();
    const phrase = decompressCompactPhrase(axiom.phrase); if (phrase.length === 0) return;
    const minTick = Math.min(...phrase.map(n => n.t));
    const events: FractalEvent[] = phrase.map((n: any) => ({ type: 'melody', note: 60 + (DEGREE_TO_SEMITONE[n.deg] || 0), time: (n.t - minTick) / 3, duration: n.d / 3, weight: 0.8, technique: n.tech as any, dynamics: 'p', phrasing: 'legato' }));
    playRawEvents(events, { melody: 'synth' }, axiom.nativeBpm || 72); setPlayingAxiomId(axiom.id);
    setTimeout(() => { setPlayingAxiomId(prev => prev === axiom.id ? null : prev); }, (Math.max(...events.map(e => e.time + e.duration)) + 1) * 1000);
  };

  return (
    <div className="max-w-6xl mx-auto w-full flex-grow flex flex-col">
      <header className="flex items-center justify-between shrink-0">
        <div className="space-y-1">
          <div className="flex items-center gap-3"><h1 className="text-4xl font-bold tracking-tight text-primary flex items-center gap-3"><Database className="h-10 w-10" /> DNA Auditor</h1><Badge className="bg-green-500/10 text-green-500 border-green-500/20 uppercase font-black px-2 py-1 flex items-center gap-1.5 shadow-sm"><ShieldCheck className="h-3.5 w-3.5" /> Root Access</Badge></div>
          <p className="text-muted-foreground uppercase text-[10px] font-black tracking-widest opacity-60">Terminal v7.2.1</p>
        </div>
        <div className="flex gap-2"><Button variant="ghost" onClick={() => router.push('/home')} className="gap-2"><ArrowLeft className="h-4 w-4" /> Return</Button></div>
      </header>

      <Tabs defaultValue="explore" className="flex-grow flex flex-col space-y-6 mt-6">
        <TabsList className="grid grid-cols-5 h-12 bg-muted/30 p-1 border border-border/50 shrink-0">
          <TabsTrigger value="explore" className="text-xs font-bold uppercase tracking-wider">Explore DNA</TabsTrigger>
          <TabsTrigger value="genetic" className="text-xs font-bold uppercase tracking-wider">Genetic Map</TabsTrigger>
          <TabsTrigger value="masterpieces" className="text-xs font-bold uppercase tracking-wider">Masterpieces</TabsTrigger>
          <TabsTrigger value="documents" className="text-xs font-bold uppercase tracking-wider">Manifest</TabsTrigger>
          <TabsTrigger value="inject" className="text-xs font-bold uppercase tracking-wider">Inject DNA</TabsTrigger>
        </TabsList>

        <TabsContent value="explore" className="flex-grow flex flex-col overflow-hidden m-0">
          <Card className="border-border/50 shadow-xl bg-card/50 flex-grow flex flex-col overflow-hidden">
            <CardHeader className="pb-4 shrink-0">
              <div className="flex items-center justify-between gap-4">
                <Input placeholder="Search tracks or UIDs..." className="h-9 w-[240px] text-xs" value={explorerSearch} onChange={(e) => setFilterSearchText(e.target.value)} />
                <div className="flex gap-2">
                  <MultiSelector options={AVAILABLE_GENRES} values={selectedFilterGenres} onValuesChange={setSelectedFilterGenres} placeholder="Genre" className="w-[120px]" />
                  <MultiSelector options={AVAILABLE_MOODS} values={selectedFilterMoods} onValuesChange={setSelectedFilterMoods} placeholder="Mood" className="w-[120px]" />
                  {selectedTrackGroups.size > 0 && <Button variant="destructive" size="sm" onClick={handleWipeSelected} className="h-9 font-black uppercase"><Trash2 className="h-4 w-4 mr-1" /> Wipe ({selectedTrackGroups.size})</Button>}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0 border-t flex-grow overflow-hidden">
              <ScrollArea className="h-full px-4 py-2">
                {isDbLoading ? <div className="py-20 text-center animate-pulse text-xs font-black uppercase">Scanning...</div> : (
                  <Accordion type="multiple" className="space-y-2 pb-24">
                    {groupedAxioms.map(([compId, licks]) => (
                      <AccordionItem key={compId} value={compId} className="border border-border/50 rounded-lg bg-background/30 overflow-hidden">
                        <div className="flex items-center justify-between py-3 px-4 bg-card/95 hover:bg-primary/5 transition-colors group">
                          <div className="flex items-center gap-4 flex-grow">
                            <Checkbox checked={selectedTrackGroups.has(compId)} onCheckedChange={() => { const n = new Set(selectedTrackGroups); n.has(compId) ? n.delete(compId) : n.add(compId); setSelectedTrackGroups(n); }} />
                            <AccordionTrigger className="p-0 border-none bg-transparent"><Badge variant="secondary" className="px-2 py-0.5 text-[10px] font-black">{licks.length}</Badge></AccordionTrigger>
                            {editingGroupId === compId ? (
                                <div className="flex flex-col gap-3 w-full max-w-2xl bg-background/80 p-4 rounded-lg border border-primary/20" onClick={e => e.stopPropagation()}>
                                    <Input value={editNameValue} onChange={e => setEditNameValue(e.target.value)} className="h-8 text-sm" autoFocus />
                                    <div className="flex gap-2 pt-2"><Button size="sm" className="gap-2 font-black uppercase text-[10px]" onClick={() => handleUpdateTrackMetadata(compId, editNameValue, editGenreValue, editMoodValue, parseInt(editBpmValue) || 72, editKeyValue, editScaleValue, editTsValue, licks)}><Check className="h-3.5 w-3.5" /> Save</Button><Button size="sm" variant="ghost" className="text-[10px]" onClick={() => setEditingGroupId(null)}>Cancel</Button></div>
                                </div>
                            ) : (
                                <div className="flex-grow cursor-pointer" onClick={() => { setEditingGroupId(compId); setEditNameValue(compId); setEditGenreValue(licks[0].genre || []); setEditMoodValue(licks[0].mood || []); setEditBpmValue(String(licks[0].nativeBpm || 72)); setEditKeyValue(licks[0].nativeKey || "E"); setEditScaleValue(licks[0].nativeScale || "dorian"); setEditTsValue(licks[0].timeSignature || "4/4"); }}>
                                    <div className="text-sm font-black flex items-center gap-2">{compId.replace(/_/g, ' ')} <Edit2 className="h-3 w-3" /></div>
                                    <div className="text-[9px] uppercase font-bold opacity-50">{(licks[0].genre || []).join(', ')} | {licks[0].nativeKey} {licks[0].nativeScale}</div>
                                </div>
                            )}
                          </div>
                          <div className="flex gap-1 pr-2"><Button variant="ghost" size="icon" onClick={() => handleExportTrack(compId, licks)} className="h-8 w-8"><Download className="h-4 w-4" /></Button><Button variant="ghost" size="icon" onClick={() => handleDeleteTrack(compId, licks)} className="h-8 w-8 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></Button></div>
                        </div>
                        <AccordionContent className="p-0 border-t bg-background/20">
                            <table className="w-full text-left text-sm border-collapse min-w-[1000px]">
                                <thead className="bg-muted/50 border-b border-border/10"><tr className="text-[10px] uppercase font-black opacity-60"><th className="p-3 pl-12 w-32">UID</th><th className="p-3 w-32">Role</th><th className="p-3 w-32">Struct</th><th className="p-3">Narrative</th><th className="p-3 text-right w-40">Actions</th></tr></thead>
                                <tbody className="divide-y divide-border/10">
                                  {licks.map((ax: any) => (
                                    <tr key={ax.id} className="hover:bg-primary/5 transition-colors group/row">
                                      <td className="p-3 pl-12 font-mono text-[10px] opacity-70">{ax.id.split('_').pop()}</td>
                                      <td className="p-3">{editingAxiomId === ax.id ? <Select value={editAxiomData.role} onValueChange={v => setEditAxiomData({...editAxiomData, role: v})}><SelectTrigger className="h-7 text-[10px] bg-background"><SelectValue /></SelectTrigger><SelectContent>{ROLE_OPTIONS.map(r => <SelectItem key={r} value={r} className="text-[10px] uppercase">{r}</SelectItem>)}</SelectContent></Select> : <Badge variant="outline" className="text-[9px] uppercase font-black">{ax.role}</Badge>}</td>
                                      <td className="p-3 font-mono text-[10px] opacity-60">O:{ax.barOffset} / B:{ax.bars} / N:{ax.noteCount}</td>
                                      <td className="p-3 text-xs italic text-muted-foreground">{editingAxiomId === ax.id ? <Input value={editAxiomData.narrative} onChange={e => setEditAxiomData({...editAxiomData, narrative: e.target.value})} className="h-7 text-xs w-full" /> : <div className="line-clamp-1">{ax.narrative}</div>}</td>
                                      <td className="p-3 text-right">
                                        <div className="flex justify-end gap-1">
                                          {editingAxiomId === ax.id ? (<><Button size="icon" variant="ghost" onClick={handleSaveAxiomEdits} className="h-7 w-7 text-primary"><Check className="h-4 w-4" /></Button><Button size="icon" variant="ghost" onClick={() => setEditingAxiomId(null)} className="h-7 w-7"><X className="h-4 w-4" /></Button></>) : (<><Button size="icon" variant="ghost" className="h-7 w-7 opacity-0 group-hover/row:opacity-100" onClick={() => { setEditingAxiomId(ax.id); setEditAxiomData({...ax}); }}><Edit2 className="h-3.5 w-3.5" /></Button><Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handlePlayAxiom(ax)}>{playingAxiomId === ax.id ? <Square className="h-3.5 w-3.5 fill-current text-destructive animate-pulse" /> : <Play className="h-3.5 w-3.5 fill-current" />}</Button><Button size="icon" variant="ghost" onClick={() => handleToggleIgnore(ax)} className={cn("h-7 w-7", ax.ignored ? "text-destructive" : "text-muted-foreground")}>{ax.ignored ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</Button></>)}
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

        <TabsContent value="inject" className="flex-grow flex flex-col space-y-6 m-0">
          <div className="flex wrap items-center gap-4 bg-muted/20 p-6 rounded-xl border border-border/50 shrink-0">
            <input type="file" ref={fileInputRef} onChange={handleFileSelect} className="hidden" />
            <Button onClick={() => fileInputRef.current?.click()} disabled={isProcessing} className="bg-primary hover:bg-primary/90 font-black h-12 px-8 uppercase tracking-wider"><Upload className="mr-3 h-5 w-5" /> Load Local DNA</Button>
            <div className="flex items-center gap-3 pl-6 border-l border-border/50"><Label className="text-[10px] uppercase font-black opacity-50 tracking-widest">Target Genre:</Label><MultiSelector options={AVAILABLE_GENRES} values={selectedGenre} onValuesChange={setSelectedGenre} placeholder="Select genres..." className="w-[240px] h-10 font-bold" /></div>
          </div>
          {stagedAxioms.length > 0 && (
            <Card className="border-primary/30 shadow-2xl overflow-hidden flex-grow flex flex-col m-0">
              <CardHeader className="bg-primary/5 border-b flex flex-row items-center justify-between py-4 shrink-0">
                <div><CardTitle className="text-xl font-bold flex items-center gap-2"><Wind className="h-6 w-6 text-primary" /> Staging Buffer: {currentFileName}</CardTitle><CardDescription className="text-[10px] uppercase font-bold text-primary/70">Axioms Ready for Injection</CardDescription></div>
                <div className="flex gap-3"><Button variant="ghost" size="sm" onClick={() => setStagedAxioms([])} className="text-muted-foreground uppercase text-[10px] font-bold">Clear</Button><Button onClick={handleCommitSelection} disabled={isProcessing || selectedIds.size === 0} className="gap-3 font-black uppercase tracking-widest px-8 h-11"><Check className={cn("h-5 w-5", isProcessing && "animate-spin")} />Inject {selectedIds.size}</Button></div>
              </CardHeader>
              <CardContent className="p-0 flex-grow overflow-hidden"><ScrollArea className="h-full"><table className="w-full text-left text-sm border-collapse"><thead className="bg-muted sticky top-0 z-10 text-[10px] uppercase font-black border-b border-border/20"><tr><th className="p-4 w-12 text-center"><Checkbox checked={selectedIds.size === stagedAxioms.length} onCheckedChange={c => { if(c) setSelectedIds(new Set(stagedAxioms.map(a => a.id))); else setSelectedIds(new Set()); }} /></th><th className="p-4">Source</th><th className="p-4">Role</th><th className="p-4">Struct</th><th className="p-4 text-right w-24">Preview</th></tr></thead><tbody className="divide-y divide-border/10">{getSortedLicks(stagedAxioms).map(ax => (<tr key={ax.id} className="hover:bg-primary/5 transition-colors group"><td className="p-4 text-center"><Checkbox checked={selectedIds.has(ax.id)} onCheckedChange={() => { const n = new Set(selectedIds); n.has(ax.id) ? n.delete(ax.id) : n.add(ax.id); setSelectedIds(n); }} /></td><td className="p-4 font-bold text-primary text-[11px] uppercase">{ax.compositionId}</td><td className="p-4"><Badge variant="outline" className="text-[9px] uppercase font-black">{ax.role}</Badge></td><td className="p-4 text-[10px] font-mono opacity-60">O:{ax.barOffset} / B:{ax.bars} / N:{ax.noteCount}</td><td className="p-4 text-right"><Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => handlePlayAxiom(ax)}>{playingAxiomId === ax.id ? <Square className="h-4 w-4 fill-current text-destructive" /> : <Play className="h-4 w-4 fill-current" />}</Button></td></tr>))}</tbody></table></ScrollArea></CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}><AlertDialogContent className="border-primary/20 bg-card"><AlertDialogHeader><AlertDialogTitle className="text-primary font-black uppercase">{confirmConfig?.title || "Confirm"}</AlertDialogTitle><AlertDialogDescription className="text-muted-foreground font-bold">{confirmConfig?.desc || "Are you sure?"}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="uppercase text-[10px] font-black">Abort</AlertDialogCancel><AlertDialogAction onClick={() => { confirmConfig?.action(); setConfirmOpen(false); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90 uppercase text-[10px] font-black">Execute</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </div>
  );
}

export default function HypercubeDashboard() { return (<div className="min-h-screen bg-background p-4 sm:p-8 font-body flex flex-col"><AuditorContent /></div>); }
