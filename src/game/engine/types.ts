import type { AbilityCastId, AbilityCastKind, AbilityCastPhase } from './casting';
import type { TeamSynergyRanks } from './classes';
import type { CombatPolicyIdentity } from './combat/controllerPolicy';
import type { TacticalDecision } from './combat/tacticalController';
import type { CampaignIntelligence, TacticalRevision } from './optimization/intelligenceTypes';
import type { SharedTacticalMemory } from './optimization/sharedTacticalMemory';
import type { SharedPSODiagnostics } from './optimization/sharedPso';

export type UnitClassId = 'knight' | 'barbarian' | 'assassin' | 'archer' | 'mage';

export type Team = 'player' | 'ai';

export type Tier = 1 | 2 | 3;

export type Difficulty = 'easy' | 'normal' | 'hard';

export type GamePhase = 'PLAN' | 'AI_PREPARING' | 'PSO_TUNING' | 'BATTLE' | 'RESULT';

export type AppScreen = 'TITLE' | 'GAME' | 'EPOCH_SUMMARY';

export type PlayerFaction = 'magic' | 'machine';

export type AssetFaction = 'humanity' | 'machines';

export type SaveSlotId = 1 | 2 | 3;

export type ShapeType = 'square' | 'pentagon' | 'triangle' | 'circle' | 'hexagon';

export interface AxialCoord {
  q: number;
  r: number;
}

export interface PSOWeights {
  // Version 2 class-specific tactical preferences. Values are bounded [0, 1].
  w_allyProtection?: number;
  w_assistance?: number;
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

export type ClassPSOProfile = Record<UnitClassId, PSOWeights> & { schemaVersion?: 2 | 3 };

export interface PlacedUnit {
  id: string;
  classId: UnitClassId;
  tier: Tier;
  q: number;
  r: number;
}

export interface ValidationIssue {
  code: 'EMPTY_BOARD' | 'OVER_SPACE' | 'OVER_VALOR' | 'SHARED_HEX' | 'INVALID_ZONE' | 'DUPLICATE_ID';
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
  archerBarrage?: {
    origin: AxialCoord;
    aim: AxialCoord;
    projectileCount: number;
    potentialHits: number;
    hits: number;
    hitsByTarget: (AxialCoord & { targetId: string; count: number })[];
  };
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

export type DamageSourceKind =
  | 'melee_basic'
  | 'ranged_basic'
  | 'melee_super'
  | 'ranged_super_direct'
  | 'assassin_super'
  | 'mage_splash'
  | 'mage_super_aoe'
  | 'mage_shatter'
  | 'indirect_aoe'
  | 'sudden_death'
  | 'reflection';

export type VisualEffectType =
  | 'damage'
  | 'heal'
  | 'aoe_ring'
  | 'flower_aoe'
  | 'cone_rays'
  | 'teleport'
  | 'shadow_slash'
  | 'taunt_ring'
  | 'stealth_end'
  | 'shatter'
  | 'projectile'
  | 'melee_swipe'
  | 'barbarian_cleave'
  | 'splash_arc'
  | 'cleave_arc'
  | 'shield_reflect_ripple'
  | 'retaliation_burst'
  | 'retaliation_cancel';

export interface VisualEffect {
  id: string;
  type: VisualEffectType;
  team: Team;
  q: number;
  r: number;
  targetQ?: number;
  targetR?: number;
  victimQ?: number;
  victimR?: number;
  sourceQ?: number;
  sourceR?: number;
  sourceId?: string;
  directions?: number[];
  rayAnglesRad?: number[];
  rayLengths?: number[];
  classId?: UnitClassId;
  casterTier?: Tier;
  radiusHexes?: number;
  projectileStyle?: 'arrow' | 'pulse' | 'orb' | 'super_orb' | 'twin_lightning' | 'lightning_converge';
  text?: string;
  isCrit?: boolean;
  killed?: boolean;
  shadowSlash?: ShadowSlashTier3Event;
  reflectionPct?: number;
  shardCount?: number;
  projectileId?: string;
  ttlTicks: number;
  maxTtlTicks: number;
}

export interface RetaliationProjectileState {
  id: string;
  sourceId: string;
  sourceTeam: Team;
  targetId: string;
  startQ: number;
  startR: number;
  currentQ: number;
  currentR: number;
  targetQ: number;
  targetR: number;
  damageBudget: number;
  absorbedFromShield: number;
  reflectionPct: number;
  shardCount: number;
  visualStyle: 'knight_blue_shards' | 'e403_red_shards';
  launchedTick: number;
  travelTicksElapsed: number;
  status: 'traveling' | 'resolved' | 'cancelled';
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
  reflectiveShield?: number;
  reflectiveShieldPct?: number;
  reflectiveShieldOwnerId?: string | null;
  reflectiveShieldTicks?: number;
  guardTargetId?: string | null;
  protectionTargetId?: string | null;
  protectionAllyId?: string | null;
  tauntTicks: number;
  tauntDurationTicks?: number;
  tauntSourceId: string | null;
  freezeTicks: number;
  freezeSourceTeam?: Team;
  fieldSourceTeam?: Team;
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
  activeCast?: ActiveCastState | null;
}

export interface ActiveCastState {
  abilityId: AbilityCastId;
  kind: AbilityCastKind;
  phase: AbilityCastPhase;
  startedTick: number;
  durationTicks: number;
  remainingTicks: number;
  locksMovement: boolean;
  locksBasicAttack: boolean;
  lockedHex: AxialCoord;
}

export interface BattleSnapshot {
  tick: number;
  elapsedMs: number;
  units: BattleUnitState[];
  effects: VisualEffect[];
  retaliationProjectiles?: RetaliationProjectileState[];
  overclockCountdownMs: number | null;
  isSuddenDeath?: boolean;
}

export interface BattleUnitTelemetry {
  firstSuperMs?: number;
  ccReceivedMs?: number;
  frenzyMs?: number;
  voluntaryMoves?: number;
  idleMs?: number;
  id: string;
  team: Team;
  classId: UnitClassId;
  tier: Tier;
  actualDamageDealt: number;
  actualDamageTaken: number;
  overkillDealt: number;
  healingDone: number;
  overhealing: number;
  shieldGrantedSelf: number;
  shieldGrantedAllies: number;
  shieldAbsorbed: number;
  shieldAbsorbedForAllies: number;
  allyProtectionValue: number;
  tauntedHitsIntercepted: number;
  kills: number;
  supersCast: number;
  passiveActivations: number;
  ccInflictedMs: number;
  basicAttacks: number;
  survivedMs: number;
  diedAtMs: number | null;
  finalHp: number;
  maxHp: number;
  survived: boolean;
  suddenDeathDamageTaken: number;
  killedBySuddenDeath: boolean;
  castLockMs?: number;
  stationaryCasts?: number;
  vanguardHpLost?: number;
  vanguardManaGained?: number;
  vanguardSuperCasts?: number;
  tauntActivations?: number;
  tauntAffectedEnemies?: number;
  tauntTotalDurationMs?: number;
  tauntRedirects?: number;
  openingStealthMs?: number;
  killStealthActivations?: number;
  invisibleHexesMoved?: number;
  totalStealthMs?: number;
  firstEngagementMs?: number | null;
  accessedBackline?: boolean;
  damageTakenBeforeEngagement?: number;
  superDamageDealt?: number;
  superKills?: number;
  cloneKills?: number;
  superRelocations?: number;
  postKillMoves?: number;
  eligibleRangedAttacksAbsorbed?: number;
  eligibleShieldAbsorbed?: number;
  reflectionDamageBudget?: number;
  retaliationProjectilesLaunched?: number;
  retaliationImpacts?: number;
  retaliationCancelled?: number;
  reflectedDamageAbsorbedByShields?: number;
  reflectedHpDamageDealt?: number;
  reflectedKills?: number;
}

export interface TeamBattleTelemetry {
  team: Team;
  unitCount: number;
  survivingUnits: number;
  remainingHp: number;
  initialHp: number;
  remainingHpPct: number;
  actualDamageDealt: number;
  actualDamageTaken: number;
  healingDone: number;
  shieldGranted: number;
  shieldAbsorbed: number;
  kills: number;
  supersCast: number;
  passiveActivations: number;
  ccInflictedMs: number;
  allyProtectionValue: number;
  suddenDeathDamageTaken: number;
  suddenDeathDeaths: number;
  eligibleRangedAttacksAbsorbed?: number;
  eligibleShieldAbsorbed?: number;
  reflectionDamageBudget?: number;
  retaliationProjectilesLaunched?: number;
  retaliationImpacts?: number;
  retaliationCancelled?: number;
  reflectedDamageAbsorbedByShields?: number;
  reflectedHpDamageDealt?: number;
  reflectedKills?: number;
}

export interface BattleTacticalTelemetry {
  byTeam: Record<
    Team,
    {
      attacksForcedByTaunt: number;
      freeTargetAttacks: number;
      missedExecutions: number;
      lowHpExecutes: number;
      assassinBacklineAttacks: number;
      assassinFrontlineAttacks: number;
      rangedKiteMoves: number;
      rangedKiteBlocked: number;
      rangedKiteOpportunitiesMissed: number;
      rangedMeleeHitsWhileAbleToKite: number;
      barrageCasts: number;
      barrageTotalHits: number;
      barragePotentialHits: number;
      cleaveCasts: number;
      cleaveTotalTargetsHit: number;
      cleaveSingleTargetCastsWhenClusterAvailable: number;
      pillarCasts: number;
      pillarTotalTargetsHit: number;
      pillarMaxClusterAvailable: number;
      mageSplashHits: number;
      unusedShieldExpired: number;
      aoeMultiHitsTaken: number;
      backlineDeathsWithoutProtection: number;
      castLockedTicks?: number;
      moveBlockedByCastLock?: number;
      moveBlockedByCc?: number;
      moveBlockedByCooldown?: number;
      moveBlockedByNoPath?: number;
      tacticalHoldTicks?: number;
    }
  >;
}

export interface BattleTelemetrySummary {
  normalDurationMs: number;
  suddenDeathDurationMs: number;
  enteredSuddenDeath: boolean;
  teams: Record<Team, TeamBattleTelemetry>;
  units: BattleUnitTelemetry[];
  tactical?: BattleTacticalTelemetry;
}

export interface BattleResult {
  combatPolicy?: CombatPolicyIdentity;
  tacticalDecisions?: TacticalDecision[];
  battlefieldVersion?: number;
  rulesVersion?: number;
  playerFaction?: PlayerFaction;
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
  telemetry?: BattleTelemetrySummary;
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

export interface DamageMeterEntry {
  id: string;
  team: Team;
  classId: UnitClassId;
  tier: Tier;
  damageDealt: number;
}

export interface YearChronicleTelemetry {
  enteredSuddenDeath: boolean;
  mvp?: {
    unitId: string;
    title: string;
    score: number;
    highlights: { label: string; value: string }[];
  };
}

export interface YearLog {
  tacticalSearch?: SharedPSODiagnostics;
  sharedTacticsBefore?: SharedTacticalMemory;
  sharedTacticsAfter?: SharedTacticalMemory;
  combatPolicy?: CombatPolicyIdentity;
  battleId?: string;
  recordedAt?: number;
  budget?: { armyCapacity: number; playerValor: number; aiChips: number };
  tacticalRevision?: TacticalRevision;
  tacticalValidationAttempted?: boolean;
  activeSynergies?: Record<Team, TeamSynergyRanks>;
  telemetry?: Pick<BattleTelemetrySummary, 'teams' | 'tactical' | 'enteredSuddenDeath'>;
  optimizerStats?: { candidates: number; classAppearances: Record<UnitClassId, number> };
  epoch: number;
  year: number;
  playerFaction?: PlayerFaction;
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
  unitDamage?: DamageMeterEntry[];
  chronicle?: YearChronicleTelemetry;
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
  stage: 'AI' | 'PLAYER' | 'SHARED';
  iteration: number;
  totalIterations: number;
  bestFitness: number;
  fitnessHistory: number[];
  battlesSimulated: number;
  elapsedMs: number;
  done: boolean;
}

export interface GAResultPayload {
  intelligence?: {
    source: 'elite' | 'pattern' | 'search';
    historicalOpponents: number;
    predictedOpponents: number;
    observedClass?: UnitClassId;
    observationCount?: number;
    predictability?: number;
  };
  diagnostics?: {
    configuredPopulation: number;
    evaluatedInitialPopulation: number;
    configuredGenerations: number;
    averageSimulationMs: number;
    selectionStage: 'fallback' | 'screen' | 'refinement' | 'finalist';
    compositionDiversity: number;
  };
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

export interface PSOSearchDiagnostics {
  profileSource?: 'fixed' | 'searched' | 'reused' | 'fallback';
  trainingSeedList?: number[];
  validationSeedList?: number[];
  configuredParticles: number;
  particlesEvaluated: number;
  configuredIterations: number;
  completedIterations: number;
  initialFitness: number | null;
  bestTrainingFitness: number | null;
  finalFitness: number | null;
  fitnessImprovement: number | null;
  validationSamples: number;
  optimizedParameters: Partial<ClassPSOProfile>;
}

export interface PSOResultPayload {
  shared?: SharedPSODiagnostics;
  sharedMemory?: SharedTacticalMemory;
  sharedProfile?: ClassPSOProfile;
  diagnostics?: { ai?: PSOSearchDiagnostics; player?: PSOSearchDiagnostics };
  aiTacticalChallenger?: TacticalRevision;
  aiCampaignValidationMs?: number;
  aiCampaignValidationBattles?: number;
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

export interface PsoWeightChange {
  classId: UnitClassId;
  unitName: string;
  paramKey: keyof PSOWeights;
  label: string;
  previous: number;
  current: number;
  delta: number;
}

export type HimPersonalityStage =
  | 'conqueror'
  | 'observer'
  | 'adversary'
  | 'obsessive'
  | 'intended_master';

export type NarrativeHistoryPatternStatus = 'persistent' | 'new' | 'abandoned';

export interface NarrativeHistoryEntrySummary {
  battleKey: string;
  epoch: number;
  year: number;
  winner: Team;
  quoteId: string;
  strategicId: string;
  tacticalId: string;
  playerSignature: string;
  threatClasses: UnitClassId[];
}

export interface NarrativeHistoryState {
  schemaVersion: 1;
  recentQuoteIds: string[];
  recentStrategicIds: string[];
  recentTacticalIds: string[];
  observedFormationSignatures: string[];
  lastPlayerSignature: string | null;
  establishedThreatClasses: UnitClassId[];
  resolvedThreatClasses: UnitClassId[];
  recentBattles: NarrativeHistoryEntrySummary[];
}

export interface HimIntelBlock {
  observed: string;
  optimized: string;
  next: string;
  narrative?: string;
  compactNarrative?: string;
  primaryLabel?: string;
  primaryValue?: string;
  secondaryLabel?: string;
  secondaryValue?: string;
  observationId?: string;
  templateId?: string;
  responseStatus?: 'candidate' | 'applied' | 'retain' | 'investigate';
  relatedClass?: UnitClassId;
  relatedParams?: (keyof PSOWeights)[];
  confidence?: number;
  changes?: PsoWeightChange[];
}

export interface BattleExplanation {
  headline: string;
  compositionReasons: string[];
  tacticalReasons: string[];
  ablations: AblationImpact[];
  himQuote?: string;
  himQuoteCompact?: string;
  himPersonalityStage?: HimPersonalityStage;
  himQuoteId?: string;
  updatedNarrativeHistory?: NarrativeHistoryState;
  gaInsights?: {
    summary: string;
    findings: string[];
  };
  psoInsights?: {
    ran: boolean;
    validated: boolean;
    summary: string;
    weightChanges: PsoWeightChange[];
    playerWeightChanges?: PsoWeightChange[];
    postBattleObservations: string[];
    pendingNote: string;
  };
  himReport?: {
    ga: HimIntelBlock;
    enemyPso: HimIntelBlock;
    humanityPso: HimIntelBlock;
    telemetry: HimIntelBlock;
  };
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
  animationSpeed: 1 | 2;
  colorBlindMode: boolean;
  showDamageNumbers: boolean;
  showCoordinates: boolean;
  showRangeOverlay: boolean;
  showFacingArcs: boolean;
  autoTunePlayer: boolean;
  soundEnabled: boolean;
}

export interface CampaignState {
  sharedTactics?: SharedTacticalMemory;
  battleCombatPolicy?: CombatPolicyIdentity;
  slotId?: SaveSlotId;
  playerFaction?: PlayerFaction;
  intelligence?: CampaignIntelligence;
  pendingIntelligenceEpoch?: { epoch: number; difficulty: Difficulty };
  rulesVersion?: number;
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
  narrativeHistory?: NarrativeHistoryState;
  balanceStats: BalanceStats;
  tutorialCompleted: boolean;
}

export interface SaveSlotSummary {
  slotId: SaveSlotId;
  machineUnlocked: boolean;
  prologueWatched?: boolean;
  highestEpochCleared: number;
  lastPlayedFaction: PlayerFaction | null;
  lastPlayedAt: number | null;
  magic: CampaignState | null;
  machine: CampaignState | null;
}
