import React, { useEffect, useRef, useState } from 'react';
import { accounting, budgets, caps, type Arm, type Budget } from '../v4/design';
import { ablations, displayArm, mainArms, terms } from './conditions';
import { triggerFileDownload } from '../core/storage';
import { duration } from './LiveCheckpoint';
import type { Status } from './v4.worker';

const size = (bytes: number | null) =>
  bytes === null ? 'Pending sample' : (bytes / 1048576).toFixed(2) + ' MiB';
const rate = (x: number | null) => (x === null ? '—' : (x * 100).toFixed(1) + '%');
const button = 'px-4 py-2 rounded border border-slate-600 hover:border-teal-300 disabled:opacity-40 text-sm';
type Estimate = Status['summary']['estimates'][number];

function GroupTable({ title, ids, budget, results }: {
  title: string;
  ids: readonly Arm[];
  budget: Budget;
  results?: Estimate['main'];
}) {
  const fields = ['Formation', 'Combat', 'GA cap', 'PSO cap', 'Pilot wins', 'Rate'];
  return (
    <div className="overflow-x-auto">
      <table aria-label={title} className="w-full text-left text-sm tabular-nums max-md:block">
        <thead className="text-slate-400 text-xs max-md:sr-only">
          <tr>
            {['Group', ...fields].map((h) => (
              <th key={h} scope="col" className="p-3">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="max-md:block">
          {ids.map((id) => {
            const group = displayArm(id);
            const limit = caps(id, budget);
            const out = results?.find((r) => r.arm === id);
            const values = [
              group.formation, group.combat, limit.ga, limit.pso,
              out?.n ? out.wins + '/' + out.n : '—', rate(out?.rate ?? null),
            ];
            return (
              <tr key={id} className="border-t border-slate-800 max-md:grid max-md:grid-cols-2 max-md:py-3 max-md:gap-x-4 max-md:gap-y-2">
                <th scope="row" className="font-medium max-md:col-span-2 md:p-3">
                  <span className="inline-block w-6 font-mono text-teal-300">{id}</span> {group.name}
                </th>
                {fields.map((field, i) => (
                  <td key={field} className="md:p-3">
                    <span aria-hidden="true" className="block text-xs text-slate-400 md:hidden">{field}</span>
                    {values[i]}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function V4View({ back }: { back: () => void }) {
  const current = useRef<Worker | null>(null);
  const [snapshot, setSnapshot] = useState<Status>();
  const [running, setRunning] = useState(false);
  const [live, setLive] = useState<{ cp: number; completed: number; total: number }>();
  const [error, setError] = useState('');
  const [exported, setExported] = useState('No export yet');
  const [budget, setBudget] = useState(0);
  const { status, forecast } = snapshot ?? {};
  const [arm, setArm] = useState<Arm>('R');
  const selected = budgets[budget];
  const counts = accounting(selected);
  const summary = snapshot?.summary.estimates[budget];
  const extra = ablations(selected);
  const focus = arm === 'F' && budget === 0 ? 'R' : arm;
  const outcome = [...(summary?.main ?? []), ...(summary?.diagnostic ?? [])].find((m) => m.arm === focus);
  function request(action: 'inspect' | 'pilot' | 'export') {
    current.current?.terminate();
    const worker = new Worker(new URL('./v4.worker.ts', import.meta.url), { type: 'module' });
    current.current = worker;
    setError('');
    setLive(undefined);
    setRunning(true);
    const finish = () => {
      worker.terminate();
      setRunning(false);
      setLive(undefined);
    };
    worker.onerror = (e) => {
      setError(e.message);
      finish();
    };
    worker.onmessage = ({ data }) => {
      if (data.status) setSnapshot(data.status);
      if (data.live) setLive(data.live);
      if (data.download) {
        triggerFileDownload('mnm-v4-development.json', data.download);
        setExported('Download requested');
      }
      if (data.error) setError(data.error);
      if (data.done || data.error) finish();
    };
    worker.postMessage(action);
  }
  useEffect(() => {
    request('inspect');
    return () => current.current?.terminate();
  }, []);
  return (
    <main className="max-w-6xl mx-auto p-5 md:p-8 space-y-5">
      <div className="flex flex-wrap gap-4 justify-between items-center">
        <div>
          <p className="text-teal-300 text-xs tracking-widest uppercase">Research Hub · Draft 4</p>
          <h1 className="text-2xl font-semibold mt-1">GA and PSO study</h1>
        </div>
        <button className={button} onClick={back}>
          Back to v3
        </button>
      </div>
      <p className="text-slate-300 text-sm">{terms}</p>
      <section className="rounded border border-amber-700 bg-amber-950/20 p-4 text-sm">
        <strong className="text-amber-200">Official collection blocked</strong>
        <p>
          Valor approval and backend qualification are pending. All results on this page are excluded
          development data.
        </p>
        {snapshot && (
          <p className="mt-2 text-slate-300">
            {snapshot.audit.orders} orders · {snapshot.audit.legal} legal Years ·{' '}
            {snapshot.audit.seeds.toLocaleString()} distinct combat seeds verified
          </p>
        )}
      </section>
      {(error || snapshot?.incompatible) && (
        <p role="alert" className="text-rose-300">
          {error || snapshot?.incompatible}
        </p>
      )}
      <section className="rounded border border-slate-700 bg-slate-900 p-5 space-y-3">
        <h2 className="font-semibold">Smoke pilot · Both budgets</h2>
        <p className="text-sm text-slate-400">
          One matched run at checkpoints 25 and 26 uses development seeds and mock reserves. Leaving this view
          stops uncommitted work. Saved checkpoints remain in this browser.
        </p>
        <p>
          {status?.completed ?? 0} / {status?.total ?? 2} checkpoints committed
        </p>
        <progress
          aria-label="Committed draft 4 checkpoints"
          className="w-full accent-teal-400"
          value={status?.completed ?? 0}
          max={status?.total ?? 2}
        />
        {live && (
          <p role="status">
            Checkpoint {live.cp} · {live.completed} / {live.total} matches · awaiting commit
          </p>
        )}
        <div className="grid sm:grid-cols-3 gap-3 text-sm text-slate-300">
          <div>
            Remaining time
            <br />
            <b>{status?.etaMs == null ? 'Pending sample' : duration(status.etaMs)}</b>
          </div>
          <div>
            Additional storage estimate
            <br />
            <b>{size(status?.remainingBytes ?? null)}</b>
          </div>
          <div>
            Export
            <br />
            <b>{exported}</b>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            className={button + ' bg-teal-900'}
            disabled={running || !status || !!snapshot?.incompatible || status.completed === status.total}
            onClick={() => request('pilot')}
          >
            {status?.completed ? 'Resume excluded pilot' : 'Start excluded pilot'}
          </button>
          {running && (
            <button className={button} onClick={() => request('inspect')}>
              Stop and reload saved work
            </button>
          )}
          <button
            className={button}
            disabled={running || !status?.completed}
            onClick={() => request('export')}
          >
            Export committed data
          </button>
        </div>
        {forecast?.wallHours != null && (
          <p className="text-xs text-slate-400">
            Rough full-design projection from this pilot · {forecast.wallHours.toFixed(1)} hours ·{' '}
            {size(forecast.diskBytes)} · excludes additional archive overhead
          </p>
        )}
      </section>
      <div className="flex flex-wrap gap-2 items-center">
        {['Equal total', 'Equal component'].map((label, i) => (
          <button
            key={label}
            aria-pressed={budget === i}
            className={button + (budget === i ? ' bg-teal-900' : '')}
            onClick={() => setBudget(i)}
          >
            {label}
          </button>
        ))}
        <span className="text-sm text-slate-400">
          {counts.total.toLocaleString()} planned matches · up to 32 validation calls within each stage
        </span>
      </div>
      <section className="space-y-2">
        <h2 className="font-semibold">Primary groups</h2>
        <p className="text-sm text-slate-300">
          {budget === 0
            ? 'Each search group has the same total cap per reached Year. GA–PSO splits it between stages.'
            : 'Each active stage has the same cap per reached Year. GA–PSO can use both stages.'}
        </p>
        <GroupTable title="Primary groups" ids={mainArms} budget={selected} results={summary?.main} />
        <p className="text-xs text-slate-400">
          A match win requires three Year wins. Only ordinary updating tests count here.
          PSO can keep the default weights when a candidate fails validation.
        </p>
      </section>
      <details className="rounded border border-slate-700 bg-slate-900/50 p-4 space-y-3">
        <summary className="cursor-pointer font-medium text-teal-300">
          Supplementary tests · {extra.length} {extra.length === 1 ? 'ablation' : 'ablations'}
        </summary>
        <p className="text-sm text-slate-300">
          These tests use the same tactical scoring with PSO switched off. Compare D with PSO only
          to measure tuning on a fixed army. Compare D with Rule-based to measure scoring alone.
        </p>
        <p className="text-sm text-slate-300">
          {budget === 0
            ? 'Select Equal component for the GA comparison.'
            : 'Compare F with GA–PSO at the same GA cap. Each group runs its own formation search.'}
        </p>
        <GroupTable title="Supplementary tests" ids={extra} budget={selected} results={summary?.diagnostic} />
        <p className="text-xs text-slate-400">These results are excluded from primary win rates.</p>
      </details>
      {summary && outcome && !!status?.completed && (
        <>
          <section className="rounded border border-slate-700 p-4 space-y-4 text-sm">
            <div className="flex flex-wrap gap-3 justify-between items-center">
              <h2 className="font-semibold">{extra.includes(focus) ? 'Supplementary test details' : 'Primary test details'}</h2>
              <select
                aria-label="Inspect condition"
                className="max-w-full bg-slate-900 border border-slate-600 rounded px-3 py-2"
                value={focus}
                onChange={(e) => setArm(e.target.value as Arm)}
              >
                <optgroup label="Primary groups">
                  {mainArms.map((id) => <option key={id} value={id}>{displayArm(id).name}</option>)}
                </optgroup>
                <optgroup label="Supplementary tests">
                  {extra.map((id) => <option key={id} value={id}>{displayArm(id).name}</option>)}
                </optgroup>
              </select>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-slate-300">
              <span>{outcome.formation} formation · {outcome.combat}</span>
              <span>{outcome.n} matches</span>
              <span>{outcome.meanYears?.toFixed(2) ?? '—'} mean Years</span>
              <span>{outcome.sweeps} sweeps</span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {Object.entries(outcome.scorelines).map(([score, n]) => (
                <div key={score} className="text-center rounded bg-slate-900 py-2">
                  <div className="text-slate-400 text-xs">{score}</div>
                  <strong className="text-lg tabular-nums">{n}</strong>
                </div>
              ))}
            </div>
            <table className="text-left w-full tabular-nums">
              <thead className="text-slate-400">
                <tr>
                  <th>Year</th>
                  <th>Reached</th>
                  <th>Reach</th>
                  <th>Wins</th>
                  <th>Win rate</th>
                </tr>
              </thead>
              <tbody>
                {outcome.years.map((y) => (
                  <tr key={y.year} className="border-t border-slate-800">
                    <td className="py-2">{y.year}</td>
                    <td>{y.reached}</td>
                    <td>{rate(y.reachRate)}</td>
                    <td>{y.wins}</td>
                    <td>{rate(y.winRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-slate-400">
              Win rate uses only matches reaching that Year. A dash means the rate is undefined.
            </p>
          </section>
          <section className="text-sm space-y-2">
            <h2 className="font-semibold">Mock reserve panel · excluded from ordinary tests</h2>
            <ul className="grid sm:grid-cols-4 gap-2">
              {summary.reserve.map((x) => (
                <li className="rounded border border-slate-700 p-3" key={x.arm}>
                  {x.name}
                  <br />
                  <span className="text-xs text-slate-400">{x.formation} formation · {x.combat}</span>
                  <p className="text-lg tabular-nums">
                    {x.wins} / {x.n}
                  </p>
                </li>
              ))}
            </ul>
            <ul className="text-xs text-amber-200">
              {summary.flags.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </section>
          <details>
            <summary>Development data by run, block, roster and switch</summary>
            <pre className="text-xs overflow-auto max-h-96">{JSON.stringify(summary, null, 2)}</pre>
          </details>
        </>
      )}
    </main>
  );
}
