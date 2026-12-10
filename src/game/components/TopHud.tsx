import React from 'react';
import { BarChart3, BookOpen, Check, Home, Settings, Sparkles } from 'lucide-react';
import { YEAR_SCHEDULE, getInvestedValor, getSpaceCapForYear, getUsedSpace } from '../engine/economy';
import { CampaignState, Difficulty, GamePhase } from '../engine/types';
import { FactionEmblemIcon, SplitLogoIcon } from './ApprovedAssetIcons';

interface TopHudProps {
  campaign: CampaignState;
  effectiveDifficulty: Difficulty;
  onGoTitle: () => void;
  onOpenSettings: () => void;
  onOpenBalance: () => void;
  onOpenHelp: () => void;
  onReplayTutorial: () => void;
}

const PHASES: Array<{ id: GamePhase; short: string; label: string }> = [
  { id: 'PLAN', short: '1', label: 'Plan' },
  { id: 'AI_PREPARING', short: '2', label: 'AI Prep' },
  { id: 'PSO_TUNING', short: '3', label: 'PSO Tuning' },
  { id: 'BATTLE', short: '4', label: 'Battle' },
  { id: 'RESULT', short: '5', label: 'Result' },
];

export const TopHud: React.FC<TopHudProps> = ({
  campaign,
  effectiveDifficulty,
  onGoTitle,
  onOpenSettings,
  onOpenBalance,
  onOpenHelp,
  onReplayTutorial,
}) => {
  const spaceCap = getSpaceCapForYear(campaign.year);
  const usedSpace = getUsedSpace(campaign.playerFormation);
  const spaceRatio = usedSpace / Math.max(1, spaceCap);
  const spaceBarColor =
    usedSpace > spaceCap
      ? 'var(--status-danger)'
      : spaceRatio >= 1
        ? 'var(--status-ok)'
        : 'var(--player-bright)';

  const investedValor = getInvestedValor(campaign.playerFormation);
  const availableValor = campaign.playerValorEarned - investedValor;
  const currentPhaseIdx = PHASES.findIndex((p) => p.id === campaign.phase);

  return (
    <header
      className="bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] px-4 py-2 shrink-0"
      style={{ zIndex: 'var(--z-hud)' }}
    >
      {/* Row 1: Campaign Identity, Score, Phase Stepper, Utility Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Home, Epoch/Year, Win Pips, Difficulty */}
        <div className="flex items-center gap-3.5 shrink-0">
          <button
            onClick={onGoTitle}
            className="btn-ghost px-2.5 py-1 font-display text-base font-bold tracking-wider uppercase text-[var(--text-primary)]"
            title="Return to Title Screen"
            aria-label="Return to Title Screen"
          >
            <SplitLogoIcon variant="icon_16" size={16} decorative />
            <Home className="w-3.5 h-3.5 text-[var(--player-bright)]" />
            MAGIC&amp;MACHINES
          </button>

          <div className="h-4 w-px bg-[var(--border-subtle)]" />

          <div className="flex items-center gap-3 text-xs tabular-nums">
            <span className="font-display text-sm font-bold tracking-wide text-[var(--text-primary)] whitespace-nowrap">
              EPOCH {campaign.epoch} · YEAR {campaign.year}/5
            </span>

            {/* Best-of-5 Win Pips (color + shape/count) */}
            <div
              className="flex items-center gap-1.5 war-subpanel px-2 py-1"
              title="Best of 5 Years — first to 3 Year wins claims the Epoch"
            >
              <FactionEmblemIcon faction="humanity" variant="badge_16" size={14} />
              <span className="text-[11px] font-semibold text-[var(--player-bright)]">
                YOU {campaign.playerWins}
              </span>
              <div className="flex items-center gap-1" aria-label={`Player wins: ${campaign.playerWins} of 3`}>
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="w-2.5 h-2.5 border transition-colors"
                    style={{
                      backgroundColor:
                        i < campaign.playerWins ? 'var(--player-bright)' : '#101216',
                      borderColor:
                        i < campaign.playerWins ? 'var(--player-bright)' : 'var(--border-strong)',
                    }}
                  />
                ))}
              </div>
              <span className="text-[var(--text-muted)] text-[10px]">vs</span>
              <div className="flex items-center gap-1" aria-label={`AI wins: ${campaign.aiWins} of 3`}>
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="w-2.5 h-2.5 border border-dashed transition-colors"
                    style={{
                      backgroundColor:
                        i < campaign.aiWins ? 'var(--ai-bright)' : '#101216',
                      borderColor:
                        i < campaign.aiWins ? 'var(--ai-bright)' : 'var(--border-strong)',
                    }}
                  />
                ))}
              </div>
              <span className="text-[11px] font-semibold text-[var(--ai-bright)]">
                AI {campaign.aiWins}
              </span>
              <FactionEmblemIcon faction="machines" variant="badge_16" size={14} />
            </div>

            {/* Difficulty Indicator */}
            <span
              className="font-mono text-[11px] uppercase tracking-wider px-2 py-0.5 border border-[var(--border-subtle)] text-[var(--text-secondary)] whitespace-nowrap"
              title={
                campaign.effectiveDifficultyDrop
                  ? `Adaptive Assist active after 3 consecutive losses (effective AI: ${effectiveDifficulty})`
                  : `AI Difficulty: ${effectiveDifficulty}`
              }
            >
              AI: {effectiveDifficulty}
              {campaign.effectiveDifficultyDrop ? ' (Assist)' : ''}
            </span>
          </div>
        </div>

        {/* Center: 5-Step Phase Stepper */}
        <nav
          aria-label="Year phases"
          data-tutorial-target="phase-stepper"
          className="flex items-center gap-1 war-subpanel p-1"
        >
          {PHASES.map((p, idx) => {
            const active = idx === currentPhaseIdx;
            const completed = idx < currentPhaseIdx;
            return (
              <div
                key={p.id}
                aria-current={active ? 'step' : undefined}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border"
                style={{
                  backgroundColor: active
                    ? 'var(--player-soft)'
                    : completed
                      ? 'rgba(120, 184, 138, 0.1)'
                      : 'transparent',
                  borderColor: active
                    ? 'var(--player-border)'
                    : completed
                      ? 'rgba(120, 184, 138, 0.35)'
                      : 'transparent',
                  color: active
                    ? 'var(--player-bright)'
                    : completed
                      ? 'var(--status-ok)'
                      : 'var(--text-muted)',
                }}
              >
                {completed ? (
                  <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                ) : (
                  <span className="font-mono text-[10px] opacity-80">{p.short}.</span>
                )}
                <span>{p.label}</span>
              </div>
            );
          })}
        </nav>

        {/* Right: Utility Buttons */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onReplayTutorial}
            className="btn-ghost px-2.5 py-1.5 text-xs"
            title="Start 6-Step Interactive Tutorial"
            aria-label="Tutorial"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--player-bright)]" />
            <span className="hidden xl:inline">Tutorial</span>
          </button>
          <button
            onClick={onOpenBalance}
            className="btn-ghost px-2.5 py-1.5 text-xs"
            title="View Balance & Telemetry Report"
            aria-label="Balance Report"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Balance</span>
          </button>
          <button
            onClick={onOpenHelp}
            className="btn-ghost px-2.5 py-1.5 text-xs"
            title="Codex & Keyboard Shortcuts (?)"
            aria-label="Codex"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Codex</span>
          </button>
          <button
            onClick={onOpenSettings}
            className="btn-ghost px-2.5 py-1.5 text-xs"
            title="Settings & Color-Blind Mode"
            aria-label="Settings"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Settings</span>
          </button>
        </div>
      </div>

      {/* Row 2: Persistent Budget Indicators & Year Schedule Strip */}
      <div
        data-tutorial-target="top-budget"
        className="mt-2 pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-4 text-xs tabular-nums"
      >
        {/* Army Size + Valor Economy */}
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-2.5">
            <span className="text-[var(--text-muted)] uppercase font-mono text-[11px] tracking-wider">
              Army Size
            </span>
            <span
              className="font-mono font-bold text-xs"
              style={{
                color: usedSpace > spaceCap ? 'var(--status-danger)' : 'var(--text-primary)',
              }}
            >
              {usedSpace}/{spaceCap}
            </span>
            <div className="w-24 h-2 bg-[#101216] border border-[var(--border-subtle)] overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${Math.min(100, spaceRatio * 100)}%`,
                  backgroundColor: spaceBarColor,
                }}
              />
            </div>
          </div>

          <div className="h-3.5 w-px bg-[var(--border-subtle)]" />

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[var(--text-muted)] uppercase font-mono text-[11px] tracking-wider">
              Valor
            </span>
            <span
              className="font-mono font-bold"
              style={{ color: availableValor < 0 ? 'var(--status-danger)' : 'var(--gold)' }}
            >
              {availableValor} avail
            </span>
            <span className="text-[var(--text-muted)]">·</span>
            <span className="font-mono text-[var(--text-secondary)]">
              {campaign.playerValorEarned} earned
            </span>
            <span className="text-[var(--text-muted)]">·</span>
            <span className="font-mono text-[var(--text-secondary)]">
              {investedValor} invested
            </span>
            {campaign.year < 5 && (
              <>
                <span className="text-[var(--text-muted)]">·</span>
                <span className="text-[var(--text-muted)] text-[11px]">
                  Next Year: +2 Win / +3 Loss
                </span>
              </>
            )}
          </div>
        </div>

        {/* Mini Year Schedule Strip */}
        <div className="flex items-center gap-1">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] mr-1">
            Army Size
          </span>
          {YEAR_SCHEDULE.map((y) => {
            const isCurrent = y.year === campaign.year;
            const isPast = y.year < campaign.year;
            return (
              <div
                key={y.year}
                className="px-2 py-0.5 font-mono text-[11px] whitespace-nowrap border"
                style={{
                  backgroundColor: isCurrent
                    ? 'var(--player-soft)'
                    : '#101216',
                  borderColor: isCurrent
                    ? 'var(--player-border)'
                    : 'var(--border-subtle)',
                  color: isCurrent
                    ? 'var(--player-bright)'
                    : isPast
                      ? 'var(--text-muted)'
                      : 'var(--text-secondary)',
                  fontWeight: isCurrent ? 700 : 500,
                }}
                title={`Year ${y.year}: Army Size ${y.spaceCap}${y.isOverclock ? ' · Singularity Overclock (+1 Mana / 2s)' : ''}`}
              >
                Y{y.year}:{y.spaceCap}
                {y.isOverclock ? '⚡' : ''}
              </div>
            );
          })}
        </div>
      </div>
    </header>
  );
};
