import { Fragment } from 'react';
import { CLASS_DEFS } from '../engine/classes';
import type { BattleExplanation, GAResultPayload, PSOResultPayload } from '../engine/types';

export function BattleReportTechnical({ explanation, gaStats, psoStats }: {
  explanation: BattleExplanation | null;
  gaStats: GAResultPayload | null;
  psoStats: PSOResultPayload | null;
}) {
  const diversity = gaStats?.diagnostics?.diversity;
  const last = diversity?.[diversity.length - 1];
  const psoChanges = explanation?.psoInsights?.weightChanges ?? [];

  return (
    <details className="year-report-technical">
      <summary>H.I.M. Technical Telemetry &amp; Counterfactuals</summary>
      <div className="year-report-technical-grid">
        <div className="war-subpanel p-3 space-y-1.5">
          <div className="uppercase tracking-wider text-[var(--fi-him-red)] font-bold">
            Genetic Algorithm (GA)
          </div>
          {gaStats ? (
            <>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--fi-text-secondary)]">Generations Run</span>
                <span>{gaStats.generationsRun}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--fi-text-secondary)]">Trial Battles</span>
                <span>
                  {gaStats.battlesSimulated} ({gaStats.elapsedMs}ms)
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--fi-text-secondary)]">Unique Formations</span>
                <span>{gaStats.uniqueFormationsEvaluated}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--fi-text-secondary)]">Cache Hits / Misses</span>
                <span>
                  {gaStats.cacheHits} / {gaStats.cacheMisses}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--fi-text-secondary)]">Best fitness during GA</span>
                <span>{gaStats.fitness.toFixed(3)}</span>
              </div>
              {gaStats.diagnostics && (
                <dl className="grid grid-cols-[1fr_auto] gap-x-2">
                  <dt>Initial candidates evaluated</dt><dd>{gaStats.diagnostics.evaluatedInitialPopulation}/{gaStats.diagnostics.configuredPopulation}</dd>
                  <dt>Generations completed</dt><dd>{gaStats.generationsRun}/{gaStats.diagnostics.configuredGenerations}</dd>
                  <dt>Time per simulation</dt><dd>{gaStats.diagnostics.averageSimulationMs.toFixed(2)} ms</dd>
                  <dt>Evaluated compositions</dt><dd>{gaStats.diagnostics.compositionDiversity}</dd>
                  {last && <>
                    <dt>Last generation compositions / formations</dt><dd>{last.compositions} / {last.formations}</dd>
                    <dt>Largest group with the same composition</dt><dd>{last.largestComposition}</dd>
                    <dt>Duplicate retries / mutation boosts</dt><dd>{gaStats.diagnostics.duplicateRetries} / {gaStats.diagnostics.mutationBoosts}</dd>
                  </>}
                  {gaStats.diagnostics.historicalStarts !== undefined && <>
                    <dt>Historical / random starts screened</dt><dd>{gaStats.diagnostics.historicalStarts} / {gaStats.diagnostics.randomStarts}</dd>
                  </>}
                  {gaStats.diagnostics.tacticalRevision !== undefined && <>
                    <dt>GA tactical profile</dt><dd>{gaStats.diagnostics.tacticalRevision === 0
                      ? 'Default' : `Revision ${gaStats.diagnostics.tacticalRevision}`}</dd>
                    <dt>Battle tactics</dt><dd>{gaStats.diagnostics.tacticsChanged ? 'Updated after GA' : 'Unchanged'}</dd>
                  </>}
                  <dt>Candidate trial win rate</dt><dd>{Math.round(gaStats.winRate * 100)}%</dd>
                  <dt>Selection and termination</dt><dd>{gaStats.diagnostics.selectionStage} · {gaStats.diagnostics.stopReason ?? gaStats.cutoffReason}</dd>
                  {gaStats.intelligence?.predictability !== undefined && (
                    <><dt>Observed predictability</dt><dd>{Math.round(gaStats.intelligence.predictability * 100)}%</dd></>
                  )}
                </dl>
              )}
            </>
          ) : (
            <div className="text-[var(--fi-text-muted)]">No GA run telemetry captured.</div>
          )}

          {explanation && explanation.compositionReasons.length > 0 && (
            <div className="pt-2 border-t border-[var(--fi-border-standard)] space-y-1">
              <div className="uppercase tracking-wider text-[var(--fi-text-muted)]">
                GA Summary &amp; History
              </div>
              {explanation.compositionReasons.map((reason, idx) => (
                <p key={idx} className="font-sans text-[var(--fi-text-secondary)]">
                  {reason}
                </p>
              ))}
            </div>
          )}

          {explanation && explanation.ablations.length > 0 && (
            <div className="pt-2 border-t border-[var(--fi-border-standard)] space-y-1">
              <div className="uppercase tracking-wider text-[var(--fi-text-muted)]">
                Counterfactual Ablations (8 Seeds)
              </div>
              {explanation.ablations.map((ab) => {
                const deltaPp = Math.round(ab.deltaWinRate * 100);
                return (
                  <div key={ab.classId} className="flex justify-between">
                    <span className="text-[var(--fi-text-secondary)]">
                      No {ab.count}x {CLASS_DEFS[ab.classId].playerName}
                    </span>
                    <span
                      style={{
                        color:
                          deltaPp > 0
                            ? 'var(--fi-him-red)'
                            : deltaPp < 0
                              ? 'var(--fi-success)'
                              : 'var(--fi-text-muted)',
                      }}
                    >
                      AI {deltaPp >= 0 ? `+${deltaPp}` : deltaPp} pp
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="war-subpanel p-3 space-y-1.5">
          <div className="uppercase tracking-wider text-[#B388FF] font-bold">
            Particle Swarm Optimization (PSO)
          </div>
          {psoStats?.shared ? (
            <dl className="grid grid-cols-[1fr_auto] gap-x-2">
              <dt>Shared swarm battles</dt><dd>{psoStats.shared.battles}</dd>
              <dt>Initial particle evaluations</dt><dd>{psoStats.shared.initialEvaluations ?? 'Unknown'}</dd>
              <dt>Completed updated swarms</dt><dd>{psoStats.shared.advancedSwarmIterations}</dd>
              <dt>Evaluated particle updates</dt><dd>{psoStats.shared.evaluatedUpdates}</dd>
              <dt>Evaluated restarts</dt><dd>{psoStats.shared.recoveryEvaluations ?? 0}</dd>
              <dt>Termination</dt><dd>{psoStats.shared.termination}</dd>
              {psoStats.shared.promotionAttempts?.map((attempt, i) => (
                <Fragment key={i}>
                  <dt>{attempt.stage} comparison {i + 1}{attempt.extended ? ' (mirrored)' : ''}</dt>
                  <dd>{attempt.reason.replaceAll('_', ' ')}</dd>
                </Fragment>
              ))}
              <dt>Battle profile</dt><dd>{psoStats.shared.profileSource}</dd>
              <dt>Persistent validation</dt><dd>{psoStats.shared.persistentValidation?.status ?? 'Unevaluated'}</dd>
            </dl>
          ) : (
            <div className="text-[var(--fi-text-muted)]">
              This match has no recorded swarm search.
            </div>
          )}

          {psoChanges.length > 0 && (
            <div className="pt-2 border-t border-[var(--fi-border-standard)] space-y-1">
              <div className="uppercase tracking-wider text-[#B388FF]">
                Shared Class Profile Changes
              </div>
              {psoChanges.map((chg) => (
                <div key={`${chg.classId}-${chg.paramKey}`} className="flex justify-between">
                  <span className="text-[var(--fi-text-secondary)]">
                    {chg.unitName} · {chg.label}
                  </span>
                  <span className="text-[#C4B5FD]">
                    {chg.previous.toFixed(2)} → {chg.current.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {explanation?.psoInsights?.postBattleObservations.length ? (
            <div className="pt-2 border-t border-[var(--fi-border-standard)] space-y-1">
              <div className="uppercase tracking-wider text-[var(--fi-machine-cyan)]">
                Post-Battle Telemetry Notes
              </div>
              {explanation.psoInsights.postBattleObservations.map((obs, idx) => (
                <p key={idx} className="font-sans text-[var(--fi-text-secondary)]">
                  {obs}
                </p>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </details>
  );
}
