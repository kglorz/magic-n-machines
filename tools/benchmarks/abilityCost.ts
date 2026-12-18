import { computeTeamSynergyRanks, getDefaultPSOProfile } from '../../src/game/engine/classes';
import { offensiveOpportunity } from '../../src/game/engine/combat/abilityUtility';
import { createBattleUnits } from '../../src/game/engine/combat/units';
import { benchmarkScenario } from '../../src/game/engine/optimization/benchmarkScenarios';
import { selectTarget } from '../../src/game/engine/simulator';

// Isolate one forecast and one complete opening targeting query from optimizer budgets.
const scene = benchmarkScenario('training', 5, 'balanced');
const units = createBattleUnits(scene.playerFormation, scene.aiFormation);
const ctx = { units, synergyRanks: {
  player: computeTeamSynergyRanks(scene.playerFormation), ai: computeTeamSynergyRanks(scene.aiFormation),
} };
const profile = getDefaultPSOProfile();
let checksum = 0;
function measure(name: string, call: (i: number) => number) {
  const batches = [];
  for (let batch = 0; batch < 8; batch++) {
    const start = performance.now();
    for (let i = 0; i < 10000; i++) checksum += call(i);
    if (batch) batches.push((performance.now() - start) / 10);
  }
  console.log(name, batches.sort((a,b) => a-b)[3], 'us/call');
}
measure('offensiveOpportunity', i => {
  const actor = units[i % units.length];
  const victim = units[actor.team === 'ai' ? 0 : units.length - 1];
  return offensiveOpportunity(ctx, actor, victim, i % 20).direct;
});
for (const tacticalStage of ['original','mana'] as const) {
  const context = { ...ctx, tacticalStage };
  measure('selectTarget/' + tacticalStage, i => {
    const actor = units[i % units.length];
    return selectTarget(context, actor, profile[actor.classId])?.hp ?? 0;
  });
}
console.log({ checksum });
