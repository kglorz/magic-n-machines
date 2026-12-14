import React, { useEffect, useLayoutEffect, useState } from 'react';
import { CLASS_DEFS, getTierDisplayName, TIER_BONUSES, UNIT_CLASS_IDS } from '../engine/classes';
import { BATTLEFIELD_CONFIG, GRID_COLS, GRID_ROWS } from '../engine/hex';
import { GameSettings } from '../engine/types';
import {
  ApprovedCloseButton,
  ApprovedSynergyIcon,
  ApprovedUiIcon,
  FactionEmblemIcon,
  HimCrestIcon,
  TierRankIcon,
} from './ApprovedAssetIcons';
import { PixelUiIcon } from './PixelUiIcons';
import { UnitPortrait } from './UnitPortrait';

interface SettingsModalProps {
  open: boolean;
  settings: GameSettings;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onStartTutorial?: () => void;
}

const PixelCheckboxRow: React.FC<{
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}> = ({ checked, label, onChange }) => (
  <label className="pixel-checkbox-row flex items-center justify-between gap-3 py-1 text-xs cursor-pointer select-none">
    <span className="text-[#E6DEC8]">{label}</span>
    <span className="relative inline-flex items-center justify-center shrink-0">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only pixel-checkbox-input"
      />
      <span className="pixel-checkbox-box" aria-hidden="true">
        {checked && (
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            shapeRendering="crispEdges"
            style={{ imageRendering: 'pixelated' }}
          >
            <rect x="1" y="6" width="2" height="2" fill="#E2B76B" />
            <rect x="2" y="7" width="2" height="2" fill="#E2B76B" />
            <rect x="3" y="8" width="2" height="2" fill="#E2B76B" />
            <rect x="4" y="7" width="2" height="2" fill="#E2B76B" />
            <rect x="5" y="6" width="2" height="2" fill="#E2B76B" />
            <rect x="6" y="5" width="2" height="2" fill="#E2B76B" />
            <rect x="7" y="4" width="2" height="2" fill="#E2B76B" />
            <rect x="8" y="3" width="2" height="2" fill="#E2B76B" />
            <rect x="9" y="2" width="2" height="2" fill="#E2B76B" />
          </svg>
        )}
      </span>
    </span>
  </label>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onClose,
  onUpdateSettings,
  onStartTutorial,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-[#080A0D]/85 flex items-center justify-center p-4"
      style={{ zIndex: 'var(--z-modal)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg modal-panel p-5 space-y-5 max-h-[90vh] overflow-y-auto animate-modal">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <h2
            id="settings-modal-title"
            className="font-display text-lg font-bold tracking-wider uppercase text-[var(--text-primary)]"
          >
            Settings
          </h2>
          <ApprovedCloseButton onClick={onClose} label="Close Settings" />
        </div>

        {/* Playback Speed */}
        <div className="space-y-2">
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Default Battle Speed
          </span>
          <div className="grid grid-cols-2 gap-2">
            {([1, 2] as const).map((spd) => {
              const active = settings.animationSpeed === spd;
              return (
                <button
                  key={spd}
                  onClick={() => onUpdateSettings({ animationSpeed: spd })}
                  aria-pressed={active}
                  className={`${active ? 'btn-primary' : 'btn-secondary'} game-action`}
                >
                  {spd}x
                </button>
              );
            })}
          </div>
        </div>

        {/* Board Overlays */}
        <div
          role="group"
          aria-labelledby="settings-board-overlays-heading"
          className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3"
        >
          <div
            id="settings-board-overlays-heading"
            className="text-[11px] font-bold uppercase tracking-wider text-[#E2B76B] mb-1"
          >
            BOARD OVERLAYS
          </div>
          {(
            [
              { key: 'showRangeOverlay', label: 'Show Attack Range' },
              { key: 'showFacingArcs', label: 'Show Attack Arcs' },
              { key: 'showCoordinates', label: 'Show Hex Coordinates' },
            ] as const
          ).map((item) => (
            <PixelCheckboxRow
              key={item.key}
              checked={settings[item.key]}
              label={item.label}
              onChange={(checked) => onUpdateSettings({ [item.key]: checked })}
            />
          ))}
        </div>

        <fieldset className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
          <legend className="pr-2 text-[11px] font-bold uppercase tracking-wider text-[#E2B76B]">Audio</legend>
          <PixelCheckboxRow checked={settings.soundEnabled} label="Enable sound"
            onChange={(soundEnabled) => onUpdateSettings({ soundEnabled })} />
          {([['masterVolume', 'Master'], ['musicVolume', 'Music'], ['effectsVolume', 'Effects']] as const)
            .map(([key, label]) => (
              <label key={key} className="grid grid-cols-[5rem_1fr_3rem] items-center gap-2 text-xs text-[#E6DEC8]">
                {label}
                <input type="range" min={0} max={100} aria-label={label + ' volume'}
                  className="min-w-0 w-full accent-[#E2B76B]" value={Math.round(settings[key] * 100)}
                  onChange={event => onUpdateSettings({ [key]: event.currentTarget.valueAsNumber / 100 })} />
                <span className="text-right tabular-nums">{Math.round(settings[key] * 100)}%</span>
              </label>
            ))}
        </fieldset>

        {/* General Toggles */}
        <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
          {(
            [
              { key: 'colorBlindMode', label: 'Color-blind-friendly palette (Okabe-Ito)' },
              { key: 'showDamageNumbers', label: 'Show floating damage & crit numbers' },
              { key: 'applySharedTacticsToPlayer', label: 'Apply shared tactics to my army' },
            ] as const
          ).map((item) => (
            <PixelCheckboxRow
              key={item.key}
              checked={settings[item.key]}
              label={item.label}
              onChange={(checked) => onUpdateSettings({ [item.key]: checked })}
            />
          ))}
        </div>

        {onStartTutorial && (
          <div className="flex justify-end border-t border-[var(--border-subtle)] pt-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartTutorial();
              }}
              className="btn-secondary game-action"
            >
              Replay 6-Step Tutorial
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
  onStartTutorial: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ open, onClose, onStartTutorial }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-[#080A0D]/85 flex items-center justify-center p-4"
      style={{ zIndex: 'var(--z-modal)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl modal-panel p-5 space-y-4 max-h-[90vh] overflow-y-auto animate-modal">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <h2
            id="help-modal-title"
            className="font-display text-lg font-bold tracking-wider uppercase text-[var(--text-primary)] inline-flex items-center gap-2"
          >
            <PixelUiIcon name="book" size={16} />
            Codex &amp; Shortcuts
          </h2>
          <ApprovedCloseButton onClick={onClose} label="Close Codex" />
        </div>

        <div className="space-y-3 text-xs text-[var(--text-secondary)] leading-relaxed">
          <details className="war-subpanel p-3 space-y-2">
            <summary className="font-semibold text-[var(--text-primary)] cursor-pointer">Unit Codex</summary>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-mono text-[var(--text-secondary)]">
              {([1, 2, 3] as const).map((tier) => (
                <span key={tier} className="inline-flex items-center gap-1.5">
                  <TierRankIcon faction="humanity" tier={tier} size={20} />
                  <span>{TIER_BONUSES[tier].label.player}</span>
                  <span>/</span>
                  <TierRankIcon faction="machines" tier={tier} size={20} />
                  <span>{TIER_BONUSES[tier].label.ai}</span>
                </span>
              ))}
            </div>
            {(['player', 'ai'] as const).map((team) => {
              const faction = team === 'player' ? 'humanity' : 'machines';
              const isHuman = team === 'player';
              return (
              <section
                key={team}
                className={`space-y-2 p-2.5 ${isHuman ? 'panel-humanity' : 'panel-machines'}`}
              >
                <h3
                  className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider"
                  style={{
                    color: isHuman ? 'var(--fi-human-gold-bright)' : 'var(--fi-machine-cyan)',
                  }}
                >
                  <FactionEmblemIcon faction={faction} variant="badge_16" size={16} />
                  <span>{isHuman ? 'Humanity' : 'Machines'}</span>
                </h3>
                {UNIT_CLASS_IDS.map((classId) => {
                  const def = CLASS_DEFS[classId];
                  return (
                    <details
                      key={classId}
                      className="border-t py-1"
                      style={{
                        borderColor: isHuman ? 'var(--fi-human-bronze)' : 'var(--fi-machine-teal)',
                      }}
                    >
                      <summary className="font-semibold flex items-center justify-between gap-2 cursor-pointer text-[var(--fi-text-primary)]">
                        <span className="flex items-center gap-2">
                          <UnitPortrait classId={classId} team={team} variant="icon" size={20} />
                          <span>{isHuman ? def.playerName : def.aiName}</span>
                          <span className="text-[10px] font-mono text-[var(--text-muted)]">· {def.role}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          {def.tags.map((tag) => (
                            <ApprovedSynergyIcon
                              key={tag}
                              faction={faction}
                              synergyId={tag}
                              tier="lv1"
                              size={15}
                              label={tag}
                            />
                          ))}
                        </span>
                      </summary>
                      <dl className="mt-1 space-y-1 text-[var(--fi-text-primary)]">
                        <div>
                          <dt
                            className="font-semibold"
                            style={{
                              color: isHuman
                                ? 'var(--fi-human-gold-bright)'
                                : 'var(--fi-machine-cyan)',
                            }}
                          >
                            Basic Attack · {def.basicAttackName[team]}
                          </dt>
                          <dd className="text-[var(--text-secondary)]">
                            {def.basicAttackDescription[team]} Range {def.range} · {def.atkSpeed} attacks/s · {Math.round(def.critRate * 100)}% crit.
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--fi-success)] font-semibold">
                            Passive · {def.passiveName[team]}
                          </dt>
                          <dd className="text-[var(--text-secondary)]">{def.passiveTier1[team]}</dd>
                          <dd className="text-[var(--text-secondary)]">{getTierDisplayName(2, team)} · {def.passiveTier2[team]}</dd>
                        </div>
                        <div>
                          <dt
                            className="font-semibold"
                            style={{
                              color: isHuman
                                ? 'var(--fi-human-gold-bright)'
                                : 'var(--fi-machine-cyan)',
                            }}
                          >
                            Super · {def.superName[team]} · {def.energyCost} {isHuman ? 'Mana' : 'Energy'}
                          </dt>
                          <dd className="text-[var(--text-secondary)]">{def.superTier1[team]}</dd>
                          <dd className="text-[var(--text-secondary)]">{getTierDisplayName(3, team)} · {def.superTier3[team]}</dd>
                        </div>
                      </dl>
                    </details>
                  );
                })}
              </section>
              );
            })}
            <div className="border-t border-[var(--border-subtle)] pt-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                Combat Status Effects
              </div>
              <div className="flex flex-wrap gap-2 font-mono text-[10px]">
                {([
                  ['status_frozen', 'Frozen'],
                  ['status_stunned', 'Stunned'],
                  ['status_taunt', 'Taunt'],
                  ['status_shield', 'Shield'],
                  ['status_rage', 'Rage'],
                  ['status_vanish', 'Vanish'],
                  ['status_electrified', 'Paralyzed / Static'],
                  ['status_slowed', 'Slowed'],
                  ['status_overdrive', 'ATK Speed'],
                ] as const).map(([iconId, label]) => (
                  <span key={iconId} className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[var(--fi-border-standard)] bg-[#151A1F]">
                    <ApprovedUiIcon name={iconId} size={13} />
                    <span>{label}</span>
                  </span>
                ))}
              </div>
            </div>
          </details>

          <details className="war-subpanel p-3 space-y-2">
            <summary className="font-semibold text-[var(--text-primary)] cursor-pointer flex items-center gap-2">
              <HimCrestIcon variant="mini_16" size={15} decorative />
              <span>Story Codex · World Geography</span>
            </summary>
            <p className="text-[11px] text-[var(--text-muted)]">
              Narrative world chronicle (non-playable reference; world map illustration pending artwork delivery in Story assets).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px]">
              {[
                { name: 'Northern Snowy Mountains', detail: 'Barbarian homeland', tone: 'var(--fi-human-gold-bright)' },
                { name: 'Northeastern & Eastern Volcanic Region', detail: 'Volcanic ridge along the eastern frontier', tone: 'var(--fi-warning)' },
                { name: 'Land of Ice and Fire', detail: 'Snowy-volcanic intersection · Mage homeland and magic tower', tone: 'var(--fi-human-gold-bright)' },
                { name: 'Central Plains', detail: 'Kingdom and Knight homeland', tone: 'var(--fi-human-gold-bright)' },
                { name: 'Western Deep Forest', detail: 'Elven and Archer homeland', tone: 'var(--fi-success)' },
                { name: 'Southern Desert', detail: "Assassin's Guild", tone: 'var(--text-secondary)' },
                { name: 'Extreme Southern Edge', detail: 'Time Portal Crash Site', tone: 'var(--fi-machine-cyan)' },
                { name: 'Cybernetic Infection', detail: 'Spreading outward from the crash site through surrounding terrain', tone: 'var(--fi-him-red)' },
              ].map((region) => (
                <div key={region.name} className="p-2 border border-[var(--fi-border-standard)] bg-[#151A1F]">
                  <div className="font-semibold" style={{ color: region.tone }}>{region.name}</div>
                  <div className="text-[10px] text-[var(--text-secondary)] mt-0.5 font-sans">{region.detail}</div>
                </div>
              ))}
            </div>
          </details>

          <div className="war-subpanel p-3 space-y-1">
            <div className="font-semibold text-[var(--text-primary)]">Campaign &amp; Economy</div>
            <p>
              Each Epoch is Best-of-5 Years (first to 3 wins). Army Size scales 3 → 4 → 5 → 6 → 7
              across Years 1–5 (1 slot per unit). Winning a Year grants +2 Valor; losing grants
              +3 Valor. Invest Valor into individual units (Elite = 2 Valor, Master = 5 Valor
              total). Recalling any unit grants an immediate 100% Valor refund.
            </p>
          </div>

          <div className="war-subpanel p-3 space-y-1">
            <div className="font-semibold text-[var(--text-primary)]">Combat &amp; Mana</div>
            <p>
              Damage = max(1, ATK − DEF); crits deal 1.5× rounded up. Units gain +1 Mana per
              basic attack and +1 per takedown; active Vanguard synergy grants Knights &amp;
              Barbarians +1 Mana per 20 / 16 actual HP lost. Year 5 triggers Singularity Overclock
              (+1 Mana every 2s for both sides), and battles exceeding 30s enter Sudden Death
              (60 HP/s drain).
            </p>
          </div>

          <div className="war-subpanel p-3 space-y-2">
            <div className="font-semibold text-[var(--text-primary)]">Keyboard Shortcuts</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px]">
              <div>
                <span className="text-[var(--player-bright)]">Space</span> · Play / Pause replay
              </div>
              <div>
                <span className="text-[var(--player-bright)]">1 / 2</span> · Speed 1x / 2x
              </div>
              <div>
                <span className="text-[var(--player-bright)]">N</span> · Ready / Next phase
              </div>
              <div>
                <span className="text-[var(--player-bright)]">U</span> · Upgrade selected unit
              </div>
              <div>
                <span className="text-[var(--player-bright)]">R</span> · Recall unit (Plan) / Retry Year (Result)
              </div>
              <div>
                <span className="text-[var(--player-bright)]">Ctrl+Z / Y</span> · Undo / Redo
              </div>
              <div>
                <span className="text-[var(--player-bright)]">Right-Click</span> · Recall on hex
              </div>
              <div>
                <span className="text-[var(--player-bright)]">?</span> · Toggle Help / Codex
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <button
            onClick={() => {
              onClose();
              onStartTutorial();
            }}
            className="btn-secondary game-action"
          >
            Replay 6-Step Tutorial
          </button>
          <button onClick={onClose} className="btn-primary game-action">
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

interface TutorialOverlayProps {
  step: number | null;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
}

const TUTORIAL_STEPS = [
  {
    title: `1 / 6 · The ${GRID_ROWS}×${GRID_COLS} Hex Battlefield`,
    target: 'board-canvas',
    body: `Humanity deploys in the left ${BATTLEFIELD_CONFIG.zones.player.maxColumn + 1} columns and H.I.M. deploys on the right. The middle columns open to both sides when combat starts.`,
  },
  {
    title: '2 / 6 · Bench & Placement',
    target: 'left-bench',
    body: 'Drag any class from the centered Tarot Bench onto a hex, or click a class in the Bench and click an empty hex. Drag placed units to reposition them, or drag them back to the Bench (or right-click) to recall.',
  },
  {
    title: '3 / 6 · Army Size vs. Valor',
    target: 'top-budget',
    body: 'Every unit occupies 1 slot, and Army Size scales 3 → 4 → 5 → 6 → 7 across Years 1–5. Valor upgrades individual units to Elite (2V, upgraded Passive) and Master (5V total, upgraded Super).',
  },
  {
    title: '4 / 6 · 100% Free Overhauls',
    target: 'right-inspector',
    body: 'Click any deployed unit on the battlefield to enable Upgrade on the right Tarot deck, or click Recall (or right-click) to refund 100% of its Valor immediately whenever the AI adapts.',
  },
  {
    title: '5 / 6 · Adaptive GA & Shared PSO',
    target: 'phase-stepper',
    body: 'The Genetic Algorithm uses recent formations to improve the opposing squad. One shared swarm then tests class preferences for targeting, positioning, and Super timing.',
  },
  {
    title: '6 / 6 · Winning an Epoch',
    target: 'ready-cta',
    body: 'Win 3 Years before the AI to claim the Epoch. Committing an Epoch saves your battles to the AI’s training history so Epoch 2+ opens with a custom 3-unit counter-squad.',
  },
];

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  step,
  onNext,
  onPrev,
  onSkip,
}) => {
  const [spotRect, setSpotRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (step === null) {
      setSpotRect(null);
      return;
    }
    const current = TUTORIAL_STEPS[step];
    if (!current) {
      setSpotRect(null);
      return;
    }

    const measure = () => {
      const el = document.querySelector(`[data-tutorial-target="${current.target}"]`);
      if (!el) {
        setSpotRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      const pad = 6;
      setSpotRect({
        left: Math.max(0, r.left - pad),
        top: Math.max(0, r.top - pad),
        width: r.width + pad * 2,
        height: r.height + pad * 2,
      });
    };

    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [step]);

  if (step === null) return null;
  const current = TUTORIAL_STEPS[step];
  if (!current) return null;

  return (
    <>
      {/* Spotlight Cutout Backdrop */}
      {spotRect && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{ zIndex: 'var(--z-tutorial)' }}
          aria-hidden="true"
        >
          <svg className="w-full h-full">
            <defs>
              <mask id="epoch-tutorial-mask">
                <rect width="100%" height="100%" fill="white" />
                <rect
                  x={spotRect.left}
                  y={spotRect.top}
                  width={spotRect.width}
                  height={spotRect.height}
                  rx="0"
                  fill="black"
                />
              </mask>
            </defs>
            <rect
              width="100%"
              height="100%"
              fill="rgba(8, 10, 12, 0.72)"
              mask="url(#epoch-tutorial-mask)"
            />
            <rect
              x={spotRect.left}
              y={spotRect.top}
              width={spotRect.width}
              height={spotRect.height}
              rx="0"
              fill="none"
              stroke="var(--fi-human-gold-bright)"
              strokeWidth="2"
            />
          </svg>
        </div>
      )}

      {/* Tutorial Step Card */}
      <div
        role="dialog"
        aria-label="Interactive Tutorial"
        style={{ zIndex: 'calc(var(--z-tutorial) + 1)' }}
        className="fixed bottom-4 right-4 w-[396px] max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-2rem)] overflow-y-auto panel-humanity p-4 space-y-3 animate-modal"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-display text-sm font-bold tracking-wide uppercase text-[var(--fi-human-gold-bright)]">
            {current.title}
          </span>
          <button
            onClick={onSkip}
            className="btn-secondary game-action"
          >
            Skip
          </button>
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{current.body}</p>

        <div className="flex items-center justify-between pt-1">
          <button
            onClick={onPrev}
            disabled={step === 0}
            className="btn-secondary game-action"
          >
            Back
          </button>

          <div className="flex items-center gap-1.5" aria-label={`Step ${step + 1} of 6`}>
            {TUTORIAL_STEPS.map((_, idx) => (
              <span
                key={idx}
                className="w-2.5 h-1.5 transition-colors"
                style={{
                  backgroundColor:
                    idx === step
                      ? 'var(--fi-human-gold-bright)'
                      : idx < step
                        ? 'var(--fi-success)'
                        : 'var(--fi-disabled-border)',
                }}
              />
            ))}
          </div>

          <button onClick={onNext} className="btn-primary game-action">
            {step === TUTORIAL_STEPS.length - 1 ? 'Finish' : 'Next'}
          </button>
        </div>
      </div>
    </>
  );
};

interface ConfirmRestartModalProps {
  open: boolean;
  epoch: number;
  year: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmRestartModal: React.FC<ConfirmRestartModalProps> = ({
  open,
  epoch,
  year,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-[#080A0D]/85 flex items-center justify-center p-4"
      style={{ zIndex: 'var(--z-modal)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-restart-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-sm modal-panel p-5 space-y-4 animate-modal">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <h2
            id="confirm-restart-title"
            className="font-display text-sm font-bold tracking-wider uppercase text-[var(--text-primary)] inline-flex items-center gap-2"
          >
            <PixelUiIcon name="restart" size={14} />
            Restart Year?
          </h2>
          <ApprovedCloseButton onClick={onCancel} label="Cancel Restart" />
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          End the current battle for Epoch {epoch}, Year {year} and return to Army Prep to retry?
        </p>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="btn-secondary game-action"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="btn-primary game-action"
          >
            Restart
          </button>
        </div>
      </div>
    </div>
  );
};

interface ConfirmHomeModalProps {
  open: boolean;
  inLiveBattle: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmHomeModal: React.FC<ConfirmHomeModalProps> = ({
  open,
  inLiveBattle,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-[#080A0D]/85 flex items-center justify-center p-4"
      style={{ zIndex: 'var(--z-modal)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-home-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-sm modal-panel p-5 space-y-4 animate-modal">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <h2
            id="confirm-home-title"
            className="font-display text-sm font-bold tracking-wider uppercase text-[var(--text-primary)] inline-flex items-center gap-2"
          >
            <PixelUiIcon name="home" size={14} />
            Return Home?
          </h2>
          <ApprovedCloseButton onClick={onCancel} label="Cancel Return Home" />
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          {inLiveBattle
            ? 'Leave the current battle and return to the Main Menu? Your pre-battle progress is saved.'
            : 'Return to the Main Menu? Your campaign progress is saved.'}
        </p>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="btn-secondary game-action"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="btn-primary game-action"
          >
            Home
          </button>
        </div>
      </div>
    </div>
  );
};


