import { COMBAT_RULES_VERSION } from '../classes';
import { TACTICAL_POLICY_VERSION } from '../combat/controllerPolicy';
import type { GARunOptions } from '../ga';
import { BATTLEFIELD_CONFIG } from '../hex';
import type { CampaignState, Difficulty, YearLog } from '../types';
import { BENCHMARK_VERSION, FITNESS_VERSION, INTELLIGENCE_VERSION, type CampaignIntelligence, type IntelligencePolicy,
  type IntelligenceUpdate, type LearningMode } from './intelligenceTypes';
import { SEARCH_VERSION } from './shared';
import { battleIdentity, uniqueBattleRecords } from './strategy';

export function initialPolicy(difficulty: Difficulty, mode: LearningMode = 'progression'): IntelligencePolicy {
  return {
    tacticalPolicyVersion: TACTICAL_POLICY_VERSION,
    revision: 0, rulesVersion: COMBAT_RULES_VERSION, battlefieldVersion: BATTLEFIELD_CONFIG.version,
    benchmarkVersion: BENCHMARK_VERSION, evaluationVersion: FITNESS_VERSION, searchVersion: SEARCH_VERSION,
    mode, searchEpoch: 1, difficulty, historyIds: [], archive: [],
  };
}

export function isCurrentPolicy(policy: IntelligencePolicy): boolean {
  return policy.rulesVersion === COMBAT_RULES_VERSION && policy.battlefieldVersion === BATTLEFIELD_CONFIG.version
    && policy.benchmarkVersion === BENCHMARK_VERSION && policy.evaluationVersion === FITNESS_VERSION
    && policy.tacticalPolicyVersion === TACTICAL_POLICY_VERSION
    && policy.searchVersion === SEARCH_VERSION;
}

export function campaignPolicy(campaign: CampaignState, difficulty: Difficulty): IntelligencePolicy {
  const saved = campaign.intelligence?.policy;
  return saved && isCurrentPolicy(saved) ? saved : initialPolicy(difficulty);
}

export function policyHistory(policy: IntelligencePolicy, history: readonly YearLog[]): YearLog[] {
  const ids = new Set(policy.historyIds);
  return uniqueBattleRecords(history).filter((log) => ids.has(battleIdentity(log)));
}

export function applyGAPolicy(policy: IntelligencePolicy, history: readonly YearLog[]): Pick<GARunOptions,
  'trainingHistory' | 'learningMode' | 'searchEpoch' | 'behavior' | 'eliteStrategies'> {
  return {
    trainingHistory: policyHistory(policy, history),
    learningMode: policy.mode,
    searchEpoch: 1,
    behavior: policy.behavior,
    eliteStrategies: policy.archive,
  };
}

export function commitIntelligence(campaign: CampaignState, update: IntelligenceUpdate): CampaignIntelligence {
  const { policy: reviewed, candidateArchive, ...lastUpdate } = update;
  const previous = campaign.intelligence;
  const policy = update.decision.status === 'accepted' ? reviewed : campaignPolicy(campaign, reviewed.difficulty);
  return {
    version: INTELLIGENCE_VERSION, policy,
    previousPolicy: update.decision.status === 'accepted' ? previous?.policy ?? campaignPolicy(campaign, policy.difficulty) : previous?.previousPolicy,
    pendingStrategies: candidateArchive, lastUpdate,
    reviews: [...(previous?.reviews ?? (previous?.lastUpdate ? [previous.lastUpdate] : [])), lastUpdate].slice(-8),
  };
}
