import { SYNERGY_TOOLTIP_META } from './synergyPresentation';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ARENA_CANVAS_W,
  ARENA_HEX_RADIUS,
  gameAxialToArenaPixel,
  getSpriteSuiteUnitDef,
} from '../../engine/hexArenaBoard';
import { assetManager, gameAssetAdapter } from '../../shared/assets';
import { getUnitAbilitiesStructured, type AbilityStat, type CodexAbility } from '../codex/abilityInformation';
import {
  CLASS_BALANCE,
  CLASS_DEFS,
  computeDominionDurationSec,
  computeEffectiveMoveSpeed,
  computeTeamSynergyRanks,
  getEligibleArtilleryAtkSpeedBonus,
  getEligibleSynergyRank,
  getEligibleSkirmisherMoveBonus,
  getEligibleVanguardHpThreshold,
  getSynergyProgress,
  getTierDisplayName,
  getUnitStatsForTier,
} from '../engine/classes';
import {
  getArenaLayoutForFaction,
  getClassNameForSide,
  getFactionResourceLabel,
  getTierNameForSide,
  resolveTeamAssetFaction,
  resolveTeamClassSide,
} from '../engine/factions';
import { getUnitLiveSkillStatus } from '../engine/skillIndicators';
import { getEffectiveAttackSpeedForUnit, getEffectiveCritChanceForUnit } from '../engine/combat/damage';
import type { AssetFaction, PlacedUnit, PlayerFaction, UnitClassId } from '../engine/types';
import {
  ApprovedStatusIcon,
  ApprovedSynergyIcon,
  ApprovedTooltipStatIcon,
  TierRankIcon,
  type TooltipStatIconId,
} from './ApprovedAssetIcons';
import type { HoverUnitInfo } from './HexBoardCanvas';
import { useUniformTextFit, type UniformTextFitGroup } from './useUniformTextFit';

interface UnitTooltipProps {
  info: HoverUnitInfo | null;
  formation: readonly PlacedUnit[];
  playerFaction?: PlayerFaction;
}

const SE_ANGLE_RAD = Math.PI / 4;

interface UnitHoverSpriteProps {
  team: AssetFaction;
  classId: UnitClassId;
  hoverKey: string;
  size?: number;
}

const UnitHoverSprite: React.FC<UnitHoverSpriteProps> = ({
  team,
  classId,
  hoverKey,
  size = 54,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [animPhase, setAnimPhase] = useState<'victory' | 'idle'>('victory');
  const [frame, setFrame] = useState(0);
  const [assetRev, setAssetRev] = useState(0);

  useEffect(() => assetManager.subscribe(() => setAssetRev((v) => v + 1)), []);

  useEffect(() => {
    let cancelled = false;
    let victoryTimer: number | null = null;
    let idleTimer: number | null = null;

    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const idleCount = Math.max(
      1,
      gameAssetAdapter.getUnitAnimationSpec(team, classId, 'idle').frameCount
    );

    const startIdleLoop = () => {
      if (cancelled) return;
      setAnimPhase('idle');
      setFrame(0);
      let idleFrame = 0;
      idleTimer = window.setInterval(() => {
        if (cancelled) return;
        idleFrame = (idleFrame + 1) % idleCount;
        setFrame(idleFrame);
      }, 155);
    };

    if (reduced) {
      setAnimPhase('idle');
      setFrame(0);
      return;
    }

    setAnimPhase('victory');
    setFrame(0);

    const victoryCount = Math.max(
      1,
      gameAssetAdapter.getUnitAnimationSpec(team, classId, 'victory').frameCount
    );

    const beginVictoryPlayback = () => {
      if (cancelled) return;
      let currentFrame = 0;
      victoryTimer = window.setInterval(() => {
        if (cancelled) return;
        currentFrame += 1;
        if (currentFrame < victoryCount) {
          setFrame(currentFrame);
          return;
        }
        if (victoryTimer !== null) {
          window.clearInterval(victoryTimer);
          victoryTimer = null;
        }
        startIdleLoop();
      }, 95);
    };

    const victoryAsset = assetManager.resolveUnitSprite(team, classId, 'victory');
    const idleAsset = assetManager.resolveUnitSprite(team, classId, 'idle');
    if (idleAsset) void assetManager.loadImage(idleAsset);

    if (victoryAsset && !assetManager.getImageSync(victoryAsset)) {
      void assetManager.loadImage(victoryAsset).then(() => {
        if (!cancelled) beginVictoryPlayback();
      });
    } else {
      beginVictoryPlayback();
    }

    return () => {
      cancelled = true;
      if (victoryTimer !== null) window.clearInterval(victoryTimer);
      if (idleTimer !== null) window.clearInterval(idleTimer);
    };
  }, [hoverKey, team, classId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;

    const slice = gameAssetAdapter.resolveAndGetUnitFrameSync(
      team,
      classId,
      animPhase,
      SE_ANGLE_RAD,
      frame,
      true
    );
    if (slice) {
      ctx.drawImage(
        slice.image,
        slice.sx,
        slice.sy,
        slice.sw,
        slice.sh,
        0,
        0,
        canvas.width,
        canvas.height
      );
      return;
    }

    const fallbackDef = getSpriteSuiteUnitDef(team, classId);
    if (fallbackDef) {
      const sprite = fallbackDef.drawFn('SE', animPhase, frame);
      ctx.drawImage(sprite, 0, 0, canvas.width, canvas.height);
    }
  }, [team, classId, animPhase, frame, assetRev]);

  return (
    <div
      className="unit-tooltip-sprite-frame shrink-0"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        width={100}
        height={100}
        style={{ width: size, height: size, imageRendering: 'pixelated' }}
        className="block select-none"
      />
    </div>
  );
};

function formatStatNumber(value: number, digits = 2): string {
  return String(Number(value.toFixed(digits)));
}

function changedAbilityStats(current: CodexAbility, previous: CodexAbility): AbilityStat[] {
  return current.stats.filter(({ label, value, detailOnly }) =>
    !detailOnly && !previous.stats.some((stat) => stat.label === label && stat.value === value)
  );
}

function UnitAbilitySummary({ ability, tierStats, controlBonus }: {
  ability: CodexAbility;
  tierStats: AbilityStat[];
  controlBonus?: AbilityStat & { bonus: string };
}) {
  const stats = controlBonus
    ? [controlBonus, ...tierStats.filter(({ label }) => label !== controlBonus.label)]
    : tierStats;
  return (
    <div className={`unit-tooltip-ability-card is-${ability.id} min-w-0 flex-1`}>
      <div className="min-w-0 flex-1 text-left">
        <div className="unit-tooltip-ability-kind">{ability.category}</div>
        <div className="unit-tooltip-ability-name whitespace-nowrap min-w-0">{ability.name}</div>
        <div className="unit-tooltip-ability-short">{ability.compactSummary}</div>
        {stats.length > 0 && (
          <dl className="unit-tooltip-ability-stats">
            {stats.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {value}
                  {label === controlBonus?.label && <span className="unit-tooltip-bonus"> ({controlBonus.bonus})</span>}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}

function clamp(v: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, v));
}

function rectOverlapArea(
  ax0: number,
  ay0: number,
  ax1: number,
  ay1: number,
  bx0: number,
  by0: number,
  bx1: number,
  by1: number
): number {
  const ox = Math.max(0, Math.min(ax1, bx1) - Math.max(ax0, bx0));
  const oy = Math.max(0, Math.min(ay1, by1) - Math.max(ay0, by0));
  return ox * oy;
}

const UNIT_TOOLTIP_FIT_GROUPS: readonly UniformTextFitGroup[] = [
  { selector: '.unit-tooltip-name', maxPx: 12, minPx: 7.5 },
  { selector: '.unit-tooltip-ability-name', maxPx: 10, minPx: 6.5 },
];

export const UnitTooltip: React.FC<UnitTooltipProps> = ({
  info,
  formation,
  playerFaction = 'magic',
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: 16, top: 16 });
  const { classId, team, tier, source } = info ?? {};
  const classSide = team ? resolveTeamClassSide(team, playerFaction) : undefined;
  const arenaLayout = getArenaLayoutForFaction(playerFaction);
  const abilities = useMemo(() => {
    if (!classId || !classSide || !tier) return null;
    const current = getUnitAbilitiesStructured(classId, classSide, tier);
    const recruit = tier >= 2 ? getUnitAbilitiesStructured(classId, classSide, 1) : current;
    const tier2Abilities = tier === 3 ? getUnitAbilitiesStructured(classId, classSide, 2) : current;
    return {
      ...current,
      passiveStats: changedAbilityStats(current.passive, recruit.passive),
      superStats: changedAbilityStats(current.super, tier2Abilities.super),
    };
  }, [classId, classSide, tier]);
  const synergyFormation = useMemo(() =>
    source === 'bench' && classId ? [...formation, { classId }] : formation,
  [source, classId, formation]);
  const synergyRanks = useMemo(() => computeTeamSynergyRanks(synergyFormation), [synergyFormation]);

  useUniformTextFit(cardRef, UNIT_TOOLTIP_FIT_GROUPS, [
    info?.team,
    info?.classId,
    info?.tier,
    info?.unitId,
  ]);

  useLayoutEffect(() => {
    if (!info) {
      return;
    }

    const updatePosition = () => {
      const el = cardRef.current;
      const cardW = el ? el.offsetWidth : 404;
      const cardH = el ? el.offsetHeight : 196;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pad = 10;
      const gap = 10;

      // Resolve live unit hex bounds if unit has moved during combat playback
      let anchor = info.anchorRect;
      if (info.source !== 'bench' && info.liveUnit) {
        const boardCanvas = document.querySelector<HTMLCanvasElement>(
          '[data-tutorial-target="board-canvas"] canvas'
        );
        if (boardCanvas && boardCanvas.width > 0 && boardCanvas.height > 0) {
          const rect = boardCanvas.getBoundingClientRect();
          const px = gameAxialToArenaPixel(info.liveUnit.q, info.liveUnit.r, arenaLayout);
          const scaleX = rect.width / ARENA_CANVAS_W;
          const scaleY = rect.height / boardCanvas.height;
          const cx = rect.left + px.x * scaleX;
          const cy = rect.top + px.y * scaleY;
          const rx = ARENA_HEX_RADIUS * 0.95 * scaleX;
          const topPad = ARENA_HEX_RADIUS * 1.15 * scaleY;
          const bottomPad = ARENA_HEX_RADIUS * 0.85 * scaleY;
          anchor = {
            left: cx - rx,
            top: cy - topPad,
            right: cx + rx,
            bottom: cy + bottomPad,
          };
        }
      }

      if (!anchor) {
        anchor = {
          left: info.screenX - 18,
          top: info.screenY - 18,
          right: info.screenX + 18,
          bottom: info.screenY + 18,
        };
      }

      const anchorCx = (anchor.left + anchor.right) / 2;
      const anchorCy = (anchor.top + anchor.bottom) / 2;

      if (info.source === 'bench') {
        const benchEl = document.querySelector<HTMLElement>(
          '[data-tutorial-target="left-bench"]'
        );
        const benchTop = benchEl ? Math.min(anchor.top, benchEl.getBoundingClientRect().top) : anchor.top;
        const left = clamp(Math.round(anchorCx - cardW / 2), pad, vw - cardW - pad);
        const top = clamp(Math.round(benchTop - cardH - gap), pad, vh - cardH - pad);
        setCoords({ left, top });
        return;
      }

      const preferLeft = anchorCx > vw * 0.52;
      const clampedTopMid = clamp(anchorCy - cardH / 2, pad, vh - cardH - pad);
      const clampedLeftMid = clamp(anchorCx - cardW / 2, pad, vw - cardW - pad);

      const candidates = [
        ...(preferLeft
          ? [
              { left: anchor.left - cardW - gap, top: clampedTopMid },
              { left: anchor.right + gap, top: clampedTopMid },
            ]
          : [
              { left: anchor.right + gap, top: clampedTopMid },
              { left: anchor.left - cardW - gap, top: clampedTopMid },
            ]),
        { left: clampedLeftMid, top: anchor.top - cardH - gap },
        { left: clampedLeftMid, top: anchor.bottom + gap },
        ...(preferLeft
          ? [
              {
                left: anchor.left - cardW - gap,
                top: clamp(anchor.top, pad, vh - cardH - pad),
              },
              {
                left: anchor.left - cardW - gap,
                top: clamp(anchor.bottom - cardH, pad, vh - cardH - pad),
              },
            ]
          : [
              {
                left: anchor.right + gap,
                top: clamp(anchor.top, pad, vh - cardH - pad),
              },
              {
                left: anchor.right + gap,
                top: clamp(anchor.bottom - cardH, pad, vh - cardH - pad),
              },
            ]),
      ];

      // Collect key HUD regions to keep unobstructed when nearby space is free
      const hudRects: DOMRect[] = [];
      for (const selector of [
        '[data-tutorial-target="phase-stepper"]',
        '.tarot-table',
        '.floating-battle-dock',
      ]) {
        const hudEl = document.querySelector<HTMLElement>(selector);
        if (hudEl) hudRects.push(hudEl.getBoundingClientRect());
      }

      let best = candidates[0];
      let bestScore = -Infinity;

      for (const c of candidates) {
        const cx0 = clamp(c.left, pad, vw - cardW - pad);
        const cy0 = clamp(c.top, pad, vh - cardH - pad);
        const cx1 = cx0 + cardW;
        const cy1 = cy0 + cardH;

        const outOfBoundsPenalty =
          (c.left < pad ? pad - c.left : 0) +
          (c.top < pad ? pad - c.top : 0) +
          (c.left + cardW > vw - pad ? c.left + cardW - (vw - pad) : 0) +
          (c.top + cardH > vh - pad ? c.top + cardH - (vh - pad) : 0);

        const visibleArea =
          Math.max(0, Math.min(vw - pad, c.left + cardW) - Math.max(pad, c.left)) *
          Math.max(0, Math.min(vh - pad, c.top + cardH) - Math.max(pad, c.top));

        const anchorOverlap = rectOverlapArea(
          cx0,
          cy0,
          cx1,
          cy1,
          anchor.left,
          anchor.top,
          anchor.right,
          anchor.bottom
        );

        let hudOverlap = 0;
        for (const hr of hudRects) {
          hudOverlap += rectOverlapArea(cx0, cy0, cx1, cy1, hr.left, hr.top, hr.right, hr.bottom);
        }

        const score =
          visibleArea -
          outOfBoundsPenalty * 120 -
          anchorOverlap * 12 -
          hudOverlap * 1.5;

        if (score > bestScore) {
          bestScore = score;
          best = { left: cx0, top: cy0 };
        }
      }

      setCoords({
        left: Math.round(clamp(best.left, pad, vw - cardW - pad)),
        top: Math.round(clamp(best.top, pad, vh - cardH - pad)),
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    return () => window.removeEventListener('resize', updatePosition);
  }, [info, synergyRanks, arenaLayout]);

  if (!info || !abilities || !classSide) return null;

  const def = CLASS_DEFS[info.classId];
  const stats = getUnitStatsForTier(info.classId, info.tier);
  const name = getClassNameForSide(info.classId, info.team, playerFaction);
  const faction = resolveTeamAssetFaction(info.team, playerFaction);
  const tierName = getTierNameForSide(info.tier, info.team, playerFaction);
  const live = info.liveUnit;
  const liveStatus = live ? getUnitLiveSkillStatus(live, info.allLiveUnits, playerFaction) : null;
  const movement = {
    classId: info.classId,
    tier: info.tier,
    baseMoveSpeed: live?.moveSpeed ?? stats.moveSpeed,
    frenzyTicks: live?.frenzyTicks ?? 0,
    vanishTicks: live?.vanishTicks ?? 0,
    moveSlowTicks: live?.moveSlowTicks ?? 0,
  };
  const moveSpeed = computeEffectiveMoveSpeed(movement);
  const movementBonus = computeEffectiveMoveSpeed({
    ...movement,
    skirmisherBonus: getEligibleSkirmisherMoveBonus(info.classId, synergyRanks),
  }) - moveSpeed;
  const attackSpeed = live ? getEffectiveAttackSpeedForUnit(live, {}) : stats.atkSpeed;
  const attackSpeedBonus = (live
    ? getEffectiveAttackSpeedForUnit(live, synergyRanks)
    : attackSpeed * (1 + getEligibleArtilleryAtkSpeedBonus(info.classId, synergyRanks))) - attackSpeed;
  const critRate = live?.critRate ?? stats.critRate;
  const crit = Math.round(critRate * 100);
  const critBonus = Math.round(getEffectiveCritChanceForUnit({ classId: info.classId, critRate }, synergyRanks) * 100) - crit;
  const vanguardThreshold = getEligibleVanguardHpThreshold(info.classId, synergyRanks);
  const resource = getFactionResourceLabel(classSide === 'ai' ? 'machine' : 'magic');
  const hasActiveSynergy = def.tags.some((tag) => getEligibleSynergyRank(info.classId, tag, synergyRanks) > 0);

  const controlStat = info.classId === 'knight'
    ? { label: 'Taunt duration', seconds: info.tier >= 2 ? CLASS_BALANCE.knightProvocationDurationT2Sec : CLASS_BALANCE.knightProvocationDurationT1Sec }
    : info.classId === 'mage'
      ? { label: classSide === 'player' ? 'Freeze' : 'Paralysis', seconds: info.tier === 3 ? CLASS_BALANCE.mageSuperFreezeSecT3 : CLASS_BALANCE.mageSuperFreezeSecT1 }
      : null;
  const roundControlDuration = (sec: number) => Math.round(sec * 1000 / CLASS_BALANCE.tickMs) * CLASS_BALANCE.tickMs / 1000;
  const baseControlDuration = controlStat ? roundControlDuration(controlStat.seconds) : 0;
  const controlBonusDuration = controlStat
    ? roundControlDuration(computeDominionDurationSec(info.classId, synergyRanks, controlStat.seconds)) - baseControlDuration
    : 0;
  const controlBonus = controlStat && controlBonusDuration > 0
    ? { label: controlStat.label, value: `${formatStatNumber(baseControlDuration)}s`, bonus: `+${formatStatNumber(controlBonusDuration)}s` }
    : undefined;

  const hoverKey = `${info.source ?? 'board'}:${info.team}:${info.classId}:${info.tier}:${info.unitId ?? `${info.q},${info.r}`}`;

  const statItems: Array<{
    id: TooltipStatIconId;
    label: string;
    value: string;
    bonus?: string;
    tone?: string;
  }> = [
    {
      id: 'stat_health',
      label: 'HP',
      value: formatStatNumber(live ? live.hp : stats.hp),
      tone: live && live.hp < live.maxHp ? '#E08684' : undefined,
    },
    {
      id: 'stat_attack',
      label: 'ATK',
      value: String(live ? live.atk : stats.atk),
    },
    {
      id: 'stat_defense',
      label: 'DEF',
      value: String(live ? live.def : stats.def),
    },
    {
      id: 'stat_move_speed',
      label: 'MOV SPD',
      value: formatStatNumber(moveSpeed, 3),
      bonus: movementBonus > 0 ? `+${formatStatNumber(movementBonus, 3)}` : undefined,
      tone:
        live && moveSpeed > live.moveSpeed
          ? '#D8B4FE'
          : live && moveSpeed < live.moveSpeed
            ? '#7DD3FC'
            : undefined,
    },
    {
      id: 'stat_attack_speed',
      label: 'ATK SPD',
      value: formatStatNumber(attackSpeed, 3),
      bonus: attackSpeedBonus >= 0.0005 ? `+${formatStatNumber(attackSpeedBonus, 3)}` : undefined,
    },
    {
      id: 'stat_range',
      label: 'RANGE',
      value: String(live ? live.range : stats.range),
    },
    {
      id: 'stat_crit',
      label: 'CRIT',
      value: `${crit}%`,
      bonus: critBonus > 0 ? `+${critBonus}%` : undefined,
    },
  ];

  const resourceIconId: TooltipStatIconId =
    classSide === 'player' ? 'stat_mana' : 'stat_energy';
  const resourceText =
    info.energy !== undefined && info.maxEnergy !== undefined
      ? `${info.energy}/${info.maxEnergy}`
      : String(def.energyCost);

  return (
    <div
      ref={cardRef}
      role="tooltip"
      data-faction={faction}
      aria-label={`${name} (${tierName}) details`}
      style={{ left: coords.left, top: coords.top, zIndex: 'var(--z-tooltip)' }}
      className="unit-tooltip-panel fixed w-[404px] max-w-[calc(100vw-20px)] pointer-events-none"
    >
      {/* Header: Animated Sprite + Name + Two Smaller Tags + Tier Name on Right */}
      <div className="unit-tooltip-header">
        <UnitHoverSprite team={faction} classId={info.classId} hoverKey={hoverKey} size={52} />

        <div className="min-w-0 flex-1 flex flex-col justify-center gap-1">
          <div className="flex items-center justify-between gap-2">
            <span
              className="unit-tooltip-name whitespace-nowrap min-w-0"
              style={{
                color:
                  faction === 'humanity'
                    ? 'var(--fi-human-gold-bright)'
                    : 'var(--fi-machine-cyan)',
              }}
            >
              {name}
            </span>
            <span className="unit-tooltip-tier shrink-0">
              <TierRankIcon faction={faction} tier={info.tier} size={22} />
              <span>{tierName}</span>
            </span>
          </div>

          <div className="unit-tooltip-tags">
            {def.tags.map((tag, idx) => {
              const rank = getEligibleSynergyRank(info.classId, tag, synergyRanks);
              const { missingClass } = getSynergyProgress(synergyFormation, tag);
              const requirement = missingClass
                ? `Rank 3 needs ${getClassNameForSide(missingClass, info.team, playerFaction)}`
                : undefined;
              return (
                <React.Fragment key={tag}>
                  {idx > 0 && <span className="unit-tooltip-tag-sep" aria-hidden="true">·</span>}
                  <span className="unit-tooltip-tag" title={requirement}>
                    <ApprovedSynergyIcon faction={faction} synergyId={tag} tier={rank === 3 ? 'lv2' : rank === 2 ? 'lv1' : 'inactive'} size={11} />
                    <span>{SYNERGY_TOOLTIP_META[tag].name}</span>
                  </span>
                </React.Fragment>
              );
            })}
            {source === 'bench' && hasActiveSynergy && <span className="unit-tooltip-projection">If deployed</span>}
          </div>

          {liveStatus && liveStatus.activeTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {liveStatus.activeTags.slice(0, 3).map((tag, i) => (
                <span
                  key={i}
                  className="unit-tooltip-status-tag inline-flex items-center gap-1"
                  style={{
                    color:
                      tag.tone === 'cyan'
                        ? 'var(--fi-machine-cyan)'
                        : tag.tone === 'rose'
                          ? '#E08684'
                          : tag.tone === 'violet'
                            ? '#D8B4FE'
                            : tag.tone === 'emerald'
                              ? 'var(--fi-success)'
                              : 'var(--fi-human-gold-bright)',
                  }}
                >
                  <ApprovedStatusIcon label={tag.label} size={10} />
                  <span>{tag.compactLabel ?? tag.label}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 7-Stat Row (Icons + Numbers Only) */}
      <div className="unit-tooltip-stats" aria-label="Unit statistics">
        {statItems.map((item) => (
          <div
            key={item.id}
            className="unit-tooltip-stat-cell"
            title={`${item.label}: ${item.value}${item.bonus ? ` (${item.bonus})` : ''}`}
            aria-label={`${item.label} ${item.value}${item.bonus ? ` (${item.bonus})` : ''}`}
          >
            <ApprovedTooltipStatIcon id={item.id} size={12} />
            <span
              className="tabular-nums"
              style={item.tone ? { color: item.tone } : undefined}
            >
              {item.value}
            </span>
            {item.bonus && <span className="unit-tooltip-bonus">({item.bonus})</span>}
          </div>
        ))}
        {vanguardThreshold !== null && (
          <div className="unit-tooltip-stat-cell unit-tooltip-vanguard">
            <ApprovedTooltipStatIcon id={resourceIconId} size={12} />
            <span>Vanguard</span>
            <span className="unit-tooltip-bonus">(+1 {resource} / {vanguardThreshold} HP lost)</span>
          </div>
        )}
      </div>

      {/* Passive Ability Summary */}
      <UnitAbilitySummary
        ability={abilities.passive}
        tierStats={abilities.passiveStats}
        controlBonus={info.classId === 'knight' ? controlBonus : undefined}
      />

      {/* Super Ability Summary + Right Mana/Energy Cost Cell */}
      <div className="unit-tooltip-super-row">
        <UnitAbilitySummary
          ability={abilities.super}
          tierStats={abilities.superStats}
          controlBonus={info.classId === 'mage' ? controlBonus : undefined}
        />

        <div
          className="unit-tooltip-cost-box shrink-0"
          title={
            classSide === 'player'
              ? `Mana requirement: ${resourceText}`
              : `Energy requirement: ${resourceText}`
          }
          aria-label={
            classSide === 'player'
              ? `Mana ${resourceText}`
              : `Energy ${resourceText}`
          }
        >
          <ApprovedTooltipStatIcon id={resourceIconId} size={13} />
          <span className="tabular-nums">{resourceText}</span>
        </div>
      </div>
    </div>
  );
};
