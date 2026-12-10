import React, { useMemo, useState } from 'react';
import {
  PSO_CODEX_PARAMS,
  getDifficultyOverview,
} from '../../codex/codexData';
import { CLASS_DEFS, UNIT_CLASS_IDS } from '../../engine/classes';
import { HimAnimatedRedEye } from '../ApprovedAssetIcons';

interface AlgorithmGuideProps {
  mode: 'ga' | 'enemy_pso' | 'humanity_pso';
}

const ARCHIVE_MIX = [
  { label: 'Recent Epoch Logs', pct: 45, color: '#DA454B', note: 'Prior Year logs inside current Epoch' },
  { label: 'Difficult Defeats', pct: 20, color: '#E2B76B', note: 'Player wins sorted by highest remaining % HP' },
  { label: 'Diverse Formations', pct: 20, color: '#64BFC5', note: 'Unique class-combination signatures across history' },
  { label: 'Synthetic Templates', pct: 15, color: '#94A3B8', note: 'Fallback heuristics & randomized coverage' },
];

const GA_STAGES = [
  {
    id: 'seed',
    title: '1. Population Seeding',
    detail: '35% synergy squads, 25% preset counter templates, 20% elite Machine winners from history, and 20% legal randomized drafts.',
  },
  {
    id: 'screen',
    title: '2. Multi-Stage Evaluation',
    detail: 'Broad population screens 2 archive opponents; top finalists refine against 4 then full weighted opponent sample using deterministic seeds.',
  },
  {
    id: 'crossover',
    title: '3. Formation Crossover',
    detail: 'Recombines two winning parents by frontline/backline depth split (40%), top/bottom lane split (25%), shared synergy tags (25%), or slice cut (10%).',
  },
  {
    id: 'mutation',
    title: '4. Tactical Mutation & Repair',
    detail: 'Shifts hex positions, swaps unit slots, swaps classes, transfers Valor/Chips tiers between allies, or nudges clusters while enforcing Army Size and Chips limits.',
  },
];

// Deterministic educational preview of PSO particles converging in 2D normalized weight space [0,1]x[0,1]
const SAMPLE_PARTICLES: ReadonlyArray<{ x: number; y: number; vx: number; vy: number }> = [
  { x: 0.18, y: 0.24, vx: 0.08, vy: 0.06 },
  { x: 0.34, y: 0.78, vx: 0.06, vy: -0.07 },
  { x: 0.82, y: 0.26, vx: -0.07, vy: 0.08 },
  { x: 0.76, y: 0.79, vx: -0.06, vy: -0.05 },
  { x: 0.52, y: 0.14, vx: 0.03, vy: 0.09 },
  { x: 0.14, y: 0.56, vx: 0.09, vy: 0.02 },
  { x: 0.88, y: 0.55, vx: -0.08, vy: 0.03 },
  { x: 0.48, y: 0.52, vx: 0.04, vy: 0.04 },
];

const SWARM_TARGET = { x: 0.68, y: 0.62 };

export const AlgorithmGuide: React.FC<AlgorithmGuideProps> = ({ mode }) => {
  const [selectedStage, setSelectedStage] = useState(GA_STAGES[0].id);
  const [swarmIter, setSwarmIter] = useState(0);
  const difficulties = useMemo(() => getDifficultyOverview(), []);

  const swarmPoints = useMemo(() => {
    const t = swarmIter / 5;
    return SAMPLE_PARTICLES.map((p, idx) => {
      const pull = Math.min(0.92, t * 0.82);
      const jitterX = Math.sin((swarmIter + 1) * (idx + 1) * 1.3) * 0.03 * (1 - t);
      const jitterY = Math.cos((swarmIter + 1) * (idx + 2) * 1.1) * 0.03 * (1 - t);
      const x = p.x + (SWARM_TARGET.x - p.x) * pull + jitterX;
      const y = p.y + (SWARM_TARGET.y - p.y) * pull + jitterY;
      return {
        x: Math.max(0.06, Math.min(0.94, x)),
        y: Math.max(0.06, Math.min(0.94, y)),
      };
    });
  }, [swarmIter]);

  if (mode === 'ga') {
    const stageObj = GA_STAGES.find((s) => s.id === selectedStage) ?? GA_STAGES[0];
    return (
      <div className="space-y-4">
        <blockquote className="him-panel p-3.5 flex items-center gap-3">
          <HimAnimatedRedEye size={36} active />
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-[var(--fi-him-red)]">
              H.I.M. Strategic Core · Genetic Algorithm
            </div>
            <p className="text-sm font-display italic text-[var(--fi-text-primary)] mt-0.5">
              “Every formation you reveal becomes another variable in my evolution.”
            </p>
          </div>
        </blockquote>

        {/* Archive Sampling Breakdown */}
        <div className="war-subpanel p-3.5 space-y-2.5">
          <div className="codex-section-kicker">Opponent Archive Weighting</div>
          <div className="codex-bevel-box flex h-4 w-full overflow-hidden">
            {ARCHIVE_MIX.map((item) => (
              <div
                key={item.label}
                style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                title={`${item.label}: ${item.pct}%`}
              />
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {ARCHIVE_MIX.map((item) => (
              <div key={item.label} className="codex-bevel-box p-2 text-xs">
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span style={{ color: item.color }}>{item.label}</span>
                  <span className="tabular-nums font-bold text-[#F5C26B]">{item.pct}%</span>
                </div>
                <p className="text-[11px] text-[#EDE3CE] mt-1">{item.note}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Interactive Pipeline Stepper */}
        <div className="war-subpanel p-3.5 space-y-2.5">
          <div className="codex-section-kicker">Evolutionary Pipeline (Interactive Stages)</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {GA_STAGES.map((st) => (
              <button
                key={st.id}
                type="button"
                aria-pressed={selectedStage === st.id}
                onClick={() => setSelectedStage(st.id)}
                className={`codex-cat-btn text-left p-2 ${selectedStage === st.id ? 'is-active' : ''}`}
              >
                <div className="text-[11px] font-semibold">{st.title}</div>
              </button>
            ))}
          </div>
          <p className="codex-bevel-box text-xs leading-relaxed text-[#EDE3CE] p-2.5">
            {stageObj.detail}
          </p>
        </div>

        {/* Difficulty Scaling Table */}
        <div className="war-subpanel p-3.5 space-y-2">
          <div className="codex-section-kicker">Difficulty Search Parameters</div>
          <div className="codex-table-wrap p-1">
            <table className="codex-table">
              <thead>
                <tr>
                  <th>Difficulty</th>
                  <th>Population</th>
                  <th>Generations</th>
                  <th>Seeds/Opp</th>
                  <th>PSO Enabled</th>
                  <th>Budget</th>
                </tr>
              </thead>
              <tbody>
                {difficulties.map((d) => (
                  <tr key={d.difficulty}>
                    <td className="capitalize font-semibold">{d.difficulty}</td>
                    <td className="tabular-nums">{d.popSize}</td>
                    <td className="tabular-nums">{d.generations}</td>
                    <td className="tabular-nums">{d.seedsPerOpponent}</td>
                    <td>{d.runPso ? `Yes (${d.psoIterations} iters)` : 'No'}</td>
                    <td className="tabular-nums">{(d.timeBudgetMs / 1000).toFixed(1)}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'enemy_pso') {
    return (
      <div className="space-y-4">
        <blockquote className="codex-panel is-machines p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-widest text-[#B388FF]">
            H.I.M. Tactical Recalibration · Enemy PSO
          </div>
          <p className="text-sm font-display italic text-[#EDE3CE] mt-0.5">
            “A superior army is meaningless without superior execution.”
          </p>
        </blockquote>

        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-4">
          {/* Interactive Ring-Topology Swarm Visualizer (Zero Worker Execution) */}
          <div className="war-subpanel p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="codex-section-kicker text-[#B388FF]">
                Swarm Convergence Demo
              </div>
              <span className="text-[10px] font-mono tabular-nums text-[var(--text-muted)]">
                Iter {swarmIter} / 5
              </span>
            </div>

            <div className="codex-bevel-box overflow-hidden">
              <svg
                viewBox="0 0 240 180"
                className="w-full h-auto bg-[#0E131B] block"
                role="img"
                aria-label={`Illustrative PSO swarm at iteration ${swarmIter} of 5`}
              >
              {/* Grid lines */}
              <line x1="20" y1="90" x2="220" y2="90" stroke="#222933" strokeWidth="1" />
              <line x1="120" y1="15" x2="120" y2="165" stroke="#222933" strokeWidth="1" />
              {/* Fitness peak contours */}
              <circle
                cx={20 + SWARM_TARGET.x * 200}
                cy={15 + (1 - SWARM_TARGET.y) * 150}
                r="34"
                fill="none"
                stroke="#3A2857"
                strokeDasharray="3 3"
              />
              <circle
                cx={20 + SWARM_TARGET.x * 200}
                cy={15 + (1 - SWARM_TARGET.y) * 150}
                r="14"
                fill="none"
                stroke="#B388FF"
                strokeWidth="1.2"
              />
              {/* Ring topology connections */}
              {swarmPoints.map((pt, i) => {
                const next = swarmPoints[(i + 1) % swarmPoints.length];
                return (
                  <line
                    key={`edge-${i}`}
                    x1={20 + pt.x * 200}
                    y1={15 + (1 - pt.y) * 150}
                    x2={20 + next.x * 200}
                    y2={15 + (1 - next.y) * 150}
                    stroke="#4C3B6E"
                    strokeWidth="1"
                  />
                );
              })}
              {/* Particles */}
              {swarmPoints.map((pt, i) => (
                <rect
                  key={`p-${i}`}
                  x={20 + pt.x * 200 - 3.5}
                  y={15 + (1 - pt.y) * 150 - 3.5}
                  width="7"
                  height="7"
                  fill="#B388FF"
                  stroke="#101216"
                  strokeWidth="1"
                />
              ))}
              </svg>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSwarmIter((i) => Math.min(5, i + 1))}
                disabled={swarmIter >= 5}
                className="codex-ctrl-btn is-machines flex-1 py-1.5 text-[10px]"
              >
                Step Iteration
              </button>
              <button
                type="button"
                onClick={() => setSwarmIter(0)}
                className="codex-ctrl-btn is-machines px-3 py-1.5 text-[10px]"
              >
                Reset
              </button>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Particles explore `[0, 1]` tactical weights using ring neighborhood attraction (left/self/right local best, inertia `0.9 → 0.4`, velocity clamped to `[-0.2, 0.2]`).
            </p>
          </div>

          <div className="space-y-3">
            <div className="war-subpanel p-3.5 space-y-1.5 text-xs">
              <div className="font-semibold text-[#B388FF]">
                Matched-Seed Validation Gate
              </div>
              <p className="text-[#EDE3CE] leading-relaxed">
                A swarm challenger never overwrites the incumbent unless it clears matched-seed validation (`12` seeds on Normal, `20` on Hard):
              </p>
              <code className="codex-bevel-box block p-2 font-mono text-[11px] text-[#EDE3CE]">
                challengerWins &gt;= incumbentWins AND challengerFitness &gt; incumbentFitness + 0.01
              </code>
            </div>

            <div className="war-subpanel p-3.5 space-y-2">
              <div className="codex-section-kicker">3 Tuned Dimensions per Deployed Class</div>
              <div className="codex-table-wrap p-1">
                <table className="codex-table">
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th>Parameter</th>
                      <th>Behavioral Effect</th>
                    </tr>
                  </thead>
                  <tbody>
                    {UNIT_CLASS_IDS.flatMap((cls) =>
                      PSO_CODEX_PARAMS[cls].map((param, idx) => (
                        <tr key={`${cls}-${String(param.key)}`}>
                          <td className="font-semibold">
                            {idx === 0 ? `${CLASS_DEFS[cls].aiName} (${CLASS_DEFS[cls].playerName})` : ''}
                          </td>
                          <td className="font-mono text-[11px]">{param.label}</td>
                          <td className="text-[11px] text-[var(--text-secondary)]">{param.effect}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Humanity Countermeasures (blue)
  return (
    <div className="space-y-4">
      <div className="war-panel p-3.5">
        <div className="text-[10px] font-mono uppercase tracking-widest text-[#38F2FF]">
          Humanity Tactical Countermeasures · Blue-Team PSO
        </div>
        <p className="text-xs leading-relaxed text-[#EDE3CE] mt-1">
          After H.I.M.’s Genetic Algorithm drafts the Machine formation and Enemy PSO calibrates Machine behavior, Humanity can run an optional matching PSO stage when <strong className="text-[#F5C26B]">Hero Auto-Tune</strong> is enabled in Army Prep (Normal and Hard difficulties).
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="war-subpanel p-3.5 space-y-1.5">
          <div className="font-semibold text-[#38F2FF]">Auto-Tune Enabled (Recommended)</div>
          <p className="text-[#EDE3CE] leading-relaxed">
            Swarm trials test your deployed hero classes against H.I.M.’s freshly compiled formation—tuning Archers’ Kite Range, Knights’ Ally Guard, Assassins’ Execute / Backline Dive priorities, and Super patience thresholds against this specific Machine lineup.
          </p>
        </div>
        <div className="war-subpanel p-3.5 space-y-1.5">
          <div className="font-semibold text-[#F5C26B]">Manual / Disabled Baseline</div>
          <p className="text-[#EDE3CE] leading-relaxed">
            When disabled (or on Easy difficulty), Humanity heroes fight using balanced `0.50` default tactical weights across all three dimensions per class.
          </p>
        </div>
      </div>

      <div className="war-subpanel p-3.5 text-xs space-y-1">
        <div className="font-semibold text-[var(--fi-human-gold-bright)]">
          No Guaranteed Victory
        </div>
        <p className="text-[var(--text-secondary)] leading-relaxed">
          Humanity PSO improves tactical execution and Super timing against the current Machine composition, but it cannot override unfavorable Army Size, poorly positioned units, or hard composition counters. Formation placement and synergy planning remain decisive.
        </p>
      </div>
    </div>
  );
};
