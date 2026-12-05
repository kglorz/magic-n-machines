import React from 'react';
import { ArrowRight, Eye, RotateCcw, Trophy } from 'lucide-react';
import { CLASS_DEFS, COMBAT_RULES_VERSION } from '../engine/classes';
import { BATTLEFIELD_CONFIG } from '../engine/hex';
import { YearLog } from '../engine/types';

interface EpochSummaryScreenProps {
  epoch: number;
  playerWins: number;
  aiWins: number;
  yearLogs: YearLog[];
  trainingHistoryCount: number;
  onReplayYearLog: (log: YearLog) => void;
  onCommitAndAdvance: () => void;
  onRetryEpoch: () => void;
}

export const EpochSummaryScreen: React.FC<EpochSummaryScreenProps> = ({
  epoch,
  playerWins,
  aiWins,
  yearLogs,
  trainingHistoryCount,
  onReplayYearLog,
  onCommitAndAdvance,
  onRetryEpoch,
}) => {
  const playerWonEpoch = playerWins > aiWins;

  return (
    <div className="epoch-screen min-h-screen flex flex-col text-[var(--text-primary)]">
      <header className="epoch-topbar flex items-center justify-between px-6 py-2">
        <div className="flex items-center gap-3"><span className="title-mark">M&amp;M</span><span className="font-display text-xs tracking-widest text-[var(--gold)]">EPOCH SUMMARY</span></div>
        <div className="font-mono text-[10px] tracking-widest text-[var(--text-secondary)]">EPOCH {String(epoch).padStart(2, '0')} <span className="mx-3 text-[var(--border-strong)]">·</span> CAMPAIGN COMPLETE</div>
        <span className="font-mono text-[10px] text-[var(--text-muted)]">07</span>
      </header>

      <main className="epoch-content flex-1 w-full max-w-[1500px] mx-auto p-5 lg:p-8 flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-[var(--player-bright)]">Training log · Epoch {String(epoch).padStart(2, '0')}</div>
            <h1 className="pixel-title text-2xl sm:text-3xl mt-2">The Ashen Epoch</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">Final score: Heroes {playerWins} – Machines {aiWins}. Review the formations and what H.I.M. learned.</p>
          </div>
          <div className="epoch-score font-mono flex items-center gap-3 px-4 py-2">
            <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Standings</span>
            <strong className="text-xl text-[var(--player-bright)]">{playerWins}</strong><span className="text-[var(--text-muted)]">—</span><strong className="text-xl text-[var(--ai-bright)]">{aiWins}</strong>
          </div>
        </div>

        <section className="epoch-track-panel war-panel p-4 lg:p-5">
          <div className="flex justify-between items-center mb-3">
            <h2 className="font-mono text-[10px] uppercase tracking-widest text-[var(--player-bright)]">Epoch track <span className="text-[var(--text-muted)]">·</span> Years 01–05</h2>
            <span className="font-mono text-[9px] uppercase tracking-wider text-[var(--text-muted)]">First to three claims the Epoch</span>
          </div>
          <div className="epoch-year-grid">
            {[1, 2, 3, 4, 5].map((year) => {
              const log = yearLogs.find((item) => item.year === year);
              const won = log?.winner === 'player';
              return (
                <article key={year} className={`epoch-year-card ${log ? (won ? 'is-win' : 'is-loss') : 'is-locked'}`}>
                  <div className="flex items-center justify-between text-[9px] font-mono uppercase tracking-wider">
                    <span>{log ? (won ? 'Hero win' : 'Machine win') : 'Locked'}</span><span>0{year}</span>
                  </div>
                  <div className="font-display text-lg mt-3">Year {String(year).padStart(2, '0')}</div>
                  {log ? (
                    <>
                      <div className="text-[9px] font-mono uppercase text-[var(--text-muted)] mt-2">Formation</div>
                      <div className="flex justify-between gap-2 mt-1">
                        <span className="font-mono text-[10px] text-[var(--player-bright)] truncate">{log.playerFormation.map((u) => CLASS_DEFS[u.classId].initial).join(' · ')}</span>
                        <span className="font-mono text-[10px] text-[var(--ai-bright)] truncate">{log.aiFormation.map((u) => CLASS_DEFS[u.classId].aiName[0]).join(' · ')}</span>
                      </div>
                      <div className="text-[9px] font-mono text-[var(--text-muted)] mt-2">{(log.durationMs / 1000).toFixed(1)}s · {log.playerFormation.length} vs {log.aiFormation.length} units</div>
                      {log.battlefieldVersion === BATTLEFIELD_CONFIG.version &&
                        log.formationBattlefieldVersion === BATTLEFIELD_CONFIG.version &&
                        log.rulesVersion === COMBAT_RULES_VERSION ? (
                          <button className="epoch-replay mt-3" onClick={() => onReplayYearLog(log)}><Eye className="w-3 h-3" /> Replay year</button>
                        ) : (
                          <div className="mt-3 text-[10px] text-[var(--text-muted)]">Archived battlefield result</div>
                        )}
                    </>
                  ) : (
                    <div className="text-[10px] text-[var(--text-muted)] mt-2">Awaiting year {year}</div>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-4 flex-1 min-h-[190px]">
          <section className="war-panel p-4 lg:p-5 flex flex-col justify-between">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-widest text-[var(--player-bright)]">Campaign result</div>
              <div className="flex flex-wrap items-center justify-between gap-4 mt-4">
                <div className="flex items-center gap-3">
                  <Trophy className={`w-7 h-7 ${playerWonEpoch ? 'text-[var(--gold)]' : 'text-[var(--ai-bright)]'}`} />
                  <div><h2 className="font-display text-xl">{playerWonEpoch ? 'Heroes claim the Ashen Clearing.' : 'Machines hold the Ashen Clearing.'}</h2><p className="text-xs text-[var(--text-secondary)] mt-1">{playerWonEpoch ? `The Machines carry their trained counter-strategies into Epoch ${epoch + 1}.` : 'Retry with a different deployment to break their counter-strategy.'}</p></div>
                </div>
                <div className="text-right"><div className="font-mono text-[9px] uppercase tracking-wider text-[var(--text-muted)]">Saved battle records</div><div className="font-display text-2xl text-[var(--gold)]">{yearLogs.length}</div></div>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5 pt-4 border-t border-[var(--border-subtle)]">
              <button onClick={onRetryEpoch} className="btn-secondary px-4 py-2 text-xs"><RotateCcw className="w-3.5 h-3.5" /> Replay Epoch {epoch}</button>
              <button onClick={onCommitAndAdvance} className="btn-primary px-5 py-2.5 text-xs font-display uppercase">Start Epoch {epoch + 1}<ArrowRight className="w-4 h-4" /></button>
            </div>
          </section>

          <aside className="war-panel p-4 lg:p-5 border-l-2 border-l-[var(--ai-bright)]">
            <div className="font-mono text-[10px] uppercase tracking-widest text-[var(--ai-bright)]">H.I.M.’s memory</div>
            <h2 className="font-display text-lg mt-2">Training log</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">The Machine Overlord keeps your past formations to plan its next counter.</p>
            <div className="mt-4 space-y-3">
              <div className="flex justify-between border-b border-[var(--border-subtle)] pb-2 text-xs"><span className="text-[var(--text-secondary)]">Records before this Epoch</span><strong className="font-mono text-[var(--text-primary)]">{trainingHistoryCount}</strong></div>
              <div className="flex justify-between border-b border-[var(--border-subtle)] pb-2 text-xs"><span className="text-[var(--text-secondary)]">New records to commit</span><strong className="font-mono text-[var(--gold)]">+{yearLogs.length}</strong></div>
              <div className="text-[10px] text-[var(--text-muted)] leading-relaxed">Your deployed formations and battle outcomes are added to H.I.M.’s training history when you continue.</div>
            </div>
          </aside>
        </div>
      </main>

      <footer className="title-footer flex items-center justify-between px-6 py-2 text-[9px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
        <span>Epoch {String(epoch).padStart(2, '0')} · Finished</span><span>Campaign archive · {yearLogs.length} years recorded</span>
      </footer>
    </div>
  );
};
