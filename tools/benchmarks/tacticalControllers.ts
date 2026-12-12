import { getDefaultPSOProfile } from '../../src/game/engine/classes';
import { combatPolicyIdentity, type CombatControllers } from '../../src/game/engine/combat/controllerPolicy';
import { getInvestedValor, validateFormation } from '../../src/game/engine/economy';
import { scoreBattleForTeam } from '../../src/game/engine/fitness';
import { runGeneticAlgorithm } from '../../src/game/engine/ga';
import { benchmarkScenario } from '../../src/game/engine/optimization/benchmarkScenarios';
import { ARCHETYPES } from '../../src/game/engine/optimization/intelligenceTypes';
import { profileToVector, getDeployedClasses } from '../../src/game/engine/optimization/tacticalProfile';
import { runSharedPSO } from '../../src/game/engine/optimization/sharedPso';
import { makeSeedList } from '../../src/game/engine/rng';
import { runBattleSimulation } from '../../src/game/engine/simulator';
import type { ClassPSOProfile } from '../../src/game/engine/types';

const fixed = getDefaultPSOProfile();
const advanced: CombatControllers = { player: 'basic', ai: 'advanced' };
const basic: CombatControllers = { player: 'basic', ai: 'basic' };
const trials = ARCHETYPES.map((archetype, index) => {
  const scenario = benchmarkScenario('holdout', index % 5 + 1, archetype, index % 2);
  const { playerFormation, year, spaceCap, aiValor, playerValor, isOverclock } = scenario;
  const gaSeed = scenario.seed + 100_003;
  const psoSeed = scenario.seed + 200_003;
  const finalSeeds = makeSeedList(scenario.seed + 300_007, 6);
  const ga = runGeneticAlgorithm({
    epoch: 1, year, spaceCap, valorCap: aiValor, opponentValorCap: playerValor, difficulty: 'normal',
    seed: gaSeed, trainingHistory: [], currentEpochLogs: [], aiWeights: fixed, controllers: advanced,
    deterministicSearch: true, compactSearch: true,
  });
  const aiFormation = ga.formation;
  if (validateFormation(aiFormation, 'ai', spaceCap, aiValor).length ||
    validateFormation(playerFormation, 'player', spaceCap, playerValor).length) {
    throw new Error(`Illegal deployment for ${scenario.id}`);
  }
  const matches = (controllers: CombatControllers, aiWeights: ClassPSOProfile) => finalSeeds.map((seed) => {
    const result = runBattleSimulation({
      controllers, playerFormation, aiFormation, aiWeights, playerWeights: fixed, seed, isOverclock,
      recordSnapshots: false, recordLogs: false, recordTelemetry: false,
      recordTacticalDecisions: controllers.ai === 'advanced' && seed === finalSeeds[0],
    });
    return { seed, rulesVersion: result.rulesVersion, ...scoreBattleForTeam(result, 'ai'),
      sampleDecisions: result.tacticalDecisions?.filter((decision) => decision.action !== 'engage').slice(0, 4) };
  });
  const basicMatches = matches(basic, fixed);
  const fixedMatches = matches(advanced, fixed);
  const search = runSharedPSO({
    application: { enabled: true, applyTo: { player: false, ai: true } }, playerFormation, aiFormation,
    seed: psoSeed, difficulty: 'normal', isOverclock, year, historicalLearning: false,
    deterministicSearch: true, compactSearch: true,
  });
  const diagnostics = search.shared;
  const deployed = getDeployedClasses(aiFormation);
  const changed = JSON.stringify(profileToVector(search.aiWeights, deployed)) !== JSON.stringify(profileToVector(fixed, deployed));
  const treatment = search.cutoffReason === 'completed' && diagnostics?.profileSource === 'searched' && changed
    ? 'searched' : diagnostics?.profileSource ?? 'fallback';
  return {
    scenario: scenario.id, year, capacity: spaceCap, budgets: { player: playerValor, ai: aiValor },
    investment: { player: getInvestedValor(playerFormation), ai: getInvestedValor(aiFormation) },
    playerFormation, aiFormation, finalSeeds,
    ga: { seed: gaSeed, evaluations: ga.battlesSimulated, cutoff: ga.cutoffReason },
    basic: { ...combatPolicyIdentity(basic), profile: fixed, psoEvaluations: 0, matches: basicMatches },
    fixedAdvanced: { ...combatPolicyIdentity(advanced), profile: fixed, psoEvaluations: 0, matches: fixedMatches },
    pso: {
      ...combatPolicyIdentity(advanced), seed: psoSeed, profile: search.aiWeights, source: treatment,
      evaluations: search.battlesSimulated, cutoff: search.cutoffReason, validated: search.aiValidated,
      completedOptimizedTreatment: search.cutoffReason === 'completed' && treatment === 'searched' && search.aiValidated,
      diagnostics, matches: matches(advanced, search.aiWeights),
    },
  };
});

const accepted = trials.filter((trial) => trial.pso.completedOptimizedTreatment);
const summarize = (key: 'basic' | 'fixedAdvanced' | 'pso', scenarios = trials) => {
  const rows = scenarios.flatMap((trial) => trial[key].matches);
  return { battles: rows.length, wins: rows.filter((row) => row.won).length,
    meanFitness: rows.length ? rows.reduce((sum, row) => sum + row.fitness, 0) / rows.length : null };
};
console.log(JSON.stringify({
  summary: {
    basic: summarize('basic'), fixedAdvanced: summarize('fixedAdvanced'), pso: summarize('pso'),
    gaEvaluations: trials.reduce((sum, trial) => sum + trial.ga.evaluations, 0),
    psoEvaluations: trials.reduce((sum, trial) => sum + trial.pso.evaluations, 0),
    optimizedTreatments: accepted.length,
    acceptedOnly: { fixedAdvanced: summarize('fixedAdvanced', accepted), pso: summarize('pso', accepted) },
  },
  trials,
}, null, 2));
