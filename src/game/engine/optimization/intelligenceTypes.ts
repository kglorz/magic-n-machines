import type { SynergyTag } from '../classes';
import type { ClassPSOProfile, Difficulty, PlacedUnit, Tier, UnitClassId } from '../types';

export const INTELLIGENCE_VERSION = 1;
export const BENCHMARK_VERSION = 'him-benchmark-2';
export const FITNESS_VERSION = 'win-hp-survival-1';

export const ARCHETYPES = [
  'defensive', 'aggressive', 'infiltration', 'ranged', 'area', 'balanced',
  'synergy', 'spread', 'compact', 'unconventional',
] as const;
export type Archetype = typeof ARCHETYPES[number];
export type LearningMode = 'baseline' | 'persistent' | 'progression';

export interface EvaluationSummary {
  samples: number;
  fitness: number;
  winRate: number;
  hpMargin: number;
  survivorMargin: number;
  survivalMargin: number;
  suddenDeathRate: number;
  durationMs: number;
  worstFitness: number;
  byArchetype: Partial<Record<Archetype, { samples: number; fitness: number; winRate: number }>>;
}

export interface ValidationDecision {
  status: 'accepted' | 'retained' | 'insufficient' | 'deadline' | 'deferred' | 'unavailable';
  incumbent?: EvaluationSummary;
  challenger?: EvaluationSummary;
  runtimeMs: number;
  simulations: number;
}

export interface StrategicPattern {
  proportions: Record<UnitClassId, number>;
  tierInvestment: Record<UnitClassId, number>;
  depthByClass: Record<UnitClassId, number>;
  laneByClass?: Record<UnitClassId, number>;
  tierDistribution?: Record<Tier, number>;
  synergyRanks?: Partial<Record<SynergyTag, 2 | 3>>;
  synergies: SynergyTag[];
  frontline: number;
  ranged: number;
  spread: number;
  protection: number;
  carryClass: UnitClassId;
}

export interface PlayerBehaviorProfile extends StrategicPattern {
  appearances: Record<UnitClassId, number>;
  averageCopies: Record<UnitClassId, number>;
  compositionChangeRate: number;
  repeatedRate: number;
  difficultMatchupRate: number;
  infiltrationLossRate?: number;
  sampleCount: number;
  confidence: number;
  predictability?: number;
}

export interface EliteStrategy {
  id: string;
  sourceBattleId: string;
  sourceEpoch: number;
  sourceYear: number;
  armyCapacity: number;
  resourceBudget: number;
  resourceInvestment: number;
  formation: PlacedUnit[];
  pattern: StrategicPattern;
  tacticalProfileId?: string;
  validation: EvaluationSummary;
  successfulMatchupTags: Archetype[];
  weakMatchupTags: Archetype[];
  rulesVersion: number;
  battlefieldVersion: number;
  evaluationVersion: string;
  createdAt: number;
  lastValidatedAt: number;
}

export interface TacticalRevision {
  id: string;
  revision: number;
  sourceEpoch: number;
  sourceYear: number;
  weights: ClassPSOProfile;
  validation: ValidationDecision;
  rulesVersion: number;
  battlefieldVersion: number;
  benchmarkVersion: string;
  previousProfileId?: string;
  promotedAt: number;
}

export interface IntelligencePolicy {
  tacticalPolicyVersion?: number;
  revision: number;
  rulesVersion: number;
  battlefieldVersion: number;
  benchmarkVersion: string;
  evaluationVersion: string;
  searchVersion: number;
  mode: LearningMode;
  searchEpoch: number;
  difficulty: Difficulty;
  historyIds: string[];
  behavior?: PlayerBehaviorProfile;
  archive: EliteStrategy[];
  tacticalWeights: ClassPSOProfile;
  tacticalProfileId?: string;
}

export interface IntelligenceUpdate {
  sourceEpoch: number;
  sourceBattleIds: string[];
  policy: IntelligencePolicy;
  candidateArchive: EliteStrategy[];
  tacticalCandidates: TacticalRevision[];
  tacticalRevisions: TacticalRevision[];
  decision: ValidationDecision;
  archiveEvaluated: number;
  archiveValidated: number;
  tacticalEvaluated: number;
}

export interface CampaignIntelligence {
  version: number;
  policy: IntelligencePolicy;
  previousPolicy?: IntelligencePolicy;
  tacticalRevisions: TacticalRevision[];
  pendingStrategies: EliteStrategy[];
  pendingTactics: TacticalRevision[];
  lastUpdate?: Omit<IntelligenceUpdate, 'policy' | 'candidateArchive' | 'tacticalCandidates' | 'tacticalRevisions'>;
}
