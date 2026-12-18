import React from 'react';
import { condition } from './conditions';
import type { RunnerProgress } from '../runner/progress';

export function duration(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return [Math.floor(minutes / 60), minutes % 60, seconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

export function LiveCheckpoint({ live, tests }: { live: RunnerProgress; tests: number }) {
  const { stage, total, completed, isolated, role, branchId, evalIndex, used, cap, stats } = live;
  const label =
    role === 'observation'
      ? 'Observation'
      : (role === 'test' ? 'Held-out evaluation' : 'Supplementary test') + ' ' + evalIndex + '/' + tests;
  const branch = { adaptive: 'Adaptive', frozen: 'Frozen', previous_history: 'Previous history' }[branchId];
  const search = stage === 'ga' || stage === 'pso';
  const activity = search
    ? stage.toUpperCase() + (live.validation ? ' validation' : ' search')
    : stage === 'saving'
      ? 'Saving checkpoint'
      : stage === 'battle'
        ? 'Simulating battle'
        : 'Preparing battle';

  return (
    <section
      aria-label="Current checkpoint"
      className="border border-slate-700 bg-[#111827] p-4 space-y-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-slate-100">Current checkpoint</h3>
        <span className="font-mono text-teal-300">
          {completed} / {total} {isolated ? 'battles' : 'matches'} complete
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Completed work in this checkpoint"
        aria-valuenow={completed}
        aria-valuemax={total}
        className="h-2 bg-slate-950"
      >
        <div className="h-full bg-teal-400 transition-all" style={{ width: (100 * completed) / total + '%' }} />
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <div className="space-y-1">
          <div className="text-slate-100 font-semibold">
            {condition(live.controllerId, role).name} · {label} · {branch}
          </div>
          <div className="text-slate-400">
            {stage === 'saving'
              ? 'All ' + (isolated ? 'battles' : 'matches') + ' complete'
              : isolated
                ? 'Battle ' + (completed + 1) + ' of ' + total + ' · Condition ' + live.condition
                : 'Match ' +
                  (completed + 1) +
                  ' of ' +
                  total +
                  ' · Machines ' +
                  live.aiWins +
                  ' – ' +
                  live.playerWins +
                  ' Magic'}
            {' · Year '}
            {stats.currentYear}
          </div>
        </div>
        <div className="space-y-1 sm:text-right">
          <div className="text-sky-300">
            {activity}
            {search && live.phase !== 'validation' && ' · ' + live.phase}
          </div>
          {search && (
            <div className="font-mono text-slate-300">
              {used} / {cap} simulations used · stage budget cap
            </div>
          )}
        </div>
      </div>
      <p className="text-slate-400">
        Live totals include unsaved work. Stopping discards the unfinished checkpoint.
      </p>
    </section>
  );
}
