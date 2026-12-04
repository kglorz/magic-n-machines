import React from 'react';
import { BookOpen, Play, RotateCcw, Settings, ShieldAlert } from 'lucide-react';
import { UNIT_CLASS_IDS, CLASS_DEFS } from '../engine/classes';
import { CampaignState } from '../engine/types';
import { UnitShapeIcon } from './UnitShapeIcon';

interface TitleScreenProps {
  savedCampaign: CampaignState | null;
  colorBlindMode: boolean;
  onNewGame: () => void;
  onContinue: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
}

const HEX_BG_COORDS = Array.from({ length: 42 }, (_, idx) => {
  const col = idx % 7;
  const row = Math.floor(idx / 7);
  const r = 42;
  const w = Math.sqrt(3) * r;
  const x = 60 + col * w + (row % 2 === 1 ? w / 2 : 0);
  const y = 55 + row * (r * 1.5);
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(x + (r - 2) * Math.cos(a)).toFixed(1)},${(y + (r - 2) * Math.sin(a)).toFixed(1)}`);
  }
  const zone = row < 2 ? 'ai' : row < 4 ? 'neutral' : 'player';
  return { id: idx, points: pts.join(' '), zone };
});

export const TitleScreen: React.FC<TitleScreenProps> = ({
  savedCampaign,
  colorBlindMode,
  onNewGame,
  onContinue,
  onOpenSettings,
  onOpenHelp,
}) => {
  return (
    <div className="min-h-screen war-room-bg text-[var(--text-primary)] flex flex-col relative overflow-hidden">
      {/* Subtle Animated Hex-Grid Backdrop */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden opacity-40"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 640 520"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full animate-hex-drift"
        >
          {HEX_BG_COORDS.map((h) => (
            <polygon
              key={h.id}
              points={h.points}
              fill={
                h.zone === 'ai'
                  ? 'rgba(234, 88, 12, 0.04)'
                  : h.zone === 'player'
                    ? 'rgba(56, 189, 248, 0.04)'
                    : 'rgba(148, 163, 184, 0.025)'
              }
              stroke={
                h.zone === 'ai'
                  ? 'rgba(251, 146, 60, 0.14)'
                  : h.zone === 'player'
                    ? 'rgba(56, 189, 248, 0.15)'
                    : 'rgba(148, 163, 184, 0.1)'
              }
              strokeWidth="1"
            />
          ))}
        </svg>
      </div>

      {/* Top Navigation */}
      <header
        className="relative z-10 flex items-center justify-between gap-6 px-6 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] backdrop-blur-md"
      >
        <div className="flex items-center gap-3">
          <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
            <polygon
              points="14,2 24.4,8 24.4,20 14,26 3.6,20 3.6,8"
              fill="rgba(56, 189, 248, 0.14)"
              stroke="var(--player-bright)"
              strokeWidth="1.5"
            />
            <polygon
              points="14,7.5 19.6,10.75 19.6,17.25 14,20.5 8.4,17.25 8.4,10.75"
              fill="none"
              stroke="var(--gold)"
              strokeWidth="1.2"
            />
          </svg>
          <div>
            <span className="font-display text-xl font-bold tracking-wider uppercase text-[var(--text-primary)]">
              MAGIC&amp;MACHINES
            </span>
            <span className="ml-2.5 text-[11px] font-mono uppercase tracking-widest text-[var(--text-muted)] hidden sm:inline">
              Tactical Hex Autobattler
            </span>
          </div>
        </div>

        <nav className="flex items-center gap-2 text-xs font-medium">
          <button onClick={onOpenHelp} className="btn-ghost px-3 py-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            How to Play
          </button>
          <button onClick={onOpenSettings} className="btn-ghost px-3 py-1.5">
            <Settings className="w-3.5 h-3.5" />
            Settings
          </button>
          <button
            onClick={savedCampaign ? onContinue : onNewGame}
            className="btn-primary px-4 py-1.5 text-xs ml-1"
          >
            {savedCampaign ? 'Continue Campaign' : 'New Game'}
          </button>
        </nav>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2.5 text-xs font-mono uppercase tracking-widest text-[var(--player-bright)] border border-[var(--player-border)] bg-[var(--player-soft)] px-3 py-1 rounded-[4px]">
            <span>8×7 Hex Arena</span>
            <span className="text-[var(--text-muted)]">·</span>
            <span>Genetic Algorithm &amp; Dual-PSO AI</span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[var(--text-primary)] leading-[1.08] text-balance uppercase">
            Out-think an opponent that evolves from every battle you fight.
          </h1>

          <p className="text-[15px] text-[var(--text-secondary)] leading-relaxed max-w-xl">
            Deploy symmetrical classes across an 8×7 pointy-top hex battlefield separated by a 2-row
            neutral zone. Invest Valor into individual unit tiers, recall any unit for a 100% refund,
            and adapt before the AI counters your formation and targeting logic.
          </p>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {savedCampaign && (
              <button onClick={onContinue} className="btn-primary px-5 py-2.5 text-sm">
                <Play className="w-4 h-4" />
                Continue · Epoch {savedCampaign.epoch} Year {savedCampaign.year}/5
              </button>
            )}

            <button
              onClick={onNewGame}
              className={
                savedCampaign
                  ? 'btn-secondary px-5 py-2.5 text-sm'
                  : 'btn-primary px-5 py-2.5 text-sm'
              }
            >
              <RotateCcw className="w-4 h-4" />
              New Game
            </button>

            <button onClick={onOpenHelp} className="btn-secondary px-4 py-2.5 text-sm">
              <BookOpen className="w-4 h-4" />
              How to Play
            </button>

            <button onClick={onOpenSettings} className="btn-secondary px-4 py-2.5 text-sm">
              <Settings className="w-4 h-4" />
              Settings
            </button>
          </div>

          {/* Three Stat Chips (Sharp tactical cards, no pill clutter) */}
          <div className="pt-5 border-t border-[var(--border-subtle)] grid grid-cols-3 gap-4 max-w-lg tabular-nums">
            <div className="war-subpanel px-3.5 py-2.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                Match Format
              </div>
              <div className="font-display text-base font-bold text-[var(--text-primary)] mt-0.5">
                Best of 5 Years
              </div>
            </div>
            <div className="war-subpanel px-3.5 py-2.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                Army Size
              </div>
              <div className="font-display text-base font-bold text-[var(--player-bright)] mt-0.5">
                3–7 Units
              </div>
            </div>
            <div className="war-subpanel px-3.5 py-2.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                Recall Policy
              </div>
              <div className="font-display text-base font-bold text-[var(--gold)] mt-0.5">
                100% Valor Refund
              </div>
            </div>
          </div>
        </div>

        {/* Symmetrical 5-Class Roster Preview */}
        <div className="lg:col-span-5 war-panel p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide uppercase text-[var(--text-primary)]">
                5-Class Symmetrical Roster
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Blue Solid (You) · Orange Dashed (AI)
              </p>
            </div>
            {colorBlindMode && (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--player-bright)] border border-[var(--player-border)] px-2 py-0.5 rounded-[4px]">
                <ShieldAlert className="w-3 h-3" />
                Okabe-Ito
              </span>
            )}
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {UNIT_CLASS_IDS.map((cls) => {
              const def = CLASS_DEFS[cls];
              return (
                <div key={cls} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UnitShapeIcon
                      classId={cls}
                      team="player"
                      size={32}
                      colorBlindMode={colorBlindMode}
                    />
                    <UnitShapeIcon
                      classId={cls}
                      team="ai"
                      size={32}
                      colorBlindMode={colorBlindMode}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {def.playerName} <span className="text-[var(--text-muted)]">/</span>{' '}
                        <span className="text-[var(--ai-bright)]">{def.aiName}</span>
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        {def.role} · P: {def.passiveName.player} · S: {def.superName.player}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px] text-[var(--text-secondary)] tabular-nums shrink-0">
                    <div className="text-[var(--text-primary)] font-medium">
                      {def.hp} HP · {def.atk} ATK
                    </div>
                    <div className="text-[var(--text-muted)]">
                      RNG {def.range} · <span className="text-[var(--gold)]">{def.energyCost} Mana</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
};
