export type UnitClassId = 'knight' | 'barbarian' | 'assassin' | 'archer' | 'mage';

export type Team = 'player' | 'ai';

export type Tier = 1 | 2 | 3;

export type Difficulty = 'easy' | 'normal' | 'hard';

export type GamePhase = 'PLAN' | 'AI_PREPARING' | 'PSO_TUNING' | 'BATTLE' | 'RESULT';

export type AppScreen = 'TITLE' | 'GAME' | 'EPOCH_SUMMARY';

export type ShapeType = 'square' | 'pentagon' | 'triangle' | 'circle' | 'hexagon';

export interface AxialCoord {
  q: number;
  r: number;
}

export interface PSOWeights {
  // Version 2 class-specific tactical preferences. Values are bounded [0, 1].
  w_allyProtection?: number;
  w_engagement?: number;
  p_shield?: number;
  w_cluster?: number;
  w_nearest?: number;
  p_cleave?: number;
  w_execute?: number;
  w_backline?: number;
  p_shadowSlash?: number;
  w_effectiveDamage?: number;
  d_kite?: number;
  p_volley?: number;
  w_splash?: number;
  p_freeze?: number;
  // Legacy v1 values are read only during save migration.
  w_lowestHP?: number;
  w_threat?: number;
  p_super?: number;
}

export type ClassPSOProfile = Record<UnitClassId, PSOWeights> & { schemaVersion?: 2 };

export interface PlacedUnit {
  id: string;
  classId: UnitClassId;
  tier: Tier;
  q: number;
  r: number;
}

export interface ValidationIssue {
  code: 'EMPTY_BOARD' | 'OVER_SPACE' | 'OVER_VALOR' | 'SHARED_HEX' | 'INVALID_ZONE';
  message: string;
  unitIds: string[];
}

export interface CombatLogEntry {
  tick: number;
  timeSec: number;
  team: Team | 'system';
  type: 'attack' | 'crit' | 'super' | 'kill' | 'status' | 'overclock';
  message: string;
  sourceId?: string;
  targetId?: string;
  shadowSlash?: ShadowSlashTier3Event;
}

export interface ShadowSlashCloneResult {
  targetId: string;
  targetHex: AxialCoord;
  landingHex: AxialCoord;
  facingDir: number;
  targetDistance: number;
  actualHPDamage: number;
  critical: boolean;
  killed: boolean;
}

export interface ShadowSlashTier3Event {
  assassinId: string;
  timestampMs: number;
  origin: AxialCoord;
  originFacingDir: number;
  initialVanishActive: boolean;
  criticalChance: number;
  availableTargets: number;
  clones: ShadowSlashCloneResult[];
  winningCloneIndex: number;
  finalPosition: AxialCoord;
  manaRefund: number;
  vanishTriggered: boolean;
  activationReason: 'utility' | 'patience';
  superPatience: number;
  backlineInfiltration: boolean;
}

export type VisualEffectType =
  | 'damage'
  | 'heal'
  | 'aoe_ring'
  | 'flower_aoe'
  | 'cone_rays'
  | 'teleport'
  | 'shadow_slash'
  | 'taunt_ring'
  | 'shatter'
  | 'projectile'
  | 'melee_swipe'
  | 'barbarian_cleave'
  | 'splash_arc'
  | 'cleave_arc';

export interface VisualEffect {
  id: string;
  type: VisualEffectType;
  team: Team;
  q: number;
  r: number;
  targetQ?: number;
  targetR?: number;
  directions?: number[];
  rayAnglesRad?: number[];
  projectileStyle?: 'arrow' | 'orb' | 'super_orb';
  text?: string;
  isCrit?: boolean;
  shadowSlash?: ShadowSlashTier3Event;
  ttlTicks: number;
  maxTtlTicks: number;
}

export interface BattleUnitState {
  id: string;
  team: Team;
  classId: UnitClassId;
  tier: Tier;
  q: number;
  r: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  baseAtkSpeed: number;
  moveSpeed: number;
  range: number;
  critRate: number;
  maxEnergy: number;
  energy: number;
  shield: number;
  shieldTicks: number;
  tauntTicks: number;
  tauntSourceId: string | null;
  freezeTicks: number;
  stunTicks: number;
  slowTicks: number;
  atkSlowTicks: number;
  moveSlowTicks: number;
  attackCount: number;
  incomingAttackCount: number;
  atkSpeedStacks: number;
  hpLostRemainder: number;
  frenzyTicks: number;
  frenzyUsed: boolean;
  initialVanishTicks: number;
  killVanishTicks: number;
  // Combined visibility timer kept for existing rendering and UI consumers.
  vanishTicks: number;
  vanishBonusReady: boolean;
  overdriveTicks: number;
  actionCooldownTicks: number;
  moveCooldownTicks: number;
  superWaitTicks: number;
  facingDir: number;
  targetId: string | null;
  alive: boolean;
  hitFlashTicks: number;
  kills: number;
  damageDealt: number;
  damageTaken: number;
}

export interface BattleSnapshot {
  tick: number;
  elapsedMs: number;
  units: BattleUnitState[];
  effects: VisualEffect[];
  overclockCountdownMs: number | null;
  isSuddenDeath?: boolean;
}

export interface BattleResult {
  battlefieldVersion?: number;
  rulesVersion?: number;
  winner: Team;
  ticks: number;
  durationMs: number;
  seed: number;
  playerRemainingHpPct: number;
  aiRemainingHpPct: number;
  playerSurvivors: number;
  aiSurvivors: number;
  playerTotalDamage: number;
  aiTotalDamage: number;
  finalUnits: BattleUnitState[];
  logs: CombatLogEntry[];
  snapshots?: BattleSnapshot[];
  fitnessSnapshot: BattleFitnessSnapshot;
}

export interface BattleFitnessSideSnapshot {
  initialHp: number;
  remainingHp: number;
  maxInitialUnitHp: number;
  maxRemainingUnitHp: number;
  initialCount: number;
  aliveCount: number;
}

export interface BattleFitnessSnapshot {
  player: BattleFitnessSideSnapshot;
  ai: BattleFitnessSideSnapshot;
}

export interface YearLog {
  epoch: number;
  year: number;
  playerFormation: PlacedUnit[];
  aiFormation: PlacedUnit[];
  playerWeights: ClassPSOProfile;
  aiWeights: ClassPSOProfile;
  winner: Team;
  seed: number;
  durationMs: number;
  playerRemainingHpPct: number;
  aiRemainingHpPct: number;
  playerSurvivors: number;
  aiSurvivors: number;
  rulesVersion?: number;
  battlefieldVersion?: number;
  formationBattlefieldVersion?: number;
  originalDeployment?: {
    playerFormation: PlacedUnit[];
    aiFormation: PlacedUnit[];
  };
}

export interface GAProgress {
  generation: number;
  totalGenerations: number;
  bestFitness: number;
  fitnessHistory: number[];
  battlesSimulated: number;
  elapsedMs: number;
  done: boolean;
  statusText: string;
}

export interface PSOProgress {
  stage: 'AI' | 'PLAYER';
  iteration: number;
  totalIterations: number;
  bestFitness: number;
  fitnessHistory: number[];
  battlesSimulated: number;
  elapsedMs: number;
  done: boolean;
}

export interface GAResultPayload {
  formation: PlacedUnit[];
  fitness: number;
  fitnessHistory: number[];
  generationsRun: number;
  battlesSimulated: number;
  elapsedMs: number;
  classAppearances: Record<UnitClassId, number>;
  tierSum: Record<UnitClassId, number>;
  candidateCount: number;
  uniqueFormationsEvaluated: number;
  evaluationRequests: number;
  cacheHits: number;
  cacheMisses: number;
  winRate: number;
  cutoffReason: 'completed' | 'deadline' | 'none';
}

export interface PSOResultPayload {
  aiWeights: ClassPSOProfile;
  playerWeights: ClassPSOProfile;
  aiCampaignWeights: ClassPSOProfile;
  playerCampaignWeights: ClassPSOProfile;
  aiValidated: boolean;
  playerValidated: boolean;
  aiCampaignValidated: boolean;
  playerCampaignValidated: boolean;
  aiDefaultFitness: number;
  aiIncumbentFitness: number;
  aiTunedFitness: number;
  playerDefaultFitness: number;
  playerIncumbentFitness: number;
  playerTunedFitness: number;
  validationSeeds: number;
  cacheHits: number;
  cacheMisses: number;
  cutoffReason: 'completed' | 'deadline' | 'none';
  battlesSimulated: number;
  elapsedMs: number;
}

export interface AblationImpact {
  classId: UnitClassId;
  count: number;
  baseAiWinRate: number;
  ablatedAiWinRate: number;
  deltaWinRate: number;
}

export interface BattleExplanation {
  headline: string;
  compositionReasons: string[];
  tacticalReasons: string[];
  ablations: AblationImpact[];
}

export interface BalanceStats {
  totalAiCandidatesEvaluated: number;
  classTopAppearanceCounts: Record<UnitClassId, number>;
  classWins: Record<UnitClassId, number>;
  classMatches: Record<UnitClassId, number>;
  classTierSum: Record<UnitClassId, number>;
  classDeployCount: Record<UnitClassId, number>;
}

export interface GameSettings {
  difficulty: Difficulty;
  animationSpeed: 1 | 2 | 4;
  colorBlindMode: boolean;
  showDamageNumbers: boolean;
  showCoordinates: boolean;
  showRangeOverlay: boolean;
  showFacingArcs: boolean;
  autoTunePlayer: boolean;
  soundEnabled: boolean;
}

export interface CampaignState {
  battlefieldVersion: number;
  incompatibleDeployments?: {
    battlefieldVersion: number;
    formations: Partial<Record<'playerFormation' | 'aiFormation' | 'lastYearPlayerFormation' | 'lastKnownAiFormation', PlacedUnit[]>>;
  };
  screen: AppScreen;
  epoch: number;
  year: number;
  phase: GamePhase;
  playerWins: number;
  aiWins: number;
  playerValorEarned: number;
  aiValorEarned: number;
  consecutiveLosses: number;
  effectiveDifficultyDrop: boolean;
  playerFormation: PlacedUnit[];
  lastYearPlayerFormation: PlacedUnit[];
  aiFormation: PlacedUnit[];
  lastKnownAiFormation: PlacedUnit[];
  playerWeights: ClassPSOProfile;
  aiWeights: ClassPSOProfile;
  lastBestAiWeights: ClassPSOProfile;
  lastBestPlayerWeights: ClassPSOProfile;
  currentEpochLogs: YearLog[];
  trainingHistory: YearLog[];
  battleSeed: number;
  lastBattleResult: BattleResult | null;
  lastGaStats: GAResultPayload | null;
  lastPsoStats: PSOResultPayload | null;
  lastExplanation: BattleExplanation | null;
  balanceStats: BalanceStats;
  tutorialCompleted: boolean;
}
