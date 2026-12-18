import React, { useEffect, useRef, useState } from 'react';
import { accounting, arms, budgets, caps, terms, type Arm } from '../v4/design';
import { triggerFileDownload } from '../core/storage';
import { duration } from './LiveCheckpoint';
import type { Status } from './v4.worker';

const size = (bytes: number | null) =>
  bytes === null ? 'Pending sample' : (bytes / 1048576).toFixed(2) + ' MiB';
const rate = (x: number | null) => (x === null ? '—' : (x * 100).toFixed(1) + '%');
const button = 'px-4 py-2 rounded border border-slate-600 hover:border-teal-300 disabled:opacity-40 text-sm';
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
          <h1 className="text-2xl font-semibold mt-1">Matched controller study</h1>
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
      <section className="overflow-auto">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="text-slate-400">
            <tr>
              {['Arm', 'Condition', 'Combat', 'Weight source', 'GA cap', 'PSO cap', 'Pilot wins', 'Rate'].map(
                (h) => (
                  <th key={h} className="p-3">
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {(Object.keys(arms) as Arm[])
              .filter((a) => a !== 'F' || budget === 1)
              .map((a) => {
                const x = arms[a],
                  limit = caps(a, selected),
                  out = [...(summary?.main ?? []), ...(summary?.diagnostic ?? [])].find((r) => r.arm === a);
                return (
                  <tr key={a} className="border-t border-slate-800">
                    {[
                      a,
                      x.name,
                      x.combat,
                      x.weightSource,
                      limit.ga,
                      limit.pso,
                      out?.n ? out.wins + '/' + out.n : '—',
                      rate(out?.rate ?? null),
                    ].map((v, i) => (
                      <td key={i} className="p-3">
                        {v}
                      </td>
                    ))}
                  </tr>
                );
              })}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-slate-400">
          Ordinary updating matches only. D and F are diagnostic arms. No official estimates are computed from
          the pilot.
        </p>
      </section>
      {summary && outcome && !!status?.completed && (
        <>
          <section className="rounded border border-slate-700 p-4 space-y-4 text-sm">
            <div className="flex flex-wrap gap-3 justify-between items-center">
              <h2 className="font-semibold">Ordinary pilot tests</h2>
              <select
                aria-label="Inspect condition"
                className="bg-slate-900 border border-slate-600 rounded px-3 py-2"
                value={focus}
                onChange={(e) => setArm(e.target.value as Arm)}
              >
                {[...summary.main, ...summary.diagnostic].map((x) => (
                  <option key={x.arm} value={x.arm}>
                    {x.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-slate-300">
              <span>Weight source · {outcome.weightSource}</span>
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
                  <span className="text-xs text-slate-400">Weight source · {x.weightSource}</span>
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
