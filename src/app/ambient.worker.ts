/**
 * @file AuraGroove Music Worker V9.2 — "Wakeup Resilience Edition".
 * #ЗАЧЕМ: Исправление зависания на втором треке.
 * #ЧТО: Мгновенное прерывание паузы обслуживания при получении новых настроек от UI.
 */
import type { WorkerSettings, Mood, Genre, InstrumentPart } from '@/types/music';
import { FractalMusicEngine } from '@/lib/fractal-music-engine';
import type { FractalEvent, InstrumentHints, NavigationInfo } from '@/types/fractal';
import { getBlueprint } from '@/lib/blueprints';
import { normalizeStr, keyToMidiRoot } from '@/lib/music-theory';
import { ShadowDrummer } from '@/lib/assets/drum-fill-registry';
import { GeneticMemoryDecorator } from '@/lib/genetic-memory-decorator';

let fractalMusicEngine: FractalMusicEngine | undefined;
let lastSparkleTime = -Infinity;

function generateTrueSeed(): number {
    const array = new Uint32Array(1);
    self.crypto.getRandomValues(array);
    return array[0];
}

function shouldAddSparkle(currentTime: number, density: number): boolean {
    const timeSinceLast = currentTime - lastSparkleTime;
    const minTime = 20; 
    const maxTime = 60; 
    if (timeSinceLast < minTime) return false;
    if (density > 0.85) return false; 
    const chance = ((timeSinceLast - minTime) / (maxTime - minTime)) * (1.1 - density);
    return Math.random() < chance;
}

const Scheduler = {
    loopId: null as any,
    isRunning: false,
    barCount: 0,
    suiteCount: 0,
    sessionLickHistory: [] as string[],
    sessionAxiomHistory: [] as string[], 
    cloudAxiomPool: [] as any[], 
    filterRotationIndex: 0,
    playedTrackHistory: [] as string[],
    awaitingDirective: false,
    awaitingSince: 0,
    bpmLocked: false,
    nextTickAtMs: 0,

    settings: {
        bpm: 75,
        score: 'neuro_f_matrix', 
        genre: 'ambient' as Genre,
        drumSettings: { pattern: 'composer', enabled: true, kickVolume: 1.0, volume: 0.5 },
        instrumentSettings: { 
            bass: { name: "bass_jazz_warm", volume: 0.5, technique: 'walking' as any },
            melody: { name: "blackAcoustic", volume: 0.5 },
            accompaniment: { name: "organ_soft_jazz", volume: 0.5 },
            harmony: { name: "violin", volume: 0.5 },
            pianoAccompaniment: { name: "piano", volume: 0.5 }
        },
        textureSettings: {
            sparkles: { enabled: true, volume: 0.5 },
            sfx: { enabled: true, volume: 0.5 },
        },
        density: 0.5,
        composerControlsInstruments: true,
        useHeritage: true, 
        mood: 'melancholic' as Mood,
        introBars: 8, 
        sessionLickHistory: [],
        selectedCompositionIds: [],
        seed: generateTrueSeed(),
        route: [],
        activeRouteIndex: 0
    } as WorkerSettings,

    get barDuration() { 
        const safeBpm = Math.max(30, this.settings.bpm || 75);
        return (60 / safeBpm) * 4; 
    },

    pickActiveAnchor(): { id: string | null, nativeRoot: number | null } {
        if (!this.settings.useHeritage) return { id: null, nativeRoot: null }; 

        const manualFilter = this.settings.selectedCompositionIds || [];
        let pickedId: string | null = null;

        if (manualFilter.length > 0) {
            const idx = this.filterRotationIndex % manualFilter.length;
            pickedId = manualFilter[idx];
        } 
        else if (this.cloudAxiomPool.length > 0) {
            const uiGenre = this.settings.genre;
            const uiMood = this.settings.mood;
            
            const matchingAxioms = this.cloudAxiomPool.filter(ax => {
                if (!ax) return false;
                const genres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map(g => String(g).toLowerCase());
                const moods = (Array.isArray(ax.mood) ? ax.mood : [ax.mood]).filter((m: any) => m != null && m !== '');
                
                let allowedGenres = [uiGenre.toLowerCase()];
                if (uiGenre === 'cyber_blues') {
                    allowedGenres = ['blues', 'heavy_blues_rock', 'garage_blues', 'stoner_rock', 'blues_rock', 'cyber_blues'];
                }
                
                const genreMatch = genres.some(g => allowedGenres.includes(g));
                return genreMatch && (moods.length === 0 || moods.includes(uiMood));
            });

            if (matchingAxioms.length > 0) {
                const uniqueIds = Array.from(new Set(matchingAxioms.map(ax => normalizeStr(ax.compositionId))));
                const freshCandidates = uniqueIds.filter(id => !this.playedTrackHistory.includes(id));
                const pool = freshCandidates.length > 0 ? freshCandidates : uniqueIds;
                
                if (freshCandidates.length === 0) {
                    this.playedTrackHistory = this.playedTrackHistory.filter(id => !uniqueIds.includes(id));
                }

                pickedId = pool[Math.floor(Math.random() * pool.length)];
            }
        }

        if (pickedId) {
            const normalizedId = normalizeStr(pickedId);
            if (!this.playedTrackHistory.includes(normalizedId)) {
                this.playedTrackHistory.push(normalizedId);
                if (this.playedTrackHistory.length > 100) this.playedTrackHistory.shift();
                self.postMessage({ type: 'HISTORY_UPDATE', payload: this.playedTrackHistory });
            }

            const anchorAxiom = this.cloudAxiomPool.find(ax => 
                ax && normalizeStr(ax.compositionId) === normalizedId && ax.nativeBpm
            );
            
            if (anchorAxiom) {
                return { id: pickedId, nativeRoot: keyToMidiRoot(anchorAxiom.nativeKey) }; 
            }
            return { id: pickedId, nativeRoot: null };
        }

        return { id: null, nativeRoot: null };
    },

    initializeEngine(settings: WorkerSettings, resetBarCount: boolean = true) {
        this.awaitingDirective = false;
        if (resetBarCount) {
            this.barCount = 0;
            GeneticMemoryDecorator.reset(); 
        }
        
        const blueprint = getBlueprint(settings.genre, settings.mood);
        const seed = settings.seed || generateTrueSeed();
        
        const anchorInfo = this.pickActiveAnchor();
        const isImprovising = (settings.selectedCompositionIds || []).length === 0;

        const finalSettings = {
            ...settings,
            seed: seed,
            activeAnchorId: anchorInfo.id, 
            activeAnchorRoot: anchorInfo.nativeRoot, 
            sessionLickHistory: this.sessionLickHistory,
            sessionAxiomHistory: this.sessionAxiomHistory, 
            cloudAxioms: this.cloudAxiomPool,
            isImprovising: isImprovising
        };

        fractalMusicEngine = new FractalMusicEngine(finalSettings, blueprint);
        fractalMusicEngine.initialize(true); 
        
        const inheritedBpm = fractalMusicEngine.config.tempo;
        if (inheritedBpm && inheritedBpm !== this.settings.bpm) {
            this.settings.bpm = inheritedBpm;
            self.postMessage({ type: 'BPM_SYNC', payload: inheritedBpm });
        }
        
        this.bpmLocked = true; 
    },

    nowMs(): number {
        return (typeof performance !== 'undefined' && typeof performance.now === 'function')
            ? performance.now()
            : Date.now();
    },

    nextLoop() {
        if (!this.isRunning) return;
        if (this.loopId) clearTimeout(this.loopId);
        this.nextTickAtMs = this.nowMs();

        const run = () => {
            if (!this.isRunning) return;
            const nextDelay = this.tick();
            this.loopId = setTimeout(run, nextDelay);
        };
        run();
    },

    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        this.nextTickAtMs = 0;

        if (!fractalMusicEngine) {
            this.initializeEngine(this.settings);
        }
        this.nextLoop();
    },

    stop() {
        this.isRunning = false;
        this.bpmLocked = false; 
        if (this.loopId) {
            clearTimeout(this.loopId);
            this.loopId = null;
        }
    },
    
    reset() {
        this.stop();
        this.initializeEngine(this.settings, true);
        this.start();
    },

    updateSettings(newSettings: Partial<WorkerSettings>) {
       if (this.bpmLocked && newSettings.bpm !== undefined) {
           delete newSettings.bpm;
       }

       const seedChanged = newSettings.seed !== undefined && newSettings.seed !== this.settings.seed;
       const filterChanged = newSettings.selectedCompositionIds !== undefined && JSON.stringify(newSettings.selectedCompositionIds) !== JSON.stringify(this.settings.selectedCompositionIds);
       const genreOrMoodChanged = (newSettings.genre && newSettings.genre !== this.settings.genre) || (newSettings.mood && newSettings.mood !== this.settings.mood);
       const useHeritageChanged = newSettings.useHeritage !== undefined && newSettings.useHeritage !== this.settings.useHeritage;
       const routeIndexChanged = newSettings.activeRouteIndex !== undefined && newSettings.activeRouteIndex !== this.settings.activeRouteIndex;
       
       const forceReset = this.awaitingDirective && (routeIndexChanged || seedChanged);
       
       this.settings = { ...this.settings, ...newSettings };
       
       if (seedChanged || genreOrMoodChanged || filterChanged || useHeritageChanged || routeIndexChanged || forceReset) {
           this.bpmLocked = false; 
           if (filterChanged || genreOrMoodChanged || routeIndexChanged) {
               this.filterRotationIndex = 0;
           } else if (seedChanged) {
               this.filterRotationIndex++;
           }

           this.initializeEngine(this.settings, seedChanged || genreOrMoodChanged || forceReset);
           
           // #ЗАЧЕМ: Если мы ждали команды, а она пришла извне (смена трека в UI), 
           // нужно немедленно запустить цикл заново, не дожидаясь окончания таймаута перехода.
           if (this.isRunning) {
               this.nextLoop();
           }
       } else if (fractalMusicEngine) {
           fractalMusicEngine.updateConfig(this.settings);
       }
    },

    updateCloudAxioms(axioms: any[]) {
        const wasEmpty = this.cloudAxiomPool.length === 0;
        this.cloudAxiomPool = axioms || [];
        
        if (wasEmpty && this.cloudAxiomPool.length > 0 && this.settings.useHeritage) {
            this.initializeEngine(this.settings, true);
        } else if (fractalMusicEngine) {
            fractalMusicEngine.updateConfig({ cloudAxioms: axioms } as any);
        }
    },

    tick(): number {
        if (!this.isRunning || !fractalMusicEngine) return 1000;

        const totalBars = fractalMusicEngine.navigator?.totalBars || 144;
        
        if (this.barCount >= totalBars) {
             if (!this.awaitingDirective) {
                 this.suiteCount++;
                 const isDeepClean = this.suiteCount % 10 === 0;
                 
                 self.postMessage({ 
                    type: 'SUITE_TRANSITION', 
                    payload: { isDeepClean } 
                 });

                 this.bpmLocked = false;
                 this.awaitingDirective = true;
                 this.awaitingSince = Date.now();
                 
                 return isDeepClean ? 11000 : 6000; 
             }
             
             const elapsed = Date.now() - this.awaitingSince;
             const isDeep = this.suiteCount % 10 === 0;
             const targetWait = isDeep ? 10500 : 5500;

             if (elapsed > targetWait) {
                 this.filterRotationIndex++;
                 this.settings.seed = generateTrueSeed();
                 this.initializeEngine(this.settings, true);
                 return 2000;
             }
             return 1000; 
        }

        try {
            let payload = fractalMusicEngine.evolve(this.barDuration, this.barCount);
            
            if (payload.activeAxioms) {
                Object.values(payload.activeAxioms).forEach((id: any) => {
                    if (typeof id === 'string' && id !== 'none' && id.length > 5) {
                        if (!this.sessionAxiomHistory.includes(id)) {
                            this.sessionAxiomHistory.push(id);
                            if (this.sessionAxiomHistory.length > 500) this.sessionAxiomHistory.shift();
                        }
                    }
                });
                fractalMusicEngine.updateConfig({ sessionAxiomHistory: this.sessionAxiomHistory } as any);
            }

            const foundChord = fractalMusicEngine.suiteDNA?.harmonyTrack.find(chord => this.barCount >= chord.bar && this.barCount < chord.bar + chord.durationBars);
            const currentRoot = foundChord?.rootNote || fractalMusicEngine.suiteDNA?.harmonyTrack[0].rootNote || 60;

            const memorizedEvents = GeneticMemoryDecorator.fillGaps(
                payload.events,
                this.settings.genre,
                payload.tension,
                this.cloudAxiomPool,
                currentRoot,
                (this.settings.seed || 0) + this.barCount
            );

            const decoratedEvents = ShadowDrummer.decorate(
                memorizedEvents,
                this.barCount,
                payload.tension,
                this.settings.genre,
                fractalMusicEngine.suiteDNA?.rhythmicFeel || 'straight'
            );

            self.postMessage({ 
                type: 'SCORE_READY', 
                payload: {
                    events: decoratedEvents,
                    instrumentHints: payload.instrumentHints || {},
                    barDuration: this.barDuration,
                    barCount: this.barCount,
                    totalBars: totalBars,
                    actualBpm: Math.round(this.settings.bpm),
                    seed: this.settings.seed,
                    beautyScore: payload.beautyScore,
                    trackName: payload.trackName || 'Generative',
                    sectionName: payload.sectionName || 'Sequence',
                    tension: payload.tension
                }
            });

            const currentTime = this.barCount * this.barDuration;
            if (this.settings.textureSettings.sparkles.enabled) {
                if (shouldAddSparkle(currentTime, this.settings.density)) {
                     self.postMessage({ type: 'sparkles', time: 0 });
                     lastSparkleTime = currentTime;
                }
            }

            this.barCount++;
            const stepMs = this.barDuration * 1000;
            const now = this.nowMs();
            if (this.nextTickAtMs === 0 || now - this.nextTickAtMs > stepMs * 2) {
                // Re-anchor cleanly if tab slept or we just started
                this.nextTickAtMs = now + stepMs;
            } else {
                this.nextTickAtMs += stepMs;
            }
            return Math.max(25, Math.round(this.nextTickAtMs - now));

        } catch (e) {
            console.error('[Worker Critical] tick failure:', e);
            this.barCount++;
            return 1000;
        }
    }
};

self.onmessage = (event: MessageEvent) => {
    if (!event.data || !event.data.command) return;
    const { command, data } = event.data;
    try {
        switch (command) {
            case 'init': 
                Scheduler.settings = { ...Scheduler.settings, ...data }; 
                if (data.sessionLickHistory) Scheduler.sessionLickHistory = data.sessionLickHistory;
                if (data.sessionAxiomHistory) Scheduler.sessionAxiomHistory = data.sessionAxiomHistory;
                if (data.playedTrackHistory) Scheduler.playedTrackHistory = data.playedTrackHistory.map((h: any) => normalizeStr(String(h)));
                break;
            case 'start': Scheduler.start(); break;
            case 'stop': Scheduler.stop(); break;
            case 'reset': Scheduler.reset(); break;
            case 'update_settings': Scheduler.updateSettings(data); break;
            case 'update_cloud_axioms': Scheduler.updateCloudAxioms(data); break; 
        }
    } catch (e) {
        self.postMessage({ type: 'error', error: String(e) });
    }
};