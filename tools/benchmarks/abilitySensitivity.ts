import { writeFileSync } from 'node:fs';
import { getDefaultPSOProfile, UNIT_CLASS_IDS } from '../../src/game/engine/classes';
import { scoreBattleForTeam } from '../../src/game/engine/fitness';
import { runBattleSimulation } from '../../src/game/engine/simulator';
import { benchmarkScenario } from '../../src/game/engine/optimization/benchmarkScenarios';
import { ARCHETYPES } from '../../src/game/engine/optimization/intelligenceTypes';
import type { ClassPSOProfile, PSOWeights } from '../../src/game/engine/types';

const rows = [];
for (let year = 1; year <= 5; year++) for (const [i, archetype] of ARCHETYPES.entries()) {
  const scene = benchmarkScenario('training', year, archetype, i % 2);
  const evaluate = (aiWeights: ClassPSOProfile) => {
    const battle = runBattleSimulation({ ...scene, aiWeights, recordLogs: false, recordSnapshots: false,
      tacticalStage: process.argv[3] === 'mana' ? 'mana' : 'coordinated',
      controllers: { player: 'basic', ai: 'advanced' }, recordResearch: true });
    return { fitness: scoreBattleForTeam(battle, 'ai').fitness, won: battle.winner === 'ai',
      behavior: battle.telemetry!.units.filter(u => u.team === 'ai')
        .map(u => [u.basicAttacks, u.supersCast, u.voluntaryMoves, u.switches, u.reversals]) };
  };
  const baseline = evaluate(getDefaultPSOProfile());
  for (const cls of UNIT_CLASS_IDS) {
    if (!scene.aiFormation.some(u => u.classId === cls)) continue;
    for (const key of Object.keys(getDefaultPSOProfile()[cls]) as (keyof PSOWeights)[]) {
      const measure = (value: number) => {
        const profile = getDefaultPSOProfile();
        profile[cls][key] = value;
        const result = evaluate(profile);
        return { delta: result.fitness - baseline.fitness, flip: result.won !== baseline.won,
          changed: JSON.stringify(result.behavior) !== JSON.stringify(baseline.behavior) };
      };
      rows.push({ id: scene.id, name: cls + '.' + key, low: measure(0), high: measure(1) });
    }
  }
}
writeFileSync(process.argv[2], JSON.stringify(rows));
for (const name of new Set(rows.map(x => x.name))) {
  const subset = rows.filter(x => x.name === name);
  console.log(name, subset.length, subset.filter(x => x.low.changed || x.high.changed).length,
    subset.filter(x => x.low.flip || x.high.flip).length,
    subset.reduce((s,x)=>s+Math.abs(x.high.delta-x.low.delta),0)/subset.length);
}
