import React, { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Eye, RotateCcw, Shield, Trophy } from 'lucide-react';
import { CLASS_DEFS, COMBAT_RULES_VERSION } from '../engine/classes';
import { BATTLEFIELD_CONFIG } from '../engine/hex';
import {
  BattleExplanation,
  BattleResult,
  GAResultPayload,
  PSOResultPayload,
} from '../engine/types';

interface ResultPanelProps {
  epoch: number;
  year: number;
  playerWins: number;
  aiWins: number;
  valorGainedThisYear: number;
  result: BattleResult;
  explanation: BattleExplanation | null;
  gaStats: GAResultPayload | null;
  psoStats: PSOResultPayload | null;
  isEpochFinished: boolean;
  onWatchAgain: () => void;
  onNextStep: () => void;
  onRetryYear: () => void;
}

export const ResultPanel: React.FC<ResultPanelProps> = ({
  epoch,
  year,
  playerWins,
  aiWins,
  valorGainedThisYear,
  result,
  explanation,
  gaStats,
  psoStats,
  isEpochFinished,
  onWatchAgain,
  onNextStep,
  onRetryYear,
}) => {
  const [devOpen, setDevOpen] = useState(false);
  const playerWon = result.winner === 'player';

  return (
    <aside className="result-panel w-full lg:w-[376px] war-panel p-4 flex flex-col gap-3 overflow-y-auto shrink-0">
      {/* Victory / Defeat Banner */}
      <div
        className="rounded-[var(--radius-md)] p-3.5 border"
        style={{
          backgroundColor: playerWon ? 'var(--player-soft)' : 'var(--ai-soft)',
          borderColor: playerWon ? 'var(--player-border)' : 'var(--ai-border)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display text-lg font-bold tracking-wide uppercase">
            {playerWon ? (
              <Trophy className="w-5 h-5 text-[var(--player-bright)]" />
            ) : (
              <Shield className="w-5 h-5 text-[var(--ai-bright)]" />
            )}
            <span
              style={{
                color: playerWon ? 'var(--player-bright)' : 'var(--ai-bright)',
              }}
            >
              {playerWon ? `Year ${year} Victory` : `Year ${year} Defeat`}
            </span>
          </div>
          <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
            {(result.durationMs / 1000).toFixed(1)}s
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs tabular-nums">
          <span className="text-[var(--text-secondary)]">
            Epoch {epoch} Score:{' '}
            <strong className="font-mono text-[var(--text-primary)]">
              {playerWins} - {aiWins}
            </strong>
          </span>
          {year < 5 && !isEpochFinished && (
            <span className="font-mono font-bold text-[var(--gold)]">
              +{valorGainedThisYear} Valor earned
            </span>
          )}
        </div>
      </div>

      {/* Survivor & Damage Breakdown */}
      <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums war-subpanel p-3">
        <div>
          <div className="text-[10px] uppercase text-[var(--text-muted)]">Your Survivors</div>
          <div className="text-[var(--player-bright)] font-bold mt-0.5">
            {result.playerSurvivors} · {Math.round(result.playerRemainingHpPct * 100)}% HP
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase text-[var(--text-muted)]">AI Survivors</div>
          <div className="text-[var(--ai-bright)] font-bold mt-0.5">
            {result.aiSurvivors} · {Math.round(result.aiRemainingHpPct * 100)}% HP
          </div>
        </div>
        <div className="pt-1 border-t border-[var(--border-subtle)]">
          <div className="text-[10px] uppercase text-[var(--text-muted)]">Your Damage</div>
          <div className="text-[var(--text-primary)] font-semibold">{result.playerTotalDamage}</div>
        </div>
        <div className="pt-1 border-t border-[var(--border-subtle)]">
          <div className="text-[10px] uppercase text-[var(--text-muted)]">AI Damage</div>
          <div className="text-[var(--text-primary)] font-semibold">{result.aiTotalDamage}</div>
        </div>
      </div>

      {/* Why the AI Picked This */}
      {explanation && (
        <div className="war-subpanel p-3 space-y-3 text-xs">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--ai-bright)]">
              Why the AI Picked This
            </div>
            <div className="font-display font-bold text-sm text-[var(--text-primary)] mt-0.5">
              {explanation.headline}
            </div>
          </div>

          <div className="space-y-1.5 text-[var(--text-secondary)]">
            {explanation.compositionReasons.map((r, i) => (
              <p key={i} className="leading-relaxed">
                {r}
              </p>
            ))}
          </div>

          {explanation.tacticalReasons.length > 0 && (
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                PSO Tactical Deltas
              </div>
              {explanation.tacticalReasons.map((r, i) => (
                <p key={i} className="text-[var(--text-secondary)] leading-relaxed">
                  {r}
                </p>
              ))}
            </div>
          )}

          {explanation.ablations.length > 0 && (
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                Class Threat Ablation (Impact if Removed)
              </div>
              <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
                {explanation.ablations.map((ab) => {
                  const delta = Math.round(ab.deltaWinRate * 100);
                  const barPct = Math.min(100, Math.abs(delta));
                  return (
                    <div key={ab.classId} className="space-y-0.5">
                      <div className="flex justify-between text-[var(--text-secondary)]">
                        <span>
                          {ab.count}x {CLASS_DEFS[ab.classId].playerName}
                        </span>
                        <span
                          style={{
                            color:
                              delta > 0
                                ? 'var(--ai-bright)'
                                : delta < 0
                                  ? 'var(--status-ok)'
                                  : 'var(--text-muted)',
                          }}
                        >
                          AI Win {delta >= 0 ? `+${delta}%` : `${delta}%`}
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-950 rounded-[2px] overflow-hidden">
                        <div
                          className="h-full"
                          style={{
                            width: `${barPct}%`,
                            backgroundColor:
                              delta >= 0 ? 'var(--ai-bright)' : 'var(--status-ok)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Collapsible Dev Telemetry */}
      {(gaStats || psoStats) && (
        <div className="war-subpanel">
          <button
            onClick={() => setDevOpen(!devOpen)}
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span>AI Thinking Metrics (Dev Telemetry)</span>
            {devOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {devOpen && (
            <div className="px-3 pb-2.5 pt-1.5 border-t border-[var(--border-subtle)] space-y-1 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
              {gaStats && (
                <>
                  <div>GA Generations: {gaStats.generationsRun}</div>
                  <div>
                    GA Battles Simulated: {gaStats.battlesSimulated} ({gaStats.elapsedMs}ms)
                  </div>
                  <div>Best GA Fitness: {gaStats.fitness.toFixed(3)}</div>
                </>
              )}
              {psoStats && (
                <>
                  <div>
                    PSO Battles Simulated: {psoStats.battlesSimulated} ({psoStats.elapsedMs}ms)
                  </div>
                  <div>
                    AI PSO matched-seed validation:{' '}
                    {psoStats.aiValidated
                      ? `retention rule passed (${psoStats.aiTunedFitness.toFixed(3)} challenger fitness)`
                      : 'challenger did not meet retention rule'}
                  </div>
                  <div>Default / incumbent / challenger fitness: {psoStats.aiDefaultFitness.toFixed(3)} / {psoStats.aiIncumbentFitness.toFixed(3)} / {psoStats.aiTunedFitness.toFixed(3)}</div>
                  <div>GA unique formations: {gaStats?.uniqueFormationsEvaluated ?? 0} · cache hits: {gaStats?.cacheHits ?? 0}</div>
                  <div>PSO validation seeds/profile: {psoStats.validationSeeds || 'incomplete'} · cache hits: {psoStats.cacheHits}</div>
                  <div>Campaign PSO profile: retained incumbent until archive validation is available</div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Result Actions */}
      <div className="mt-auto space-y-2 pt-1">
        <button
          onClick={onNextStep}
          className="btn-primary w-full px-4 py-2.5 text-sm font-display tracking-wide uppercase"
        >
          {isEpochFinished ? 'View Epoch Summary' : `Proceed to Year ${year + 1}`}
          <ArrowRight className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-2 gap-2">
          {result.battlefieldVersion === BATTLEFIELD_CONFIG.version && result.rulesVersion === COMBAT_RULES_VERSION ? (
            <button onClick={onWatchAgain} className="btn-secondary px-3 py-2 text-xs">
              <Eye className="w-3.5 h-3.5" />
              Watch Again
            </button>
          ) : (
            <span className="self-center text-xs text-[var(--text-muted)]">Archived battle result</span>
          )}

          <button
            onClick={onRetryYear}
            className="btn-secondary px-3 py-2 text-xs"
            title="Discard this Year's result, reset earned Valor, and plan again (R)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Retry Year
          </button>
        </div>
      </div>
    </aside>
  );
};
