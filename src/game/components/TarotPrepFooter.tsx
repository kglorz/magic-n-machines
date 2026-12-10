import React, { useEffect, useRef, useState } from 'react';
import { CLASS_DEFS, getTierDisplayName } from '../engine/classes';
import { getUpgradeCostToNextTier } from '../engine/economy';
import type { PlacedUnit, Tier, UnitClassId, ValidationIssue } from '../engine/types';
import { ValorIcon } from './ApprovedAssetIcons';
import type { HoverUnitInfo } from './HexBoardCanvas';
import { PixelUiIcon } from './PixelUiIcons';
import { SpriteBench, type BenchDiscardEvent } from './SpriteBench';

export type ArmyPresetId = 'auto' | 'last_year' | 'vanguard' | 'arcane';

interface TarotPrepFooterProps {
  spaceCap: number;
  usedSpace: number;
  availableValor: number;
  armedBenchClass: UnitClassId | null;
  selectedUnit: PlacedUnit | null;
  isDraggingBoardUnit: boolean;
  boardDragOverBench: boolean;
  discardEvent?: BenchDiscardEvent | null;
  onDiscardComplete?: (key: number) => void;
  planToast?: string | null;
  valorPulseKey?: number;
  hasLastYearFormation: boolean;
  hasUnits: boolean;
  validationIssues: ValidationIssue[];
  onArmBenchClass: (cls: UnitClassId | null) => void;
  onBenchDragPointerChange: (pointerId: number | null) => void;
  onBenchDrop: (classId: UnitClassId, clientX: number, clientY: number) => void;
  onHoverBench: (info: HoverUnitInfo | null) => void;
  onSelectPreset: (preset: ArmyPresetId) => void;
  onClearBoard: () => void;
  onUpgradeUnit: (unitId: string) => void;
  onReady: () => void;
}

export const TarotPrepFooter: React.FC<TarotPrepFooterProps> = ({
  spaceCap,
  usedSpace,
  availableValor,
  armedBenchClass,
  selectedUnit,
  isDraggingBoardUnit,
  boardDragOverBench,
  discardEvent = null,
  onDiscardComplete,
  planToast = null,
  valorPulseKey = 0,
  hasLastYearFormation,
  hasUnits,
  validationIssues,
  onArmBenchClass,
  onBenchDragPointerChange,
  onBenchDrop,
  onHoverBench,
  onSelectPreset,
  onClearBoard,
  onUpgradeUnit,
  onReady,
}) => {
  const [presetOpen, setPresetOpen] = useState(false);
  const presetWrapRef = useRef<HTMLDivElement>(null);
  const valorCounterRef = useRef<HTMLDivElement>(null);

  const spaceLeft = spaceCap - usedSpace;
  const overSpace = spaceLeft < 0;

  const upgradeCost = selectedUnit ? getUpgradeCostToNextTier(selectedUnit.tier) : 0;
  const isMaxTier = Boolean(selectedUnit && selectedUnit.tier >= 3);
  const canUpgradeSelected = Boolean(
    selectedUnit && upgradeCost > 0 && availableValor >= upgradeCost
  );

  const selectedTierName = selectedUnit
    ? getTierDisplayName(selectedUnit.tier, 'player')
    : null;
  const nextTier =
    selectedUnit && selectedUnit.tier < 3
      ? ((selectedUnit.tier + 1) as Tier)
      : null;
  const nextTierName = nextTier ? getTierDisplayName(nextTier, 'player') : null;
  const selectedLabel = selectedUnit
    ? `${selectedTierName} ${CLASS_DEFS[selectedUnit.classId].playerName}`
    : null;

  const issues = validationIssues.map((issue) =>
    issue.code === 'OVER_SPACE'
      ? `Remove ${-spaceLeft} Space to fight.`
      : issue.message
  );

  useEffect(() => {
    if (valorPulseKey <= 0) return;
    const el = valorCounterRef.current;
    if (!el || typeof el.animate !== 'function') return;
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    el.animate(
      [
        { transform: 'translateY(-2px) scale(1)', filter: 'brightness(1)' },
        { transform: 'translateY(-4px) scale(1.1)', filter: 'brightness(1.35)' },
        { transform: 'translateY(-2px) scale(1)', filter: 'brightness(1)' },
      ],
      { duration: 190, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
    );
  }, [valorPulseKey]);

  useEffect(() => {
    if (!presetOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        presetWrapRef.current &&
        !presetWrapRef.current.contains(e.target as Node)
      ) {
        setPresetOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresetOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [presetOpen]);

  const upgradeTitle = !selectedUnit
    ? 'Click a deployed unit on the battlefield to upgrade it (Elite / Master)'
    : isMaxTier
      ? `${selectedLabel} is already Max Tier (${selectedTierName})`
      : !canUpgradeSelected
        ? `Needs ${upgradeCost} Valor to upgrade ${selectedLabel} to ${nextTierName}`
        : `Upgrade ${selectedLabel} to ${nextTierName} (${upgradeCost} Valor)`;

  const showNoticeStack = Boolean(
    planToast || isDraggingBoardUnit || issues.length > 0
  );

  return (
    <div className="tarot-footer-anchor pointer-events-none">
      <section
        aria-label="Army Preparation Tarot Table"
        className="tarot-table pointer-events-auto"
      >
        {/* LEFT TAROT WING: Staggered Preset + Clear All */}
        <div className="tarot-wing tarot-wing-left">
          <div className="tarot-left-cluster">
            <div className="tarot-left-cards">
              <div ref={presetWrapRef} className="relative">
                {presetOpen && (
                  <div
                    role="menu"
                    aria-label="Army Presets"
                    className="tarot-preset-popover"
                  >
                    <div className="tarot-preset-heading">Choose Army Preset</div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectPreset('auto');
                        setPresetOpen(false);
                      }}
                    >
                      <PixelUiIcon name="wand" size={12} />
                      <span>Balanced Squad</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!hasLastYearFormation}
                      onClick={() => {
                        onSelectPreset('last_year');
                        setPresetOpen(false);
                      }}
                    >
                      <PixelUiIcon name="history" size={12} />
                      <span>Last Year&apos;s Squad</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectPreset('vanguard');
                        setPresetOpen(false);
                      }}
                    >
                      <PixelUiIcon name="shield" size={12} />
                      <span>Iron Vanguard</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectPreset('arcane');
                        setPresetOpen(false);
                      }}
                    >
                      <PixelUiIcon name="sparkles" size={12} />
                      <span>Arcane Volley</span>
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  className="tarot-card-btn is-preset"
                  aria-expanded={presetOpen}
                  aria-haspopup="menu"
                  onClick={() => setPresetOpen((o) => !o)}
                  title="Choose an army preset formation"
                >
                  <PixelUiIcon name="wand" size={14} className="tarot-card-icon" />
                  <span>Army Preset</span>
                </button>
              </div>

              <button
                type="button"
                className="tarot-card-btn is-clear"
                onClick={onClearBoard}
                disabled={!hasUnits}
                title="Clear all units and refund 100% Valor"
              >
                <PixelUiIcon name="trash" size={14} className="tarot-card-icon" />
                <span>Clear All</span>
              </button>
            </div>
          </div>
        </div>

        {/* CENTER TAROT ALTAR: Compact Sprite Bench + Top-Mounted Notices */}
        <div
          className="tarot-center-altar"
          data-tutorial-target="left-bench"
          data-recalling={boardDragOverBench}
        >
          {showNoticeStack && (
            <div className="tarot-bench-notices">
              {planToast && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mm-toast tarot-bench-toast text-[var(--fi-text-primary)] text-xs font-medium px-3 py-1"
                >
                  {planToast}
                </div>
              )}
              {isDraggingBoardUnit && (
                <div className="tarot-recall-ribbon">
                  {boardDragOverBench
                    ? 'Release to recall (+100% Valor)'
                    : 'Drop on bench to recall'}
                </div>
              )}
              {issues.length > 0 && (
                <div className="tarot-validation-tip" role="status" aria-live="polite">
                  {issues[0]}
                </div>
              )}
            </div>
          )}
          <SpriteBench
            spaceLeft={spaceLeft}
            armedBenchClass={armedBenchClass}
            isDraggingBoardUnit={isDraggingBoardUnit}
            boardDragOverBench={boardDragOverBench}
            discardEvent={discardEvent}
            onDiscardComplete={onDiscardComplete}
            onArmBenchClass={onArmBenchClass}
            onDragPointerChange={onBenchDragPointerChange}
            onDropUnit={onBenchDrop}
            onHoverBench={onHoverBench}
          />
        </div>

        {/* RIGHT TAROT WING: Valor Counter, Space Counter, Board-Driven Upgrade, Ready Seal */}
        <div className="tarot-wing tarot-wing-right">
          <div className="tarot-right-cluster">
            <div className="tarot-counters-row" data-tutorial-target="top-budget">
              <div
                ref={valorCounterRef}
                data-valor-counter="true"
                className="tarot-counter-plaque is-valor"
                data-over={availableValor < 0}
                title={`${availableValor} Valor available for Elite & Master upgrades`}
              >
                <span className="tarot-plaque-label">
                  <ValorIcon size={15} />
                  Valor
                </span>
                <strong className="tarot-plaque-value tabular-nums">
                  {String(availableValor).padStart(2, '0')}
                </strong>
              </div>

              <div
                className="tarot-counter-plaque"
                data-over={overSpace}
                title={
                  overSpace
                    ? `Over Army Space by ${-spaceLeft}`
                    : `${spaceLeft} Army Space remaining`
                }
              >
                <span className="tarot-plaque-label">
                  <PixelUiIcon name="army" size={12} />
                  Space
                </span>
                <strong className="tarot-plaque-value tabular-nums">
                  {usedSpace}/{spaceCap}
                </strong>
              </div>
            </div>

            <div className="tarot-right-actions">
              <div className="tarot-upgrade-group" data-tutorial-target="right-inspector">
                <button
                  type="button"
                  className={`tarot-card-btn is-upgrade ${
                    canUpgradeSelected ? 'is-ready' : ''
                  }`}
                  disabled={!canUpgradeSelected}
                  onClick={() => {
                    if (selectedUnit) onUpgradeUnit(selectedUnit.id);
                  }}
                  title={upgradeTitle}
                >
                  <PixelUiIcon name="arrowUp" size={14} className="tarot-card-icon" />
                  <span>
                    {!selectedUnit
                      ? 'Upgrade'
                      : isMaxTier
                        ? 'Max (Master)'
                        : `${nextTierName} · ${upgradeCost}V`}
                  </span>
                </button>
              </div>

              <div className="relative">
                <button
                  type="button"
                  className="tarot-card-btn is-battle"
                  aria-label="Ready for Battle"
                  data-tutorial-target="ready-cta"
                  title={issues.join(' · ') || 'Ready for Battle (N)'}
                  disabled={issues.length > 0}
                  onClick={onReady}
                >
                  <PixelUiIcon name="swords" size={15} className="tarot-card-icon" />
                  <span>Battle</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
