import { writeFileSync } from 'node:fs';
import { getDefaultPSOProfile, UNIT_CLASS_IDS } from '../../src/game/engine/classes';
import { YEAR_SCHEDULE } from '../../src/game/engine/economy';
import { scoreBattleForTeam } from '../../src/game/engine/fitness';
import { runGeneticAlgorithm } from '../../src/game/engine/ga';
import { runSharedPSO, type SharedPSOOptions } from '../../src/game/engine/optimization/sharedPso';
import type { SharedTacticalMemory } from '../../src/game/engine/optimization/sharedTacticalMemory';
import { runBattleSimulation } from '../../src/game/engine/simulator';
import { assertArmy, fixedArmy, scripts, seedFor } from '../../src/research/core/protocol';
import { generateOpponentFormation, BUILT_IN_OPPONENT_STRATEGIES } from '../../src/research/opponents/strategies';

// The evaluation armies and combat streams are materialized only after tuning.
// All five Years are observed. Match summaries separately censor at three wins.
const [arm = 'fixed', output = 'study.json', partition = 'development', runs = '1'] = process.argv.slice(2);
const ga = arm.startsWith('ga-');
const mode = arm.replace(/^ga-/, '');
const basic = mode === 'basic';
const strategyMode = mode.replace(/^(original|mana)-/, '');
const stage = mode.startsWith('original') ? 'original' : mode.startsWith('mana') ? 'mana'
  : mode === 'ability' || mode === 'cost' ? mode : 'coordinated';
const fixed = getDefaultPSOProfile();
const cap = Number(process.argv[6] ?? 64);
const rows = [];
const searches = [];
const controllers = { player: 'basic', ai: basic ? 'basic' : 'advanced' } as const;
for (let run = 0; run < Number(runs); run++) {
  const memories = new Map<number, SharedTacticalMemory>();
  for (let epoch = 1; epoch <= 4; epoch++) {
    const strategies = partition === 'development' ? scripts : BUILT_IN_OPPONENT_STRATEGIES.map(s => s.id);
    const trainingStrategy = scripts[(run + Number(epoch >= 3)) % scripts.length];
    for (const { year, spaceCap, winValorTotal: valor, isOverclock } of YEAR_SCHEDULE) {
      const seed = seedFor('ability-v2', partition, run, epoch, year);
      const opponent = (strategyId: typeof strategies[number], variantSeed: number) =>
        generateOpponentFormation({ strategyId, variantSeed, team: 'player', year, spaceCap, valorCap: valor, allowUpgrades: true });
      const aiFormation = ga ? runGeneticAlgorithm({
        epoch, year, spaceCap, valorCap: valor, opponentValorCap: valor, difficulty: 'normal', seed,
        trainingHistory: [], currentEpochLogs: [], aiWeights: fixed, controllers: { player: 'basic', ai: 'basic' },
        deterministicSearch: true, compactSearch: true, maxBattles: cap,
      }).formation : fixedArmy(spaceCap, valor);
      assertArmy(aiFormation, 'ai', spaceCap, valor);
      const options: SharedPSOOptions = {
        referenceController: !mode.startsWith('original') && ['improved','history','random','local','inherited','mana'].includes(strategyMode) ? 'basic' : 'advanced',
        year, epoch, seed, aiFormation, playerFormation: opponent(trainingStrategy, seed), isOverclock,
        deterministicSearch: true, maxBattles: cap, difficulty: 'normal',
        persistentBudgetMs: 850, memory: strategyMode === 'history' || strategyMode === 'inherited' ? memories.get(year) : undefined,
        researchOverrides: { stage, reduced: mode === 'reduced', classBlock: mode === 'block', explore: mode === 'explore',
          proposal: strategyMode === 'random' || strategyMode === 'local' ? strategyMode : undefined },
      };
      const result = basic || mode.endsWith('fixed') ? undefined : runSharedPSO(options);
      if (result) {
        memories.set(year, result.sharedMemory);
        searches.push({ run, epoch, year, seed, ...result.shared, revision: result.sharedMemory.revision });
      }
      const aiWeights = strategyMode === 'inherited' ? options.memory?.incumbent ?? fixed : result?.sharedProfile ?? fixed;
      for (const strategy of strategies) {
        const playerFormation = opponent(strategy, seedFor(seed, strategy, 'formation'));
        assertArmy(playerFormation, 'player', spaceCap, valor);
        const combatSeed = seedFor(seed, strategy, 'battle');
        let decisionMs = 0;
        const battle = runBattleSimulation({ seed: combatSeed, tacticalStage: stage, aiFormation, playerFormation, controllers, aiWeights,
          playerWeights: fixed, isOverclock, recordSnapshots: false, recordLogs: false, recordTelemetry: true,
          recordResearch: true, onMachineDecisionMs: ms => { decisionMs += ms; } });
        const units = battle.telemetry!.units.filter(u => u.team === 'ai');
        const classes = UNIT_CLASS_IDS.map(cls => {
          const group = units.filter(u => u.classId === cls);
          return group.map(u => [u.actualDamageDealt, u.healingDone, u.shieldAbsorbed, u.tauntedHitsIntercepted,
            u.ccInflictedMs, u.kills, u.survivedMs, u.passiveActivations, u.supersCast]);
        });
        const sum = (value: (u: typeof units[number]) => number) => units.reduce((s, u) => s + value(u), 0);
        rows.push({ run, epoch, year, strategy, combatSeed, ...scoreBattleForTeam(battle, 'ai'),
          survivors: battle.aiSurvivors - battle.playerSurvivors, duration: battle.durationMs,
          attacks: sum(u => u.basicAttacks), aliveMs: sum(u => u.survivedMs), moves: sum(u => u.voluntaryMoves ?? 0),
          switches: sum(u => u.switches ?? 0), reversals: sum(u => u.reversals ?? 0),
          ready: sum(u => u.readyTicks ?? 0), inRange: sum(u => u.inRangeTicks ?? 0), superReady: sum(u => u.superReadyTicks ?? 0),
          idleMs: sum(u => u.idleMs ?? 0), supers: sum(u => u.supersCast), classes, decisionMs });
      }
    }
  }
}
writeFileSync(output, JSON.stringify({ arm, partition, cap, rows, searches }));
console.log(arm, rows.length, rows.filter(x => x.won).length, rows.reduce((s,x)=>s+x.fitness,0)/rows.length,
  searches.reduce((s,x)=>s+x.battles,0), searches.filter(x=>x.profileSource==='searched').length);
