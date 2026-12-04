import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  Play,
  Redo2,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
  Zap,
} from 'lucide-react';
import { CLASS_DEFS, UNIT_CLASS_IDS, getUnitStatsForTier } from '../engine/classes';
import { getUpgradeCostToNextTier, setActiveBenchDragClass } from '../engine/economy';
import {
  ClassPSOProfile,
  GameSettings,
  PSOWeights,
  PlacedUnit,
  Team,
  UnitClassId,
  ValidationIssue,
} from '../engine/types';
import { HoverUnitInfo } from './HexBoardCanvas';
import { UnitShapeIcon } from './UnitShapeIcon';

interface LeftBenchPanelProps {
  layout?: 'sidebar' | 'dock';
  spaceLeft: number;
  armedBenchClass: UnitClassId | null;
  canUndo: boolean;
  canRedo: boolean;
  hasLastYearFormation: boolean;
  hasLastKnownAi: boolean;
  showLastAiOverlay: boolean;
  aiEvolutionSummary?: string | null;
  settings: GameSettings;
  collapsed?: boolean;
  isDraggingBoardUnit?: boolean;
  boardDragOverBench?: boolean;
  onToggleCollapse?: () => void;
  onArmBenchClass: (cls: UnitClassId | null) => void;
  onUndo: () => void;
  onRedo: () => void;
  onCopyLastYear: () => void;
  onAutoFill: () => void;
  onClearBoard: () => void;
  onToggleLastAiOverlay: () => void;
  onHoverBench: (info: HoverUnitInfo | null) => void;
  onToggleBoardSetting: (key: 'showCoordinates' | 'showRangeOverlay' | 'showFacingArcs') => void;
}

export const LeftBenchPanel: React.FC<LeftBenchPanelProps> = ({
  layout = 'sidebar',
  spaceLeft,
  armedBenchClass,
  canUndo,
  canRedo,
  hasLastYearFormation,
  hasLastKnownAi,
  showLastAiOverlay,
  aiEvolutionSummary,
  settings,
  collapsed = false,
  isDraggingBoardUnit = false,
  boardDragOverBench = false,
  onToggleCollapse,
  onArmBenchClass,
  onUndo,
  onRedo,
  onCopyLastYear,
  onAutoFill,
  onClearBoard,
  onToggleLastAiOverlay,
  onHoverBench,
  onToggleBoardSetting,
}) => {
  if (collapsed) {
    return (
      <aside
        data-tutorial-target="left-bench"
        className="war-panel shrink-0 flex lg:flex-col items-center justify-between p-2 gap-2 lg:w-12 transition-colors"
        style={
          boardDragOverBench
            ? { borderColor: 'var(--status-danger)', backgroundColor: 'rgba(127, 29, 29, 0.45)' }
            : isDraggingBoardUnit
              ? { borderColor: 'rgba(251, 113, 133, 0.55)' }
              : undefined
        }
      >
        <button
          onClick={onToggleCollapse}
          className="btn-icon w-8 h-8"
          aria-label="Expand Unit Bench"
          title="Expand Unit Bench"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <span className="font-display text-xs font-bold tracking-widest uppercase text-[var(--text-secondary)] lg:[writing-mode:vertical-rl] lg:rotate-180">
          {boardDragOverBench ? 'Drop Discard' : 'Unit Bench'}
        </span>
        <span className="font-mono text-[10px] text-[var(--player-bright)]">{spaceLeft} left</span>
      </aside>
    );
  }

  return (
    <aside
      data-tutorial-target="left-bench"
      className={`w-full ${layout === 'sidebar' ? 'lg:w-[292px]' : 'game-bench-dock'} war-panel p-3 flex flex-col gap-3 overflow-y-auto shrink-0 transition-colors`}
      style={
        boardDragOverBench
          ? { borderColor: 'var(--status-danger)', boxShadow: '0 0 0 1px rgba(251,113,133,0.45) inset' }
          : isDraggingBoardUnit
            ? { borderColor: 'rgba(251, 113, 133, 0.45)' }
            : undefined
      }
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2 gap-2">
        <div>
          <h2 className="font-display text-sm font-bold tracking-wider uppercase text-[var(--text-primary)]">
            Unit Bench
          </h2>
          <span className="text-[11px] text-[var(--text-muted)]">
            Drag or click to place · Drag unit here to discard
          </span>
        </div>
        {onToggleCollapse && (
          <button
            onClick={onToggleCollapse}
            className="btn-icon"
            aria-label="Collapse Unit Bench"
            title="Collapse Unit Bench"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
      </div>

      {isDraggingBoardUnit && (
        <div
          className="px-2.5 py-2 rounded-[var(--radius-md)] border border-dashed flex items-center gap-2 text-[11px] font-semibold transition-colors"
          style={{
            backgroundColor: boardDragOverBench
              ? 'rgba(159, 18, 57, 0.35)'
              : 'rgba(15, 23, 42, 0.72)',
            borderColor: boardDragOverBench ? '#FB7185' : 'rgba(251, 113, 133, 0.55)',
            color: boardDragOverBench ? '#FECDD3' : '#FDA4AF',
          }}
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" />
          <span>
            {boardDragOverBench
              ? 'Release to discard unit (100% Valor refund)'
              : 'Drag unit here to discard (100% refund)'}
          </span>
        </div>
      )}

      {/* 5 Symmetrical Unit Cards */}
      <div className={`bench-unit-list ${layout === 'dock' ? 'grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2' : 'space-y-1.5'}`}>
        {UNIT_CLASS_IDS.map((cls) => {
          const def = CLASS_DEFS[cls];
          const armed = armedBenchClass === cls;
          const fits = def.space <= spaceLeft;

          return (
            <div
              key={cls}
              role="button"
              tabIndex={0}
              aria-pressed={armed}
              draggable
              onDragStart={(e) => {
                setActiveBenchDragClass(cls);
                e.dataTransfer.effectAllowed = 'copy';
                try {
                  e.dataTransfer.setData('text/plain', cls);
                  e.dataTransfer.setData('application/epoch-class', cls);
                  e.dataTransfer.setData('text', cls);
                } catch {
                  // Fall back cleanly to activeBenchDragClass
                }
              }}
              onDragEnd={() => {
                setActiveBenchDragClass(null);
              }}
              onClick={() => onArmBenchClass(armed ? null : cls)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onArmBenchClass(armed ? null : cls);
                }
              }}
              onMouseEnter={(e) =>
                onHoverBench({
                  team: 'player',
                  classId: cls,
                  tier: 1,
                  q: 0,
                  r: 3,
                  screenX: e.clientX,
                  screenY: e.clientY,
                })
              }
              onMouseLeave={() => onHoverBench(null)}
              className="bench-unit-card group flex items-center justify-between gap-2.5 p-2 rounded-[var(--radius-md)] border transition-all cursor-pointer select-none"
              style={{
                backgroundColor: armed ? 'var(--player-soft)' : 'var(--bg-subpanel)',
                borderColor: armed ? 'var(--player-bright)' : 'var(--border-subtle)',
                opacity: fits ? 1 : 0.62,
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <UnitShapeIcon
                  classId={cls}
                  team="player"
                  size={32}
                  colorBlindMode={settings.colorBlindMode}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {def.playerName}
                    </span>
                    <span className="text-[10px] font-mono text-[var(--text-muted)]">
                      {def.role}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] truncate">
                    P: <span className="text-[var(--player-bright)]">{def.passiveName.player}</span>
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] truncate">
                    S: <span className="text-[var(--gold)]">{def.superName.player}</span> ·{' '}
                    <span className="font-mono">{def.energyCost} Mana</span>
                  </div>
                </div>
              </div>

              <div className="text-right font-mono text-[11px] tabular-nums shrink-0">
                <div
                  className="font-semibold"
                  style={{ color: fits ? 'var(--player-bright)' : 'var(--status-danger)' }}
                >
                  {def.space} Slot
                </div>
                <div className="text-[var(--text-secondary)]">
                  {def.hp}HP · {def.atk}A
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">RNG {def.range}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* AI Evolution Diff Chip (when prior year AI data exists) */}
      {aiEvolutionSummary && (
        <div className="war-subpanel px-2.5 py-2 border border-[var(--ai-border)] space-y-0.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ai-bright)]">
            <Sparkles className="w-3 h-3 shrink-0" />
            AI evolved since last Year
          </div>
          <div className="font-mono text-[10px] text-[var(--text-secondary)] leading-snug">
            {aiEvolutionSummary}
          </div>
        </div>
      )}

      {/* Board Actions */}
      <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
        <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
          Board Actions
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="btn-secondary px-2.5 py-1.5 text-xs"
            title="Undo last board edit (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="btn-secondary px-2.5 py-1.5 text-xs"
            title="Redo board edit (Ctrl+Y)"
          >
            <Redo2 className="w-3.5 h-3.5" />
            Redo
          </button>
          <button
            onClick={onAutoFill}
            className="btn-secondary px-2.5 py-1.5 text-xs"
            title="Auto-place a balanced formation within Army Size & Valor"
          >
            <Wand2 className="w-3.5 h-3.5 text-[var(--player-bright)]" />
            Auto-fill
          </button>
          <button
            onClick={onCopyLastYear}
            disabled={!hasLastYearFormation}
            className="btn-secondary px-2.5 py-1.5 text-xs"
            title="Restore your deployed squad from the previous Year"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Last
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={onClearBoard}
            className="btn-secondary px-2.5 py-1.5 text-xs hover:border-rose-500/50 hover:text-rose-300"
            title="Remove all units (100% Valor refunded)"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
          <button
            onClick={onToggleLastAiOverlay}
            disabled={!hasLastKnownAi}
            aria-pressed={showLastAiOverlay}
            className="btn-secondary px-2.5 py-1.5 text-xs"
            style={
              showLastAiOverlay && hasLastKnownAi
                ? {
                    backgroundColor: 'var(--ai-soft)',
                    borderColor: 'var(--ai-border)',
                    color: 'var(--ai-bright)',
                  }
                : undefined
            }
            title="Toggle AI's previous Year formation overlay on the top rows"
          >
            {showLastAiOverlay ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            Last AI
          </button>
        </div>
      </div>

      {/* Hex Overlays */}
      <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
        <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
          Hex Overlays
        </div>
        <div className="grid grid-cols-3 gap-1">
          <button
            onClick={() => onToggleBoardSetting('showCoordinates')}
            aria-pressed={settings.showCoordinates}
            className="px-2 py-1 text-[11px] rounded-[4px] border transition-colors whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: settings.showCoordinates ? 'var(--player-soft)' : 'var(--bg-subpanel)',
              borderColor: settings.showCoordinates ? 'var(--player-border)' : 'var(--border-subtle)',
              color: settings.showCoordinates ? 'var(--player-bright)' : 'var(--text-muted)',
            }}
          >
            Coords
          </button>
          <button
            onClick={() => onToggleBoardSetting('showRangeOverlay')}
            aria-pressed={settings.showRangeOverlay}
            className="px-2 py-1 text-[11px] rounded-[4px] border transition-colors whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: settings.showRangeOverlay ? 'var(--player-soft)' : 'var(--bg-subpanel)',
              borderColor: settings.showRangeOverlay ? 'var(--player-border)' : 'var(--border-subtle)',
              color: settings.showRangeOverlay ? 'var(--player-bright)' : 'var(--text-muted)',
            }}
          >
            Range
          </button>
          <button
            onClick={() => onToggleBoardSetting('showFacingArcs')}
            aria-pressed={settings.showFacingArcs}
            className="px-2 py-1 text-[11px] rounded-[4px] border transition-colors whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: settings.showFacingArcs ? 'var(--player-soft)' : 'var(--bg-subpanel)',
              borderColor: settings.showFacingArcs ? 'var(--player-border)' : 'var(--border-subtle)',
              color: settings.showFacingArcs ? 'var(--player-bright)' : 'var(--text-muted)',
            }}
          >
            Arcs
          </button>
        </div>
      </div>
    </aside>
  );
};

interface RightInspectorPanelProps {
  selectedUnit: PlacedUnit | null;
  selectedAiUnit?: PlacedUnit | null;
  firstTargetInfo?: {
    targetName: string;
    targetTeam: Team;
    targetCoords: string;
    hasBlink: boolean;
  } | null;
  availableValor: number;
  validationIssues: ValidationIssue[];
  autoTunePlayer: boolean;
  playerWeights: ClassPSOProfile;
  colorBlindMode: boolean;
  isYear5Overclock: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onUpgradeUnit: (unitId: string) => void;
  onRecallUnit: (unitId: string) => void;
  onToggleAutoTune: (val: boolean) => void;
  onChangeManualWeight: (cls: UnitClassId, key: keyof PSOWeights, value: number) => void;
  onReady: () => void;
}

export const RightInspectorPanel: React.FC<RightInspectorPanelProps> = ({
  selectedUnit,
  selectedAiUnit = null,
  firstTargetInfo = null,
  availableValor,
  validationIssues,
  autoTunePlayer,
  playerWeights,
  colorBlindMode,
  isYear5Overclock,
  collapsed = false,
  onToggleCollapse,
  onUpgradeUnit,
  onRecallUnit,
  onToggleAutoTune,
  onChangeManualWeight,
  onReady,
}) => {
  const [manualClassTab, setManualClassTab] = useState<UnitClassId>('knight');

  const isValid = validationIssues.length === 0;
  const readyTooltip = isValid
    ? 'Lock formation and begin AI preparation (N)'
    : validationIssues.map((i) => i.message).join(' · ');

  const inspectedUnit = selectedUnit ?? selectedAiUnit;
  const inspectedTeam: Team = selectedUnit ? 'player' : 'ai';
  const selDef = inspectedUnit ? CLASS_DEFS[inspectedUnit.classId] : null;
  const selStats = inspectedUnit ? getUnitStatsForTier(inspectedUnit.classId, inspectedUnit.tier) : null;
  const upgradeCost = selectedUnit ? getUpgradeCostToNextTier(selectedUnit.tier) : 0;
  const canUpgrade = selectedUnit ? selectedUnit.tier < 3 && availableValor >= upgradeCost : false;

  const activeSliderClass = selectedUnit ? selectedUnit.classId : manualClassTab;
  const activeWeights = playerWeights[activeSliderClass];
  const manualWeightSliders: Record<UnitClassId, { key: keyof PSOWeights; label: string }[]> = {
    knight: [{key:'w_allyProtection',label:'Ally protection'},{key:'w_engagement',label:'Engagement'},{key:'p_shield',label:'Shield selectivity'}],
    barbarian: [{key:'w_cluster',label:'Enemy clusters'},{key:'w_nearest',label:'Nearest target'},{key:'p_cleave',label:'Cleave selectivity'}],
    assassin: [{key:'w_execute',label:'Execution priority'},{key:'w_backline',label:'Backline priority'},{key:'p_shadowSlash',label:'Shadow Slash selectivity'}],
    archer: [{key:'w_effectiveDamage',label:'Effective damage'},{key:'d_kite',label:'Kiting distance'},{key:'p_volley',label:'Volley selectivity'}],
    mage: [{key:'w_splash',label:'Splash value'},{key:'d_kite',label:'Kiting distance'},{key:'p_freeze',label:'Glacial Nova selectivity'}],
  };

  if (collapsed) {
    return (
      <aside
        data-tutorial-target="right-inspector"
        className="war-panel shrink-0 flex lg:flex-col items-center justify-between p-2 gap-2 lg:w-14"
      >
        <button
          onClick={onToggleCollapse}
          className="btn-icon w-8 h-8"
          aria-label="Expand Unit Inspector"
          title="Expand Unit Inspector"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="font-display text-xs font-bold tracking-widest uppercase text-[var(--text-secondary)] lg:[writing-mode:vertical-rl]">
          Inspector
        </span>
        <button
          data-tutorial-target="ready-cta"
          onClick={onReady}
          disabled={!isValid}
          title={readyTooltip}
          aria-label="Ready for Battle"
          className="btn-primary w-9 h-9 p-0"
        >
          <Play className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      data-tutorial-target="right-inspector"
      className="w-full lg:w-[320px] war-panel p-3 flex flex-col gap-3 overflow-y-auto shrink-0"
    >
      {isYear5Overclock && (
        <div
          className="rounded-[var(--radius-md)] px-3 py-2 text-xs border"
          style={{
            backgroundColor: 'var(--status-overclock-soft)',
            borderColor: 'rgba(255, 122, 69, 0.45)',
          }}
        >
          <div className="flex items-center gap-1.5 font-semibold text-[#FFA77F]">
            <Zap className="w-3.5 h-3.5 shrink-0" />
            Year 5 · Singularity Overclock
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
            Both teams gain +1 Mana every 2.0s during combat.
          </div>
        </div>
      )}

      {/* Validation Warnings */}
      {validationIssues.length > 0 && (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] p-2.5 space-y-1 border"
          style={{
            backgroundColor: 'var(--status-danger-soft)',
            borderColor: 'rgba(244, 63, 94, 0.42)',
          }}
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FDA4AF]">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Formation Warning
          </div>
          {validationIssues.map((issue, idx) => (
            <div key={idx} className="text-xs text-[#FECDD3]">
              {issue.message}
            </div>
          ))}
        </div>
      )}

      {/* Selected Unit Inspector */}
      <div className="war-subpanel p-3 space-y-2.5">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
          <h3 className="font-display text-sm font-bold tracking-wider uppercase text-[var(--text-primary)]">
            Unit Inspector
          </h3>
          <div className="flex items-center gap-2">
            {inspectedUnit && (
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                ({inspectedUnit.q},{inspectedUnit.r})
              </span>
            )}
            {onToggleCollapse && (
              <button
                onClick={onToggleCollapse}
                className="btn-icon p-1"
                aria-label="Collapse Inspector"
                title="Collapse Inspector"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {inspectedUnit && selDef && selStats ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <UnitShapeIcon
                classId={inspectedUnit.classId}
                team={inspectedTeam}
                tier={inspectedUnit.tier}
                size={38}
                colorBlindMode={colorBlindMode}
              />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <span
                    style={{
                      color:
                        inspectedTeam === 'ai' ? 'var(--ai-bright)' : 'var(--text-primary)',
                    }}
                  >
                    {inspectedTeam === 'player' ? selDef.playerName : selDef.aiName}
                  </span>
                  <span
                    className="font-mono text-[11px] font-bold"
                    style={{
                      color: inspectedUnit.tier >= 2 ? 'var(--gold)' : 'var(--text-secondary)',
                    }}
                  >
                    T{inspectedUnit.tier}
                  </span>
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  {selDef.role} · {selDef.space} Slot · {selDef.moveSpeed} Hex/s
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {selDef.tags.map((tag) => (
                    <span key={tag} className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-[var(--text-secondary)]">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* First Target Readout */}
            {firstTargetInfo && (
              <div className="bg-slate-950/80 border border-rose-500/40 rounded-[var(--radius-sm)] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-wider text-rose-300">
                  <Crosshair className="w-3.5 h-3.5 shrink-0" />
                  First Target
                </span>
                <span
                  className="font-semibold truncate"
                  style={{
                    color:
                      firstTargetInfo.targetTeam === 'ai'
                        ? 'var(--ai-bright)'
                        : 'var(--player-bright)',
                  }}
                >
                  {firstTargetInfo.targetName}{' '}
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {firstTargetInfo.targetCoords}
                    {firstTargetInfo.hasBlink ? ' · Blink' : ''}
                  </span>
                </span>
              </div>
            )}

            {/* Stat Matrix */}
            <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px] tabular-nums bg-slate-950/75 border border-[var(--border-subtle)] rounded-[var(--radius-sm)] p-2">
              <div>
                <span className="text-[var(--text-muted)]">HP </span>
                <span className="font-semibold">{selStats.hp}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">ATK </span>
                <span className="font-semibold">{selStats.atk}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">DEF </span>
                <span className="font-semibold">{selStats.def}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">SPD </span>
                <span className="font-semibold">{selStats.atkSpeed}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">RNG </span>
                <span className="font-semibold">{selStats.range}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">CRIT </span>
                <span className="font-semibold">{Math.round(selStats.critRate * 100)}%</span>
              </div>
            </div>

            {/* Passive & Super Breakdown */}
            <div className="space-y-1.5 text-[11px]">
              <div className="bg-slate-950/70 border border-[var(--border-subtle)] rounded-[var(--radius-sm)] p-2 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--player-bright)]">
                    Passive ·{' '}
                    {inspectedTeam === 'player'
                      ? selDef.passiveName.player
                      : selDef.passiveName.ai}
                  </span>
                  <span
                    className="font-mono text-[10px]"
                    style={{
                      color: inspectedUnit.tier >= 2 ? 'var(--gold)' : 'var(--status-ok)',
                    }}
                  >
                    {inspectedUnit.tier >= 2 ? 'T1 + T2 Active' : 'T1 Active'}
                  </span>
                </div>
                <p className="text-[var(--text-secondary)] leading-snug">{selDef.passiveTier1}</p>
                <p
                  className="leading-snug"
                  style={{
                    color: inspectedUnit.tier >= 2 ? 'var(--gold)' : 'var(--text-muted)',
                  }}
                >
                  {inspectedUnit.tier >= 2 ? 'Unlocked: ' : 'Tier 2 (2V): '}
                  {selDef.passiveTier2}
                </p>
              </div>

              <div className="bg-slate-950/70 border border-[var(--border-subtle)] rounded-[var(--radius-sm)] p-2 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--gold)]">
                    Super ·{' '}
                    {inspectedTeam === 'player' ? selDef.superName.player : selDef.superName.ai}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                    {selDef.energyCost} Mana · {inspectedUnit.tier >= 3 ? 'T3 Active' : 'T1 Base'}
                  </span>
                </div>
                <p className="text-[var(--text-secondary)] leading-snug">{selDef.superTier1}</p>
                <p
                  className="leading-snug"
                  style={{
                    color: inspectedUnit.tier >= 3 ? 'var(--gold)' : 'var(--text-muted)',
                  }}
                >
                  {inspectedUnit.tier >= 3 ? 'Unlocked: ' : 'Tier 3 (5V total): '}
                  {selDef.superTier3}
                </p>
              </div>
            </div>

            {/* Upgrade & Recall Actions (Player units only) */}
            {selectedUnit ? (
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  onClick={() => onUpgradeUnit(selectedUnit.id)}
                  disabled={!canUpgrade}
                  title={
                    selectedUnit.tier >= 3
                      ? 'Already Tier 3 (Max)'
                      : availableValor < upgradeCost
                        ? `Not enough Valor for Tier ${selectedUnit.tier + 1} (needs ${upgradeCost})`
                        : `Upgrade to Tier ${selectedUnit.tier + 1} (U)`
                  }
                  className="btn-gold px-2.5 py-2 text-xs whitespace-nowrap"
                >
                  <ArrowUpCircle className="w-3.5 h-3.5" />
                  {selectedUnit.tier >= 3 ? 'Max Tier' : `Upgrade (${upgradeCost}V)`}
                </button>

                <button
                  onClick={() => onRecallUnit(selectedUnit.id)}
                  title="Recall unit for 100% Valor refund (R or Delete)"
                  className="btn-secondary px-2.5 py-2 text-xs whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Recall (100%)
                </button>
              </div>
            ) : (
              <div className="text-[11px] font-mono text-[var(--text-muted)] pt-0.5 text-center">
                Previous AI Squad Unit · Read-only preview
              </div>
            )}
          </div>
        ) : (
          <div className="text-xs text-[var(--text-secondary)] py-2 leading-relaxed">
            Click any Player or AI unit on the hex board to inspect stats and preview which enemy
            unit it will target first.
          </div>
        )}
      </div>

      {/* Dual-PSO Auto-Tune & Manual Behavioral Weights */}
      <div className="war-subpanel p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Auto-tune my units (PSO)
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {autoTunePlayer ? 'Swarm optimizes targeting & kite' : 'Manual per-class weights'}
            </div>
          </div>
          <button
            onClick={() => onToggleAutoTune(!autoTunePlayer)}
            aria-pressed={autoTunePlayer}
            className="px-2.5 py-1 text-xs font-mono font-bold rounded-[4px] border transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: autoTunePlayer ? 'var(--player-soft)' : 'var(--bg-base)',
              borderColor: autoTunePlayer ? 'var(--player-bright)' : 'var(--border-strong)',
              color: autoTunePlayer ? 'var(--player-bright)' : 'var(--text-secondary)',
            }}
          >
            {autoTunePlayer ? 'ON' : 'OFF'}
          </button>
        </div>

        {!autoTunePlayer && (
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
            {!selectedUnit && (
              <div className="flex items-center gap-1 flex-wrap">
                {UNIT_CLASS_IDS.map((cls) => (
                  <button
                    key={cls}
                    onClick={() => setManualClassTab(cls)}
                    className="px-2 py-0.5 text-[11px] rounded-[4px] border transition-colors whitespace-nowrap cursor-pointer"
                    style={{
                      backgroundColor:
                        manualClassTab === cls ? 'var(--player-soft)' : 'var(--bg-base)',
                      borderColor:
                        manualClassTab === cls ? 'var(--player-border)' : 'var(--border-subtle)',
                      color:
                        manualClassTab === cls ? 'var(--player-bright)' : 'var(--text-muted)',
                    }}
                  >
                    {CLASS_DEFS[cls].playerName}
                  </button>
                ))}
              </div>
            )}

            {manualWeightSliders[activeSliderClass].map((item) => (
              <label key={item.key} className="block space-y-0.5">
                <div className="flex justify-between text-[11px] font-mono tabular-nums">
                  <span className="text-[var(--text-secondary)]">{item.label}</span>
                  <span className="text-[var(--player-bright)]">
                    {(activeWeights[item.key] ?? 0.5).toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={activeWeights[item.key] ?? 0.5}
                  onChange={(e) =>
                    onChangeManualWeight(activeSliderClass, item.key, parseFloat(e.target.value))
                  }
                  className="war-slider"
                />
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Prominent Ready CTA */}
      <div className="mt-auto pt-1 space-y-1.5" data-tutorial-target="ready-cta">
        <button
          onClick={onReady}
          disabled={!isValid}
          title={readyTooltip}
          className="btn-primary w-full px-4 py-2.5 text-sm font-display tracking-wide uppercase"
        >
          <Play className="w-4 h-4" />
          Ready for Battle
        </button>
        {!isValid && (
          <div className="text-[11px] text-[#FDA4AF] text-center">
            {validationIssues[0]?.message}
          </div>
        )}
      </div>
    </aside>
  );
};
