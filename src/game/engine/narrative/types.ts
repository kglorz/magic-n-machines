import type { SynergyTag } from '../classes';
import type {
  AblationImpact,
  BattleResult,
  BattleTacticalTelemetry,
  BattleTelemetrySummary,
  ClassPSOProfile,
  Difficulty,
  GAResultPayload,
  HimPersonalityStage,
  NarrativeHistoryState,
  PSOResultPayload,
  PSOWeights,
  PlacedUnit,
  PsoWeightChange,
  Team,
  UnitClassId,
  YearLog,
} from '../types';

export type EvidenceAvailability = 'available' | 'partial' | 'unavailable';

export interface EvidenceRef {
  key: string;
  source:
    | 'battle_result'
    | 'combat_telemetry'
    | 'tactical_telemetry'
    | 'formation'
    | 'history'
    | 'ga_ablation'
    | 'ga_stats'
    | 'pso_stats';
  detail: string;
  availability: EvidenceAvailability;
}

export type BattleOutcomeMargin = 'decisive' | 'clear' | 'narrow';

export type StrategicObservationId =
  | 'frontline_durability'
  | 'backline_dominance'
  | 'assassin_threats'
  | 'sustained_melee_pressure'
  | 'magical_area_damage'
  | 'synergy_dependency'
  | 'formation_predictability'
  | 'formation_diversity'
  | 'tier_concentration'
  | 'deployment_vulnerability'
  | 'strategic_adaptation'
  | 'endurance_advantage'
  | 'effective_machine_composition'
  | 'strategic_baseline_record';

export type TacticalObservationId =
  | 'inefficient_targeting'
  | 'missed_execution'
  | 'failed_backline_engagement'
  | 'ineffective_positioning'
  | 'poor_kiting'
  | 'excessive_clustering'
  | 'ineffective_super_timing'
  | 'ineffective_area_targeting'
  | 'inadequate_ally_protection'
  | 'incomplete_eliminations'
  | 'effective_execution'
  | 'effective_kiting'
  | 'effective_defensive_behavior'
  | 'effective_area_damage'
  | 'effective_ability_timing'
  | 'tactical_insufficient_evidence';

export type ResponseStatus = 'candidate' | 'applied' | 'retain' | 'investigate';

export interface ClassPerformanceStats {
  count: number;
  maxTier: number;
  avgTier: number;
  survivors: number;
  damageDealt: number;
  damageTaken: number;
  healingDone: number;
  shieldAbsorbed: number;
  allyProtectionValue: number;
  tauntedHitsIntercepted: number;
  kills: number;
  supersCast: number;
  passiveActivations: number;
  ccInflictedMs: number;
  overkillDealt: number;
  vanguardHpLost: number;
  vanguardManaGained: number;
  vanguardSuperCasts: number;
  tauntActivations: number;
  tauntAffectedEnemies: number;
  tauntTotalDurationMs: number;
  tauntRedirects: number;
  openingStealthMs: number;
  killStealthActivations: number;
  invisibleHexesMoved: number;
  accessedBacklineCount: number;
  damageTakenBeforeEngagement: number;
  superDamageDealt: number;
  superKills: number;
  cloneKills: number;
  superRelocations: number;
  postKillMoves: number;
  eligibleRangedAttacksAbsorbed: number;
  eligibleShieldAbsorbed: number;
  reflectionDamageBudget: number;
  retaliationProjectilesLaunched: number;
  retaliationImpacts: number;
  retaliationCancelled: number;
  reflectedDamageAbsorbedByShields: number;
  reflectedHpDamageDealt: number;
  reflectedKills: number;
}

export interface BattleObservationReport {
  battleKey: string;
  epoch: number;
  year: number;
  winner: Team;
  playerWon: boolean;
  aiWon: boolean;
  isDraw: boolean;
  isFirstEncounter: boolean;
  isEpochFinished: boolean;
  difficulty: Difficulty;
  margin: BattleOutcomeMargin;
  enteredSuddenDeath: boolean;
  normalDurationMs: number;
  suddenDeathDurationMs: number;
  durationMs: number;

  playerRemainingHpPct: number;
  aiRemainingHpPct: number;
  playerSurvivors: number;
  aiSurvivors: number;
  playerUnitCount: number;
  aiUnitCount: number;

  availability: {
    battleResult: EvidenceAvailability;
    telemetry: EvidenceAvailability;
    tactical: EvidenceAvailability;
    ablation: EvidenceAvailability;
    ga: EvidenceAvailability;
    pso: EvidenceAvailability;
    history: EvidenceAvailability;
  };

  playerComposition: {
    counts: Record<UnitClassId, number>;
    distinctClasses: number;
    primaryClass: UnitClassId | null;
    avgTier: number;
    tier2PlusCount: number;
    tier3Count: number;
    frontlineCount: number;
    backlineCount: number;
    exposedBacklineCount: number;
    clusteredPairs: number;
    synergyCounts: Record<SynergyTag, number>;
    activeSynergies: Array<{ tag: SynergyTag; count: number; level: 1 | 2 }>;
    strongestSynergy: { tag: SynergyTag; count: number; level: 1 | 2 } | null;
    signature: string;
    hasMagic: boolean;
  };

  aiComposition: {
    counts: Record<UnitClassId, number>;
    distinctClasses: number;
    avgTier: number;
    frontlineCount: number;
    backlineCount: number;
    clusteredPairs: number;
    synergyCounts: Record<SynergyTag, number>;
    activeSynergies: Array<{ tag: SynergyTag; count: number; level: 1 | 2 }>;
  };

  historyContext: {
    priorMatches: number;
    playerPriorWins: number;
    aiPriorWins: number;
    consecutivePlayerWins: number;
    consecutiveAiWins: number;
    sameCompositionAsLast: boolean;
    samePlacementAsLast: boolean;
    isRepeatedStrategy: boolean;
    isMajorStrategyShift: boolean;
    repeatedSignatureCount: number;
    dominantHistoricalClass: UnitClassId | null;
    dominantHistoricalRate: number;
  };

  playerCombat: {
    damageDealt: number;
    damageTaken: number;
    healingDone: number;
    shieldAbsorbed: number;
    allyProtectionValue: number;
    kills: number;
    supersCast: number;
    ccInflictedMs: number;
    byClass: Record<UnitClassId, ClassPerformanceStats>;
  };

  aiCombat: {
    damageDealt: number;
    damageTaken: number;
    healingDone: number;
    shieldAbsorbed: number;
    allyProtectionValue: number;
    kills: number;
    supersCast: number;
    ccInflictedMs: number;
    byClass: Record<UnitClassId, ClassPerformanceStats>;
    tactical: BattleTacticalTelemetry['byTeam']['ai'] | null;
    playerTactical: BattleTacticalTelemetry['byTeam']['player'] | null;
  };

  gaContext: {
    ran: boolean;
    usedHistory: boolean;
    ablations: AblationImpact[];
    topAblation: AblationImpact | null;
  };

  psoContext: {
    ran: boolean;
    aiValidated: boolean;
    aiWeights: ClassPSOProfile;
    previousAiWeights?: ClassPSOProfile;
    aiWeightChanges: PsoWeightChange[];
    playerWeightChanges: PsoWeightChange[];
  };
}

export interface PersonalityProfile {
  stage: HimPersonalityStage;
  title: string;
  toneSummary: string;
}

export interface ObservationRuleMetadata {
  id: string;
  requiredEvidence: string[];
  minConfidence: number;
  conceptKey: string;
}

export interface StrategicObservationCandidate {
  id: StrategicObservationId;
  ruleId: string;
  conceptKey: string;
  requiredEvidence: string[];
  evidenceRefs: EvidenceRef[];
  confidence: number;
  impact: number;
  relevance: number;
  novelty: number;
  priority?: number;
  primaryClass?: UnitClassId;
  observationLabel: string;
  observationTitle: string;
  objectiveLabel: string;
  nextObjective: string;
  responseStatus: ResponseStatus;
  patternStatus?: 'persistent' | 'new' | 'abandoned' | 'resolved' | 'none';
  templateId: string;
  statement: string;
  compactStatement: string;
}

export interface TacticalObservationCandidate {
  id: TacticalObservationId;
  ruleId: string;
  conceptKey: string;
  requiredTelemetry: string[];
  evidenceRefs: EvidenceRef[];
  confidence: number;
  impact: number;
  relevance: number;
  novelty: number;
  priority?: number;
  relevantClass?: UnitClassId;
  relatedParams: (keyof PSOWeights)[];
  isSuccessObservation: boolean;
  observationLabel: string;
  observationTitle: string;
  adjustmentLabel: string;
  candidateAdjustment: string;
  responseStatus: ResponseStatus;
  templateId: string;
  statement: string;
  compactStatement: string;
}

export interface PriorityWeights {
  impact: number;
  confidence: number;
  relevance: number;
  novelty: number;
}

export interface NarrativeTemplate {
  templateId: string;
  category: string;
  compatibleStages: readonly HimPersonalityStage[] | 'all';
  requiredEvidence: readonly string[];
  compatibleOutcomes: readonly Team[] | 'all';
  requiredClasses?: readonly UnitClassId[];
  statement: string;
  compactStatement: string;
  observationLabel: string;
  observationTitle: string;
  proposedResponse: string;
  responseStatus: ResponseStatus;
}

export interface HimNarrativeInput {
  epoch: number;
  year: number;
  seed: number;
  difficulty?: Difficulty;
  winner: Team;
  isEpochFinished?: boolean;
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  playerWeights: ClassPSOProfile;
  aiWeights: ClassPSOProfile;
  previousAiWeights?: ClassPSOProfile;
  previousPlayerWeights?: ClassPSOProfile;
  aiWeightChanges?: readonly PsoWeightChange[];
  playerWeightChanges?: readonly PsoWeightChange[];
  currentEpochLogs: readonly YearLog[];
  trainingHistory: readonly YearLog[];
  ablations: readonly AblationImpact[];
  battleResult?: BattleResult | null;
  telemetry?: BattleTelemetrySummary | null;
  gaStats?: GAResultPayload | null;
  psoStats?: PSOResultPayload | null;
  narrativeHistory?: NarrativeHistoryState | null;
}

export interface HimNarrativeOutput {
  personality: PersonalityProfile;
  analysis: BattleObservationReport;
  quoteId: string;
  quote: string;
  compactQuote: string;
  strategic: StrategicObservationCandidate;
  tactical: TacticalObservationCandidate;
  updatedHistory: NarrativeHistoryState;
}
