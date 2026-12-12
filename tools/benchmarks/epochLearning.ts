import '../../scripts/framework-test-setup';
import { createYearLog } from '../../src/game/campaign/progression';
import { getDefaultPSOProfile } from '../../src/game/engine/classes';
import { framework } from '../../src/game/engine/framework/runtime';
import { runBattleSimulation } from '../../src/game/engine/framework/combat';
import { benchmarkScenario } from '../../src/game/engine/optimization/benchmarkScenarios';
import { applyGAPolicy, campaignPolicy, commitIntelligence } from '../../src/game/engine/optimization/intelligencePolicy';
import { newSharedTacticalMemory } from '../../src/game/engine/optimization/sharedTacticalMemory';
import { createInitialCampaignState } from '../../src/game/engine/persistence';
import type { CampaignState, ClassPSOProfile, YearLog } from '../../src/game/engine/types';

const native = framework();
const fixed = getDefaultPSOProfile();
const sequence = ['infiltration', 'infiltration', 'ranged', 'ranged', 'unconventional', 'infiltration'] as const;
const caps = { ga: 64, pso: 128, review: 640 };
const runs = Number(process.argv[2] ?? 3);
if (!Number.isInteger(runs) || runs < 1) throw new Error('Expected a positive run count.');

function score(scene: ReturnType<typeof benchmarkScenario>, formation: YearLog['aiFormation'],
  profile: ClassPSOProfile, seed: number) {
  const field = { ...scene, aiFormation: formation, seed, recordSnapshots: false, recordLogs: false, recordTelemetry: false };
  const ga = runBattleSimulation({ ...field, aiWeights: fixed, playerWeights: fixed });
  // Isolate the swarm on the common fixture, scoring both candidate perspectives.
  const asAi = runBattleSimulation({ ...field, aiFormation: scene.aiFormation, aiWeights: profile, playerWeights: fixed });
  const asPlayer = runBattleSimulation({ ...field, aiFormation: scene.aiFormation, aiWeights: fixed, playerWeights: profile });
  return { ga: Number(ga.winner === 'ai'), pso: Number(asAi.winner === 'ai') + Number(asPlayer.winner === 'player') };
}

// Score a newly promoted policy before the next Epoch adds any observations.
function adoptionPanel(state: CampaignState, epoch: number, run: number) {
  const cases = [];
  for (const kind of ['infiltration', 'ranged', 'unconventional', 'area'] as const) {
    for (let year = 1; year <= 3; year++) {
      const field = benchmarkScenario('holdout', year, kind, 2 * run);
      const seed = field.seed + 719 + epoch * 101;
      const trial = (campaign: CampaignState) => {
        const policy = campaignPolicy(campaign, 'normal');
        const ga = native.runGA({
          ...applyGAPolicy(policy, campaign.trainingHistory), currentEpochLogs: [], epoch: epoch + 1, year, seed,
          spaceCap: field.spaceCap, valorCap: field.aiValor, opponentValorCap: field.playerValor,
          aiWeights: fixed, fixedOpponentWeights: fixed, difficulty: 'normal',
          deterministicSearch: true, maxBattles: caps.ga,
        }, undefined);
        let wins = 0;
        for (let i = 0; i < 4; i++) {
          const fixture = benchmarkScenario('holdout', year, kind, 2 * (100 + run * 4 + i));
          const battle = runBattleSimulation({ ...fixture, seed: fixture.seed + 31, aiFormation: ga.formation,
            aiWeights: fixed, playerWeights: fixed, recordSnapshots: false, recordLogs: false, recordTelemetry: false });
          wins += Number(battle.winner === 'ai');
        }
        return { wins, battles: ga.battlesSimulated, historicalStarts: ga.diagnostics?.historicalStarts,
          source: ga.intelligence?.source };
      };
      cases.push({ kind, year, fresh: trial(createInitialCampaignState(true)), learned: trial(state) });
    }
  }
  return cases;
}

function experiment(run: number, retain: boolean) {
  let state = createInitialCampaignState(true);
  return sequence.map((kind, index) => {
    const epoch = index + 1;
    const policy = campaignPolicy(state, 'normal');
    let memory = state.sharedTactics ?? newSharedTacticalMemory();
    const logs: YearLog[] = [];
    const years = [];
    for (let year = 1; year <= 3; year++) {
      const field = benchmarkScenario('training', year, kind, 2 * run);
      const seed = field.seed + 84191 + 101 * index;
      const ga = native.runGA({
        ...applyGAPolicy(policy, state.trainingHistory), currentEpochLogs: logs, epoch, year, seed,
        spaceCap: field.spaceCap, valorCap: field.aiValor, opponentValorCap: field.playerValor,
        aiWeights: fixed, fixedOpponentWeights: fixed, difficulty: 'normal',
        deterministicSearch: true, maxBattles: caps.ga,
      }, undefined);
      const pso = native.runPSO({ ...field, epoch, seed, difficulty: 'normal', memory,
        history: [...state.trainingHistory, ...logs], deterministicSearch: true,
        maxBattles: caps.pso, persistentBudgetMs: 850 }, undefined);
      const battle = runBattleSimulation({ ...field, seed, aiFormation: ga.formation, playerWeights: fixed, aiWeights: fixed,
        recordSnapshots: false, recordLogs: false });
      const log = createYearLog({ ...state, epoch, year, battleSeed: seed, aiFormation: ga.formation,
        playerFormation: field.playerFormation, aiValorEarned: field.aiValor, playerValorEarned: field.playerValor }, battle);
      logs.push({ ...log, recordedAt: epoch * 10 + year });
      const panel = (opponent: typeof kind | 'area') => {
        const totals = { ga: 0, pso: 0 };
        for (let trial = 0; trial < 4; trial++) {
          const fixture = benchmarkScenario('holdout', year, opponent, 2 * (run * 4 + trial));
          const wins = score(fixture, ga.formation, pso.sharedProfile, fixture.seed + 51);
          totals.ga += wins.ga;
          totals.pso += wins.pso;
        }
        return totals;
      };
      years.push({ year, gaBattles: ga.battlesSimulated, psoBattles: pso.battlesSimulated,
        historicalStarts: ga.diagnostics?.historicalStarts, source: ga.intelligence?.source,
        priorTactics: memory.revision, warm: pso.shared.warmAlternatives,
        general: pso.shared.persistentValidation?.status, specialist: !!pso.shared.contextualProfileAccepted,
        matched: panel(kind), unseen: panel('area') });
      memory = pso.sharedMemory;
    }
    const review = native.reviewEpoch({ epochLogs: logs, history: state.trainingHistory, sourceEpoch: epoch,
      incumbent: policy, memory: state.intelligence, difficulty: 'normal', tacticalProfile: fixed,
      deterministicSearch: true, budgetMs: 120000, maxBattles: caps.review, now: epoch * 10 + 5 });
    if (review.decision.status === 'deadline') throw new Error('Incomplete policy review');
    if (retain) state = { ...state, sharedTactics: memory, intelligence: commitIntelligence(state, review),
      trainingHistory: [...state.trainingHistory, ...logs] };
    return { epoch, kind, years, policyRevision: policy.revision, review: review.decision.status,
      reviewBattles: review.decision.simulations + (review.archiveSimulations ?? 0),
      archiveValidated: review.archiveValidated, archiveSize: policy.archive.length,
      adoption: retain && review.decision.status === 'accepted' ? adoptionPanel(state, epoch, run) : undefined };
  });
}

const results = [];
for (let run = 0; run < runs; run++) {
  for (const retain of [false, true]) {
    const epochs = experiment(run, retain);
    results.push({ run, retain, epochs });
    console.error(`Finished run ${run + 1} with retention ${retain}`);
  }
}
console.log(JSON.stringify({ caps, results }, null, 2));
