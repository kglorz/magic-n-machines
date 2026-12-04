import React from 'react';
import { Activity, Cpu } from 'lucide-react';
import { GAProgress, GamePhase, PSOProgress } from '../engine/types';

interface OptimizationPanelProps {
  phase: GamePhase;
  epoch: number;
  year: number;
  gaProgress: GAProgress | null;
  psoProgress: PSOProgress | null;
}

const FitnessSparkline: React.FC<{ values: number[]; color: string; gradId: string }> = ({
  values,
  color,
  gradId,
}) => {
  if (values.length === 0) {
    return (
      <div className="h-24 war-subpanel flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
        Initializing simulations...
      </div>
    );
  }

  const w = 264;
  const h = 84;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(0.01, max - min);

  const coords = values.map((v, i) => {
    const x = values.length === 1 ? w / 2 : 10 + (i / (values.length - 1)) * (w - 20);
    const y = h - 12 - ((v - min) / span) * (h - 24);
    return { x, y };
  });

  const linePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const last = coords[coords.length - 1];
  const first = coords[0];
  const areaPoints = `${first.x.toFixed(1)},${h - 4} ${linePoints} ${last.x.toFixed(1)},${h - 4}`;

  return (
    <div className="war-subpanel p-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-20 overflow-visible">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line x1="8" y1={h / 2} x2={w - 8} y2={h / 2} stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />
        <polygon fill={`url(#${gradId})`} points={areaPoints} />
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={linePoints}
        />
        <circle cx={last.x} cy={last.y} r="3.2" fill="#FFFFFF" stroke={color} strokeWidth="2" />
      </svg>
    </div>
  );
};

const LabNodeVisualizer: React.FC<{ isGa: boolean; progressRatio: number }> = ({
  isGa,
  progressRatio,
}) => {
  const accent = isGa ? 'var(--ai-bright)' : 'var(--player-bright)';
  const nodes = [
    { x: 26, y: 20 },
    { x: 84, y: 14 },
    { x: 146, y: 26 },
    { x: 210, y: 16 },
    { x: 260, y: 24 },
    { x: 56, y: 40 },
    { x: 118, y: 44 },
    { x: 182, y: 38 },
    { x: 240, y: 42 },
  ];

  return (
    <div className="war-subpanel px-3 py-2 relative overflow-hidden" aria-hidden="true">
      <svg viewBox="0 0 286 56" className="w-full h-12">
        {nodes.slice(0, -1).map((n, i) => {
          const next = nodes[i + 1];
          const active = i / (nodes.length - 1) <= progressRatio;
          return (
            <line
              key={i}
              x1={n.x}
              y1={n.y}
              x2={next.x}
              y2={next.y}
              stroke={active ? accent : 'rgba(148, 163, 184, 0.2)'}
              strokeWidth={active ? 1.5 : 1}
              strokeDasharray={isGa ? undefined : '3 3'}
            />
          );
        })}
        {nodes.map((n, i) => {
          const active = i / (nodes.length - 1) <= progressRatio;
          return (
            <circle
              key={i}
              cx={n.x}
              cy={n.y}
              r={active ? 3.5 : 2.5}
              fill={active ? accent : 'rgba(148, 163, 184, 0.32)'}
            />
          );
        })}
      </svg>
    </div>
  );
};

export const OptimizationPanel: React.FC<OptimizationPanelProps> = ({
  phase,
  epoch,
  year,
  gaProgress,
  psoProgress,
}) => {
  const isGa = phase === 'AI_PREPARING';
  const ratio = isGa
    ? gaProgress
      ? gaProgress.generation / Math.max(1, gaProgress.totalGenerations)
      : 0.1
    : psoProgress
      ? psoProgress.iteration / Math.max(1, psoProgress.totalIterations)
      : 0.1;

  return (
    <aside className="optimization-panel w-full lg:w-[320px] war-panel p-4 flex flex-col gap-3.5 shrink-0">
      <div className="flex items-start gap-2.5 border-b border-[var(--border-subtle)] pb-3">
        <div
          className="p-2 rounded-[var(--radius-sm)] border"
          style={{
            backgroundColor: isGa ? 'var(--ai-soft)' : 'var(--player-soft)',
            borderColor: isGa ? 'var(--ai-border)' : 'var(--player-border)',
            color: isGa ? 'var(--ai-bright)' : 'var(--player-bright)',
          }}
        >
          {isGa ? <Cpu className="w-4 h-4" /> : <Activity className="w-4 h-4" />}
        </div>
        <div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
            AI Lab · Epoch {epoch} Year {year}
          </div>
          <h2 className="font-display text-base font-bold tracking-wide uppercase text-[var(--text-primary)]">
            {isGa ? 'GA Counter-Squad Evolution' : 'Dual-PSO Behavioral Tuning'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
            {isGa
              ? epoch === 1 && year === 1
                ? 'Evolving an opening Year 1 squad through sparring simulations.'
                : 'Breeding formations against a history-based archive of player strategies.'
              : 'Tuning class-specific targeting, ranged distance, and Super selectivity.'}
          </p>
        </div>
      </div>

      <LabNodeVisualizer isGa={isGa} progressRatio={ratio} />

      {isGa && gaProgress && (
        <div className="space-y-3 tabular-nums">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Generation Progress</span>
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                {gaProgress.generation} / {gaProgress.totalGenerations}
              </span>
            </div>
            <div className="w-full h-2 bg-slate-950 border border-[var(--border-subtle)] rounded-[3px] overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${ratio * 100}%`,
                  backgroundColor: 'var(--ai-bright)',
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs font-mono war-subpanel p-2.5">
            <div>
              <div className="text-[10px] uppercase text-[var(--text-muted)]">Best Fitness</div>
              <div className="text-sm font-bold text-[var(--ai-bright)]">
                {gaProgress.bestFitness.toFixed(3)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-[var(--text-muted)]">Simulations</div>
              <div className="text-sm font-bold text-[var(--text-primary)]">
                {gaProgress.battlesSimulated}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-mono text-[var(--text-muted)]">
              Fitness Over Generations
            </div>
            <FitnessSparkline values={gaProgress.fitnessHistory} color="#FB923C" gradId="gaSparkGrad" />
          </div>

          <div className="war-subpanel px-2.5 py-2 text-xs text-[var(--text-secondary)]">
            {gaProgress.statusText}
          </div>
        </div>
      )}

      {!isGa && psoProgress && (
        <div className="space-y-3 tabular-nums">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Active Swarm</span>
              <span className="font-mono font-semibold text-[var(--player-bright)]">
                {psoProgress.stage === 'AI' ? 'AI Swarm' : 'Player Swarm'} · {psoProgress.iteration}/
                {psoProgress.totalIterations}
              </span>
            </div>
            <div className="w-full h-2 bg-slate-950 border border-[var(--border-subtle)] rounded-[3px] overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${ratio * 100}%`,
                  backgroundColor: 'var(--player-bright)',
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs font-mono war-subpanel p-2.5">
            <div>
              <div className="text-[10px] uppercase text-[var(--text-muted)]">Swarm Best</div>
              <div className="text-sm font-bold text-[var(--player-bright)]">
                {psoProgress.bestFitness.toFixed(3)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-[var(--text-muted)]">Simulations</div>
              <div className="text-sm font-bold text-[var(--text-primary)]">
                {psoProgress.battlesSimulated}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-mono text-[var(--text-muted)]">
              Per-Iteration Swarm Fitness
            </div>
            <FitnessSparkline
              values={psoProgress.fitnessHistory}
              color="#38BDF8"
              gradId="psoSparkGrad"
            />
          </div>

          <div className="war-subpanel px-2.5 py-2 text-[11px] text-[var(--text-secondary)] leading-relaxed">
            After 12 swarm particles converge, a 30-seed held-out check verifies improvements over
            0.50 baseline weights.
          </div>
        </div>
      )}
    </aside>
  );
};
