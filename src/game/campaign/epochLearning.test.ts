import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBattleExplanation } from '../engine/explainer';
import { framework } from '../engine/framework/runtime';
import { runBattleSimulation } from '../engine/framework/combat';
import { benchmarkScenario } from '../engine/optimization/benchmarkScenarios';
import { applyGAPolicy, campaignPolicy } from '../engine/optimization/intelligencePolicy';
import { tacticalProfileIdentity } from '../engine/optimization/sharedTacticalMemory';
import { createInitialCampaignState, loadCampaignState, loadSaveSlots, saveCampaignState } from '../engine/persistence';
import type { CampaignState } from '../engine/types';
import { advanceEpoch, advanceYear, applyBattleOutcome, canAdvanceEpoch, createYearLog, finishIntelligenceReview,
  retryYear } from './progression';

const explanation = { headline: 'Recorded battle', compositionReasons: [], tacticalReasons: [], ablations: [] };

function play(state: CampaignState) {
  const battle = runBattleSimulation({ ...state, seed: state.battleSeed, isOverclock: state.year === 5,
    recordSnapshots: false, recordLogs: false });
  return applyBattleOutcome(state, createYearLog(state, battle), battle, explanation);
}

function search(state: CampaignState, seed: number) {
  return framework().runGA({
    ...applyGAPolicy(campaignPolicy(state, 'normal'), state.trainingHistory),
    year: state.year, epoch: state.epoch, difficulty: 'normal', currentEpochLogs: state.currentEpochLogs,
    spaceCap: state.year + 2, valorCap: state.aiValorEarned, opponentValorCap: state.playerValorEarned,
    aiWeights: state.aiWeights, fixedOpponentWeights: state.playerWeights, seed,
    deterministicSearch: true, maxBattles: 48,
  }, undefined);
}

test('paired validation survives a pending review, slot reload and later Epoch searches', t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });

  const opening = benchmarkScenario('training', 1, 'infiltration');
  // Same positive promotion fixture as sharedPso.test after final-endpoint scoring.
  const pso = framework().runPSO({ ...opening, seed: opening.seed + 84311, difficulty: 'normal',
    deterministicSearch: true, maxBattles: 128, persistentBudgetMs: 850 }, undefined);
  assert.equal(pso.shared.persistentValidation?.status, 'accepted');
  const profile = pso.sharedProfile;
  let state = play({ ...createInitialCampaignState(true), screen: 'GAME', slotId: 1,
    playerFormation: opening.playerFormation, aiFormation: opening.aiFormation, battleSeed: opening.seed,
    lastPsoStats: pso, aiWeights: profile, playerWeights: profile });
  assert.equal(state.sharedTactics?.revision, 1);
  assert.equal(retryYear(state).sharedTactics?.revision, 0);
  for (const [kind, variant] of [['balanced', 1], ['compact', 3], ['infiltration', 1]] as const) {
    state = advanceYear(state);
    const field = benchmarkScenario('training', state.year, kind, variant);
    // Exercise genuine positive archive validation with the corrected endpoint objective.
    const ga = search(state, 1625 + state.year);
    state = play({ ...state, playerFormation: field.playerFormation, aiFormation: ga.formation,
      lastGaStats: ga, lastPsoStats: null });
  }
  assert.ok(canAdvanceEpoch(state));
  const request = { incumbent: campaignPolicy(state, 'normal'), difficulty: 'normal' as const, now: 100,
    history: state.trainingHistory, epochLogs: state.currentEpochLogs, sourceEpoch: state.epoch,
    tacticalProfile: state.sharedTactics!.incumbent, deterministicSearch: true, budgetMs: 60000 };
  const expired = framework().reviewEpoch({ ...request, budgetMs: 0 });
  assert.equal(expired.decision.status, 'deadline');
  assert.equal(expired.policy.revision, 0);
  saveCampaignState(advanceEpoch(state, undefined, 'normal'));
  const pending = loadCampaignState()!;
  assert.equal(pending.pendingIntelligenceEpoch?.epoch, 1);
  const review = framework().reviewEpoch({ ...request, epochLogs: pending.trainingHistory });
  assert.equal(review.decision.status, 'accepted');
  assert.ok(review.policy.archive.length > 0);
  assert.ok(review.policy.archive.every(entry => entry.validation.samples >= 10));
  const learned = finishIntelligenceReview(pending, review);
  assert.equal(learned.intelligence?.policy.revision, 1);
  assert.equal(learned.pendingIntelligenceEpoch, undefined);
  saveCampaignState(learned);
  state = loadSaveSlots()[1].magic!;
  assert.deepEqual(state.intelligence?.policy, JSON.parse(JSON.stringify(learned.intelligence?.policy)));
  assert.deepEqual(state.sharedTactics, JSON.parse(JSON.stringify(learned.sharedTactics)));
  assert.equal(finishIntelligenceReview(state, review), state);
  const reused = search(state, 311);
  assert.ok(reused.diagnostics!.historicalStarts! > 0);
  assert.ok(reused.intelligence!.historicalOpponents > 0);
  const next = framework().runPSO({ ...opening, epoch: 2, difficulty: 'normal', memory: state.sharedTactics,
    history: state.trainingHistory, deterministicSearch: true, maxBattles: 28 }, undefined);
  assert.ok(next.shared.initialEvaluations > 0);
  assert.equal(next.shared.historyScenarios, 2);
  assert.equal(tacticalProfileIdentity(next.sharedMemory.incumbent), tacticalProfileIdentity(profile));
  const report = buildBattleExplanation({ ...opening, epoch: 2, currentEpochLogs: [], trainingHistory: state.trainingHistory,
    aiWeights: next.sharedProfile, playerWeights: next.sharedProfile, psoStats: next,
    incumbentRevision: state.sharedTactics?.revision, incumbentProfile: state.sharedTactics?.incumbent }, () => 0);
  assert.match(report.himReport!.sharedPso.optimized, /started from validated shared profile 1/);
  assert.equal(next.shared.matchValidation?.status, 'accepted');
  assert.equal(next.shared.persistentValidation, undefined);
  assert.match(report.psoInsights!.pendingNote!, /No new general profile was retained/);

  const partial = buildBattleExplanation({ ...opening, epoch: 2, currentEpochLogs: [], trainingHistory: state.trainingHistory,
    aiWeights: next.sharedProfile, playerWeights: next.sharedProfile, gaStats: {
      ...reused, intelligence: { source: 'search', historicalOpponents: 0, predictedOpponents: 0 },
    }, psoStats: { ...next, shared: { ...next.shared, advancedSwarmIterations: 0, profileSource: 'searched',
      matchValidation: undefined, persistentValidation: undefined } } }, () => 0);
  assert.equal(partial.psoInsights!.validated, false);
  assert.match(partial.himReport!.sharedPso.optimized, /opening trials/);
  assert.match(partial.himReport!.ga.observed, /synthetic opponents/);

  // A second real victory with a different lineup exercises a second review.
  for (let year = 1; year <= 3; year++) {
    const field = benchmarkScenario('training', year, 'ranged', 1);
    state = play({ ...state, playerFormation: field.playerFormation, aiFormation: field.aiFormation.slice(0, 1) });
    assert.equal(state.lastBattleResult?.winner, 'player');
    if (year < 3) state = advanceYear(state);
  }
  const second = framework().reviewEpoch({ ...request, history: state.trainingHistory, epochLogs: state.currentEpochLogs,
    memory: state.intelligence, incumbent: campaignPolicy(state, 'normal'), sourceEpoch: 2, now: 200 });
  assert.ok(second.candidateArchive.some(entry => entry.sourceEpoch === 1 && entry.lastValidatedAt === 200));
  saveCampaignState(advanceEpoch(state, second));
  const third = loadCampaignState()!;
  assert.equal(third.epoch, 3);
  assert.equal(third.intelligence?.reviews?.length, 2);
  assert.equal(third.sharedTactics?.revision, 1);
  assert.ok(search(third, 405).diagnostics!.historicalStarts! > 0);
});
