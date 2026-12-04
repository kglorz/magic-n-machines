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
  w_nearest: number;
  w_lowestHP: number;
  w_threat: number;
  d_kite: number;
  p_super: number;
}

export type ClassPSOProfile = Record<UnitClassId, PSOWeights>;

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
}

export type VisualEffectType =
  | 'damage'
  | 'heal'
  | 'aoe_ring'
  | 'flower_aoe'
  | 'cone_rays'
  | 'teleport'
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
  attackCount: number;
  atkSpeedStacks: number;
  hpLostRemainder: number;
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
}

export interface PSOResultPayload {
  aiWeights: ClassPSOProfile;
  playerWeights: ClassPSOProfile;
  aiValidated: boolean;
  playerValidated: boolean;
  aiDefaultFitness: number;
  aiTunedFitness: number;
  playerDefaultFitness: number;
  playerTunedFitness: number;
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
