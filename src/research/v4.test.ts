import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONTROLLER_META, type ExperimentConfig } from './core/types';
import { prepare, type Evidence, type Request } from './runner/prepare';
import { getDefaultPSOProfile } from '../game/engine/classes';
import { settings } from './v4/design';
import { buildBudgetAllocation, createExperimentPreset } from './core/presets';
import { encode, decode } from './core/storage';
import { ExperimentRunnerController } from './runner/experimentRunner';
import transition from './runner/pilotTransition.json';
import {
  accounting,
  arms,
  budgets,
  caps,
  compatible,
  condition,
  development,
  plan,
  primary,
  requirePilot,
} from './v4/design';
import { auditKit, auditOrders, multiset, pinned, type Files } from './v4/kit';
import { auditPanels, pairedPartition } from './v4/report';
import {
  advance,
  controllersFor,
  empty,
  matchId,
  sourceFor,
  stream,
  type Match,
  type Part,
} from './v4/runner';
import { adaptation, draws, interval, matched, rates, recovery, type Outcome } from './v4/stats';

const files = Object.fromEntries(
  Object.keys(pinned).map((f) => [f, readFileSync('src/research/v4/kit/' + f, 'utf8')]),
) as Files;
const runtime = {
  revision: 'test',
  digest: 'fixture',
  node: process.version,
  hardware: 'test',
  concurrency: 1,
};
const audit = auditKit(files);

test('kit checks the actual catalogue, exact case inventory, unsigned seeds and stratified schedule', async () => {
  const kit = await audit;
  assert.deepEqual(kit.summary, {
    legal: 720,
    distinct: 624,
    plans: 144,
    cases: { observation: 3200, test: 12800, reserve: 512 },
    seeds: 82560,
    orders: 32,
  });
  await assert.rejects(auditKit({ ...files, 'cases.csv': files['cases.csv'] + ' ' }), /SHA-256/);
  const { orders } = kit.proposal(runtime);
  const wrong = structuredClone(orders);
  wrong[0].blocks[0] = wrong[0].blocks[0][0] + (wrong[0].blocks[0][1] === '1' ? '2' : '1');
  assert.throws(() => auditOrders(wrong), /Unbalanced/);
  assert.throws(() => auditOrders([...orders.slice(1), orders[1]]));
  assert.throws(() => kit.lookup(1, 1, 'test', 5, 1), /Missing case/);
  const seeds = files['cases.csv']
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .flatMap((s) => s.split(',').slice(-5).map(Number));
  assert(seeds.some((s) => s > 0x7fffffff));
  assert(seeds.every((s) => s >= 0 && s >>> 0 === s));
  const study = kit.pilot(runtime, 32);
  const seen = new Set(seeds);
  for (const { run } of orders)
    for (const cp of [25, 26])
      for (const { role, index, arm, branch } of plan('equal_total', cp)) {
        if (arm !== 'R' || branch !== 'updating') continue;
        for (let year = 1; year <= 5; year++) {
          const a = study.resolve(run, cp, role, index, year);
          assert(!seen.has(a.seed));
          seen.add(a.seed);
          assert.equal(study.allowed(year, a.formation), role !== 'reserve');
          assert(kit.permitted(year, a.formation));
          assert.equal(a.profile.startsWith('mock-'), role === 'reserve');
        }
      }
  const a = study.resolve(1, 25, 'reserve', 1, 1).formation;
  assert.equal(multiset([...a].reverse()), multiset(a));
  assert.notEqual(multiset(a), multiset(a.slice(1)));
  assert(!study.allowed(1, [...a].reverse()));
});
test('official collection stays locked and every manifest input is immutable and checked', async () => {
  const kit = await audit,
    m = kit.pilot(runtime).m;
  requirePilot(m);
  assert.throws(() => requirePilot(kit.proposal(runtime)), /blocked/);
  assert(Object.isFrozen(m.orders[0].blocks));
  compatible(structuredClone(m), m);
  for (const key of Object.keys(m)) assert.throws(() => compatible({ ...m, [key]: null }, m), /Incompatible/);
  assert.throws(() => compatible(kit.proposal(runtime), m));
});
test('all distinct slots, diagnostics, reserve and two budgets', () => {
  for (const budget of budgets) {
    const comp = budget === 'equal_component';
    assert.deepEqual(accounting(budget), {
      observations: 12800,
      tests: 51200,
      controls: 76800,
      D: 12800,
      reserves: 2048,
      Fobservations: comp ? 3200 : 0,
      Ftests: comp ? 12800 : 0,
      total: comp ? 171648 : 155648,
    });
    const ids = new Set<string>();
    for (let cp = 1; cp <= 100; cp++)
      for (const slot of plan(budget, cp)) {
        const { role, arm, branch } = slot;
        if (arm === 'D') assert.equal(role, 'test');
        if (arm === 'F') assert(comp && role !== 'reserve');
        if (role === 'reserve') assert(cp % 25 === 0 && branch === 'updating');
        if (branch !== 'updating') assert(cp > 25 && role === 'test' && arm !== 'D' && arm !== 'F');
        ids.add(matchId(development, budget, 1, cp, slot));
      }
    assert.equal(ids.size * 32, accounting(budget).total);
    for (const arm of [...primary, 'D', 'F'] as const) {
      if (!comp && arm === 'F') {
        assert.throws(() => caps(arm, budget));
        continue;
      }
      const single = comp ? 256 : 512;
      const expected = {
        ga: arm === 'G' ? single : arm === 'H' || arm === 'F' ? 256 : 0,
        pso: arm === 'P' ? single : arm === 'H' ? 256 : 0,
      };
      assert.deepEqual(caps(arm, budget), expected);
      assert.deepEqual(caps(arm, budget, 'previous_history'), expected);
      assert.deepEqual(caps(arm, budget, 'frozen'), { ga: 0, pso: 0 });
      assert.deepEqual(controllersFor(arm), {
        player: 'basic',
        ai: ['R', 'G'].includes(arm) ? 'basic' : 'advanced',
      });
      if (arm !== 'D' && arm !== 'F')
        assert.equal(CONTROLLER_META[arms[arm].controllerId].label, arms[arm].name);
    }
  }
  assert.equal(condition('rule_based', 'diagnostic').weightSource, 'Default');
  assert.equal(condition('pso_only').weightSource, 'PSO-tuned');
  const a = stream(development, 1, 25, 'test', 1, 1);
  assert.equal(a, stream(development, 1, 25, 'test', 1, 1));
  assert.notEqual(a, stream(development, 1, 25, 'observation', 1, 1));
});

test('F dispatches WTC defaults in the real GA and validation, rejects overlap before either optimizer simulates', async () => {
  const fixture = (await audit).pilot(runtime);
  const rows = (): Evidence => ({ searches: [], trials: [], gaGenerations: [], psoIterations: [] });
  const request: Request = {
    controllerId: 'ga_only',
    branchId: 'adaptive',
    runIndex: 1,
    epoch: 25,
    year: 1,
    yearId: 'fixture/F',
    size: 3,
    valor: 0,
    state: { history: [], deployed: {}, memory: {} },
    controllers: controllersFor('F'),
    settings: { ...settings, budget: buildBudgetAllocation('equal_component') },
    seed: stream(development, 1, 25, 'test', 1, 1),
  };
  for (const controllerId of ['ga_only', 'pso_only'] as const) {
    const evidence = rows();
    assert.throws(
      () => prepare({ ...request, controllerId, panelGuard: (_, source) => source !== 'dispatch' }, evidence),
      /Reserve overlap/,
    );
    assert.equal(evidence.trials.length, 0);
  }
  const evidence = rows();
  let checked = 0;
  const result = prepare(
    {
      ...request,
      panelGuard: (army, source) => {
        if (source === 'dispatch') checked++;
        return fixture.allowed(1, army);
      },
    },
    evidence,
  );
  assert.deepEqual(
    evidence.searches.map((s) => s.stage),
    ['ga'],
  );
  assert.equal(evidence.searches[0].cap, 256);
  assert.equal(evidence.searches[0].validation, 32);
  assert(checked > 32 && checked <= 256);
  assert.equal(checked, evidence.trials.length);
  const defaults = getDefaultPSOProfile();
  for (const t of evidence.trials) {
    assert.deepEqual(t.input.controllers, { player: 'basic', ai: 'advanced' });
    assert.deepEqual(t.input.aiWeights, defaults);
  }
  assert.deepEqual(result.policy.weights, defaults);
});

test('every switch locks the pre-observation history until the next switch', () => {
  const slot = { arm: 'H', role: 'test', branch: 'updating', index: 1 } as const;
  const budget = 'equal_component';
  let state = empty();
  for (let cp = 1; cp <= 100; cp++) {
    const current = sourceFor(state, cp, budget, slot);
    assert.equal(current.history.length, cp - 1);
    if (cp > 25)
      for (const branch of ['previous_history', 'frozen'] as const) {
        const previous = sourceFor(state, cp, budget, { ...slot, branch });
        assert.equal(previous.history.length, Math.floor((cp - 1) / 25) * 25);
        if (cp % 25 === 1) assert.deepEqual(previous, current);
      }
    const matches = (['observation', 'test', 'reserve'] as const).map(
      (role) =>
        ({
          ...slot,
          budget,
          role,
          years: [{ epoch: cp, year: 1, battleId: role + '/' + cp }],
        }) as Match,
    );
    state = advance(state, { checkpoint: cp, matches, elapsedMs: 0, study: 'fixture', run: 1 });
    assert.equal(current.history.length, cp - 1);
    assert(state.live[budget + '/H'].history.every((y) => y.battleId?.startsWith('observation/')));
    assert.equal(sourceFor(state, cp, 'equal_total', slot).history.length, 0);
    assert.equal(sourceFor(state, cp, budget, { ...slot, arm: 'F' }).history.length, 0);
  }
});

test('independent pair check catches a mismatched seed or missing arm across budgets', () => {
  const part: Part = {
    checkpoint: 26,
    run: 1,
    study: 'fixture',
    elapsedMs: 0,
    matches: budgets.flatMap((budget) =>
      plan(budget, 26).map(
        (slot) =>
          ({
            ...slot,
            budget,
            run: 1,
            checkpoint: 26,
            caseKey: [slot.role, slot.index].join('/'),
            years: [{ year: 1, seed: 123, preparationSeed: 456 }],
          }) as Match,
      ),
    ),
  };
  assert(pairedPartition(part));
  part.matches.at(-1)!.years[0].seed++;
  assert(!pairedPartition(part));
  part.matches.pop();
  assert(!pairedPartition(part));
});

test('audit stops a synthetic reserve signature even if found only in validation or mirrored PSO evidence', async () => {
  const study = (await audit).pilot(runtime);
  const playerFormation = study.resolve(1, 25, 'test', 1, 1).formation;
  const blocked = multiset(study.resolve(1, 25, 'reserve', 1, 1).formation);
  const rosters = ['training/' + multiset(playerFormation)];
  const parts = [
    {
      matches: [
        {
          role: 'test',
          years: [{ year: 1, playerFormation, screened: ['pool/' + blocked], searches: [{ rosters }] }],
        },
      ],
    },
  ] as unknown as Part[];
  assert.equal(auditPanels(parts, true), 1);
  for (const phase of ['validation', 'match', 'persistent', 'context', 'training']) {
    rosters.push(phase + '/' + blocked);
    assert.throws(() => auditPanels(parts, true), /Reserve overlap/);
    rosters.pop();
  }
});

test('one win per terminal match, conditional reach and undefined denominators', () => {
  const make = (score: string, path: string) =>
    ({
      score,
      win: score[0] === '3',
      years: Array.from(path, (x) => ({ winner: x === 'W' ? 'ai' : 'player' })),
    }) as Match;
  const table = rates([make('3-0', 'WWW'), make('3-2', 'LLWWW'), make('0-3', 'LLL')]);
  assert.equal(table.rate, 2 / 3);
  assert.equal(table.sweeps, 1);
  assert.equal(table.meanYears, 11 / 3);
  assert.deepEqual(table.years[4], { year: 5, wins: 1, reached: 1, reachRate: 1 / 3, winRate: 1 });
  assert.equal(rates([make('3-0', 'WWW')]).years[4].winRate, null);
  assert.equal(rates([]).rate, null);
});
test('whole-run bootstrap retains repeats and order group multiplicity', async () => {
  const orders = (await audit).proposal(runtime).orders;
  const samples = draws(orders, 'fixture');
  assert.equal(samples.length, 10000);
  assert.deepEqual(samples, draws([...orders].reverse(), 'fixture'));
  const constant = new Map(orders.map((o) => [o.run, o.sequence]));
  assert.deepEqual(interval(constant, samples), { estimate: 4.5, lower: 4.5, upper: 4.5, degenerate: true });
  // The mean of a single 32 and 31 zeros is the draw count of that one run.
  // Binomial(4,1/4) gives 2.5th and 97.5th percentiles of 0 and 3.
  assert.deepEqual(interval(new Map(orders.map((o) => [o.run, o.run === 1 ? 32 : 0])), samples), {
    estimate: 1,
    lower: 0,
    upper: 3,
    degenerate: false,
  });
  assert.throws(() => draws(orders.slice(1), 'fixture'));
  constant.delete(1);
  assert.equal(interval(constant, samples), null);
});
test('paired inference excludes all controls and uses exactly 400 tests per arm', async () => {
  const orders = (await audit).proposal(runtime).orders,
    samples = draws(orders, 'fixture');
  const rows: Outcome[] = [];
  const wins = { R: 0, G: 1, H: 4, P: 2, D: 1, F: 2 };
  for (const { run, sequence } of orders)
    for (const arm of [...primary, 'D', 'F'] as const)
      for (let cp = 1; cp <= 100; cp++)
        for (let index = 1; index <= 4; index++)
          rows.push({
            run,
            sequence,
            arm,
            index,
            checkpoint: cp,
            caseKey: [run, cp, index].join('/'),
            role: 'test',
            branch: 'updating',
            win: index <= wins[arm],
          });
  rows.push(
    { ...rows[0], branch: 'frozen', win: true },
    { ...rows[0], role: 'reserve', win: true },
    { ...rows[0], role: 'observation', win: true },
  );
  const { estimates } = matched(rows, orders, 'equal_component', samples);
  assert.equal(estimates.hybridMinusGa.intervalPP?.estimate, 75);
  assert(!estimates.hybridMinusGa.primary);
  assert.equal(estimates.hybridMinusGaDefault.intervalPP?.estimate, 50);
  assert.equal(estimates.tuningInteraction.intervalPP?.estimate, 25);
  assert.equal(estimates.controllerPackageInteraction.intervalPP?.estimate, 25);
  rows[0].caseKey = 'unpaired';
  const broken = matched(rows, orders, 'equal_component', samples);
  assert.deepEqual(broken.incomplete, [1]);
  assert.equal(broken.estimates.hybridMinusGa.intervalPP, null);
});
test('transfer, following 24, inclusive 25 and recovery with right censoring', () => {
  const rows: Outcome[] = [];
  for (let cp = 21; cp <= 100; cp++)
    for (const branch of ['updating', 'frozen', 'previous_history'] as const)
      for (let index = 1; index <= 4; index++)
        rows.push({
          checkpoint: cp,
          branch,
          index,
          run: 1,
          sequence: 1,
          arm: 'H',
          caseKey: cp + '/' + index,
          role: 'test',
          win:
            branch === 'updating' ? index <= 3 : branch === 'previous_history' && cp % 25 === 1 && index <= 3,
        });
  const h = adaptation(rows, [{ run: 1 }]).find((a) => a.arm === 'H')!;
  assert.equal(h.effects.vsPreviousTransfer.meanPP, 0);
  assert.equal(h.effects.vsPreviousFollowing24.meanPP, 75);
  assert.equal(h.effects.vsPreviousInclusive25.meanPP, 72);
  assert.equal(h.effects.vsFrozenTransfer.meanPP, 75);
  assert.equal(h.noDrop, 3);
  assert.equal(recovery(Array(5).fill(0), [1]).initialChangePP, null);
  assert.equal(recovery(Array(5).fill(1), [0.95, 0.95, 0.95]).recoveredAt, 3);
  assert.equal(recovery(Array(5).fill(1), [0, 0.9, 0.9, 0, 0.9, 0.9, 0.9]).recoveredAt, 7);
  assert.equal(recovery(Array(5).fill(1), [0, 0.9, 0.9]).censored, true);
});

test('v3 labelled archive resumes across the pinned runtime change with identical pairings and results', async () => {
  const source = globalThis as typeof globalThis & {
    __RESEARCH_SOURCE__?: { revision: string; runtime: string; digest: string };
  };
  const old = source.__RESEARCH_SOURCE__;
  const config: ExperimentConfig = {
    ...createExperimentPreset('custom'),
    classification: 'fixture' as const,
    independentRuns: 1,
    epochsPerRun: 2,
    evaluationMatchesPerEpoch: 1,
    controllers: ['rule_based' as const],
    switchingSchedule: [
      { startEpoch: 1, endEpoch: 1, strategyId: 'tank_heavy' },
      { startEpoch: 2, endEpoch: 2, strategyId: 'dispersed' },
    ],
  };
  const runner = new ExperimentRunnerController();
  try {
    const { from, to } = transition.v3[0];
    source.__RESEARCH_SOURCE__ = { revision: 'old', digest: 'old', runtime: from };
    const all = await runner.run(config);
    const first = await runner.run(config, [], { onCheckpoint: () => runner.stop() });
    const restored = await decode((await encode(first)).bytes);
    source.__RESEARCH_SOURCE__ = { revision: 'new', digest: 'new', runtime: to };
    const last = await runner.run(config, [], {}, restored.checkpoint);
    const identity = (m: (typeof all.matches)[number]) => [m.caseKey, m.yearResults, m.controllerId];
    assert.deepEqual([...first.matches, ...last.matches].map(identity), all.matches.map(identity));
    assert.deepEqual(last.checkpoint.controllerStates, all.checkpoint.controllerStates);
    source.__RESEARCH_SOURCE__ = { revision: 'other', digest: 'other', runtime: 'unknown' };
    await assert.rejects(runner.run(config, [], {}, restored.checkpoint), /mismatch/);
  } finally {
    source.__RESEARCH_SOURCE__ = old;
  }
});
