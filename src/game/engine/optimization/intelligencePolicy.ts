import { COMBAT_RULES_VERSION, getDefaultPSOProfile } from '../classes';
import { TACTICAL_POLICY_VERSION, TACTICAL_PROFILE_SCHEMA } from '../combat/controllerPolicy';
import type { GARunOptions } from '../ga';
import { BATTLEFIELD_CONFIG } from '../hex';
import type { DualPSOOptions } from '../pso';
import type { CampaignState, Difficulty, YearLog } from '../types';
import { BENCHMARK_VERSION, FITNESS_VERSION, INTELLIGENCE_VERSION, type CampaignIntelligence, type IntelligencePolicy,
  type IntelligenceUpdate, type LearningMode } from './intelligenceTypes';
import { SEARCH_VERSION } from './shared';
import { battleIdentity, uniqueBattleRecords } from './strategy';

export function intelligenceStage(epoch: number): string {
  return ['Initialization', 'Adaptation', 'Prediction', 'Refinement', 'Mastery'][Math.min(4, Math.max(0, epoch - 1))];
}

export function initialPolicy(difficulty: Difficulty, mode: LearningMode = 'progression'): IntelligencePolicy {
  return {
    tacticalPolicyVersion: TACTICAL_POLICY_VERSION,
    revision: 0, rulesVersion: COMBAT_RULES_VERSION, battlefieldVersion: BATTLEFIELD_CONFIG.version,
    benchmarkVersion: BENCHMARK_VERSION, evaluationVersion: FITNESS_VERSION, searchVersion: SEARCH_VERSION,
    mode, searchEpoch: 1, difficulty, historyIds: [], archive: [], tacticalWeights: getDefaultPSOProfile(),
  };
}

export function isCurrentPolicy(policy: IntelligencePolicy): boolean {
  return policy.rulesVersion === COMBAT_RULES_VERSION && policy.battlefieldVersion === BATTLEFIELD_CONFIG.version
    && policy.benchmarkVersion === BENCHMARK_VERSION && policy.evaluationVersion === FITNESS_VERSION
    && policy.tacticalPolicyVersion === TACTICAL_POLICY_VERSION && policy.tacticalWeights.schemaVersion === TACTICAL_PROFILE_SCHEMA
    && policy.searchVersion === SEARCH_VERSION;
}

export function campaignPolicy(campaign: CampaignState, difficulty: Difficulty): IntelligencePolicy {
  const saved = campaign.intelligence?.policy;
  if (saved && isCurrentPolicy(saved)) return saved;
  const policy = initialPolicy(difficulty);
  if (!saved && campaign.rulesVersion === COMBAT_RULES_VERSION) policy.tacticalWeights = campaign.lastBestAiWeights;
  return policy;
}

export function policyHistory(policy: IntelligencePolicy, history: readonly YearLog[]): YearLog[] {
  const ids = new Set(policy.historyIds);
  return uniqueBattleRecords(history).filter((log) => ids.has(battleIdentity(log)));
}

export function applyGAPolicy(policy: IntelligencePolicy, history: readonly YearLog[]): Pick<GARunOptions,
  'trainingHistory' | 'aiWeights' | 'learningMode' | 'searchEpoch' | 'behavior' | 'eliteStrategies'> {
  return {
    trainingHistory: policyHistory(policy, history),
    aiWeights: policy.tacticalWeights,
    learningMode: policy.mode,
    searchEpoch: policy.searchEpoch,
    behavior: policy.behavior,
    eliteStrategies: policy.archive,
  };
}

export function applyPSOPolicy(policy: IntelligencePolicy): Pick<DualPSOOptions, 'previousAiWeights' | 'searchEpoch'> {
  return { previousAiWeights: policy.tacticalWeights, searchEpoch: policy.mode === 'progression' ? policy.searchEpoch : undefined };
}

export function commitIntelligence(campaign: CampaignState, update: IntelligenceUpdate): CampaignIntelligence {
  const { policy, candidateArchive, tacticalCandidates, tacticalRevisions, ...lastUpdate } = update;
  const previous = campaign.intelligence;
  return {
    version: INTELLIGENCE_VERSION, policy,
    previousPolicy: update.decision.status === 'accepted' ? previous?.policy ?? campaignPolicy(campaign, policy.difficulty) : previous?.previousPolicy,
    tacticalRevisions, pendingStrategies: candidateArchive, pendingTactics: tacticalCandidates, lastUpdate,
  };
}
