import assert from 'node:assert/strict';
import test from 'node:test';
import { deploymentHex } from '../engine/hex';
import { createInitialCampaignState, exportSaveJson, getDefaultSettings, importSaveJson } from '../engine/persistence';
import { runBattleSimulation } from '../engine/simulator';
import { campaignPolicy, initialPolicy } from '../engine/optimization/intelligencePolicy';
import type { IntelligenceUpdate } from '../engine/optimization/intelligenceTypes';
import { battleIdentity } from '../engine/optimization/strategy';
import type { BattleExplanation, CampaignState } from '../engine/types';
import { advanceEpoch, advanceYear, applyBattleOutcome, canAdvanceEpoch, createYearLog, finishIntelligenceReview, isEpochComplete, retryEpoch, retryYear } from './progression';

function playYear(state: CampaignState) {
  const result = runBattleSimulation({ ...state, seed: state.battleSeed, isOverclock: state.year === 5 });
  const explanation: BattleExplanation = { headline: 'Recorded battle', compositionReasons: [], tacticalReasons: [], ablations: [] };
  const log = createYearLog(state, result);
  return applyBattleOutcome(state, log, result, explanation);
}

const start = createInitialCampaignState(true);
const forces: CampaignState = {
  ...start,
  battleSeed: 1907,
  playerFormation: [{ id: 'p', classId: 'knight', tier: 1, ...deploymentHex('player', 0, 3) }],
  aiFormation: [{ id: 'a', classId: 'knight', tier: 1, ...deploymentHex('ai', 0, 3) }],
};

test('recording and retrying a Year preserve earlier rewards and discard only current results', () => {
  const first = playYear(forces);
  assert.equal(first.phase, 'RESULT');
  assert.equal(first.playerValorEarned + first.aiValorEarned, 5);
  assert.equal(first.currentEpochLogs.length, 1);
  assert.equal(forces.currentEpochLogs.length, 0);
  assert.notEqual(first.currentEpochLogs[0].playerFormation, forces.playerFormation);

  const second = playYear(advanceYear(first));
  assert.equal(second.currentEpochLogs.length, 2);
  const restored = retryYear(second);
  assert.deepEqual(restored.currentEpochLogs, first.currentEpochLogs);
  assert.equal(restored.year, 2);
  assert.equal(restored.phase, 'PLAN');
  assert.equal(restored.playerWins, first.playerWins);
  assert.equal(restored.aiWins, first.aiWins);
  assert.equal(restored.playerValorEarned, first.playerValorEarned);
  assert.equal(restored.aiValorEarned, first.aiValorEarned);
  assert.deepEqual(restored.balanceStats, first.balanceStats);
  assert.equal(restored.lastBattleResult, null);
  assert.equal(restored.battleSeed, second.battleSeed + 1013);
});

test('Overclock awards no new Valor and advancing commits logs through a save round-trip', () => {
  const closingBattle = playYear({
    ...forces,
    year: 5,
    playerWins: 2,
    aiWins: 2,
    playerFormation: [{ ...forces.playerFormation[0], tier: 3 }],
    playerValorEarned: 8,
    aiValorEarned: 12,
  });
  assert.ok(isEpochComplete(closingBattle.year, closingBattle.playerWins, closingBattle.aiWins));
  assert.ok(canAdvanceEpoch(closingBattle));
  assert.equal(closingBattle.playerValorEarned, 8);
  assert.equal(closingBattle.aiValorEarned, 12);
  const next = advanceEpoch(closingBattle);
  assert.equal(next.epoch, closingBattle.epoch + 1);
  assert.equal(next.battleSeed, closingBattle.battleSeed + 7919);
  assert.deepEqual(next.trainingHistory, closingBattle.currentEpochLogs);
  assert.equal(next.currentEpochLogs.length, 0);
  const loaded = importSaveJson(exportSaveJson(next, getDefaultSettings()));
  assert.equal(loaded?.campaign.trainingHistory[0].seed, closingBattle.battleSeed);
  const retried = retryEpoch(closingBattle);
  assert.equal(retried.epoch, closingBattle.epoch);
  assert.equal(retried.battleSeed, closingBattle.battleSeed + 3571);
  assert.deepEqual(retried.trainingHistory, closingBattle.trainingHistory);
});

test('advancing requires a resolved Epoch victory', () => {
  const leading: CampaignState = { ...forces, phase: 'RESULT', year: 3, playerWins: 2, aiWins: 1 };
  const clinched: CampaignState = { ...leading, playerWins: 3, aiWins: 0 };
  const defeated: CampaignState = { ...clinched, playerWins: 0, aiWins: 3 };
  const defeatedAtOverclock: CampaignState = { ...defeated, year: 5, playerWins: 2 };
  const tied: CampaignState = { ...leading, year: 5, aiWins: 2 };
  const unscored: CampaignState = { ...leading, year: 5, phase: 'BATTLE' };

  for (const blocked of [leading, defeated, defeatedAtOverclock, tied, unscored]) {
    assert.equal(canAdvanceEpoch(blocked), false);
    assert.equal(advanceEpoch(blocked), blocked);
  }

  assert.equal(canAdvanceEpoch(clinched), true);
  assert.equal(advanceEpoch(clinched).epoch, clinched.epoch + 1);
  const retry = retryEpoch(defeated);
  assert.equal(retry.epoch, defeated.epoch);
  assert.equal(retry.year, 1);
  assert.equal(retry.phase, 'PLAN');
});

test('duplicate results, Epoch retries, and stale reviews cannot commit campaign learning', () => {
  const finished = playYear(forces);
  const result = finished.lastBattleResult!;
  const log = finished.currentEpochLogs[0];
  assert.equal(applyBattleOutcome(finished, log, result, finished.lastExplanation!), finished);
  assert.deepEqual(retryEpoch(finished).balanceStats, forces.balanceStats);
  const closing = { ...finished, playerWins: 3 };
  const incumbent = initialPolicy('normal');
  const validation = { status: 'accepted', runtimeMs: 1, simulations: 40 } as const;
  const policy = { ...incumbent, revision: 1, searchEpoch: 2, historyIds: [battleIdentity(log)] };
  const review: IntelligenceUpdate = {
    sourceEpoch: 1, sourceBattleIds: [battleIdentity(log)], sourceSeeds: [log.seed], baseRevision: 0, policy,
    candidateArchive: [],
    decision: validation, archiveEvaluated: 0, archiveValidated: 0,
  };
  const awaiting = advanceEpoch(closing, undefined, 'normal');
  assert.equal(awaiting.trainingHistory.length, 1);
  assert.equal(campaignPolicy(awaiting, 'normal').revision, 0);
  assert.equal(finishIntelligenceReview(awaiting, { ...review, sourceBattleIds: ['different battle'] }), awaiting);
  assert.equal(finishIntelligenceReview(awaiting, { ...review, sourceSeeds: [log.seed + 1] }), awaiting);
  assert.equal(finishIntelligenceReview(awaiting, { ...review, baseRevision: 1 }), awaiting);
  assert.equal(finishIntelligenceReview(awaiting, { ...review, policy: { ...policy, searchVersion: -1 } }), awaiting);
  const rejected = finishIntelligenceReview(awaiting, { ...review, policy: { ...policy, revision: 0 },
    decision: { ...validation, status: 'retained' } });
  assert.deepEqual(rejected.intelligence?.policy, incumbent);
  assert.equal(rejected.intelligence?.lastUpdate?.decision.status, 'retained');
  const learned = finishIntelligenceReview(awaiting, review);
  assert.equal(learned.intelligence?.policy.revision, 1);
  assert.equal(learned.sharedTactics, awaiting.sharedTactics);
  const restored = importSaveJson(exportSaveJson(learned, getDefaultSettings()))!.campaign;
  assert.deepEqual(campaignPolicy(restored, 'normal'), policy);
  assert.deepEqual(restored.sharedTactics, learned.sharedTactics);
  assert.equal(finishIntelligenceReview(learned, review), learned);
  assert.equal(advanceEpoch(learned), learned);
  const deployed = { ...awaiting, phase: 'BATTLE' as const };
  const late = finishIntelligenceReview(deployed, review);
  assert.equal(late.intelligence?.policy.revision, 1);
  assert.equal(late.aiFormation, deployed.aiFormation);
  assert.equal(late.sharedTactics, awaiting.sharedTactics);
});
