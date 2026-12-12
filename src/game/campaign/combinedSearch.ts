import { FINAL_CAMPAIGN_YEAR, getSpaceCapForYear } from '../engine/economy';
import type { GARunOptions } from '../engine/ga';
import { applyGAPolicy, campaignPolicy } from '../engine/optimization/intelligencePolicy';
import type { SharedPSOOptions } from '../engine/optimization/sharedPso';
import { recoverSharedTacticalMemory, sharedBattleInputs, tacticalProfileIdentity } from '../engine/optimization/sharedTacticalMemory';
import { legalDeployment } from '../engine/optimization/strategy';
import type { CampaignState, Difficulty, GAResultPayload, PSOResultPayload } from '../engine/types';

interface CampaignSearch {
  difficulty: Difficulty;
  applyToPlayer: boolean;
  signal: AbortSignal;
  deploy(options: Omit<GARunOptions, 'onProgress'>): Promise<GAResultPayload>;
  tune(options: Omit<SharedPSOOptions, 'onProgress' | 'shouldCancel'>, deployment: GAResultPayload): Promise<PSOResultPayload>;
}

// The two worker APIs remain independent. Only this campaign adapter needs both.
export async function runCampaignSearch(state: CampaignState, search: CampaignSearch) {
  const { difficulty, signal } = search;
  signal.throwIfAborted();
  const { epoch, year, battleSeed, playerFormation, trainingHistory, currentEpochLogs } = state;
  const spaceCap = getSpaceCapForYear(year);
  const memory = recoverSharedTacticalMemory(state.sharedTactics);
  const application = { enabled: true, applyTo: { player: search.applyToPlayer, ai: true } };
  const fixed = sharedBattleInputs(memory.incumbent, application);
  const incumbent = tacticalProfileIdentity(memory.incumbent);
  const ga = await search.deploy({
    ...applyGAPolicy(campaignPolicy(state, difficulty), trainingHistory),
    controllers: fixed.controllers, aiWeights: fixed.aiWeights, fixedOpponentWeights: fixed.playerWeights,
    epoch, year, spaceCap, difficulty, currentEpochLogs,
    valorCap: state.aiValorEarned, opponentValorCap: state.playerValorEarned,
    seed: battleSeed + epoch * 1000 + year * 77,
  });
  signal.throwIfAborted();
  if (ga.diagnostics?.stopReason === 'cancelled') throw new Error('GA search cancelled.');
  if (!legalDeployment(ga.formation, 'ai', spaceCap, state.aiValorEarned)) {
    throw new Error('GA returned an invalid Machine deployment.');
  }

  const battlefield = { playerFormation, aiFormation: ga.formation, isOverclock: year === FINAL_CAMPAIGN_YEAR };
  const pso = await search.tune({
    ...battlefield, application, memory, epoch, year, difficulty,
    history: [...trainingHistory, ...currentEpochLogs].slice(-24),
    seed: battleSeed + year * 313, persistentBudgetMs: 850,
  }, ga);
  signal.throwIfAborted();
  const { shared, sharedProfile } = pso;
  const changed = tacticalProfileIdentity(sharedProfile) !== incumbent;
  const accepted = shared.profileSource === 'searched' && shared.matchValidation?.status === 'accepted'
    || shared.profileSource === 'migrated' && shared.migrationValidation?.status === 'accepted';
  if (shared.termination === 'cancelled' || (changed && !accepted)) {
    throw new Error('PSO returned no validated profile for this deployment.');
  }
  // A broader promotion can update future memory independently of this battle.
  // Keep GA scores attached to their original fixed profile, never the tuned one.
  const diagnostics = ga.diagnostics && { ...ga.diagnostics, tacticalRevision: memory.revision, tacticsChanged: changed };
  return {
    ga: { ...ga, diagnostics }, pso,
    battle: { ...battlefield, ...sharedBattleInputs(sharedProfile, application), seed: battleSeed },
  };
}
