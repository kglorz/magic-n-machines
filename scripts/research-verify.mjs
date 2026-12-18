// Standalone archive reader. Deliberately independent of the Hub code.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
const files = process.argv.slice(2);
assert(files.length, 'Pass one or more checkpoint ZIP files');
const quantile = (v, p) => {
  const a = v.sort((x, y) => x - y),
    i = (a.length - 1) * p;
  return a.length ? a[Math.floor(i)] + (a[Math.ceil(i)] - a[Math.floor(i)]) * (i - Math.floor(i)) : null;
};
const summarize = (v) => ({
  wins: v.filter(Boolean).length,
  total: v.length,
  rate: v.length ? v.filter(Boolean).length / v.length : null,
});
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const keys = new Set();
for (const file of files) {
  const bytes = readFileSync(file),
    z = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const schema = JSON.parse(await z.file('schema.json').async('string'));
  const json = await z.file('checkpoint.json').async('nodebuffer');
  assert.equal(hash(json), schema.digest);
  const p = JSON.parse(json),
    c = p.record.config;
  for (const [k, n] of Object.entries(schema.entries)) {
    assert.equal(p[k].length, n);
    for (const x of p[k]) {
      assert(!keys.has(x.id));
      keys.add(x.id);
    }
  }
  const matches = p.matches,
    years = p.battles;
  const ym = new Map(years.map((b) => [b.id, b]));
  const cases = new Map();
  for (const b of years) {
    const signature = JSON.stringify([b.seed, b.playerFormation, b.playerWeights]);
    if (cases.has(b.caseKey)) assert.equal(cases.get(b.caseKey), signature);
    cases.set(b.caseKey, signature);
    assert.equal(b.playerValorBudget, b.aiValorBudget);
    assert.equal(b.aiFormation.length, b.playerFormation.length);
    assert.equal(b.playerFormation.length, b.battleKind === 'scalability' ? b.armySizeCondition : b.year + 2);
  }
  for (const m of matches) {
    const w = m.yearBattleIds.map((id) => {
      const b = ym.get(id);
      assert.equal(b.matchId, m.id);
      return b.winner;
    });
    const a = w.filter((t) => t === 'ai').length,
      h = w.length - a;
    assert(m.complete && Math.max(a, h) === 3 && Math.min(a, h) < 3);
    assert.equal(m.scoreCode, a + '-' + h);
    assert.equal(w.at(-1), a === 3 ? 'ai' : 'player');
    assert.deepEqual(w, m.yearResults);
  }
  const main = matches.filter((m) => m.role === 'test' && m.branchId === 'adaptive');
  const rates = c.controllers.map((controller) => {
    const arm = main.filter((m) => m.controllerId === controller);
    const vs = (branch) => {
      const other = matches.filter((m) => m.controllerId === controller && m.branchId === branch);
      if (!other.length) return null;
      assert.deepEqual(arm.map((x) => x.caseKey).sort(), other.map((x) => x.caseKey).sort());
      return (
        (100 * (arm.filter((x) => x.winner === 'ai').length - other.filter((x) => x.winner === 'ai').length)) /
        arm.length
      );
    };
    return {
      mwr: summarize(arm.map((m) => m.winner === 'ai')),
      ywr: [1, 2, 3, 4, 5].map((y) =>
        summarize(
          arm.filter((m) => m.yearsPlayed >= y).map((m) => ym.get(m.yearBattleIds[y - 1]).winner === 'ai'),
        ),
      ),
      updatingPP: vs('frozen'),
      freshPP: vs('previous_history'),
    };
  });
  const groups = {};
  for (const b of years.filter((b) => b.role === 'test' && b.branchId === 'adaptive')) {
    const key = [b.runIndex, b.controllerId, b.block, b.aiFormation.length].join('/');
    (groups[key] ??= []).push(b);
  }
  const deployments = Object.entries(groups).map(([key, group]) => {
    const d = (pos) =>
      new Set(
        group.map((b) =>
          JSON.stringify(b.aiFormation.map((u) => [u.classId, u.tier, ...(pos ? [u.q, u.r] : [])]).sort()),
        ),
      ).size / group.length;
    const times = group.flatMap((b) => b.decisionMs);
    return {
      key,
      n: group.length,
      composition: d(false),
      position: d(true),
      medianPrepMs: quantile(
        group.map((b) => b.preparationMs),
        0.5,
      ),
      p95DecisionMs: quantile(times, 0.95),
      decisions: times.length,
    };
  });
  const ledger = new Map(),
    usage = {};
  for (const t of p.trials) {
    const pair = ledger.get(t.searchId) ?? [0, 0];
    pair[Number(t.validation)]++;
    ledger.set(t.searchId, pair);
    const side = (x) =>
      x.aliveCount?.valueOf()
        ? [x.remainingHp / x.initialHp, x.maxRemainingUnitHp / x.maxInitialUnitHp, x.aliveCount / x.initialCount]
        : [0, 0, 0];
    const a = side(t.endpoint[t.side]),
      b = side(t.endpoint[t.side === 'ai' ? 'player' : 'ai']);
    const f = Number(t.winner === t.side) + [0.15, 0.1, 0.05].reduce((s, w, i) => s + w * (a[i] - b[i]), 0);
    assert(Math.abs(t.fitness - f) < 1e-10);
  }
  assert.equal(ledger.size, p.searches.length);
  for (const s of p.searches) {
    const [train, val] = ledger.get(s.id),
      b = ym.get(s.yearId);
    assert(b && b.branchId !== 'frozen');
    const cap = b.controllerId === 'ga_pso' || c.budget.design === 'equal_component' ? 256 : 512;
    assert.equal(s.cap, cap);
    assert.equal(s.used, train + val);
    assert.equal(s.validation, val);
    assert(train <= cap - 32 && val <= 32);
    const u = (usage[s.stage + cap] ??= { n: 0, max: 0, training: 0, validation: 0 });
    u.n++;
    u.max = Math.max(u.max, train + val);
    u.training += train;
    u.validation += val;
  }
  const result = {
    file,
    checksum: hash(bytes),
    bytes: bytes.length,
    classification: c.classification,
    source: p.record.manifest.source,
    cursor: p.checkpoint.cursor,
    versions: [p.record.engineVersion, p.record.battlefieldVersion, p.record.tacticalPolicyVersion],
    observations: matches.filter((x) => x.role === 'observation').length,
    primary: main.length,
    controls: matches.filter((x) => x.branchId !== 'adaptive').length,
    years: years.length,
    trials: p.trials.length,
    usage,
    rates,
    deployments,
  };
  if (process.env.RESEARCH_DASHBOARD) {
    const log = readFileSync(process.env.RESEARCH_DASHBOARD);
    const d = JSON.parse(
      log
        .toString(log[0] === 255 ? 'utf16le' : 'utf8')
        .replace(/^\uFEFF/, '')
        .trim(),
    );
    assert.deepEqual(
      rates.map(({ mwr, ywr }) => ({ mwr, ywr })),
      d.rates,
    );
    assert.deepEqual(deployments, d.deployments);
    result.reconciled = true;
  }
  console.log(JSON.stringify(result));
}
