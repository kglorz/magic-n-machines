import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  FastForward,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  StepForward,
  Zap,
} from 'lucide-react';
import { CLASS_DEFS } from '../engine/classes';
import { getUnitLiveSkillStatus } from '../engine/skillIndicators';
import { BattleSnapshot, ClassPSOProfile, CombatLogEntry, Team } from '../engine/types';
import { UnitShapeIcon } from './UnitShapeIcon';
import { formatUnitShortName, predictFirstTarget } from './targetingPreview';

interface BattlePanelProps {
  snapshot: BattleSnapshot | null;
  totalTicks: number;
  currentTickIndex: number;
  isPlaying: boolean;
  speed: 1 | 2 | 4;
  seed: number;
  isOverclock: boolean;
  isReplayMode: boolean;
  followedUnitId: string | null;
  logs: CombatLogEntry[];
  colorBlindMode: boolean;
  playerWeights?: ClassPSOProfile;
  aiWeights?: ClassPSOProfile;
  onTogglePlay: () => void;
  onChangeSpeed: (s: 1 | 2 | 4) => void;
  onStepTick: () => void;
  onSkipToResult: () => void;
  onRestartBattle: (newSeed?: number) => void;
  onScrubTick: (tickIndex: number) => void;
  onExitReplayToResult?: () => void;
}

type LogFilter = 'all' | Team | 'super';

export const BattlePanel: React.FC<BattlePanelProps> = ({
  snapshot,
  totalTicks,
  currentTickIndex,
  isPlaying,
  speed,
  seed,
  isOverclock,
  isReplayMode,
  followedUnitId,
  logs,
  colorBlindMode,
  playerWeights,
  aiWeights,
  onTogglePlay,
  onChangeSpeed,
  onStepTick,
  onSkipToResult,
  onRestartBattle,
  onScrubTick,
  onExitReplayToResult,
}) => {
  const [logOpen, setLogOpen] = useState(true);
  const [logFilter, setLogFilter] = useState<LogFilter>('all');
  const [seedInput, setSeedInput] = useState(String(seed));
  const logContainerRef = useRef<HTMLDivElement>(null);

  const units = snapshot?.units ?? [];
  const playerUnits = units.filter((u) => u.team === 'player');
  const aiUnits = units.filter((u) => u.team === 'ai');

  const playerAlive = playerUnits.filter((u) => u.alive).length;
  const aiAlive = aiUnits.filter((u) => u.alive).length;

  const pHpNow = playerUnits.reduce((s, u) => s + (u.alive ? u.hp : 0), 0);
  const pHpMax = Math.max(1, playerUnits.reduce((s, u) => s + u.maxHp, 0));
  const aHpNow = aiUnits.reduce((s, u) => s + (u.alive ? u.hp : 0), 0);
  const aHpMax = Math.max(1, aiUnits.reduce((s, u) => s + u.maxHp, 0));

  const elapsedSec = ((snapshot?.elapsedMs ?? 0) / 1000).toFixed(1);
  const followed = followedUnitId ? units.find((u) => u.id === followedUnitId) : null;

  const currentTick = snapshot?.tick ?? 0;
  const visibleLogs = logs
    .filter((l) => {
      if (l.tick > currentTick) return false;
      if (logFilter === 'all') return true;
      if (logFilter === 'super') return l.type === 'super';
      return l.team === logFilter || l.team === 'system';
    })
    .slice(-60);

  // Auto-scroll combat log to newest entry
  useEffect(() => {
    const el = logContainerRef.current;
    if (el && logOpen) {
      el.scrollTop = el.scrollHeight;
    }
  }, [visibleLogs.length, logOpen]);

  return (
    <aside className="battle-panel w-full lg:w-[344px] war-panel p-3 flex flex-col gap-3 overflow-y-auto shrink-0">
      {/* Year 5 Overclock Banner */}
      {isOverclock &&
        snapshot?.overclockCountdownMs !== null &&
        snapshot?.overclockCountdownMs !== undefined && (
          <div
            className="rounded-[var(--radius-md)] px-3 py-2 space-y-1 border"
            style={{
              backgroundColor: 'var(--status-overclock-soft)',
              borderColor: 'rgba(255, 122, 69, 0.48)',
            }}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#FFA77F]">
              <span className="inline-flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" />
                Singularity Overclock
              </span>
              <span className="font-mono tabular-nums">
                +1 Mana in {(snapshot.overclockCountdownMs / 1000).toFixed(1)}s
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-950 rounded-[2px] overflow-hidden">
              <div
                className="h-full bg-[#FF7A45] transition-all duration-75"
                style={{ width: `${((2000 - snapshot.overclockCountdownMs) / 2000) * 100}%` }}
              />
            </div>
          </div>
        )}

      {/* Time-Up Sudden Death Banner */}
      {snapshot?.isSuddenDeath && (
        <div
          className="rounded-[var(--radius-md)] px-3 py-2 border border-rose-500/50 bg-rose-950/50 text-xs font-semibold text-rose-200 flex items-center justify-between"
        >
          <span className="font-display tracking-wider uppercase">Time Up · Sudden Death</span>
          <span className="font-mono text-[11px] text-rose-300">HP Draining</span>
        </div>
      )}

      {/* Team Battle Telemetry */}
      <div className="war-subpanel p-3 space-y-2.5 tabular-nums">
        <div className="flex items-center justify-between text-xs">
          <span className="font-display font-bold tracking-wider uppercase text-[var(--text-primary)]">
            Battle Telemetry
          </span>
          <span
            className={`font-mono ${snapshot?.isSuddenDeath ? 'text-rose-400 font-semibold' : 'text-[var(--text-muted)]'}`}
          >
            {elapsedSec}s / 30.0s
          </span>
        </div>

        {/* Player Team HP */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="font-medium text-[var(--player-bright)]">
              You ({playerAlive}/{playerUnits.length} alive)
            </span>
            <span className="font-mono text-[var(--text-primary)]">
              {pHpNow}/{pHpMax} HP
            </span>
          </div>
          <div className="w-full h-2 bg-slate-950 border border-[var(--border-subtle)] rounded-[3px] overflow-hidden">
            <div
              className="h-full transition-all duration-75"
              style={{
                width: `${(pHpNow / pHpMax) * 100}%`,
                backgroundColor: 'var(--player-bright)',
              }}
            />
          </div>
        </div>

        {/* AI Team HP */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="font-medium text-[var(--ai-bright)]">
              AI ({aiAlive}/{aiUnits.length} alive)
            </span>
            <span className="font-mono text-[var(--text-primary)]">
              {aHpNow}/{aHpMax} HP
            </span>
          </div>
          <div className="w-full h-2 bg-slate-950 border border-[var(--border-subtle)] rounded-[3px] overflow-hidden">
            <div
              className="h-full transition-all duration-75"
              style={{
                width: `${(aHpNow / aHpMax) * 100}%`,
                backgroundColor: 'var(--ai-bright)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Playback Controls */}
      <div className="war-subpanel p-2.5 space-y-2.5">
        <div className="flex items-center gap-1.5">
          <button
            onClick={onTogglePlay}
            className="btn-primary flex-1 px-3 py-1.5 text-xs"
            title="Play / Pause (Space)"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>

          <button
            onClick={onStepTick}
            disabled={isPlaying}
            className="btn-secondary px-2.5 py-1.5 text-xs"
            title="Step forward 1 simulation tick (50ms)"
          >
            <StepForward className="w-3.5 h-3.5" />
            Step
          </button>

          {!isReplayMode ? (
            <button
              onClick={onSkipToResult}
              className="btn-secondary px-2.5 py-1.5 text-xs"
              title="Skip straight to Result screen"
            >
              <FastForward className="w-3.5 h-3.5" />
              Skip
            </button>
          ) : (
            onExitReplayToResult && (
              <button onClick={onExitReplayToResult} className="btn-secondary px-2.5 py-1.5 text-xs">
                Summary
              </button>
            )
          )}
        </div>

        {/* Segmented Speed Control + Restart */}
        <div className="flex items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Playback speed"
            className="inline-flex bg-slate-950 border border-[var(--border-subtle)] rounded-[var(--radius-sm)] p-0.5"
          >
            {([1, 2, 4] as const).map((s) => (
              <button
                key={s}
                onClick={() => onChangeSpeed(s)}
                aria-pressed={speed === s}
                className="px-2.5 py-1 text-xs font-mono rounded-[4px] transition-colors whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: speed === s ? 'var(--player-soft)' : 'transparent',
                  color: speed === s ? 'var(--player-bright)' : 'var(--text-muted)',
                  fontWeight: speed === s ? 700 : 500,
                }}
              >
                {s}x
              </button>
            ))}
          </div>

          <button
            onClick={() => onRestartBattle()}
            className="btn-secondary px-2.5 py-1 text-xs"
            title="Restart battle with current seed"
          >
            <RotateCcw className="w-3 h-3" />
            Restart
          </button>
        </div>

        {/* Timeline Scrubber */}
        {totalTicks > 1 && (
          <div className="space-y-1 pt-0.5">
            <div className="flex justify-between text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
              <span>Timeline</span>
              <span>
                Tick {currentTickIndex}/{totalTicks - 1}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={totalTicks - 1}
              value={currentTickIndex}
              onChange={(e) => onScrubTick(parseInt(e.target.value, 10))}
              aria-label="Battle timeline scrubber"
              className="war-slider"
            />
          </div>
        )}

        {/* Seed Control */}
        <div className="flex items-center gap-1.5 pt-2 border-t border-[var(--border-subtle)] text-xs">
          <span className="text-[var(--text-muted)] shrink-0">Seed:</span>
          <input
            type="text"
            value={seedInput}
            onChange={(e) => setSeedInput(e.target.value.replace(/[^0-9]/g, ''))}
            aria-label="Deterministic battle seed"
            className="w-24 bg-slate-950 border border-[var(--border-strong)] rounded-[4px] px-2 py-0.5 font-mono text-xs text-[var(--text-primary)] tabular-nums"
          />
          <button
            onClick={() => {
              const parsed = parseInt(seedInput, 10);
              if (!Number.isNaN(parsed) && parsed > 0) {
                onRestartBattle(parsed);
              }
            }}
            className="btn-secondary px-2 py-0.5 text-[11px]"
          >
            Run
          </button>
          <button
            onClick={() => {
              const fresh = Math.floor(10000 + Math.random() * 900000);
              setSeedInput(String(fresh));
              onRestartBattle(fresh);
            }}
            className="btn-icon p-1"
            title="Roll new random seed"
            aria-label="New random seed"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Followed Unit Card */}
      {followed &&
        (() => {
          const skillStatus = getUnitLiveSkillStatus(followed, units);
          const liveTarget = followed.targetId
            ? units.find((u) => u.alive && u.id === followed.targetId)
            : null;
          const predictedFirst = !liveTarget && followed.alive
            ? predictFirstTarget(
                followed.id,
                units.filter((u) => u.alive && u.team === 'player'),
                units.filter((u) => u.alive && u.team === 'ai'),
                playerWeights,
                aiWeights
              )
            : null;
          const targetLabel = liveTarget
            ? formatUnitShortName(liveTarget.classId, liveTarget.team, liveTarget.tier)
            : predictedFirst
              ? formatUnitShortName(
                  predictedFirst.targetClassId,
                  predictedFirst.targetTeam,
                  predictedFirst.targetTier
                )
              : null;
          const targetTeam = liveTarget?.team ?? predictedFirst?.targetTeam ?? null;
          return (
            <div className="war-subpanel p-2.5 space-y-2 text-xs tabular-nums border border-[var(--player-border)]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <UnitShapeIcon
                    classId={followed.classId}
                    team={followed.team}
                    tier={followed.tier}
                    size={28}
                    colorBlindMode={colorBlindMode}
                  />
                  <span className="font-semibold text-[var(--text-primary)]">
                    {followed.team === 'player'
                      ? CLASS_DEFS[followed.classId].playerName
                      : CLASS_DEFS[followed.classId].aiName}{' '}
                    <span className="text-[var(--gold)] font-mono">T{followed.tier}</span>
                  </span>
                </div>
                <span
                  className="font-mono text-[11px]"
                  style={{
                    color: followed.alive ? 'var(--status-ok)' : 'var(--status-danger)',
                  }}
                >
                  {followed.alive ? 'Active' : 'Defeated'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1 font-mono text-[11px] text-[var(--text-secondary)]">
                <div>
                  HP <span className="text-[var(--text-primary)]">{followed.hp}/{followed.maxHp}</span>
                </div>
                <div>
                  Kills <span className="text-[var(--text-primary)]">{followed.kills}</span>
                </div>
                <div>
                  DMG <span className="text-[var(--text-primary)]">{followed.damageDealt}</span>
                </div>
              </div>

              {targetLabel && (
                <div className="flex items-center justify-between text-[11px] border-t border-[var(--border-subtle)] pt-1.5">
                  <span className="inline-flex items-center gap-1 font-mono uppercase tracking-wider text-rose-300">
                    <Crosshair className="w-3 h-3" />
                    {liveTarget ? 'Targeting' : 'First Target'}
                  </span>
                  <span
                    className="font-semibold"
                    style={{
                      color:
                        targetTeam === 'ai' ? 'var(--ai-bright)' : 'var(--player-bright)',
                    }}
                  >
                    {targetLabel}
                  </span>
                </div>
              )}

              <div className="border-t border-[var(--border-subtle)] pt-1.5 space-y-0.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--player-bright)]">
                    Passive · {skillStatus.passiveName}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {skillStatus.passiveTier2Unlocked ? 'T2' : 'T1'}
                  </span>
                </div>
                <div
                  className="font-mono"
                  style={{
                    color: skillStatus.passiveActiveHighlight
                      ? 'var(--status-ok)'
                      : 'var(--text-secondary)',
                  }}
                >
                  {skillStatus.passiveStatus}
                </div>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-1.5 space-y-1 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--gold)]">
                    Super · {skillStatus.superName}
                  </span>
                  <span
                    className="font-mono text-[10px]"
                    style={{
                      color: skillStatus.superReady ? 'var(--gold)' : 'var(--text-secondary)',
                      fontWeight: skillStatus.superReady ? 700 : 500,
                    }}
                  >
                    {followed.energy}/{followed.maxEnergy} Mana
                    {skillStatus.superReady ? ' · READY' : ''}
                  </span>
                </div>
                {followed.classId === 'assassin' && skillStatus.superTier3Unlocked && (
                  <p className="text-[var(--text-secondary)]">{skillStatus.superTier3Text}</p>
                )}
                <div className="flex gap-1">
                  {Array.from({ length: followed.maxEnergy }).map((_, i) => (
                    <div
                      key={i}
                      className="h-1.5 flex-1 rounded-[2px]"
                      style={{
                        backgroundColor:
                          i < followed.energy ? 'var(--gold)' : 'rgba(15, 23, 42, 0.95)',
                        boxShadow:
                          skillStatus.superReady && i < followed.energy
                            ? '0 0 6px rgba(245, 197, 66, 0.55)'
                            : undefined,
                      }}
                    />
                  ))}
                </div>
              </div>

              {skillStatus.activeTags.length > 0 && (
                <div className="border-t border-[var(--border-subtle)] pt-1.5 flex flex-wrap gap-1 font-mono text-[10px]">
                  {skillStatus.activeTags.map((tag, i) => (
                    <span
                      key={i}
                      className="px-1.5 py-0.5 rounded-[3px] border border-[var(--border-subtle)] bg-slate-950/70"
                      style={{
                        color:
                          tag.tone === 'cyan'
                            ? '#67E8F9'
                            : tag.tone === 'rose'
                              ? '#FDA4AF'
                              : tag.tone === 'violet'
                                ? '#D8B4FE'
                                : tag.tone === 'emerald'
                                  ? '#6EE7B7'
                                  : 'var(--ai-bright)',
                      }}
                    >
                      {tag.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

      {/* Collapsible Filterable Combat Event Log */}
      <div className="war-subpanel flex flex-col min-h-0 flex-1">
        <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border-subtle)] gap-2">
          <button
            onClick={() => setLogOpen(!logOpen)}
            className="inline-flex items-center gap-1.5 font-display text-xs font-bold tracking-wider uppercase text-[var(--text-primary)] cursor-pointer"
          >
            Combat Log
            {logOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {logOpen && (
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'player', label: 'You' },
                  { id: 'ai', label: 'AI' },
                  { id: 'super', label: 'Super' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setLogFilter(f.id)}
                  aria-pressed={logFilter === f.id}
                  className="px-1.5 py-0.5 text-[10px] font-mono rounded-[3px] cursor-pointer transition-colors"
                  style={{
                    backgroundColor:
                      logFilter === f.id
                        ? f.id === 'super'
                          ? 'var(--gold-soft)'
                          : 'var(--player-soft)'
                        : 'transparent',
                    color:
                      logFilter === f.id
                        ? f.id === 'super'
                          ? 'var(--gold)'
                          : 'var(--player-bright)'
                        : 'var(--text-muted)',
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {logOpen && (
          <div
            ref={logContainerRef}
            className="p-2.5 space-y-1 overflow-y-auto max-h-52 font-mono text-[11px] tabular-nums"
          >
            {visibleLogs.length === 0 ? (
              <div className="text-[var(--text-muted)] py-3 text-center">No matching events yet.</div>
            ) : (
              visibleLogs.map((entry, idx) => (
                <div
                  key={`${entry.tick}_${idx}`}
                  className="leading-snug"
                  style={{
                    color:
                      entry.type === 'kill'
                        ? '#FDA4AF'
                        : entry.type === 'super'
                          ? 'var(--gold)'
                          : entry.type === 'crit'
                            ? '#BAE6FD'
                            : entry.type === 'overclock'
                              ? '#FFA77F'
                              : entry.team === 'player'
                                ? '#BAE6FD'
                                : '#FED7AA',
                    fontWeight: entry.type === 'kill' || entry.type === 'super' ? 600 : 400,
                  }}
                >
                  <span className="text-[var(--text-muted)] mr-1.5">{entry.timeSec.toFixed(1)}s</span>
                  {entry.message}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
