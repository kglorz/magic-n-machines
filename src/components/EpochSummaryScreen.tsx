import React from 'react';
import { ArrowRight, Database, Eye, RotateCcw, Shield, Trophy } from 'lucide-react';
import { CLASS_DEFS } from '../engine/classes';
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
    <div className="min-h-screen war-room-bg text-[var(--text-primary)] flex items-center justify-center p-6">
      <div className="max-w-4xl w-full war-panel p-6 space-y-6 animate-modal">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-widest text-[var(--player-bright)]">
              Epoch {epoch} Complete · Persistent Training Pipeline
            </div>
            <h1 className="font-display text-3xl font-bold tracking-wide uppercase mt-1 flex items-center gap-2.5">
              {playerWonEpoch ? (
                <Trophy className="w-6 h-6 text-[var(--player-bright)]" />
              ) : (
                <Shield className="w-6 h-6 text-[var(--ai-bright)]" />
              )}
              <span
                style={{
                  color: playerWonEpoch ? 'var(--player-bright)' : 'var(--ai-bright)',
                }}
              >
                {playerWonEpoch ? `You Claimed Epoch ${epoch}` : `AI Claimed Epoch ${epoch}`}
              </span>
            </h1>
          </div>

          <div className="war-subpanel px-4 py-2 text-right font-mono tabular-nums">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Final Epoch Score
            </div>
            <div className="font-display text-2xl font-bold text-[var(--text-primary)]">
              <span className="text-[var(--player-bright)]">{playerWins}</span>
              <span className="text-[var(--text-muted)] mx-1.5">-</span>
              <span className="text-[var(--ai-bright)]">{aiWins}</span>
            </div>
          </div>
        </div>

        {/* Year-by-Year Results Table */}
        <div className="space-y-2">
          <h2 className="font-display text-sm font-bold tracking-wider uppercase text-[var(--text-secondary)]">
            Year-by-Year Breakdown &amp; Replays
          </h2>
          <div className="war-subpanel overflow-x-auto">
            <table className="w-full text-xs text-left tabular-nums">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2.5 px-3">Year</th>
                  <th className="py-2.5 px-3">Outcome</th>
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3">Your Squad</th>
                  <th className="py-2.5 px-3">AI Squad</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {yearLogs.map((log) => {
                  const pSummary = log.playerFormation
                    .map((u) => `${CLASS_DEFS[u.classId].initial}·T${u.tier}`)
                    .join(' ');
                  const aSummary = log.aiFormation
                    .map((u) => `${CLASS_DEFS[u.classId].aiName[0]}·T${u.tier}`)
                    .join(' ');
                  const won = log.winner === 'player';

                  return (
                    <tr key={log.year} className="hover:bg-[var(--bg-hover)] transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-[var(--text-primary)]">
                        Year {log.year}
                      </td>
                      <td className="py-2.5 px-3 font-semibold">
                        <span
                          style={{
                            color: won ? 'var(--player-bright)' : 'var(--ai-bright)',
                          }}
                        >
                          {won ? 'Player Win' : 'AI Win'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[var(--text-secondary)]">
                        {(log.durationMs / 1000).toFixed(1)}s
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--player-bright)]">
                        {pSummary}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--ai-bright)]">
                        {aSummary}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          onClick={() => onReplayYearLog(log)}
                          className="btn-secondary px-2.5 py-1 text-[11px]"
                        >
                          <Eye className="w-3 h-3" />
                          Replay
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Commit & Advance */}
        <div className="war-subpanel p-4 flex flex-wrap items-center justify-between gap-4 border border-[var(--border-luminous)]">
          <div className="space-y-1 max-w-lg">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Database className="w-4 h-4 text-[var(--player-bright)]" />
              Commit Battle Logs to AI Training History
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Committing adds {yearLogs.length} battle records to the AI’s persistent dataset
              (currently {trainingHistoryCount} prior records). In Epoch {epoch + 1} Year 1, the AI
              will evolve a custom 3-unit GA counter-squad informed by your recorded formations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button onClick={onRetryEpoch} className="btn-secondary px-4 py-2 text-xs">
              <RotateCcw className="w-3.5 h-3.5" />
              Replay Epoch {epoch}
            </button>
            <button
              onClick={onCommitAndAdvance}
              className="btn-primary px-5 py-2.5 text-sm font-display tracking-wide uppercase"
            >
              Commit &amp; Start Epoch {epoch + 1}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
