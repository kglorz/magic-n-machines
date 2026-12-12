import { SYNERGY_TOOLTIP_META } from './synergyPresentation';
import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CLASS_BALANCE,
  SYNERGY_ELIGIBLE_CLASSES,
  computeTeamSynergyRanks,
  getSynergyProgress,
  getEligibleArtilleryAtkSpeedBonus,
  getEligibleDominionCcBonus,
  getEligiblePrecisionCritBonus,
  getEligibleSkirmisherMoveBonus,
  getEligibleVanguardHpThreshold,
} from '../engine/classes';
import {
  advanceSynergyTrack,
  createInitialSynergyTrack,
  getOrderedSynergies,
  getSynergyLevel,
  getSynergyTier,
  type SynergyLevel,
} from '../engine/synergyOrder';
import {
  getSynergyIcons,
  type SynergyId,
  type SynergyTier,
} from '../../engine/gameUiSynergy';
import { assetManager } from '../../shared/assets';
import {
  getClassNameForSide,
  getFactionResourceLabel,
  resolveTeamAssetFaction,
  resolveTeamClassSide,
} from '../engine/factions';
import type { AssetFaction, DamageMeterEntry, PlacedUnit, PlayerFaction, UnitClassId } from '../engine/types';
import { UnitPortrait } from './UnitPortrait';

interface SynergyEmblemCanvasProps {
  faction: AssetFaction;
  synergyId: SynergyId;
  tier: SynergyTier;
  size: number;
}

const SynergyEmblemCanvas: React.FC<SynergyEmblemCanvasProps> = ({
  faction,
  synergyId,
  tier,
  size,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [assetRevision, setAssetRevision] = useState(0);

  useEffect(() => assetManager.subscribe(() => setAssetRevision((v) => v + 1)), []);

  const icon = useMemo(
    () =>
      getSynergyIcons(faction).find(
        (item) => item.synergyId === synergyId && item.tier === tier
      ) ?? null,
    [faction, synergyId, tier]
  );

  const overrideAsset = assetManager.resolver.resolveUi(
    faction === 'humanity' ? 'synergy_humanity' : 'synergy_machines'
  );
  const overrideUrl = overrideAsset?.source === 'storage' ? overrideAsset.url : null;

  useEffect(() => {
    if (overrideAsset?.source === 'storage' && !assetManager.getImageSync(overrideAsset)) {
      void assetManager.loadImage(overrideAsset);
    }
  }, [overrideAsset?.source, overrideAsset?.url, assetRevision]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !icon) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;

    if (overrideAsset?.source === 'storage') {
      const img = assetManager.getImageSync(overrideAsset);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(
          img,
          icon.sheetX,
          icon.sheetY,
          icon.width,
          icon.height,
          0,
          0,
          size,
          size
        );
        return;
      }
    }

    const studioCanvas = icon.drawFn();
    ctx.drawImage(studioCanvas, 0, 0, size, size);
  }, [icon, size, overrideAsset, overrideUrl, assetRevision]);

  if (!icon) return null;

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      aria-hidden="true"
      className="synergy-emblem-canvas pixelated block"
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
    />
  );
};

export interface SynergyDamageMeterProps {
  open: boolean;
  title: string;
  entries: readonly DamageMeterEntry[];
  emptyLabel?: string;
  colorBlindMode?: boolean;
}

function formatDamage2dp(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return (Math.round(safe * 100) / 100).toFixed(2);
}

const SYNERGY_THRESHOLDS = [2, 3] as const;
type SynergyThreshold = (typeof SYNERGY_THRESHOLDS)[number];
const bonusPercent = (value: number) => `+${Math.round(value * 100)}%`;

const describeSynergyBonus: Record<
  SynergyId,
  (threshold: SynergyThreshold, resourceLabel: 'Mana' | 'Energy', ccTerm: string) => string
> = {
  vanguard: (rank, resourceLabel) =>
    `+1 ${resourceLabel} per ${getEligibleVanguardHpThreshold('knight', { vanguard: rank })} HP lost`,
  skirmisher: (rank) =>
    `${bonusPercent(getEligibleSkirmisherMoveBonus('barbarian', { skirmisher: rank }))} move speed`,
  precision: (rank) =>
    `${bonusPercent(getEligiblePrecisionCritBonus('archer', { precision: rank }))} crit chance`,
  artillery: (rank) =>
    `${bonusPercent(getEligibleArtilleryAtkSpeedBonus('mage', { artillery: rank }))} attack speed`,
  dominion: (rank, _res, ccTerm) =>
    `${bonusPercent(getEligibleDominionCcBonus('knight', { dominion: rank }))} taunt and ${ccTerm} duration`,
};

function SynergyTooltip({ id, tooltipId, count, level, missingClass, playerFaction }: {
  id: SynergyId;
  tooltipId: string;
  count: number;
  level: SynergyLevel;
  missingClass?: UnitClassId;
  playerFaction: PlayerFaction;
}) {
  const contributors = SYNERGY_ELIGIBLE_CLASSES[id];
  const status = level ? `Rank ${level + 1}` : `${count}/2`;
  const resourceLabel = getFactionResourceLabel(playerFaction);
  const ccTerm = playerFaction === 'machine' ? 'paralysis' : 'freeze';

  return (
    <div id={tooltipId} role="tooltip" className="synergy-tooltip">
      <div className="synergy-tooltip-head">
        <div className="synergy-tooltip-title">{SYNERGY_TOOLTIP_META[id].name}</div>
        <span className="synergy-tooltip-status" data-tier={getSynergyTier(level)}>{status}</span>
      </div>
      <p className="synergy-tooltip-units">
        {contributors.map((classId) => getClassNameForSide(classId, 'player', playerFaction)).join(' · ')}
      </p>
      <dl className="synergy-tooltip-tiers">
        {SYNERGY_THRESHOLDS.map((threshold, index) => (
          <div key={threshold} className="synergy-tooltip-bonus" data-active={level === index + 1}>
            <dt>{threshold === 2 ? '2 units' : '3+ units, both classes'}</dt>
            <dd>{describeSynergyBonus[id](threshold, resourceLabel, ccTerm)}</dd>
          </div>
        ))}
      </dl>
      {missingClass && <p className="synergy-tooltip-note">Add {getClassNameForSide(missingClass, 'player', playerFaction)} for Rank 3.</p>}
      {id === 'dominion' && <p className="synergy-tooltip-note">Control cap {CLASS_BALANCE.maxHardCcSec}s</p>}
    </div>
  );
}

interface SynergyColumnProps {
  playerFormation: readonly PlacedUnit[];
  playerFaction?: PlayerFaction;
  disabled?: boolean;
  damageMeter?: SynergyDamageMeterProps;
}

export const SynergyColumn: React.FC<SynergyColumnProps> = ({
  playerFormation,
  playerFaction = 'magic',
  disabled = false,
  damageMeter,
}) => {
  const assetFaction = resolveTeamAssetFaction('player', playerFaction);
  const [hoveredId, setHoveredId] = useState<SynergyId | null>(null);
  const [focusedId, setFocusedId] = useState<SynergyId | null>(null);
  const tooltipIdPrefix = useId();
  const [compact, setCompact] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight < 660 || window.innerWidth < 780 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      setCompact(window.innerHeight < 660 || window.innerWidth < 780);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const ranks = useMemo(() => computeTeamSynergyRanks(playerFormation), [playerFormation]);

  const [track, setTrack] = useState(() =>
    advanceSynergyTrack(createInitialSynergyTrack(), ranks)
  );

  useLayoutEffect(() => {
    setTrack((prev) => advanceSynergyTrack(prev, ranks));
  }, [ranks]);

  const orderedSynergies = useMemo(
    () => getOrderedSynergies(ranks, track),
    [ranks, track]
  );

  const iconSize = compact ? 36 : 48;

  const topDamage = useMemo(() => {
    if (!damageMeter?.entries.length) return 0;
    return Math.max(0, ...damageMeter.entries.map((e) => e.damageDealt));
  }, [damageMeter?.entries]);

  return (
    <aside
      aria-label="Army Synergies"
      className="synergy-column-anchor"
      data-damage-open={Boolean(damageMeter?.open)}
      style={disabled ? { pointerEvents: 'none' } : undefined}
    >
      {damageMeter?.open && (
        <section
          aria-label={damageMeter.title}
          className="damage-meter-panel pointer-events-auto"
        >
          <div className="damage-meter-head">{damageMeter.title}</div>
          {damageMeter.entries.length === 0 ? (
            <div className="damage-meter-empty">
              {damageMeter.emptyLabel ?? 'No Battle Record Yet'}
            </div>
          ) : (
            <div className="damage-meter-list">
              {damageMeter.entries.slice(0, 5).map((entry) => {
                const fillPct =
                  topDamage > 0
                    ? Math.max(4, Math.min(100, (entry.damageDealt / topDamage) * 100))
                    : 0;
                return (
                  <div
                    key={entry.id}
                    className="damage-meter-row"
                    data-team={resolveTeamClassSide(entry.team, playerFaction)}
                  >
                    <span
                      aria-hidden="true"
                      className="damage-meter-fill"
                      style={{ width: `${fillPct}%` }}
                    />
                    <span className="damage-meter-icon-wrap">
                      <UnitPortrait
                        classId={entry.classId}
                        team={entry.team}
                        playerFaction={playerFaction}
                        tier={entry.tier}
                        variant="icon"
                        size={compact ? 22 : 28}
                        colorBlindMode={damageMeter.colorBlindMode}
                      />
                    </span>
                    <span className="damage-meter-num tabular-nums">
                      {formatDamage2dp(entry.damageDealt)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
      <div className="synergy-column-stack">
        {orderedSynergies.map((id) => {
          const { count, missingClass } = getSynergyProgress(playerFormation, id);
          const level = getSynergyLevel(ranks[id]);
          const tier = getSynergyTier(level);
          const meta = SYNERGY_TOOLTIP_META[id];
          const tooltipId = `${tooltipIdPrefix}-${id}`;
          const isOpen = (hoveredId ?? focusedId) === id && !disabled;

          return (
            <div
              key={id}
              className="synergy-slot-wrap"
              onMouseEnter={() => {
                if (!disabled) setHoveredId(id);
              }}
              onMouseLeave={() => setHoveredId((prev) => (prev === id ? null : prev))}
            >
              <button
                type="button"
                className="synergy-slot-btn"
                data-tier={tier}
                data-partial={level === 0 && count > 0}
                style={{ width: iconSize, height: iconSize }}
                aria-label={`${meta.name}, ${count} eligible ${count === 1 ? 'unit' : 'units'}, ${level ? `Rank ${level + 1} active` : 'inactive'}`}
                aria-describedby={isOpen ? tooltipId : undefined}
                onFocus={() => {
                  if (!disabled) setFocusedId(id);
                }}
                onBlur={() => setFocusedId((prev) => (prev === id ? null : prev))}
              >
                <SynergyEmblemCanvas faction={assetFaction} synergyId={id} tier={tier} size={iconSize} />
              </button>

              {isOpen && (
                <SynergyTooltip
                  id={id}
                  tooltipId={tooltipId}
                  count={count}
                  level={level}
                  missingClass={missingClass}
                  playerFaction={playerFaction}
                />
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};

