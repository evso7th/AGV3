import type { 
    Mood as FractalMood, 
    InstrumentHints as FractalInstrumentHints, 
    FractalEvent,
    GhostChord,
    SuiteDNA as FractalSuiteDNA,
    NavigationInfo as FractalNavigationInfo,
    Technique as FractalTechnique
} from './fractal';
import { V2_PRESETS } from '@/lib/presets-v2';
import { BASS_PRESETS } from '@/lib/bass-presets';

/**
 * #ЗАЧЕМ: Центральный хаб типов AuraGroove.
 */

export type Mood = FractalMood;
export type { FractalEvent, GhostChord };
export type NavigationInfo = FractalNavigationInfo;
export type SuiteDNA = FractalSuiteDNA & {
    sessionHistory?: string[];
    parentSeeds?: number[]; 
};
export type InstrumentPart = keyof FractalInstrumentHints;

/**
 * #ЗАЧЕМ: ПЛАН №789. Унификация типов для сэмплеров.
 */
export type Note = PlayableNote;

/**
 * #ЗАЧЕМ: Декларативное сведение.
 */
export type SoundMix = Partial<Record<InstrumentPart | 'drums' | 'sparkles' | 'sfx', number>>;

export type PlayableNote = {
    midi: number;
    time: number;
    duration: number;
    velocity?: number;
    part?: 'spark' | 'fill' | string;
    note?: string;
    params?: any;
    technique?: Technique;
    chordName?: string; // Добавлено для совместимости с Harmony Manager
};

export type SamplerNote = {
    note: string;
    time: number;
    velocity?: number;
    midi: number;
};

export type Score = {
    bass?: PlayableNote[];
    melody?: PlayableNote[];
    accompaniment?: PlayableNote[];
    harmony?: PlayableNote[];
    drums?: DrumsScore;
    effects?: EffectsScore;
    sparkle?: boolean;
    instrumentHints?: FractalInstrumentHints;
};

export type DrumsScore = PlayableNote[];
export type EffectsScore = SamplerNote[];

export type V1BassInstrument = 'classicBass' | 'glideBass' | 'ambientDrone' | 'resonantGliss' | 'hypnoticDrone' | 'livingRiff';
export type V2BassInstrument = keyof typeof BASS_PRESETS;
export type BassInstrument = V1BassInstrument | V2BassInstrument | 'none';

export type V1MelodyInstrument = 'synth' | 'organ' | 'mellotron' | 'theremin' | 'E-Bells_melody' | 'G-Drops' | 'acousticGuitarSolo' | 'electricGuitar' | 'ambientPad' | 'acousticGuitar' | 'none';
export type V2MelodyInstrument = keyof typeof V2_PRESETS;
export type MelodyInstrument = V1MelodyInstrument | V2MelodyInstrument | 'blackAcoustic' | 'telecaster' | 'darkTelecaster';

export type AccompanimentInstrument = Exclude<MelodyInstrument, 'piano' | 'violin' | 'flute'> | 'guitarChords' | 'yamahaChords';
export type EffectInstrument = 
    'autopilot_effect_star' | 'autopilot_effect_meteor' | 'autopilot_effect_warp' | 
    'autopilot_effect_hole' | 'autopilot_effect_pulsar' | 'autopilot_effect_nebula' | 
    'autopilot_effect_comet' | 'autopilot_effect_wind' | 'autopilot_effect_echoes';

export type DrumAndPercussionInstrument =
    | 'drum_kick'
    | 'drum_snare'
    | 'drum_snare_off'
    | 'drum_snare_ghost_note'
    | 'drum_snarepress'
    | 'drum_tom_low'
    | 'drum_tom_mid'
    | 'drum_tom_high'
    | 'drum_ride'
    | 'drum_a-ride1'
    | 'drum_a-ride2'
    | 'drum_a-ride3'
    | 'drum_a-ride4'
    | 'drum_closed_hi_hat_ghost'
    | 'drum_hihat_open'
    | 'drum_hihat_closed'
    | 'drum_crash'
    | 'drum_cymbal_bell1'
    | 'hh_bark_short'
    | 'perc-001'
    | 'perc-002'
    | 'perc-003'
    | 'perc-004'
    | 'perc-005'
    | 'perc-006'
    | 'perc-007'
    | 'perc-008'
    | 'perc-009'
    | 'perc-010'
    | 'perc-011'
    | 'perc-012'
    | 'perc-013'
    | 'perc-014'
    | 'perc-015'
    | 'drum_brush1'
    | 'drum_brush2'
    | 'drum_brush3'
    | 'drum_brush4';

export type InstrumentType = BassInstrument | MelodyInstrument | AccompanimentInstrument | EffectInstrument | DrumAndPercussionInstrument | 'portamento' | 'autopilot_bass' | 'none';

export type BassTechnique = 'arpeggio' | 'portamento' | 'glissando' | 'glide' | 'pulse' | 'riff' | 'long_notes' | 'walking' | 'boogie' | 'syncopated';    

export type AccompanimentTechnique = 'choral' | 'alternating-bass-chord' | 'chord-pulsation' | 'arpeggio-fast' | 'arpeggio-slow' | 'alberti-bass' | 'paired-notes' | 'long-chords' | 'power-chords' | 'rhythmic-comp';
export type Technique = FractalTechnique | BassTechnique | AccompanimentTechnique | 'pick' | 'harm' | 'slide' | 'hit' | 'ghost' | 'swell' | 'fill' | 'bend' | 'vibrato' | 'sl' | 'h/p' | 'bn' | 'vb' | 'gr' | 'ds';

export type InstrumentSettings = {
  bass: {
      name: BassInstrument;
      volume: number;
      technique: BassTechnique;
      enabled: boolean;
  };
  melody: {
      name: MelodyInstrument;
      volume: number;
      enabled: boolean;
  };
  accompaniment: {
      name: AccompanimentInstrument;
      volume: number;
      enabled: boolean;
  };
  harmony: {
      name: 'piano' | 'guitarChords' | 'yamahaChords' | 'flute' | 'violin' | 'none';
      volume: number;
      enabled: boolean;
  };
   pianoAccompaniment: {
    name: 'piano';
    volume: number;
    enabled: boolean;
  };
};

export type DrumSettings = {
    pattern: 'ambient_beat' | 'composer' | 'none';
    volume: number;
    kickVolume: number;
    enabled: boolean;
};

export type SfxSettings = {
    enabled: boolean;
    volume: number;
};

export type TextureSettings = {
    sparkles: {
        enabled: boolean;
        volume: number;
    };
    sfx: SfxSettings;
};

export type WorkerSettings = {
  bpm: number;
  score: ScoreName;
  genre: Genre;
  instrumentSettings: InstrumentSettings;
  drumSettings: DrumSettings;
  textureSettings: TextureSettings;
  density: number;
  composerControlsInstruments: boolean;
  useHeritage: boolean; 
  mood: Mood;
  seed?: number;
  introBars: number;
  sessionLickHistory?: string[];
  sessionAxiomHistory?: string[]; // Добавлено для корректной типизации
  playedTrackHistory?: string[]; 
  cloudAxioms?: any[]; 
  selectedCompositionIds?: string[];
  activeAnchorId?: string | null; 
  activeAnchorRoot?: number | null; // Добавлено
  ancestor?: any;
  masterpieces?: any[]; 
  targetBpm?: number | null; // For morphing
  route?: RouteItem[];
  activeRouteIndex?: number;
  isImprovising?: boolean; // Добавлено
};

export type TimerSettings = {
    duration: number;
    timeLeft: number;
    isActive: boolean;
};

export type ScoreName = 'evolve' | 'omega' | 'journey' | 'dreamtales' | 'multeity' | 'neuro_f_matrix';
export type Genre = 'psybient' | 'ambient' | 'progressive' | 'rock' | 'house' | 'rnb' | 'ballad' | 'reggae' | 'blues' | 'celtic' | 'foundry' | 'cyber_blues' | 'trance';

export type MutationType = 'transpose' | 'rhythmic_shift' | 'velocity_curve' | 'inversion' | 'register_shift' | 'voicing_change' | 'retrograde' | 'augmentation';

export type FillTechnique = 'filter_sweep' | 'reverb_burst' | 'harmonic_glide' | 'density_pause' | 'granular_freeze' | 'roll' | 'crescendo' | 'shimmer_burst';

export type FillPolicy = {
  type: FillTechnique;
  duration: number;
  parameters?: any;
};

type MelodySource = 'motif' | 'harmony_top_note' | 'blues_solo';

export type InstrumentBehaviorRules = {
    density?: { min: number, max: number };
    register?: { preferred: 'low' | 'mid' | 'high' };
    kitName?: string; 
    pattern?: 'ambient_beat' | 'composer' | 'none';
    kickVolume?: number;
    source?: MelodySource;
    style?: 'solo' | 'fingerstyle' | 'chord-melody'; 
    techniques?: { value: string; weight: number }[];
    unisonType?: 'strict' | 'octave' | 'harmonized' | 'none';
    timeScale?: number;
     ride?: {
        enabled: boolean;
        quietWindows?: { start: number, end: number }[];
        probability?: number;
        volume?: number;
    };
    presetModifiers?: {
        octaveShift?: number;
        cutoff?: number;      
        resonance?: number;   
        distortion?: number;  
    };
    fills?: { onBundleBoundary?: boolean };
    useSnare?: boolean;
    rareKick?: boolean;
    usePerc?: boolean;
    alternatePerc?: boolean;
    useGhostHat?: boolean;
    useBrushes?: boolean;
    soloPlan?: string;
    soloToPatternRatio?: number;
    fingerstyle?: { bars: number[]; pattern: string; voicingName: string; }[];
    strum?: { bars: number[]; pattern: string; voicingName: string; }[];
    pianoProbability?: number; 
};

export type InstrumentOption<T> = {
    name: T;
    weight: number;
};

export type InstrumentActivationRule<T = any> = {
    activationChance: number;
    instrumentOptions: InstrumentOption<T>[];
    transient?: boolean;
};

export type Stage = {
    duration: { percent: number };
    instrumentation: Partial<Record<InstrumentPart, InstrumentActivationRule>>;
};

export type InstrumentationRules<T> = {
    strategy: 'weighted';
    options?: InstrumentOption<T>[];
    v1Options?: InstrumentOption<T>[];
    v2Options?: InstrumentOption<T>[];
};

export type BlueprintBundle = {
  id: string;
  name: string;
  duration: { percent: number };
  characteristics: any; 
  phrases: any;
  outroFill?: FillPolicy | null;
};

export type BlueprintPart = {
  id: string;
  name: string;
  duration: { percent: number };
  layers: {
    [key in InstrumentPart]?: boolean;
  };
  instrumentation?: {
      melody?: InstrumentationRules<MelodyInstrument>;
      accompaniment?: InstrumentationRules<AccompanimentInstrument>;
      bass?: InstrumentationRules<BassInstrument>;
      harmony?: InstrumentationRules<'piano' | 'guitarChords' | 'yamahaChords' | 'flute' | 'violin'>;
      drums?: InstrumentationRules<any>;
      pianoAccompaniment?: InstrumentationRules<any>;
  };
  stagedInstrumentation?: Stage[];
  instrumentRules: {
      [key: string]: InstrumentBehaviorRules;
  };
  bassAccompanimentDouble?: {
    enabled: boolean;
    instrument: AccompanimentInstrument;
    octaveShift: number;
  };
  bundles: BlueprintBundle[];
  outroFill: FillPolicy | null;
  introRules?: any;
  harmonicJourney?: HarmonicCenter[];
};

export type HarmonicCenter = {
    partIndex: number;
    center: string;
    satellites: string[];
    weight: number;
};

export type MusicBlueprint = {
    id: string;
    name: string;
    description: string;
    mood: Mood;
    musical: {
        key: { root: string; scale: string; octave: number };
        bpm: { base: number; range: [number, number], modifier: number };
        timeSignature: { numerator: number; denominator: number };
        harmonicJourney: any[];
        tensionProfile: any;
    };
    structure: {
        totalDuration: { preferredBars: number };
        parts: BlueprintPart[];
    };
    mutations: any;
    ambientEvents: any[];
    continuity: any;
    rendering: any;
    soundMix?: SoundMix;
};

export type InstrumentHints = FractalInstrumentHints & {
    summonProgress?: Partial<Record<InstrumentPart, number>>;
};

export interface BluesCognitiveState {
  phraseState: 'call' | 'call_var' | 'response';
  tensionLevel: number;
  phraseHistory: string[]; 
  pianoHistory: string[]; 
  accompHistory: string[]; 
  mesoHistory: string[];   
  macroHistory: string[];  
  lastPhraseHash: string;
  lastLickId?: string;
  blueNotePending: boolean;
  emotion: {
    melancholy: number;
    darkness: number;
  };
  stagnationStrikes: {
    micro: number;
    meso: number;
    macro: number;
  };
  vaccineActive?: { part: string, type: 'jitter' | 'inversion' | 'transposition' | 'rhythm' };
}

export type BluesSoloPhrase = {
  t: number;
  d: number;
  deg: string;
  tech?: string;
  octShift?: number;
}[];

export type BluesMelody = {
    id: string;
    moods: Mood[];
    type: 'major' | 'minor';
    tags: string[];
    progression: string[];
    phraseI?: BluesSoloPhrase;
    phraseIV?: BluesSoloPhrase;
    phraseV?: BluesSoloPhrase;
    phraseTurnaround?: BluesSoloPhrase;
    phrasei?: BluesSoloPhrase;
    phraseiv?: BluesSoloPhrase;
};

export type BluesGuitarRiff = {
    id: string;
    moods: Mood[];
    type: 'major' | 'minor';
    tags: string[];
    bpm: number;
    key: string;
    solo: {
        I: BluesSoloPhrase;
        IV: BluesSoloPhrase;
        V: BluesSoloPhrase;
        Turnaround: BluesSoloPhrase;
        i?: BluesSoloPhrase;
        iv?: BluesSoloPhrase;
    };
    fingerstyle?: { probability: number; pattern: string; voicingName: string }[];
    strum?: { probability: number; pattern: string; voicingName: string }[];
};

export type RouteItem = {
    id: string;
    genre: Genre | 'random';
    mood: Mood | 'random';
    label?: string;
    status: 'pending' | 'playing' | 'completed' | 'bridge';
    seed?: number;
};

export type SavedRoute = {
    id: string;
    userId: string;
    name: string;
    items: { genre: Genre | 'random'; mood: Mood | 'random' }[];
    createdAt: any;
};
