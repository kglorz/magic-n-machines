import { getDefaultPSOProfile } from '../../game/engine/classes';
import { getSpaceCapForYear } from '../../game/engine/economy';
import { runGeneticAlgorithm } from '../../game/engine/ga';
import { legalDeployment } from '../../game/engine/optimization/strategy';
import { runSharedPSO } from '../../game/engine/optimization/sharedPso';
import { runBattleSimulation } from '../../game/engine/simulator';
import { generateOpponentFormation } from '../opponents/strategies';
import { bootstrapMeanCI, cliffsDelta, holmBonferroni, mannWhitneyU } from './stats';
import type { ValidationCheckResult } from './types';

export async function runValidationChecks(
  onProgress?: (results: ValidationCheckResult[]) => void
): Promise<ValidationCheckResult[]> {
  const checks: Array<{
    id: string;
    name: string;
    category: string;
    run: () => { ok: boolean; details: string };
  }> = [
    {
      id: 'sim_determinism',
      name: 'Combat simulation seed determinism',
      category: 'Simulation',
      run: () => {
        const pForm = generateOpponentFormation({ strategyId: 'balanced', year: 3, valorCap: 4, variantSeed: 101 });
        const aForm = generateOpponentFormation({
          strategyId: 'tank_heavy',
          year: 3,
          valorCap: 4,
          variantSeed: 202,
          team: 'ai',
        });
        const w = getDefaultPSOProfile();
        const r1 = runBattleSimulation({
          playerFormation: pForm,
          aiFormation: aForm,
          playerWeights: w,
          aiWeights: w,
          seed: 99123,
          isOverclock: false,
          recordSnapshots: false,
          recordLogs: false,
          recordTelemetry: true,
        });
        const r2 = runBattleSimulation({
          playerFormation: pForm,
          aiFormation: aForm,
          playerWeights: w,
          aiWeights: w,
          seed: 99123,
          isOverclock: false,
          recordSnapshots: false,
          recordLogs: false,
          recordTelemetry: true,
        });
        const ok =
          r1.winner === r2.winner &&
          r1.durationMs === r2.durationMs &&
          Math.abs(r1.playerRemainingHpPct - r2.playerRemainingHpPct) < 1e-9 &&
          Math.abs(r1.aiRemainingHpPct - r2.aiRemainingHpPct) < 1e-9;
        return {
          ok,
          details: `Winner=${r1.winner}, Duration=${r1.durationMs}ms, AI_HP=${(r1.aiRemainingHpPct * 100).toFixed(1)}%`,
        };
      },
    },
    {
      id: 'formation_legality',
      name: 'Opponent generator legality across Years 1–5',
      category: 'Constraints',
      run: () => {
        const strategies = ['balanced', 'tank_heavy', 'assassin_heavy', 'ranged_heavy', 'dispersed'] as const;
        for (const s of strategies) {
          for (let year = 1; year <= 5; year++) {
            const spaceCap = getSpaceCapForYear(year);
            const valorCap = (year - 1) * 2;
            const form = generateOpponentFormation({
              strategyId: s,
              year,
              spaceCap,
              valorCap,
              variantSeed: year * 17,
              team: 'player',
            });
            if (!legalDeployment(form, 'player', spaceCap, valorCap)) {
              return { ok: false, details: `Illegal formation for ${s} at Year ${year}` };
            }
          }
        }
        return { ok: true, details: '25 strategy × year deployments passed hex, capacity, and Valor bounds.' };
      },
    },
    {
      id: 'ga_trace_budget',
      name: 'GA generation trace, overrides, and maxBattles cap',
      category: 'Optimization',
      run: () => {
        const pForm = generateOpponentFormation({ strategyId: 'balanced', year: 2, valorCap: 2, variantSeed: 55 });
        const traces: number[] = [];
        const ga = runGeneticAlgorithm({
          epoch: 1,
          year: 2,
          spaceCap: 4,
          valorCap: 2,
          opponentValorCap: 2,
          difficulty: 'normal',
          aiWeights: getDefaultPSOProfile(),
          seed: 7071,
          deterministicSearch: true,
          maxBattles: 48,
          trainingHistory: [],
          currentEpochLogs: [
            {
              epoch: 1,
              year: 1,
              playerFormation: pForm.slice(0, 3),
              aiFormation: generateOpponentFormation({ strategyId: 'balanced', year: 1, valorCap: 0, variantSeed: 1, team: 'ai' }),
              playerWeights: getDefaultPSOProfile(),
              aiWeights: getDefaultPSOProfile(),
              winner: 'player',
              seed: 11,
              durationMs: 4000,
              playerRemainingHpPct: 0.6,
              aiRemainingHpPct: 0,
              playerSurvivors: 2,
              aiSurvivors: 0,
            },
          ],
          researchOverrides: { populationSize: 8, generations: 3, mutationRate: 0.65, crossoverRate: 0.7 },
          researchTrace: {
            onGeneration: (tr) => traces.push(tr.generation),
          },
        });
        const legal = legalDeployment(ga.formation, 'ai', 4, 2);
        const withinCap = ga.battlesSimulated <= 48;
        return {
          ok: legal && withinCap && traces.length > 0,
          details: `Generations=${traces.length}, Battles=${ga.battlesSimulated}/48, Legal=${legal}`,
        };
      },
    },
    {
      id: 'pso_trace_budget',
      name: 'PSO ring-swarm trace, hyperparameters, and budget enforcement',
      category: 'Optimization',
      run: () => {
        const pForm = generateOpponentFormation({ strategyId: 'ranged_heavy', year: 2, valorCap: 2, variantSeed: 88 });
        const aForm = generateOpponentFormation({ strategyId: 'tank_heavy', year: 2, valorCap: 2, variantSeed: 89, team: 'ai' });
        const iters: number[] = [];
        const pso = runSharedPSO({
          playerFormation: pForm,
          aiFormation: aForm,
          isOverclock: false,
          seed: 4412,
          difficulty: 'normal',
          epoch: 1,
          year: 2,
          deterministicSearch: true,
          maxBattles: 36,
          researchOverrides: {
            swarmSize: 3,
            iterations: 3,
            inertiaStart: 0.85,
            inertiaEnd: 0.45,
            cognitiveCoeff: 1.4,
            socialCoeff: 1.6,
          },
          researchTrace: {
            onIteration: (tr) => iters.push(tr.iteration),
          },
        });
        return {
          ok: pso.battlesSimulated <= 36 && iters.length >= 1,
          details: `Iterations=${iters.length}, Battles=${pso.battlesSimulated}/36, Source=${pso.shared.profileSource}`,
        };
      },
    },
    {
      id: 'stats_inference',
      name: 'Bootstrap CI, Mann-Whitney U, Holm-Bonferroni, and Cliff delta',
      category: 'Statistics',
      run: () => {
        const high = [0.85, 0.9, 0.82, 0.88, 0.91, 0.84, 0.87, 0.89];
        const low = [0.22, 0.28, 0.19, 0.25, 0.3, 0.24, 0.21, 0.26];
        const ci = bootstrapMeanCI(high, 1000, 0.95, 123);
        const mwu = mannWhitneyU(high, low);
        const cd = cliffsDelta(high, low);
        const holm = holmBonferroni([mwu.pValue, 0.04]);
        const ok = ci.low > 0.8 && ci.high < 0.95 && mwu.pValue < 0.01 && Math.abs(cd.delta - 1) < 1e-9 && holm[0] < 0.01;
        return {
          ok,
          details: `CI=[${ci.low.toFixed(3)}, ${ci.high.toFixed(3)}], U=${mwu.u}, p=${mwu.pValue.toExponential(2)}, delta=${cd.delta.toFixed(2)}`,
        };
      },
    },
  ];

  const results: ValidationCheckResult[] = checks.map((c) => ({
    id: c.id,
    name: c.name,
    category: c.category,
    status: 'Not Tested',
    details: 'Pending',
  }));
  onProgress?.([...results]);

  for (let i = 0; i < checks.length; i++) {
    await new Promise((r) => window.setTimeout(r, 10));
    const t0 = performance.now();
    try {
      const outcome = checks[i].run();
      results[i] = {
        id: checks[i].id,
        name: checks[i].name,
        category: checks[i].category,
        status: outcome.ok ? 'Passed' : 'Failed',
        details: outcome.details,
        durationMs: performance.now() - t0,
      };
    } catch (err) {
      results[i] = {
        id: checks[i].id,
        name: checks[i].name,
        category: checks[i].category,
        status: 'Failed',
        details: err instanceof Error ? err.message : String(err),
        durationMs: performance.now() - t0,
      };
    }
    onProgress?.([...results]);
  }
  return results;
}
