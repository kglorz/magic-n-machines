import { useState } from 'react';
import { BarChart3, BookOpen, ChevronDown, CircleHelp, Eye, EyeOff, Menu, Settings, Wand2 } from 'lucide-react';
import { CLASS_DEFS, UNIT_CLASS_IDS, getTierDisplayName, getUnitStatsForTier } from '../engine/classes';
import { getUpgradeCostToNextTier } from '../engine/economy';
import { axialToOffset } from '../engine/hex';
import type { ClassPSOProfile, GameSettings, PSOWeights, PlacedUnit, Team, UnitClassId, ValidationIssue } from '../engine/types';
import {
  ApprovedSynergyIcon,
  FactionEmblemIcon,
  HimCrestIcon,
  SplitLogoIcon,
  TierRankIcon,
  ValorIcon,
} from './ApprovedAssetIcons';
import type { HoverUnitInfo } from './HexBoardCanvas';
import { SpriteBench } from './SpriteBench';
import { UnitPortrait } from './UnitPortrait';

type BoardSetting = 'showCoordinates' | 'showRangeOverlay' | 'showFacingArcs';

interface ArmyPrepHudProps {
  epoch: number;
  year: number;
  usedSpace: number;
  spaceCap: number;
  availableValor: number;
  onGoTitle: () => void;
  onOpenSettings: () => void;
  onOpenBalance: () => void;
  onOpenHelp: () => void;
  onReplayTutorial: () => void;
}

export function ArmyPrepHud(props: ArmyPrepHudProps) {
  const spaceLeft = props.spaceCap - props.usedSpace;
  return (
    <header className="prep-topbar" data-tutorial-target="phase-stepper">
      <div className="prep-identity">
        <button onClick={props.onGoTitle} aria-label="Return to main menu" title="Return to main menu" className="inline-flex items-center gap-1.5">
          <SplitLogoIcon variant="icon_16" size={16} decorative />
          <span>M&amp;M</span>
        </button>
      </div>
      <div className="prep-campaign">
        <span>Epoch {String(props.epoch).padStart(2, '0')}</span>
        <span aria-hidden="true">·</span>
        <span>Year {String(props.year).padStart(2, '0')}</span>
      </div>
      <div className="prep-topbar-right">
        <div className="prep-budgets" data-tutorial-target="top-budget">
          <div className="prep-budget" data-over={spaceLeft < 0} title={spaceLeft < 0 ? 'Over capacity' : spaceLeft > 0 ? `${spaceLeft} space left` : 'At capacity'}>
            <span className="prep-label">Space</span>
            <div className="prep-space">
              <strong>{props.usedSpace}/{props.spaceCap}</strong>
              <meter aria-label="Army space used" min={0} max={props.spaceCap} value={Math.min(props.usedSpace, props.spaceCap)} />
            </div>
          </div>
          <div className="prep-budget prep-valor" data-over={props.availableValor < 0}>
            <span className="prep-label">Valor</span>
            <strong><ValorIcon size={14} />{String(props.availableValor).padStart(2, '0')}</strong>
          </div>
        </div>
        <details className="prep-utility">
          <summary aria-label="Game menu" title="Game menu"><Menu size={16} /></summary>
          <div className="prep-utility-menu">
            {([
              [Settings, 'Settings', props.onOpenSettings],
              [BarChart3, 'Balance report', props.onOpenBalance],
              [BookOpen, 'Codex', props.onOpenHelp],
              [CircleHelp, 'Replay tutorial', props.onReplayTutorial],
            ] as const).map(([Icon, label, action]) => (
              <button key={label} onClick={(event) => {
                event.currentTarget.closest('details')?.removeAttribute('open');
                action();
              }}>
                <Icon size={14} />{label}
              </button>
            ))}
          </div>
        </details>
      </div>
    </header>
  );
}

interface PrepBoardHeadProps {
  lastAiCount: number;
  showLastAiOverlay: boolean;
  aiEvolutionSummary: string | null;
  settings: GameSettings;
  onToggleLastAiOverlay: () => void;
  onToggleSetting: (key: BoardSetting) => void;
}

export function PrepBoardHead({
  lastAiCount, showLastAiOverlay, aiEvolutionSummary, settings, onToggleLastAiOverlay, onToggleSetting,
}: PrepBoardHeadProps) {
  const overlayOn = lastAiCount > 0 && showLastAiOverlay;
  return (
    <div className="prep-board-head prep-label">
      <div className="prep-board-head-left">
        <button
          className="prep-overlay-toggle"
          type="button"
          aria-pressed={overlayOn}
          disabled={lastAiCount === 0}
          title={lastAiCount === 0 ? 'Previous enemy formation appears after the first battle' : aiEvolutionSummary ?? 'Toggle previous enemy formation'}
          onClick={onToggleLastAiOverlay}
        >
          <FactionEmblemIcon faction="machines" variant="badge_16" size={13} />
          {overlayOn ? <Eye size={12} /> : <EyeOff size={12} />}
          Last Year’s Enemy{lastAiCount > 0 && ` · ${lastAiCount}`}
        </button>
        <span className="prep-zone-key"><i aria-hidden="true" /> Deployment zone</span>
      </div>
      <div className="prep-view-controls" aria-label="Battlefield overlays">
        {([
          ['showCoordinates', 'Coords', 'Show hex coordinates'],
          ['showRangeOverlay', 'Range', 'Show basic attack range and Archer barrage preview'],
          ['showFacingArcs', 'Arcs', 'Show facing arcs'],
        ] as const).map(([key, label, title]) => (
          <button key={key} title={title} aria-label={title} aria-pressed={settings[key]} onClick={() => onToggleSetting(key)}>{label}</button>
        ))}
      </div>
    </div>
  );
}

interface ArmyPrepActionsProps {
  canUndo: boolean;
  canRedo: boolean;
  hasLastYearFormation: boolean;
  hasUnits: boolean;
  spaceLeft: number;
  validationIssues: ValidationIssue[];
  onUndo: () => void;
  onRedo: () => void;
  onCopyLastYear: () => void;
  onAutoFill: () => void;
  onClearBoard: () => void;
  onReady: () => void;
}

export function ArmyPrepActions({
  canUndo, canRedo, hasLastYearFormation, hasUnits, spaceLeft, validationIssues,
  onUndo, onRedo, onCopyLastYear, onAutoFill, onClearBoard, onReady,
}: ArmyPrepActionsProps) {
  const issues = validationIssues.map((issue) => issue.code === 'OVER_SPACE'
    ? `Remove ${-spaceLeft} Army Space before you can ready.`
    : issue.message);
  return (
    <footer className="prep-actions">
      <div className="prep-edit-actions">
        <button onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)">Undo</button>
        <button onClick={onClearBoard} disabled={!hasUnits} title="Clear formation and refund Valor">Clear</button>
        <button onClick={onCopyLastYear} disabled={!hasLastYearFormation}>Copy Last Year</button>
        <button onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Y)">Redo</button>
        <button onClick={onAutoFill} title="Auto-fill a balanced formation"><Wand2 size={13} /> Auto-fill</button>
      </div>
      <div className="prep-launch">
        <div aria-live="polite" className="prep-validation">
          {issues.length > 0 && <p>{issues.join(' · ')}</p>}
        </div>
        <button
          className="prep-ready"
          aria-label="Ready for Battle"
          data-tutorial-target="ready-cta"
          title={issues.join(' · ') || 'Ready for Battle (N)'}
          disabled={issues.length > 0}
          onClick={onReady}
        >
          Ready
        </button>
      </div>
    </footer>
  );
}


interface LeftBenchPanelProps {
  spaceLeft: number;
  armedBenchClass: UnitClassId | null;
  collapsed: boolean;
  isDraggingBoardUnit: boolean;
  boardDragOverBench: boolean;
  onToggleCollapse: () => void;
  onArmBenchClass: (cls: UnitClassId | null) => void;
  onBenchDragPointerChange: (pointerId: number | null) => void;
  onBenchDrop: (classId: UnitClassId, clientX: number, clientY: number) => void;
  onHoverBench: (info: HoverUnitInfo | null) => void;
}

export function LeftBenchPanel({
  spaceLeft, armedBenchClass, collapsed, isDraggingBoardUnit, boardDragOverBench,
  onToggleCollapse, onArmBenchClass, onHoverBench, onBenchDragPointerChange, onBenchDrop,
}: LeftBenchPanelProps) {
  return (
    <aside className="prep-bench" data-tutorial-target="left-bench" data-recalling={boardDragOverBench} data-collapsed={collapsed}>
      {(isDraggingBoardUnit || collapsed) && (
        <div className="prep-bench-head">
          <span className="prep-label">
            {boardDragOverBench ? 'Release to recall (100% Valor refund)' : isDraggingBoardUnit ? 'Drop on bench to recall' : 'Unit Bench'}
          </span>
        </div>
      )}
      <button
        type="button"
        className="prep-bench-toggle"
        aria-label={collapsed ? 'Expand Unit Bench' : 'Collapse Unit Bench'}
        aria-expanded={!collapsed}
        onClick={onToggleCollapse}
      >
        <ChevronDown size={14} />
      </button>
      {!collapsed && (
        <SpriteBench
          spaceLeft={spaceLeft}
          armedBenchClass={armedBenchClass}
          isDraggingBoardUnit={isDraggingBoardUnit}
          boardDragOverBench={boardDragOverBench}
          onArmBenchClass={onArmBenchClass}
          onDragPointerChange={onBenchDragPointerChange}
          onDropUnit={onBenchDrop}
          onHoverBench={onHoverBench}
        />
      )}
    </aside>
  );
}

const MANUAL_WEIGHTS: Record<UnitClassId, { key: keyof PSOWeights; label: string }[]> = {
  knight: [{ key: 'w_allyProtection', label: 'Ally protection' }, { key: 'w_engagement', label: 'Engagement' }, { key: 'p_shield', label: CLASS_DEFS.knight.superName.player + ' selectivity' }],
  barbarian: [{ key: 'w_cluster', label: 'Enemy clusters' }, { key: 'w_nearest', label: 'Nearest target' }, { key: 'p_cleave', label: CLASS_DEFS.barbarian.superName.player + ' selectivity' }],
  assassin: [{ key: 'w_execute', label: 'Execution priority' }, { key: 'w_backline', label: 'Backline priority' }, { key: 'p_shadowSlash', label: CLASS_DEFS.assassin.superName.player + ' selectivity' }],
  archer: [{ key: 'w_effectiveDamage', label: 'Effective damage' }, { key: 'd_kite', label: 'Kiting distance' }, { key: 'p_volley', label: CLASS_DEFS.archer.superName.player + ' selectivity' }],
  mage: [{ key: 'w_splash', label: 'Splash value' }, { key: 'd_kite', label: 'Kiting distance' }, { key: 'p_freeze', label: CLASS_DEFS.mage.superName.player + ' selectivity' }],
};

interface RightInspectorPanelProps {
  selectedUnit: PlacedUnit | null;
  selectedAiUnit: PlacedUnit | null;
  firstTargetInfo: { targetName: string; targetTeam: Team; targetCoords: string; hasBlink: boolean } | null;
  availableValor: number;
  autoTunePlayer: boolean;
  playerWeights: ClassPSOProfile;
  isYear5Overclock: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onUpgradeUnit: (unitId: string) => void;
  onRecallUnit: (unitId: string) => void;
  onToggleAutoTune: (val: boolean) => void;
  onChangeManualWeight: (cls: UnitClassId, key: keyof PSOWeights, value: number) => void;
}

export function RightInspectorPanel({
  selectedUnit, selectedAiUnit, firstTargetInfo, availableValor, autoTunePlayer, playerWeights,
  isYear5Overclock, collapsed, onToggleCollapse, onUpgradeUnit, onRecallUnit, onToggleAutoTune, onChangeManualWeight,
}: RightInspectorPanelProps) {
  const [manualClass, setManualClass] = useState<UnitClassId>('knight');
  const unit = selectedUnit ?? selectedAiUnit;
  const team = selectedUnit ? 'player' : 'ai';
  const def = unit ? CLASS_DEFS[unit.classId] : null;
  const stats = unit ? getUnitStatsForTier(unit.classId, unit.tier) : null;
  const hex = unit ? axialToOffset(unit.q, unit.r) : null;
  const upgradeCost = unit ? getUpgradeCostToNextTier(unit.tier) : 0;
  const nextTier = unit?.tier === 1 ? 2 : 3;
  const nextStats = unit && upgradeCost > 0 ? getUnitStatsForTier(unit.classId, nextTier) : null;
  const upgradeDeltas = stats && nextStats
    ? (['hp', 'atk', 'def'] as const)
        .filter((attribute) => nextStats[attribute] > stats[attribute])
        .map((attribute) => `+${nextStats[attribute] - stats[attribute]} ${attribute.toUpperCase()}`)
    : [];
  const activeClass = selectedUnit?.classId ?? manualClass;
  const canUpgrade = Boolean(selectedUnit && upgradeCost > 0 && availableValor >= upgradeCost);

  return (
    <aside className="prep-inspector prep-panel" data-tutorial-target="right-inspector" data-collapsed={collapsed}>
      <div className="prep-inspector-head">
        <h2 className="prep-label">{unit ? 'Selected Unit' : 'Unit Inspector'}
          {hex && <span title={`Column ${hex.col + 1}, row ${hex.row + 1}`}> · {String.fromCharCode(65 + hex.col)}{hex.row + 1}</span>}
        </h2>
        <button aria-label={collapsed ? 'Expand Inspector' : 'Collapse Inspector'} aria-expanded={!collapsed} onClick={onToggleCollapse}>
          <ChevronDown size={14} />
        </button>
      </div>

      {!collapsed && (
        <>
          {isYear5Overclock && <p className="prep-overclock">Singularity Overclock · Both teams gain 1 Mana every 2s.</p>}
          {unit && def && stats ? (
            <>
              <div className="prep-unit-identity">
                <div className="prep-unit-portrait"><UnitPortrait classId={unit.classId} team={team} tier={unit.tier} variant="bust" size={48} className="prep-portrait" /></div>
                <div>
                  <h3 className="pixel-title flex items-center gap-1.5">
                    <FactionEmblemIcon faction={team === 'player' ? 'humanity' : 'machines'} variant="badge_16" size={14} />
                    <span>{team === 'player' ? def.playerName : def.aiName}</span>
                  </h3>
                  <p className="prep-label flex items-center gap-1.5">
                    <TierRankIcon faction={team === 'player' ? 'humanity' : 'machines'} tier={unit.tier} size={20} />
                    <span>Tier {unit.tier} · {def.role} · {def.space} Space</span>
                  </p>
                  <div className="flex items-center gap-1.5 mt-1.5" aria-label="Unit synergies">
                    {def.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[var(--fi-border-standard)] bg-[var(--fi-bg-subpanel)] text-[10px] font-mono uppercase text-[var(--fi-text-primary)]"
                      >
                        <ApprovedSynergyIcon
                          faction={team === 'player' ? 'humanity' : 'machines'}
                          synergyId={tag}
                          tier="lv1"
                          size={14}
                        />
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <dl className="prep-unit-stats">
                {([['HP', stats.hp], ['ATK', stats.atk], ['DEF', stats.def], ['Range', stats.range]] as const).map(([label, value]) => (
                  <div key={label}><dt className="prep-label">{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
              <div className="prep-abilities">
                <section>
                  <h4 className="prep-label">Basic Attack · {def.basicAttackName[team]}</h4>
                  <p>{def.basicAttackDescription[team]} Range {stats.range} · {stats.atkSpeed} attacks/s · {Math.round(stats.critRate * 100)}% crit.</p>
                </section>
                <section>
                  <h4 className="prep-label">Passive · {def.passiveName[team]}</h4>
                  {(unit.classId !== 'archer' || unit.tier === 1) && <p>{def.passiveTier1[team]}</p>}
                  <p>{getTierDisplayName(2, team)} {unit.tier >= 2 ? 'active' : 'upgrade'} · {def.passiveTier2[team]}</p>
                </section>
                <section>
                  <h4 className="prep-label">Super · {def.superName[team]} <span>{def.energyCost} Mana</span></h4>
                  {(!['assassin', 'archer', 'mage'].includes(unit.classId) || unit.tier < 3) && <p>{def.superTier1[team]}</p>}
                  <p>{getTierDisplayName(3, team)} {unit.tier === 3 ? 'active' : 'upgrade'} · {def.superTier3[team]}</p>
                </section>
              </div>
              {firstTargetInfo && (
                <p className="prep-first-target"><span className="prep-label">First target</span> {firstTargetInfo.targetName} {firstTargetInfo.targetCoords}{firstTargetInfo.hasBlink && ' · Blink'}</p>
              )}
              {selectedUnit && upgradeCost > 0 && nextTier && (
                <section className="prep-next-tier">
                  <h4 className="prep-label">Next · {getTierDisplayName(nextTier, team)}</h4>
                  {upgradeDeltas.length > 0 && <p className="prep-upgrade-deltas">{upgradeDeltas.join(' · ')}</p>}
                </section>
              )}
              {team === 'ai' && (
                <p className="prep-inspector-hint flex items-center gap-1.5">
                  <HimCrestIcon variant="mini_16" size={14} decorative />
                  <span>Previous enemy formation</span>
                </p>
              )}
            </>
          ) : (
            <p className="prep-inspector-hint">Select a deployed unit to inspect its stats and abilities.</p>
          )}
          <details className="prep-tactics">
            <summary>Combat preferences</summary>
            {stats && def && (
              <p>{stats.atkSpeed} attacks/s · {stats.moveSpeed} hexes/s · {Math.round(stats.critRate * 100)}% crit<br />{def.tags.join(' · ')}</p>
            )}
            <label className="prep-autotune">
              <input type="checkbox" checked={autoTunePlayer} onChange={(event) => onToggleAutoTune(event.target.checked)} />
              Auto-tune my units (PSO)
            </label>
            {!autoTunePlayer && (
              <div className="prep-manual-weights">
                {!selectedUnit && (
                  <select aria-label="Class for combat preferences" value={manualClass} onChange={(event) => setManualClass(event.target.value as UnitClassId)}>
                    {UNIT_CLASS_IDS.map((cls) => <option key={cls} value={cls}>{CLASS_DEFS[cls].playerName}</option>)}
                  </select>
                )}
                {MANUAL_WEIGHTS[activeClass].map(({ key, label }) => (
                  <label key={key}>
                    <span>{label}<output>{(playerWeights[activeClass][key] ?? 0.5).toFixed(2)}</output></span>
                    <input type="range" min={0} max={1} step={0.05} className="war-slider"
                      value={playerWeights[activeClass][key] ?? 0.5}
                      onChange={(event) => onChangeManualWeight(activeClass, key, Number(event.target.value))} />
                  </label>
                ))}
              </div>
            )}
          </details>
          {selectedUnit && (
            <div className="prep-unit-actions">
              <button
                className="prep-upgrade"
                onClick={() => onUpgradeUnit(selectedUnit.id)}
                disabled={!canUpgrade}
                title={upgradeCost > 0 && !canUpgrade ? `Requires ${upgradeCost} available Valor` : undefined}
              >
                {upgradeCost > 0 ? `Upgrade · ${upgradeCost} Valor` : 'Max Tier'}
              </button>
              <button onClick={() => onRecallUnit(selectedUnit.id)} title="Recall unit and refund its Valor">Recall</button>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
