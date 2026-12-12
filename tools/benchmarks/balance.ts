import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { activeCombatRulesVersion, GAMEPLAY_CHANGES, getDefaultPSOProfile, RULES_11_CHANGES, RULES_12_CHANGES, UNIT_CLASS_IDS, withGameplayChanges, type GameplayChange } from '../../src/game/engine/classes';
import { getInvestedValor, getUpgradeCostToNextTier, validateFormation, YEAR_SCHEDULE } from '../../src/game/engine/economy';
import { runGeneticAlgorithm } from '../../src/game/engine/ga';
import { BATTLEFIELD_CONFIG, deploymentDepth, deploymentHex, getTeamHexes } from '../../src/game/engine/hex';
import { runDualPSO } from '../../src/game/engine/pso';
import { runSharedPSO } from '../../src/game/engine/optimization/sharedPso';
import { sharedBattleInputs } from '../../src/game/engine/optimization/sharedTacticalMemory';
import { runBattleSimulation } from '../../src/game/engine/simulator';
import { CAMPAIGN_CONTROLLERS, LEGACY_CONTROLLERS, type CombatControllers } from '../../src/game/engine/combat/controllerPolicy';
import type { BattleResult, ClassPSOProfile, GAResultPayload, PlacedUnit, PSOResultPayload, Team, UnitClassId, YearLog } from '../../src/game/engine/types';

const statsOnly = { recordSnapshots: false, recordLogs: false, recordTelemetry: true, recordResearch: true };
const weights = getDefaultPSOProfile();
const rosters: Record<string, readonly UnitClassId[]> = {
  ...Object.fromEntries(UNIT_CLASS_IDS.map((classId) => [classId, Array<UnitClassId>(7).fill(classId)])),
  balanced: ['knight', 'archer', 'barbarian', 'mage', 'assassin', 'knight', 'archer'],
  bruisers: ['barbarian', 'barbarian', 'knight', 'barbarian', 'knight', 'barbarian', 'mage'],
  screened: ['knight', 'archer', 'mage', 'knight', 'archer', 'mage', 'knight'],
  'knight-mage': ['knight', 'mage', 'mage', 'knight', 'mage', 'knight', 'archer'],
  'assassin-barbarian': ['assassin', 'barbarian', 'assassin', 'barbarian', 'assassin', 'barbarian', 'assassin'],
  frontline: ['knight', 'knight', 'barbarian', 'knight', 'mage', 'barbarian', 'archer'],
};
const layoutRows = [
  [3, 2, 4, 1, 5, 0, 6],
  [1, 5, 2, 4, 0, 6, 3],
  [0, 1, 2, 3, 4, 5, 6],
  [6, 5, 4, 3, 2, 1, 0],
];
const depths: Record<UnitClassId, number> = { knight: 0, barbarian: 0, assassin: 0, archer: 2, mage: 1 };
const profile = (changes: readonly GameplayChange[], opponentModel = false, ga = false, pso = false,
  controllers: CombatControllers = LEGACY_CONTROLLERS) =>
  ({ changes, opponentModel, ga, pso, controllers });
const profiles: Record<string, ReturnType<typeof profile>> = {
  original: profile([]),
  synergy: profile(['synergy']),
  ...Object.fromEntries(UNIT_CLASS_IDS.map((classId) => [classId, profile([classId])])),
  gameplay: profile([...UNIT_CLASS_IDS, 'synergy']),
  tactics: profile(['tactics']),
  'opponent-model': profile([], true),
  ga: profile([], false, true),
  pso: profile([], false, false, true),
  'rules-11': profile(RULES_11_CHANGES, true, true, true),
  'rules-12': profile(RULES_12_CHANGES, true, true, true),
  'legacy-controller': profile(GAMEPLAY_CHANGES, true, true, true),
  complete: profile(GAMEPLAY_CHANGES, true, true, true, CAMPAIGN_CONTROLLERS),
};

const { values: cli } = parseArgs({ options: {
  simulations: { type: 'string', default: '100' },
  'optimization-trials': { type: 'string', default: '136' },
  profiles: { type: 'string', default: Object.keys(profiles).join(',') },
  suite: { type: 'string', default: 'all' },
  output: { type: 'string', default: 'balance-results' },
  timed: { type: 'boolean', default: false },
  'full-search': { type: 'boolean', default: false },
} });

function positiveCount(raw: string, name: string) {
  const count = Number(raw);
  if (!Number.isSafeInteger(count) || count < 1) throw Error(`--${name} must be a positive integer`);
  return count;
}

const simulations = positiveCount(cli.simulations, 'simulations');
const optimizationTrials = positiveCount(cli['optimization-trials'], 'optimization-trials');
const selectedProfiles = [...new Set(cli.profiles.split(','))];
if (selectedProfiles.some((name) => !Object.hasOwn(profiles, name))) throw Error(`Unknown profile in ${cli.profiles}`);
if (!['combat', 'mirrors', 'optimizers', 'protection', 'all'].includes(cli.suite)) {
  throw Error('Use --suite combat, mirrors, optimizers, protection, or all');
}

function formation(name: string, team: Team, capacity: number, budget: number, layout: number, tall: boolean): PlacedUnit[] {
  const units = rosters[name].slice(0, capacity).map((classId, index): PlacedUnit => ({
    id: `${team}-${index}`, classId, tier: 1,
    ...deploymentHex(team, depths[classId], layoutRows[layout][index]),
  }));
  const priority = [...units].sort((a, b) => depths[b.classId] - depths[a.classId]);
  if (tall) {
    const cost = getUpgradeCostToNextTier(1) + getUpgradeCostToNextTier(2);
    for (const unit of priority) {
      if (budget < cost) break;
      unit.tier = 3;
      budget -= cost;
    }
  }
  for (const unit of priority) {
    if (budget < getUpgradeCostToNextTier(1)) break;
    if (unit.tier !== 1) continue;
    unit.tier = 2;
    budget -= getUpgradeCostToNextTier(1);
  }
  return units;
}

function trialSeed(index: number, round = 0): number {
  return 83_077 + index * 49_019 + round * 151;
}

function battle(playerFormation: readonly PlacedUnit[], aiFormation: readonly PlacedUnit[], seed: number, year: number,
  controllers: CombatControllers, playerWeights: ClassPSOProfile = weights, aiWeights: ClassPSOProfile = weights, machine = false) {
  return runBattleSimulation({ ...statsOnly, playerFormation, aiFormation, seed, controllers, playerWeights, aiWeights,
    isOverclock: year === 5, playerFaction: machine ? 'machine' : 'magic' });
}

interface Trial {
  profile: string;
  matchup: string;
  method: string;
  year: number;
  capacity: number;
  valor: number;
  seed: number;
  leftSide: Team;
  machinePlayer: boolean;
  layout: string;
  investment: string;
  rawWinner: Team;
  outcome: 'win' | 'loss' | 'tie';
  durationMs: number;
  suddenDeath: number;
  left: ReturnType<typeof sideMetrics>;
  right: ReturnType<typeof sideMetrics>;
  gaMs?: number;
  psoMs?: number;
  gaSimulations?: number;
  psoSimulations?: number;
  gaEstimate?: number;
  psoImprovement?: number;
  gaStage?: string;
  gaDeadline?: boolean;
  psoDeadline?: boolean;
  historicalOpponents?: number;
  predictability?: number;
  opening?: number;
}

function sideMetrics(result: BattleResult, side: Team) {
  const { teams, units } = result.telemetry!;
  const members = units.filter((unit) => unit.team === side);
  const total = (key: keyof typeof members[number]) => members.reduce((sum, member) => sum + Number(member[key] ?? 0), 0);
  const firstSuper = Math.min(...members.map((member) => member.firstSuperMs ?? Infinity));
  return {
    remainingHp: teams[side].remainingHp, remainingHpPct: teams[side].remainingHpPct,
    survivors: teams[side].survivingUnits, damageDealt: teams[side].actualDamageDealt,
    damageReceived: teams[side].actualDamageTaken, healing: teams[side].healingDone, shieldAbsorbed: teams[side].shieldAbsorbed,
    basicAttacks: total('basicAttacks'), supers: teams[side].supersCast,
    firstSuperMs: Number.isFinite(firstSuper) ? firstSuper : null, ccInflictedMs: teams[side].ccInflictedMs,
    ccReceivedMs: total('ccReceivedMs'), stealthMs: total('totalStealthMs'), frenzyMs: total('frenzyMs'),
    synergyMana: total('vanguardManaGained'), moves: total('voluntaryMoves'), idleMs: total('idleMs'),
    knightAllyShieldGranted: total('shieldGrantedAllies'), knightAllyShieldAbsorbed: total('shieldAbsorbedForAllies'),
  };
}

function protectionTrials(controllers: CombatControllers) {
  const trials = [];
  const capacity = 5;
  const valor = getUpgradeCostToNextTier(1) + getUpgradeCostToNextTier(2);
  for (const roster of ['screened', 'knight-mage']) {
    for (const opponent of ['assassin', 'barbarian', 'balanced', 'screened', 'knight-mage']) {
      for (let n = 0; n < simulations; n++) {
        const pair = Math.floor(n / 2);
        const side: Team = n % 2 ? 'ai' : 'player';
        const other: Team = side === 'player' ? 'ai' : 'player';
        const protectedArmy = formation(roster, side, capacity, 0, pair % layoutRows.length, false);
        protectedArmy.find((unit) => unit.classId === 'knight')!.tier = 3;
        const opponents = formation(opponent, other, capacity, valor, (pair + 1) % layoutRows.length, true);
        for (const [army, team] of [[protectedArmy, side], [opponents, other]] as const) {
          if (validateFormation(army, team, capacity, valor).length || getInvestedValor(army) !== valor) {
            throw Error('Protection benchmark requires equal legal Valor investments');
          }
        }
        const result = runBattleSimulation({
          controllers,
          ...statsOnly, recordSnapshots: true, seed: trialSeed(pair, 41), isOverclock: false,
          playerFormation: side === 'player' ? protectedArmy : opponents,
          aiFormation: side === 'ai' ? protectedArmy : opponents,
          playerFaction: pair % 2 ? 'machine' : 'magic',
        });
        const ranged = result.telemetry!.units.filter((unit) =>
          unit.team === side && (unit.classId === 'mage' || unit.classId === 'archer'));
        const mages = ranged.filter((unit) => unit.classId === 'mage').map((unit) => ({
          firstSuperMs: unit.firstSuperMs ?? null, diedBeforeFirstSuper: unit.firstSuperMs == null && !unit.survived,
        }));
        const rangedIds = new Set(ranged.map((unit) => unit.id));
        const shieldedRanged = new Set<string>();
        let firstRangedDeathMs: number | null = null;
        let firstRangedShieldMs: number | null = null;
        for (const snap of result.snapshots!) {
          for (const unit of snap.units) {
            if (!rangedIds.has(unit.id)) continue;
            if (!unit.alive) firstRangedDeathMs ??= snap.elapsedMs;
            if (unit.alive && unit.shield > 0) {
              shieldedRanged.add(unit.id);
              firstRangedShieldMs ??= snap.elapsedMs;
            }
          }
        }
        trials.push({ roster, opponent, side, seed: result.seed, winner: result.winner, durationMs: result.durationMs,
          suddenDeath: result.telemetry!.enteredSuddenDeath, mages, rangedCount: ranged.length,
          shieldedRangedCount: shieldedRanged.size, firstRangedShieldMs, firstRangedDeathMs,
          shieldGranted: sideMetrics(result, side).knightAllyShieldGranted,
          shieldAbsorbed: sideMetrics(result, side).knightAllyShieldAbsorbed });
      }
    }
  }
  return trials;
}

function record(result: BattleResult, settings: Pick<Trial, 'profile' | 'matchup' | 'method' | 'year' | 'capacity' | 'valor'
  | 'leftSide' | 'machinePlayer' | 'layout' | 'investment' | 'opening'>, ga?: GAResultPayload, pso?: PSOResultPayload): Trial {
  const tie = result.playerSurvivors === result.aiSurvivors
    && Math.abs(result.playerRemainingHpPct - result.aiRemainingHpPct) <= 1e-6;
  return {
    ...settings, seed: result.seed, rawWinner: result.winner,
    outcome: tie ? 'tie' : result.winner === settings.leftSide ? 'win' : 'loss',
    durationMs: result.durationMs, suddenDeath: Number(result.telemetry!.enteredSuddenDeath),
    left: sideMetrics(result, settings.leftSide), right: sideMetrics(result, settings.leftSide === 'ai' ? 'player' : 'ai'),
    gaMs: ga?.elapsedMs, psoMs: pso?.elapsedMs,
    gaSimulations: ga?.battlesSimulated, psoSimulations: pso?.battlesSimulated,
    gaEstimate: ga?.fitness, psoImprovement: pso?.diagnostics?.[settings.leftSide]?.fitnessImprovement ?? undefined,
    gaStage: ga?.diagnostics?.selectionStage, gaDeadline: ga && ga.cutoffReason === 'deadline',
    psoDeadline: pso && pso.cutoffReason === 'deadline', historicalOpponents: ga?.intelligence?.historicalOpponents,
    predictability: ga?.intelligence?.predictability,
  };
}

function combat(name: string, trials: Trial[]) {
  const names = Object.keys(rosters);
  for (const [i, left] of names.entries()) {
    for (const right of names.slice(i)) {
      for (let n = 0; n < simulations; n++) {
        const pair = Math.floor(n / 2);
        const schedule = YEAR_SCHEDULE[pair % YEAR_SCHEDULE.length];
        const { year, spaceCap: capacity, winValorTotal, lossValorTotal } = schedule;
        const valor = Math.floor(pair / 5) % 2 ? lossValorTotal : winValorTotal;
        const leftSide = n % 2 ? 'ai' : 'player';
        const rightSide = leftSide === 'player' ? 'ai' : 'player';
        const leftLayout = Math.floor(pair / 3) % layoutRows.length;
        const rightLayout = (leftLayout + pair % 3) % layoutRows.length;
        const leftTall = Math.floor(pair / 2) % 2 === 0;
        const rightTall = Math.floor(pair / 3) % 2 === 0;
        const machinePlayer = pair % 2 === 1;
        const a = formation(left, leftSide, capacity, valor, leftLayout, leftTall);
        const b = formation(right, rightSide, capacity, valor, rightLayout, rightTall);
        const result = battle(leftSide === 'player' ? a : b, leftSide === 'ai' ? a : b, trialSeed(pair), year, profiles[name].controllers, weights, weights, machinePlayer);
        trials.push(record(result, { profile: name, matchup: `${left}/${right}`, method: 'static matrix', year,
          capacity, valor, leftSide, machinePlayer, layout: `${leftLayout}/${rightLayout}`,
          investment: `${leftTall ? 'tall' : 'wide'}/${rightTall ? 'tall' : 'wide'}` }));
      }
    }
  }
}

function factionMirrors(name: string, trials: Trial[]) {
  for (const classId of UNIT_CLASS_IDS) {
    for (let n = 0; n < simulations; n++) {
      const pair = Math.floor(n / 2);
      const { year, spaceCap: capacity, winValorTotal: valor } = YEAR_SCHEDULE[pair % YEAR_SCHEDULE.length];
      const layout = pair % layoutRows.length;
      const tall = pair % 2 === 0;
      const machinePlayer = n % 2 !== 0;
      const player = formation(classId, 'player', capacity, valor, layout, tall);
      const ai = formation(classId, 'ai', capacity, valor, layout, tall);
      const result = battle(player, ai, trialSeed(pair, 17), year, profiles[name].controllers, weights, weights, machinePlayer);
      trials.push(record(result, { profile: name, matchup: `${classId}/${classId}`, method: 'equivalent factions',
        year, capacity, valor, leftSide: machinePlayer ? 'ai' : 'player', machinePlayer,
        layout: String(layout), investment: tall ? 'tall' : 'wide' }));
    }
  }
}

function optimizers(name: string, config: ReturnType<typeof profile>, trials: Trial[]) {
  const players = ['assassin', 'barbarian', 'balanced', 'screened'];
  for (let trial = 0; trial < optimizationTrials; trial++) {
    const enemy = players[trial % players.length];
    const logs: YearLog[] = [];
    for (const schedule of YEAR_SCHEDULE.slice(0, 3)) {
      const { year, spaceCap: capacity, winValorTotal: valor } = schedule;
      const seed = trialSeed(trial + 1000, year);
      const layout = trial % 4;
      const p = formation(enemy, 'player', capacity, valor, layout, false);
      const staticAi = formation('balanced', 'ai', capacity, valor, (layout + 1) % 4, true);
      const settings = { profile: name, matchup: `Machine/${enemy}`, year, capacity, valor, leftSide: 'ai' as const,
        machinePlayer: false, layout: String(layout), investment: 'campaign', opening: trial };
      const shared = config.controllers === CAMPAIGN_CONTROLLERS;
      const baselineControl = shared ? sharedBattleInputs(weights, { enabled: false, applyTo: { player: false, ai: false } }).controllers :
        config.controllers;
      const ga = runGeneticAlgorithm({
        controllers: baselineControl,
        epoch: 1, year, spaceCap: capacity, valorCap: valor, opponentValorCap: valor, difficulty: 'normal',
        aiWeights: weights, currentEpochLogs: logs, trainingHistory: [], learningMode: 'progression', searchEpoch: 1,
        seed: seed + 1077, improvedExecution: config.ga, improvedOpponentModel: config.opponentModel,
        deterministicSearch: !cli.timed, compactSearch: !cli['full-search'],
      });
      if (validateFormation(ga.formation, 'ai', capacity, valor).length || getInvestedValor(p) > valor) throw Error('Illegal trial formation');
      const application = (side: Team) => ({ enabled: true, applyTo: { player: side === 'player', ai: side === 'ai' } });
      const tune = (human: readonly PlacedUnit[], machine: readonly PlacedUnit[], side: Team) => shared ? runSharedPSO({
        application: application(side), playerFormation: human, aiFormation: machine, year, historicalLearning: false,
        difficulty: 'normal', isOverclock: false, seed: seed + 313, deterministicSearch: !cli.timed, compactSearch: !cli['full-search'],
      }) : runDualPSO({
        controllers: config.controllers,
        playerFormation: human, aiFormation: machine, previousAiWeights: weights, previousPlayerWeights: weights,
        year, searchEpoch: 1, tuneAi: side === 'ai', autoTunePlayer: side === 'player',
        difficulty: 'normal', isOverclock: false, seed: seed + 313,
        improvedExecution: config.pso, deterministicSearch: !cli.timed, compactSearch: !cli['full-search'],
      });
      const pso = tune(p, ga.formation, 'ai');
      const tunedControl = shared ? sharedBattleInputs(pso.aiWeights, application('ai')).controllers : config.controllers;
      const baseline = battle(p, staticAi, seed, year, baselineControl);
      const gaBattle = battle(p, ga.formation, seed, year, baselineControl);
      const tuned = battle(p, ga.formation, seed, year, tunedControl, weights, pso.aiWeights);
      trials.push(record(baseline, { ...settings, method: 'static vs static' }));
      trials.push(record(gaBattle, { ...settings, method: 'GA vs static' }, ga));
      trials.push(record(tuned, { ...settings, method: 'GA+PSO vs static' }, ga, pso));
      const mirrored = ga.formation.map((unit, i) => ({ ...unit, id: `player-${i}`,
        ...deploymentHex('player', deploymentDepth('ai', unit), unit.r) }));
      const leftSide = trial % 2 ? 'player' : 'ai';
      const duelPSO = tune(mirrored, ga.formation, leftSide);
      const duelControl = shared ? sharedBattleInputs(duelPSO.sharedProfile ?? weights, application(leftSide)).controllers : config.controllers;
      const duel = battle(mirrored, ga.formation, seed, year, duelControl, duelPSO.playerWeights, duelPSO.aiWeights);
      trials.push(record(duel, { ...settings, leftSide, matchup: 'GA+PSO/GA', method: 'GA+PSO vs GA' }, ga, duelPSO));
      logs.push({
        epoch: 1, year, seed, playerFormation: p, aiFormation: ga.formation, playerWeights: weights,
        aiWeights: pso.aiWeights, winner: tuned.winner, durationMs: tuned.durationMs,
        playerRemainingHpPct: tuned.playerRemainingHpPct, aiRemainingHpPct: tuned.aiRemainingHpPct,
        playerSurvivors: tuned.playerSurvivors, aiSurvivors: tuned.aiSurvivors,
        combatPolicy: tuned.combatPolicy, rulesVersion: activeCombatRulesVersion(), battlefieldVersion: BATTLEFIELD_CONFIG.version,
        formationBattlefieldVersion: BATTLEFIELD_CONFIG.version,
        budget: { armyCapacity: capacity, playerValor: valor, aiChips: valor },
      });
    }
  }
}

function summarize(trials: readonly Trial[]) {
  const durations = trials.map((trial) => trial.durationMs).sort((a, b) => a - b);
  const wins = trials.filter((trial) => trial.outcome === 'win').length;
  const losses = trials.filter((trial) => trial.outcome === 'loss').length;
  const ties = trials.length - wins - losses;
  const openings = new Map<number, Trial[]>();
  for (const trial of trials) {
    if (trial.opening === undefined) continue;
    const rounds = openings.get(trial.opening) ?? [];
    rounds.push(trial);
    openings.set(trial.opening, rounds);
  }
  return {
    battles: trials.length, wins, losses, ties,
    winRate: (wins + ties / 2) / trials.length,
    medianDurationMs: (durations[Math.floor((durations.length - 1) / 2)] + durations[Math.floor(durations.length / 2)]) / 2,
    suddenDeathRate: trials.reduce((sum, trial) => sum + trial.suddenDeath, 0) / trials.length,
    ...(openings.size ? {
      openings: openings.size,
      leftSweeps: [...openings.values()].filter((rows) => rows.length === 3 && rows.every((row) => row.outcome === 'win')).length,
      rightSweeps: [...openings.values()].filter((rows) => rows.length === 3 && rows.every((row) => row.outcome === 'loss')).length,
    } : {}),
  };
}

function matrix(trials: Trial[], names: string[]) {
  return Object.fromEntries(names.map((left) => [left, Object.fromEntries(names.map((right) => {
    const direct = trials.filter((trial) => trial.matchup === `${left}/${right}`);
    if (direct.length) return [right, summarize(direct)];
    const inverse = summarize(trials.filter((trial) => trial.matchup === `${right}/${left}`));
    return [right, { ...inverse, wins: inverse.losses, losses: inverse.wins, winRate: 1 - inverse.winRate }];
  }))]));
}

function csv(rows: Record<string, unknown>[]) {
  const columns = [...new Set(rows.flatMap(Object.keys))];
  const escape = (v: unknown) => v == null ? '' : `"${String(v).replaceAll('"', '""')}"`;
  return [columns.join(','), ...rows.map((row) => columns.map((key) => escape(row[key])).join(','))].join('\n') + '\n';
}

const output = resolve(cli.output);
mkdirSync(output, { recursive: true });
for (const name of selectedProfiles) {
  const config = profiles[name];
  if (cli.suite === 'protection') {
    const trials = withGameplayChanges(config.changes, () => protectionTrials(config.controllers));
    writeFileSync(resolve(output, `${name}-protection.json`), JSON.stringify({ profile: name, trials }));
    console.log(JSON.stringify({ profile: name, protectionTrials: trials.length }));
    continue;
  }
  const trials: Trial[] = [];
  withGameplayChanges(config.changes, () => {
    if (cli.suite === 'all' || cli.suite === 'combat') combat(name, trials);
    if (cli.suite !== 'optimizers') factionMirrors(name, trials);
    if (cli.suite === 'all' || cli.suite === 'optimizers') optimizers(name, config, trials);
  });
  const staticTrials = trials.filter((trial) => trial.method === 'static matrix');
  const classMatrix = staticTrials.length ? matrix(staticTrials, [...UNIT_CLASS_IDS]) : undefined;
  const compositionMatrix = staticTrials.length ? matrix(staticTrials, Object.keys(rosters)) : undefined;
  const methods = Object.fromEntries([...new Set(trials.map((trial) => trial.method))].map((method) =>
    [method, summarize(trials.filter((trial) => trial.method === method))]));
  const json = { profile: name, settings: config, simulations, optimizationTrials, timedSearch: cli.timed,
    compactSearch: !cli['full-search'], methods, classMatrix, compositionMatrix, trials };
  writeFileSync(resolve(output, `${name}.json`), JSON.stringify(json));
  const flat = trials.map(({ left, right, ...trial }) => ({
    ...trial,
    ...Object.fromEntries(Object.entries(left).map(([key, value]) => [`left_${key}`, value])),
    ...Object.fromEntries(Object.entries(right).map(([key, value]) => [`right_${key}`, value])),
  }));
  writeFileSync(resolve(output, `${name}.csv`), csv(flat));
  for (const [label, table] of [['class', classMatrix], ['composition', compositionMatrix]] as const) {
    if (!table) continue;
    const rows = Object.entries(table).flatMap(([left, columns]) =>
      Object.entries(columns).map(([right, metrics]) => ({ left, right, ...metrics })));
    writeFileSync(resolve(output, `${name}-${label}-matrix.csv`), csv(rows));
  }
  console.log(JSON.stringify({ profile: name, methods }));
}
