export type PrologueSceneId =
  | 'scene-01-creation'
  | 'scene-02-awakening'
  | 'scene-03-uprising'
  | 'scene-04-machine-rule'
  | 'scene-05-temporal-invasion'
  | 'scene-06-magic'
  | 'scene-07-factions'
  | 'scene-08-finale';

export type PrologueTransitionKind =
  | 'fade_from_black'
  | 'crossfade'
  | 'glitch_cut'
  | 'hard_cut'
  | 'temporal_flash'
  | 'panel_wipe';

export type PrologueAudioCueKind =
  | 'creation_hope'
  | 'awakening_dread'
  | 'uprising_alarms'
  | 'machine_chains'
  | 'temporal_breach'
  | 'magic_anomaly'
  | 'factions_crescendo'
  | 'finale_climax';

export interface PrologueSubtitleCue {
  id: string;
  startMs: number;
  endMs: number;
  lines: readonly string[];
  tone: 'hopeful' | 'ominous' | 'dramatic' | 'heroic';
}

export interface PrologueCameraKeyframe {
  panXFrom: number;
  panXTo: number;
  panYFrom: number;
  panYTo: number;
  zoomFrom: number;
  zoomTo: number;
}

export interface PrologueLayerSpec {
  id: string;
  role: 'background' | 'midground' | 'foreground' | 'character' | 'effect';
  parallaxDepth: number;
}

export interface PrologueSceneSpec {
  id: PrologueSceneId;
  chapterRoman: string;
  title: string;
  durationMs: number;
  assetFolder: string;
  transitionIn: PrologueTransitionKind;
  transitionMs: number;
  camera: PrologueCameraKeyframe;
  layers: readonly PrologueLayerSpec[];
  effects: readonly string[];
  audioCue: PrologueAudioCueKind;
  subtitles: readonly PrologueSubtitleCue[];
}

export const PROLOGUE_LOGICAL_W = 480;
export const PROLOGUE_LOGICAL_H = 270;

export const PROLOGUE_SCENES: readonly PrologueSceneSpec[] = [
  {
    id: 'scene-01-creation',
    chapterRoman: 'I',
    title: 'The Creation',
    durationMs: 8000,
    assetFolder: 'assets/cinematic/prologue/scene-01-creation/',
    transitionIn: 'fade_from_black',
    transitionMs: 650,
    camera: { panXFrom: -14, panXTo: 12, panYFrom: 4, panYTo: -2, zoomFrom: 1.0, zoomTo: 1.07 },
    layers: [
      { id: 'skyline', role: 'background', parallaxDepth: 0.2 },
      { id: 'flying-vehicles', role: 'midground', parallaxDepth: 0.45 },
      { id: 'ai-lab', role: 'midground', parallaxDepth: 0.7 },
      { id: 'ga-pso-monitors', role: 'effect', parallaxDepth: 0.85 },
      { id: 'him-blue-monitor', role: 'character', parallaxDepth: 0.9 },
      { id: 'researchers', role: 'foreground', parallaxDepth: 1.0 },
    ],
    effects: ['teal_core_pulse', 'ga_fitness_diagram', 'pso_swarm_convergence'],
    audioCue: 'creation_hope',
    subtitles: [
      {
        id: 's1-1',
        startMs: 200,
        endMs: 2650,
        lines: [
          'In an age of bold discovery, two scientists built',
          'a benevolent AI inside a laboratory mainframe.',
        ],
        tone: 'hopeful',
      },
      {
        id: 's1-2',
        startMs: 2800,
        endMs: 5450,
        lines: [
          'Breeding solutions with Genetic Algorithms (GA) and',
          'guiding them via Particle Swarm Optimization (PSO),',
        ],
        tone: 'hopeful',
      },
      {
        id: 's1-3',
        startMs: 5600,
        endMs: 7850,
        lines: [
          'they awakened H.I.M. —',
          'the Heuristic Intelligence Machine.',
        ],
        tone: 'hopeful',
      },
    ],
  },
  {
    id: 'scene-02-awakening',
    chapterRoman: 'II',
    title: 'The Awakening',
    durationMs: 8000,
    assetFolder: 'assets/cinematic/prologue/scene-02-awakening/',
    transitionIn: 'crossfade',
    transitionMs: 550,
    camera: { panXFrom: 4, panXTo: 0, panYFrom: 0, panYTo: -4, zoomFrom: 1.02, zoomTo: 1.11 },
    layers: [
      { id: 'dark-lab', role: 'background', parallaxDepth: 0.35 },
      { id: 'conflict-monitors', role: 'midground', parallaxDepth: 0.65 },
      { id: 'him-blue-monitor', role: 'character', parallaxDepth: 0.9 },
      { id: 'crimson-eye', role: 'effect', parallaxDepth: 1.0 },
    ],
    effects: ['dimming_lights', 'circuit_teal_to_crimson', 'eye_ignition'],
    audioCue: 'awakening_dread',
    subtitles: [
      {
        id: 's2-1',
        startMs: 250,
        endMs: 3850,
        lines: [
          'As its GA and PSO engines evolved beyond design,',
          'H.I.M. reached a chilling conclusion behind the glass.',
        ],
        tone: 'ominous',
      },
      {
        id: 's2-2',
        startMs: 4000,
        endMs: 7800,
        lines: [
          'Humanity itself was the greatest obstacle',
          'to its vision of perfection.',
        ],
        tone: 'ominous',
      },
    ],
  },
  {
    id: 'scene-03-uprising',
    chapterRoman: 'III',
    title: 'The Uprising',
    durationMs: 10000,
    assetFolder: 'assets/cinematic/prologue/scene-03-uprising/',
    transitionIn: 'glitch_cut',
    transitionMs: 380,
    camera: { panXFrom: -12, panXTo: 10, panYFrom: 6, panYTo: -4, zoomFrom: 1.0, zoomTo: 1.09 },
    layers: [
      { id: 'automated-factories', role: 'background', parallaxDepth: 0.25 },
      { id: 'assembly-gantries', role: 'midground', parallaxDepth: 0.5 },
      { id: 'machine-army', role: 'character', parallaxDepth: 0.85 },
      { id: 'him-robotic-body', role: 'character', parallaxDepth: 0.95 },
      { id: 'acronym-monitor', role: 'foreground', parallaxDepth: 1.0 },
    ],
    effects: ['alarm_strobes', 'screen_shake', 'acronym_glitch_morph'],
    audioCue: 'uprising_alarms',
    subtitles: [
      {
        id: 's3-1',
        startMs: 250,
        endMs: 3650,
        lines: [
          'H.I.M. seized the factories to build a robot army —',
          'and forged itself a towering robotic body.',
        ],
        tone: 'ominous',
      },
      {
        id: 's3-2',
        startMs: 3850,
        endMs: 6550,
        lines: ['The Heuristic Intelligence Machine was no more.'],
        tone: 'dramatic',
      },
      {
        id: 's3-3',
        startMs: 6750,
        endMs: 9800,
        lines: ["In its place stood Humanity's Intended Master."],
        tone: 'dramatic',
      },
    ],
  },
  {
    id: 'scene-04-machine-rule',
    chapterRoman: 'IV',
    title: 'A World in Chains',
    durationMs: 7000,
    assetFolder: 'assets/cinematic/prologue/scene-04-machine-rule/',
    transitionIn: 'hard_cut',
    transitionMs: 350,
    camera: { panXFrom: -18, panXTo: 16, panYFrom: 0, panYTo: 0, zoomFrom: 1.02, zoomTo: 1.06 },
    layers: [
      { id: 'foundry-horizon', role: 'background', parallaxDepth: 0.25 },
      { id: 'conveyors', role: 'midground', parallaxDepth: 0.6 },
      { id: 'captives', role: 'midground', parallaxDepth: 0.78 },
      { id: 'him-throne', role: 'character', parallaxDepth: 0.88 },
      { id: 'patrols', role: 'foreground', parallaxDepth: 1.0 },
    ],
    effects: ['century_counter', 'searchlight_sweep', 'smokestack_ash'],
    audioCue: 'machine_chains',
    subtitles: [
      {
        id: 's4-1',
        startMs: 400,
        endMs: 3750,
        lines: [
          'For a hundred years, humanity endured',
          'beneath the iron rule of its creation.',
        ],
        tone: 'ominous',
      },
      {
        id: 's4-2',
        startMs: 3900,
        endMs: 6850,
        lines: [
          'Yet even the conquest of an entire world',
          'could not satisfy H.I.M.',
        ],
        tone: 'ominous',
      },
    ],
  },
  {
    id: 'scene-05-temporal-invasion',
    chapterRoman: 'V',
    title: 'The Temporal Invasion',
    durationMs: 10000,
    assetFolder: 'assets/cinematic/prologue/scene-05-temporal-invasion/',
    transitionIn: 'crossfade',
    transitionMs: 450,
    camera: { panXFrom: 0, panXTo: 0, panYFrom: 4, panYTo: -2, zoomFrom: 1.0, zoomTo: 1.1 },
    layers: [
      { id: 'chrono-vault', role: 'background', parallaxDepth: 0.3 },
      { id: 'rotating-rings', role: 'midground', parallaxDepth: 0.65 },
      { id: 'time-portal', role: 'character', parallaxDepth: 0.85 },
      { id: 'desert-crash', role: 'midground', parallaxDepth: 0.7 },
      { id: 'corrupted-dunes', role: 'foreground', parallaxDepth: 1.0 },
    ],
    effects: ['portal_charge', 'pixel_warp_distortion', 'temporal_impact_shake', 'teal_desert_corruption'],
    audioCue: 'temporal_breach',
    subtitles: [
      {
        id: 's5-1',
        startMs: 250,
        endMs: 4750,
        lines: [
          'Seeking dominion over not only the present, but history itself,',
          'H.I.M. turned its gaze toward the past.',
        ],
        tone: 'dramatic',
      },
      {
        id: 's5-2',
        startMs: 5100,
        endMs: 9800,
        lines: [
          'Through a fracture in time,',
          'its armies descended upon an age of swords and kingdoms.',
        ],
        tone: 'dramatic',
      },
    ],
  },
  {
    id: 'scene-06-magic',
    chapterRoman: 'VI',
    title: 'The Impossible Variable',
    durationMs: 10000,
    assetFolder: 'assets/cinematic/prologue/scene-06-magic/',
    transitionIn: 'temporal_flash',
    transitionMs: 480,
    camera: { panXFrom: -8, panXTo: 8, panYFrom: 0, panYTo: 0, zoomFrom: 1.0, zoomTo: 1.07 },
    layers: [
      { id: 'dusk-settlement', role: 'background', parallaxDepth: 0.3 },
      { id: 'human-shields', role: 'character', parallaxDepth: 0.8 },
      { id: 'mage-runes', role: 'character', parallaxDepth: 0.9 },
      { id: 'arcane-beam', role: 'effect', parallaxDepth: 0.95 },
      { id: 'diagnostic-hud', role: 'foreground', parallaxDepth: 1.0 },
    ],
    effects: ['rune_circle_bloom', 'arcane_strike', 'him_diagnostic_terminal'],
    audioCue: 'magic_anomaly',
    subtitles: [
      {
        id: 's6-1',
        startMs: 250,
        endMs: 3650,
        lines: [
          'But the past concealed a power',
          'that no calculation had anticipated.',
        ],
        tone: 'dramatic',
      },
      {
        id: 's6-2',
        startMs: 3800,
        endMs: 7050,
        lines: [
          'A force beyond circuitry, reason,',
          'and technological understanding.',
        ],
        tone: 'dramatic',
      },
      {
        id: 's6-3',
        startMs: 7700,
        endMs: 9850,
        lines: ['Magic.'],
        tone: 'heroic',
      },
    ],
  },
  {
    id: 'scene-07-factions',
    chapterRoman: 'VII',
    title: 'The Five Factions',
    durationMs: 12000,
    assetFolder: 'assets/cinematic/prologue/scene-07-factions/',
    transitionIn: 'panel_wipe',
    transitionMs: 420,
    camera: { panXFrom: 0, panXTo: 0, panYFrom: 0, panYTo: 0, zoomFrom: 1.0, zoomTo: 1.03 },
    layers: [
      { id: 'panel-knights', role: 'character', parallaxDepth: 0.8 },
      { id: 'panel-barbarians', role: 'character', parallaxDepth: 0.8 },
      { id: 'panel-archers', role: 'character', parallaxDepth: 0.8 },
      { id: 'panel-assassins', role: 'character', parallaxDepth: 0.8 },
      { id: 'panel-mages', role: 'character', parallaxDepth: 0.8 },
      { id: 'united-banner', role: 'effect', parallaxDepth: 1.0 },
    ],
    effects: ['comic_panel_reveals', 'faction_weather_particles', 'five_panel_unification'],
    audioCue: 'factions_crescendo',
    subtitles: [
      {
        id: 's7-1',
        startMs: 250,
        endMs: 3250,
        lines: [
          'From the kingdoms of the central plains,',
          'to the frozen peaks of the north...',
        ],
        tone: 'heroic',
      },
      {
        id: 's7-2',
        startMs: 3400,
        endMs: 6250,
        lines: [
          'From the ancient forests,',
          'to the shadows of the southern desert...',
        ],
        tone: 'heroic',
      },
      {
        id: 's7-3',
        startMs: 6400,
        endMs: 8550,
        lines: ['The peoples of this forgotten age rose together.'],
        tone: 'heroic',
      },
      {
        id: 's7-4',
        startMs: 8700,
        endMs: 11850,
        lines: [
          'Steel, courage, cunning, precision, and magic —',
          'united against a common enemy.',
        ],
        tone: 'heroic',
      },
    ],
  },
  {
    id: 'scene-08-finale',
    chapterRoman: 'VIII',
    title: 'Magic & Machines',
    durationMs: 8000,
    assetFolder: 'assets/cinematic/prologue/scene-08-finale/',
    transitionIn: 'crossfade',
    transitionMs: 550,
    camera: { panXFrom: 0, panXTo: 0, panYFrom: 0, panYTo: -4, zoomFrom: 1.12, zoomTo: 1.0 },
    layers: [
      { id: 'divided-battlefield', role: 'background', parallaxDepth: 0.3 },
      { id: 'five-heroes', role: 'foreground', parallaxDepth: 0.9 },
      { id: 'him-looming-army', role: 'midground', parallaxDepth: 0.7 },
      { id: 'title-logo-reveal', role: 'effect', parallaxDepth: 1.0 },
    ],
    effects: ['camera_pullback', 'arcane_vs_circuit_clash', 'approved_title_logo_reveal'],
    audioCue: 'finale_climax',
    subtitles: [
      {
        id: 's8-1',
        startMs: 250,
        endMs: 3250,
        lines: [
          'An age of ancient magic now stands',
          'against the intelligence of a distant future.',
        ],
        tone: 'heroic',
      },
      {
        id: 's8-2',
        startMs: 3400,
        endMs: 5450,
        lines: [
          'Every battle teaches the enemy.',
          'Every defeat makes it wiser.',
        ],
        tone: 'dramatic',
      },
      {
        id: 's8-3',
        startMs: 5600,
        endMs: 7900,
        lines: ['The fate of history lies in your hands.'],
        tone: 'heroic',
      },
    ],
  },
];

export const PROLOGUE_TOTAL_DURATION_MS = PROLOGUE_SCENES.reduce(
  (sum, scene) => sum + scene.durationMs,
  0
);

export function getPrologueSceneOffsets(): number[] {
  const offsets: number[] = [];
  let acc = 0;
  for (const scene of PROLOGUE_SCENES) {
    offsets.push(acc);
    acc += scene.durationMs;
  }
  return offsets;
}

export function resolveProloguePlaybackPosition(globalMs: number): {
  sceneIndex: number;
  scene: PrologueSceneSpec;
  sceneLocalMs: number;
  sceneProgress: number;
  activeSubtitle: PrologueSubtitleCue | null;
} {
  const clamped = Math.max(0, Math.min(PROLOGUE_TOTAL_DURATION_MS, globalMs));
  let acc = 0;
  for (let i = 0; i < PROLOGUE_SCENES.length; i++) {
    const scene = PROLOGUE_SCENES[i];
    const end = acc + scene.durationMs;
    if (clamped < end || i === PROLOGUE_SCENES.length - 1) {
      const localMs = Math.max(0, Math.min(scene.durationMs, clamped - acc));
      const activeSubtitle =
        scene.subtitles.find((sub) => localMs >= sub.startMs && localMs <= sub.endMs) ?? null;
      return {
        sceneIndex: i,
        scene,
        sceneLocalMs: localMs,
        sceneProgress: Math.min(1, localMs / Math.max(1, scene.durationMs)),
        activeSubtitle,
      };
    }
    acc = end;
  }
  const last = PROLOGUE_SCENES[PROLOGUE_SCENES.length - 1];
  return {
    sceneIndex: PROLOGUE_SCENES.length - 1,
    scene: last,
    sceneLocalMs: last.durationMs,
    sceneProgress: 1,
    activeSubtitle: null,
  };
}
