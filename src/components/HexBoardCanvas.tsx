import React, { useEffect, useRef, useState } from 'react';
import { CLASS_DEFS } from '../engine/classes';
import {
  getActiveBenchDragClass,
  isValidClassId,
  setActiveBenchDragClass,
} from '../engine/economy';
import {
  DIR_ANGLES_RAD,
  HEX_DIRS,
  axialToPixel,
  defaultFacingDir,
  getAllHexes,
  getFrontDirs,
  getRearDirs,
  getZoneForHex,
  hexDistance,
  hexKey,
  isHexInTeamZone,
  pixelToAxial,
} from '../engine/hex';
import {
  AxialCoord,
  BattleSnapshot,
  BattleUnitState,
  ClassPSOProfile,
  GamePhase,
  GameSettings,
  PlacedUnit,
  Team,
  UnitClassId,
  VisualEffect,
} from '../engine/types';
import { predictFirstTarget } from './targetingPreview';
import { computeBoardLayout } from './battlefieldLayout';
import { drawPrepPortrait } from './prepPortraits';
import { drawUnitSprite, loadUnitSprites, type SpriteAnimation } from './unitSprites';
import { UnitShapeIcon } from './UnitShapeIcon';

export interface HoverUnitInfo {
  team: Team;
  classId: UnitClassId;
  tier: 1 | 2 | 3;
  q: number;
  r: number;
  hp?: number;
  maxHp?: number;
  shield?: number;
  energy?: number;
  maxEnergy?: number;
  liveUnit?: BattleUnitState;
  allLiveUnits?: BattleUnitState[];
  screenX: number;
  screenY: number;
}

interface HexBoardCanvasProps {
  phase: GamePhase;
  playerFormation: PlacedUnit[];
  aiFormation: PlacedUnit[];
  lastKnownAiFormation: PlacedUnit[];
  showLastAiOverlay: boolean;
  battleSnapshot: BattleSnapshot | null;
  selectedUnitId: string | null;
  armedBenchClass: UnitClassId | null;
  warningUnitIds: Set<string>;
  settings: GameSettings;
  playerWeights?: ClassPSOProfile;
  aiWeights?: ClassPSOProfile;
  onPlaceNewUnit: (classId: UnitClassId, q: number, r: number) => void;
  onMoveUnit: (unitId: string, q: number, r: number) => void;
  onSelectUnit: (unitId: string | null) => void;
  onRecallUnit: (unitId: string) => void;
  onHoverUnit: (info: HoverUnitInfo | null) => void;
  onDragUnitStateChange?: (state: { unitId: string; overBench: boolean } | null) => void;
}

interface BoardLayout {
  width: number;
  height: number;
  radius: number;
  originX: number;
  originY: number;
}

interface UnitVisualTween {
  fromQ: number;
  fromR: number;
  toQ: number;
  toR: number;
  moveStartMs: number;
  moveDurationMs: number;
  hpGhostStart: number;
  hpGhostDropMs: number;
  lastHp: number;
  lastAttackCount: number;
  lastEnergy: number;
  lastAlive: boolean;
  attackStartMs?: number;
  lungeToQ?: number;
  lungeToR?: number;
  lungeStartMs?: number;
}

interface TransientStrikeEffect {
  fromQ: number;
  fromR: number;
  toQ: number;
  toR: number;
  team: Team;
  startMs: number;
  durationMs: number;
}

interface TransientDeathRing {
  q: number;
  r: number;
  team: Team;
  startMs: number;
  durationMs: number;
}

interface TransientSuperBurst {
  unitId: string;
  q: number;
  r: number;
  startMs: number;
  durationMs: number;
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function hashEffectOffset(id: string): { dx: number; dy: number } {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  const slot = ((h % 5) + 5) % 5; // 0..4
  const dx = (slot - 2) * 6.5; // -13, -6.5, 0, +6.5, +13
  const dy = ((slot % 3) - 1) * 3;
  return { dx, dy };
}

function drawHexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    const px = cx + r * Math.cos(angle);
    const py = cy + r * Math.sin(angle);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function getColors(team: Team, colorBlind: boolean) {
  if (team === 'player') {
    return {
      fill: colorBlind ? '#0072B2' : '#2563EB',
      stroke: colorBlind ? '#56B4E9' : '#93C5FD',
      bar: colorBlind ? '#56B4E9' : '#38BDF8',
    };
  }
  return {
    fill: colorBlind ? '#D55E00' : '#EA580C',
    stroke: colorBlind ? '#E69F00' : '#FED7AA',
    bar: colorBlind ? '#E69F00' : '#FB923C',
  };
}

function drawUnitShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hexR: number,
  classId: UnitClassId,
  team: Team,
  tier: 1 | 2 | 3,
  facingDir: number,
  opts: {
    colorBlind: boolean;
    alive?: boolean;
    hitFlash?: boolean;
    frozen?: boolean;
    stunned?: boolean;
    shield?: number;
    selected?: boolean;
    warning?: boolean;
    ghostOverlay?: boolean;
    placementGhost?: boolean;
    hp?: number;
    hpGhost?: number;
    maxHp?: number;
    energy?: number;
    maxEnergy?: number;
    taunted?: boolean;
    slowed?: boolean;
    atkSpeedStacks?: number;
    attackCount?: number;
    frenzied?: boolean;
    ambushReady?: boolean;
    stealthed?: boolean;
    isBattle?: boolean;
    superPulse?: number;
    spriteAnimation?: SpriteAnimation;
    spriteFrame?: number;
    effectOpacity?: number;
    prepPortrait?: boolean;
  }
) {
  const def = CLASS_DEFS[classId];
  const baseRadius = hexR * 0.5 * (0.76 + def.sizeScale * 0.24);
  const colors = getColors(team, opts.colorBlind);
  const alive = opts.alive !== false;
  const superReady = Boolean(
    opts.isBattle && opts.maxEnergy && opts.energy !== undefined && opts.energy >= opts.maxEnergy
  );
  const pulse = opts.superPulse ?? 0;

  ctx.save();
  if (opts.placementGhost) {
    ctx.globalAlpha = 0.52;
  } else if (opts.ghostOverlay) {
    ctx.globalAlpha = 0.58;
  } else if (opts.stealthed && alive) {
    ctx.globalAlpha = 0.42;
  } else if (!alive) {
    ctx.globalAlpha = 0.2;
  }
  ctx.globalAlpha *= opts.effectOpacity ?? 1;

  // Vanish shimmer ring for Assassin / .exe, including the initial battle state.
  if (opts.stealthed && alive && !opts.ghostOverlay && !opts.placementGhost) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius + 6.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.88)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Super Ready gold aura on unit perimeter
  if (superReady && alive && !opts.ghostOverlay && !opts.placementGhost) {
    ctx.save();
    ctx.shadowColor = '#F5C542';
    ctx.shadowBlur = 10 + pulse * 8;
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius + 9.5, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(245, 197, 66, ${(0.45 + pulse * 0.45).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Selected or warning outer ring
  if (opts.selected) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius + 8, 0, Math.PI * 2);
    ctx.strokeStyle = opts.prepPortrait && !opts.colorBlind
      ? '#d2aa7f'
      : team === 'ai'
        ? opts.colorBlind
          ? '#E69F00'
          : '#FB923C'
        : opts.colorBlind
          ? '#56B4E9'
          : '#38BDF8';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }
  if (opts.warning) {
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius + 8, 0, Math.PI * 2);
    ctx.strokeStyle = '#F43F5E';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Tier gold ring (Tier 2 thin, Tier 3 thick glowing) — strictly #F5C542
  if (tier >= 2 && alive && !opts.placementGhost) {
    ctx.save();
    if (tier === 3) {
      ctx.shadowColor = '#F5C542';
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius + 4.5, 0, Math.PI * 2);
    ctx.strokeStyle = tier === 3 ? '#F5C542' : 'rgba(245, 197, 66, 0.78)';
    ctx.lineWidth = tier === 3 ? 2.8 : 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // Barbarian Frenzy crimson aura (<50% HP)
  if (opts.frenzied && alive && !opts.ghostOverlay && !opts.placementGhost) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius + 6, 0, Math.PI * 2);
    ctx.strokeStyle = '#F43F5E';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }

  // Compute exact visual midpoint angle of the 4 front hexes (opposite the 2 rear hexes)
  const getFrontCenterAngle = (dir: number): number => {
    const rearDirs = getRearDirs(dir);
    let rx = 0;
    let ry = 0;
    for (const d of rearDirs) {
      const a = DIR_ANGLES_RAD[d] ?? 0;
      rx += Math.cos(a);
      ry += Math.sin(a);
    }
    return rx !== 0 || ry !== 0 ? Math.atan2(-ry, -rx) : (DIR_ANGLES_RAD[dir] ?? 0);
  };
  const frontCenterAngle = getFrontCenterAngle(facingDir);

  // Knight / E-403 Front Ward directional brace arc (4 front hexes = 240°)
  // Shield aura
  if (opts.shield && opts.shield > 0 && alive) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius + 7.5, 0, Math.PI * 2);
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 2.3;
    ctx.setLineDash([6, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  const hasSprite = opts.prepPortrait || drawUnitSprite(ctx, team, classId, opts.spriteAnimation ?? 'idle',
    facingDir, opts.spriteFrame ?? 0, cx, cy, baseRadius);
  if (opts.prepPortrait) {
    const size = Math.max(12, Math.round(baseRadius / 5.5) * 12);
    drawPrepPortrait(ctx, classId, team, cx - size / 2, cy - size / 2, size);
  }

  // Geometric placeholder
  if (!hasSprite) {
    ctx.beginPath();
    if (def.shape === 'square') {
      const s = baseRadius * 0.86;
      ctx.roundRect(cx - s, cy - s, s * 2, s * 2, 4);
    } else if (def.shape === 'pentagon') {
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        const px = cx + baseRadius * Math.cos(a);
        const py = cy + baseRadius * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (def.shape === 'triangle') {
      const rot = frontCenterAngle;
      for (let i = 0; i < 3; i++) {
        const a = rot + (i * 2 * Math.PI) / 3;
        const px = cx + baseRadius * 1.08 * Math.cos(a);
        const py = cy + baseRadius * 1.08 * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (def.shape === 'circle') {
      ctx.arc(cx, cy, baseRadius * 0.9, 0, Math.PI * 2);
    } else {
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / 6;
        const px = cx + baseRadius * Math.cos(a);
        const py = cy + baseRadius * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }

    ctx.fillStyle = opts.hitFlash ? '#FFFFFF' : opts.frozen ? '#0284C7' : colors.fill;
    ctx.fill();

    ctx.lineWidth = team === 'ai' ? 2.2 : 2;
    ctx.strokeStyle = opts.frozen ? '#BAE6FD' : colors.stroke;
    if (team === 'ai') {
      ctx.setLineDash([5, 3]);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Facing direction notch/arrow centered across the 4 front hexes
  if (alive && !opts.ghostOverlay && !opts.placementGhost && !opts.prepPortrait) {
    const fAngle = frontCenterAngle;
    const tipDist = baseRadius + 4.5;
    const tx = cx + tipDist * Math.cos(fAngle);
    const ty = cy + tipDist * Math.sin(fAngle);
    const leftX = cx + (baseRadius - 2) * Math.cos(fAngle - 0.28);
    const leftY = cy + (baseRadius - 2) * Math.sin(fAngle - 0.28);
    const rightX = cx + (baseRadius - 2) * Math.cos(fAngle + 0.28);
    const rightY = cy + (baseRadius - 2) * Math.sin(fAngle + 0.28);

    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(leftX, leftY);
    ctx.lineTo(rightX, rightY);
    ctx.closePath();
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
  }

  // Tier pips inside unit base (2 pips for T2, 3 pips for T3)
  if (!opts.ghostOverlay && !opts.placementGhost && tier >= 2) {
    const pipSpacing = 5.5;
    const startX = cx - ((tier - 1) * pipSpacing) / 2;
    const pipY = cy + baseRadius * 0.56;
    for (let p = 0; p < tier; p++) {
      ctx.beginPath();
      ctx.arc(startX + p * pipSpacing, pipY, 2.0, 0, Math.PI * 2);
      ctx.fillStyle = '#F5C542';
      ctx.fill();
    }
  }

  if (!hasSprite) {
    ctx.fillStyle = opts.hitFlash ? '#0B0F17' : '#FFFFFF';
    ctx.font = `700 ${Math.max(11, Math.round(hexR * 0.3))}px Rajdhani, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.initial, cx, cy - (opts.ghostOverlay || opts.placementGhost || tier < 2 ? 0 : 2));
  }

  // HP Bar above unit and Segmented Energy Pip bar below unit
  if (alive && !opts.ghostOverlay && !opts.placementGhost && !opts.prepPortrait && opts.maxHp && opts.hp !== undefined) {
    const barW = Math.max(32, hexR * 0.94);
    const hpH = 5;
    const bx = cx - barW / 2;
    const by = cy - baseRadius - 12;

    ctx.fillStyle = 'rgba(8, 12, 20, 0.94)';
    ctx.fillRect(bx - 1, by - 1, barW + 2, hpH + 2);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 0.75;
    ctx.strokeRect(bx - 1, by - 1, barW + 2, hpH + 2);

    const hpFrac = Math.max(0, Math.min(1, opts.hp / opts.maxHp));
    if (opts.hpGhost !== undefined && opts.hpGhost > opts.hp) {
      const ghostFrac = Math.max(hpFrac, Math.min(1, opts.hpGhost / opts.maxHp));
      ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
      ctx.fillRect(bx, by, barW * ghostFrac, hpH);
    }
    ctx.fillStyle = colors.bar;
    ctx.fillRect(bx, by, barW * hpFrac, hpH);

    if (opts.shield && opts.shield > 0) {
      const shFrac = Math.min(1, opts.shield / opts.maxHp);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(bx, by, barW * shFrac, 2);
    }

    // Frozen crystalline diamond frame
    if (opts.frozen) {
      ctx.save();
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - baseRadius - 5);
      ctx.lineTo(cx + baseRadius + 5, cy);
      ctx.lineTo(cx, cy + baseRadius + 5);
      ctx.lineTo(cx - baseRadius - 5, cy);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // Segmented Energy Pip Bar below shape + pulsing #F5C542 gold glow when Super Ready
    if (opts.maxEnergy && opts.energy !== undefined) {
      const ey = cy + baseRadius + 6;
      const segCount = opts.maxEnergy;
      const gap = 1.5;
      const segW = (barW - gap * (segCount - 1)) / segCount;

      if (superReady) {
        ctx.save();
        ctx.shadowColor = '#F5C542';
        ctx.shadowBlur = 8 + pulse * 8;
        ctx.fillStyle = `rgba(245, 197, 66, ${(0.28 + pulse * 0.25).toFixed(2)})`;
        ctx.fillRect(bx - 2, ey - 1.5, barW + 4, 6.5);
        ctx.restore();
      }

      for (let s = 0; s < segCount; s++) {
        const sx = bx + s * (segW + gap);
        ctx.fillStyle =
          s < opts.energy
            ? superReady
              ? '#FFE57F'
              : '#F5C542'
            : 'rgba(15, 23, 42, 0.95)';
        ctx.fillRect(sx, ey, segW, 3.5);
      }
    }

    // Skill & Passive micro-badges on unit perimeter during Battle
    if (opts.isBattle) {
      if (classId === 'archer' && opts.atkSpeedStacks && opts.atkSpeedStacks > 0) {
        ctx.fillStyle = '#10B981';
        ctx.fillRect(cx + baseRadius - 4, cy - baseRadius - 4, 17, 11);
        ctx.fillStyle = '#022C22';
        ctx.font = '700 8px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`x${opts.atkSpeedStacks}`, cx + baseRadius + 4.5, cy - baseRadius + 1.5);
      } else if (classId === 'barbarian' && opts.frenzied) {
        ctx.fillStyle = '#F43F5E';
        ctx.fillRect(cx + baseRadius - 4, cy - baseRadius - 4, 17, 11);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 8px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+2', cx + baseRadius + 4.5, cy - baseRadius + 1.5);
      } else if (classId === 'assassin' && opts.ambushReady) {
        ctx.fillStyle = '#C084FC';
        ctx.beginPath();
        ctx.moveTo(cx + baseRadius + 4, cy - baseRadius - 5);
        ctx.lineTo(cx + baseRadius + 9, cy - baseRadius + 1);
        ctx.lineTo(cx + baseRadius + 4, cy - baseRadius + 7);
        ctx.lineTo(cx + baseRadius - 1, cy - baseRadius + 1);
        ctx.closePath();
        ctx.fill();
      }

      if (classId === 'barbarian' && opts.attackCount !== undefined) {
        const step = opts.attackCount % 3;
        for (let b = 0; b < 3; b++) {
          ctx.beginPath();
          ctx.arc(cx - baseRadius + b * 4.5, cy + baseRadius + 2, 1.8, 0, Math.PI * 2);
          ctx.fillStyle =
            b < step ? '#34D399' : step === 2 && b === 2 ? '#6EE7B7' : 'rgba(148, 163, 184, 0.35)';
          ctx.fill();
        }
      }

      if (opts.stunned) {
        ctx.fillStyle = '#F43F5E';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✕', cx - baseRadius - 6, cy - 5);
      } else if (opts.taunted) {
        ctx.fillStyle = '#FB923C';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', cx - baseRadius - 6, cy - 5);
      }
      if (opts.slowed) {
        ctx.fillStyle = '#C084FC';
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('▼', cx - baseRadius - 6, cy + 5);
      }
    }
  }

  ctx.restore();
}

function drawVisualEffect(
  ctx: CanvasRenderingContext2D,
  eff: VisualEffect,
  layout: BoardLayout,
  showDamageNumbers: boolean,
  colorBlindMode: boolean,
  reducedMotion = false
) {
  if (eff.type === 'shadow_slash' && eff.shadowSlash) {
    const cast = eff.shadowSlash;
    const frame = eff.maxTtlTicks - eff.ttlTicks;
    const origin = axialToPixel(cast.origin.q, cast.origin.r, layout.radius, layout.originX, layout.originY);
    if (!reducedMotion && frame < 3) {
      drawUnitShape(ctx, origin.x, origin.y, layout.radius, 'assassin', eff.team, 3, cast.originFacingDir, {
        colorBlind: colorBlindMode, spriteAnimation: 'super', spriteFrame: frame, stealthed: cast.initialVanishActive,
      });
    }

    for (const [index, clone] of cast.clones.entries()) {
      const landing = axialToPixel(clone.landingHex.q, clone.landingHex.r, layout.radius, layout.originX, layout.originY);
      if (!reducedMotion && frame === 2) {
        const angle = Math.atan2(landing.y - origin.y, landing.x - origin.x);
        const offset = layout.radius * 0.45;
        drawUnitShape(ctx, origin.x + Math.cos(angle) * offset, origin.y + Math.sin(angle) * offset,
          layout.radius, 'assassin', eff.team, 3, clone.facingDir, {
            colorBlind: colorBlindMode, spriteAnimation: 'super', spriteFrame: frame, effectOpacity: 0.5,
          });
      }
      if (!reducedMotion && frame >= 3 && frame <= 4) {
        drawVisualEffect(ctx, {
          ...eff, type: 'teleport', targetQ: clone.landingHex.q, targetR: clone.landingHex.r,
          ttlTicks: 5 - frame, maxTtlTicks: 2,
        }, layout, showDamageNumbers, colorBlindMode);
      }
      if (!reducedMotion && frame >= 4 && frame <= 6) {
        drawUnitShape(ctx, landing.x, landing.y, layout.radius, 'assassin', eff.team, 3, clone.facingDir, {
          colorBlind: colorBlindMode, spriteAnimation: 'super', spriteFrame: frame,
          effectOpacity: frame === 6 && index !== cast.winningCloneIndex ? 0.3 : 0.72,
        });
      }
      const strikeFrame = reducedMotion ? 0 : 5;
      if (frame >= strikeFrame && frame < strikeFrame + 2) {
        drawVisualEffect(ctx, {
          ...eff, id: `${eff.id}_${index}`, type: 'melee_swipe', ...clone.landingHex,
          targetQ: clone.targetHex.q, targetR: clone.targetHex.r, isCrit: clone.critical,
          ttlTicks: strikeFrame + 4 - frame, maxTtlTicks: 4,
        }, layout, showDamageNumbers, colorBlindMode);
      }
      if (frame >= strikeFrame) {
        const damage = Number(clone.actualHPDamage.toFixed(2));
        drawVisualEffect(ctx, {
          ...eff, type: 'damage', ...clone.targetHex, text: clone.critical ? `${damage}!` : String(damage),
          isCrit: clone.critical, ttlTicks: 8 + strikeFrame - frame, maxTtlTicks: 8,
        }, layout, showDamageNumbers, colorBlindMode);
      }
    }
    return;
  }
  const progress = 1 - eff.ttlTicks / Math.max(1, eff.maxTtlTicks);
  const alpha = Math.max(0, 1 - progress * 0.85);
  const pos = axialToPixel(eff.q, eff.r, layout.radius, layout.originX, layout.originY);
  const color =
    eff.team === 'player'
      ? colorBlindMode
        ? '#56B4E9'
        : '#38BDF8'
      : colorBlindMode
        ? '#E69F00'
        : '#FB923C';

  ctx.save();
  ctx.globalAlpha = alpha;

  if (eff.type === 'projectile' && eff.targetQ !== undefined && eff.targetR !== undefined) {
    const dest = axialToPixel(eff.targetQ, eff.targetR, layout.radius, layout.originX, layout.originY);
    const t = Math.min(1, progress * 1.2);
    const curX = pos.x + (dest.x - pos.x) * t;
    const curY = pos.y + (dest.y - pos.y) * t;
    const tailT = Math.max(0, t - 0.36);
    const tailX = pos.x + (dest.x - pos.x) * tailT;
    const tailY = pos.y + (dest.y - pos.y) * tailT;
    const angle = Math.atan2(dest.y - pos.y, dest.x - pos.x);
    const projColor = eff.isCrit ? '#F5C542' : color;

    ctx.globalAlpha = 1;
    if (eff.projectileStyle === 'orb' || eff.projectileStyle === 'super_orb') {
      const orbRadius = eff.projectileStyle === 'super_orb' ? 7 : 4.5;
      ctx.save();
      ctx.shadowColor = projColor;
      ctx.shadowBlur = 10;
      ctx.strokeStyle = projColor;
      ctx.lineWidth = eff.projectileStyle === 'super_orb' ? 4 : 2.5;
      ctx.globalAlpha = 0.58 * (1 - progress * 0.5);
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      ctx.globalAlpha = 0.38;
      ctx.fillStyle = projColor;
      ctx.beginPath();
      ctx.arc(curX, curY, orbRadius * 1.85, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(curX, curY, orbRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = projColor;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.strokeStyle = projColor;
      ctx.lineWidth = eff.isCrit ? 3 : 2.2;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      const headLen = eff.isCrit ? 9 : 7;
      ctx.save();
      ctx.translate(curX, curY);
      ctx.rotate(angle);
      ctx.fillStyle = eff.isCrit ? '#FFE57F' : '#F8FAFC';
      ctx.strokeStyle = projColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(headLen * 0.7, 0);
      ctx.lineTo(-headLen * 0.5, -headLen * 0.45);
      ctx.lineTo(-headLen * 0.25, 0);
      ctx.lineTo(-headLen * 0.5, headLen * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (t >= 0.8) {
      const impAlpha = Math.max(0, 1 - (t - 0.8) / 0.2);
      ctx.globalAlpha = impAlpha * 0.75;
      ctx.strokeStyle = projColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(dest.x, dest.y, layout.radius * (0.2 + (t - 0.8) * 1.4), 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (eff.type === 'aoe_ring' || eff.type === 'taunt_ring') {
    const rad = layout.radius * (0.7 + progress * 1.15);
    drawHexPath(ctx, pos.x, pos.y, rad);
    ctx.strokeStyle = eff.type === 'taunt_ring' ? '#F5C542' : color;
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (eff.type === 'flower_aoe') {
    drawHexPath(ctx, pos.x, pos.y, layout.radius * (0.9 + progress * 0.95));
    ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.fill();
    ctx.strokeStyle = '#7DD3FC';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else if (eff.type === 'cone_rays' && (eff.rayAnglesRad || eff.directions)) {
    const angles = eff.rayAnglesRad ?? (eff.directions ?? []).map((d) => DIR_ANGLES_RAD[d] ?? 0);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    for (const a of angles) {
      const len = layout.radius * 9 * Math.min(1, progress * 2.2);
      const bx = pos.x + Math.cos(a) * len;
      const by = pos.y + Math.sin(a) * len;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(bx, by);
      ctx.stroke();

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(a);
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(-5, -4);
      ctx.lineTo(-5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (eff.type === 'teleport' && eff.targetQ !== undefined && eff.targetR !== undefined) {
    const dest = axialToPixel(eff.targetQ, eff.targetR, layout.radius, layout.originX, layout.originY);
    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(dest.x, dest.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Blink departure & arrival rings
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, layout.radius * 0.35 * (1 - progress * 0.5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(dest.x, dest.y, layout.radius * (0.25 + progress * 0.45), 0, Math.PI * 2);
    ctx.stroke();
  } else if (eff.type === 'splash_arc' && eff.targetQ !== undefined && eff.targetR !== undefined) {
    const dest = axialToPixel(eff.targetQ, eff.targetR, layout.radius, layout.originX, layout.originY);
    const midX = (pos.x + dest.x) / 2 + (dest.y - pos.y) * 0.14;
    const midY = (pos.y + dest.y) / 2 - (dest.x - pos.x) * 0.14;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(midX, midY);
    ctx.lineTo(dest.x, dest.y);
    ctx.stroke();
  } else if (eff.type === 'melee_swipe' && eff.targetQ !== undefined && eff.targetR !== undefined) {
    const dest = axialToPixel(eff.targetQ, eff.targetR, layout.radius, layout.originX, layout.originY);
    const angle = Math.atan2(dest.y - pos.y, dest.x - pos.x);
    const jitter = hashEffectOffset(eff.id);
    const flip = Math.round(jitter.dx) % 2 === 0 ? 1 : -1;
    const sweepEase = easeOutCubic(Math.min(1, progress * 1.15));
    const slashColor = eff.isCrit ? '#F5C542' : color;
    const cx = pos.x + (dest.x - pos.x) * 0.62;
    const cy = pos.y + (dest.y - pos.y) * 0.62;
    const arcR = layout.radius * (eff.isCrit ? 0.62 : 0.52);

    const span = 2.15;
    const headAngle = angle + flip * (-span * 0.48 + sweepEase * span * 0.96);
    const tailAngle = headAngle - flip * (1.25 * (1 - progress * 0.35));
    const startA = Math.min(headAngle, tailAngle);
    const endA = Math.max(headAngle, tailAngle);

    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - Math.pow(progress, 1.8));
    ctx.lineCap = 'round';
    ctx.shadowColor = slashColor;
    ctx.shadowBlur = eff.isCrit ? 12 : 8;

    // Outer team/crit energy arc
    ctx.strokeStyle = slashColor;
    ctx.lineWidth = eff.isCrit ? 6 : 4.5;
    ctx.beginPath();
    ctx.arc(cx, cy, arcR, startA, endA);
    ctx.stroke();

    // Bright inner steel core
    ctx.strokeStyle = eff.isCrit ? '#FEF08A' : '#F8FAFC';
    ctx.lineWidth = eff.isCrit ? 2.6 : 2;
    ctx.beginPath();
    ctx.arc(cx, cy, arcR, startA, endA);
    ctx.stroke();

    // Sharp impact flash along the slash line at leading tip
    const tipX = cx + Math.cos(headAngle) * arcR;
    const tipY = cy + Math.sin(headAngle) * arcR;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(tipX, tipY, eff.isCrit ? 3.2 : 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (eff.type === 'barbarian_cleave') {
    const spinEase = easeOutCubic(Math.min(1, progress * 1.05));
    const baseDir = eff.directions?.[0] ?? 1;
    const baseAngle = DIR_ANGLES_RAD[baseDir] ?? 0;
    const headAngle = baseAngle + spinEase * Math.PI * 2.25;
    const trailSpan = Math.PI * 1.35 * (1 - progress * 0.25);
    const outerR = layout.radius * (1.18 + spinEase * 0.22);
    const innerR = layout.radius * (0.78 + spinEase * 0.14);
    const fade = Math.max(0, 1 - Math.pow(progress, 2));
    const primaryCleave = '#FB7185';

    ctx.save();
    // Subtle ground shockwave ring across the 6 surrounding hexes
    ctx.globalAlpha = fade * 0.55;
    drawHexPath(ctx, pos.x, pos.y, layout.radius * (0.9 + spinEase * 0.85));
    ctx.strokeStyle = primaryCleave;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Full-circle spinning cleave wave around the barbarian
    ctx.globalAlpha = fade;
    ctx.lineCap = 'round';
    ctx.shadowColor = primaryCleave;
    ctx.shadowBlur = 12;

    // Outer wide crimson blade arc
    ctx.strokeStyle = primaryCleave;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, outerR, headAngle - trailSpan, headAngle);
    ctx.stroke();

    // Secondary inner sweeping arc
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, innerR, headAngle - trailSpan * 0.85, headAngle - 0.12);
    ctx.stroke();

    // Crisp hot-white blade edge
    ctx.strokeStyle = '#FFF1F2';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, outerR + 1, headAngle - trailSpan * 0.55, headAngle);
    ctx.stroke();

    // Leading axe-tip glint
    const tipX = pos.x + Math.cos(headAngle) * outerR;
    const tipY = pos.y + Math.sin(headAngle) * outerR;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(tipX, tipY, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (eff.type === 'cleave_arc' && eff.targetQ !== undefined && eff.targetR !== undefined) {
    const dest = axialToPixel(eff.targetQ, eff.targetR, layout.radius, layout.originX, layout.originY);
    const angle = Math.atan2(dest.y - pos.y, dest.x - pos.x);
    const cx = pos.x + (dest.x - pos.x) * 0.55;
    const cy = pos.y + (dest.y - pos.y) * 0.55;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#FB7185';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, layout.radius * 0.5, angle - 0.9, angle + 0.9);
    ctx.stroke();
    ctx.strokeStyle = '#FFF1F2';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, layout.radius * 0.5, angle - 0.65, angle + 0.65);
    ctx.stroke();
    ctx.restore();
  } else if (eff.type === 'shatter') {
    drawHexPath(ctx, pos.x, pos.y, layout.radius * 0.75);
    ctx.strokeStyle = '#BAE6FD';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else if ((eff.type === 'damage' || eff.type === 'heal') && showDamageNumbers && eff.text) {
    const jitter = hashEffectOffset(eff.id);
    const rise = easeOutCubic(progress) * 26;
    const xPos = pos.x + jitter.dx;
    const yOff = -layout.radius * 0.58 - rise + jitter.dy;
    ctx.font = eff.isCrit
      ? `700 ${Math.round(layout.radius * 0.37)}px "JetBrains Mono", monospace`
      : `600 ${Math.round(layout.radius * 0.28)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(6, 9, 15, 0.94)';
    ctx.strokeText(eff.text, xPos, pos.y + yOff);
    ctx.fillStyle = eff.type === 'heal' ? '#34D399' : eff.isCrit ? '#F5C542' : '#F8FAFC';
    ctx.fillText(eff.text, xPos, pos.y + yOff);
  }

  ctx.restore();
}

function drawTargetIndicator(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  fromCoord: AxialCoord,
  toCoord: AxialCoord,
  attackerTeam: Team,
  badgeText: string,
  colorBlindMode: boolean,
  blinkTo?: AxialCoord,
  fromPixelOverride?: { x: number; y: number },
  toPixelOverride?: { x: number; y: number }
) {
  const p1 =
    fromPixelOverride ??
    axialToPixel(fromCoord.q, fromCoord.r, layout.radius, layout.originX, layout.originY);
  const p2 =
    toPixelOverride ??
    axialToPixel(toCoord.q, toCoord.r, layout.radius, layout.originX, layout.originY);
  const lineColor =
    attackerTeam === 'player'
      ? colorBlindMode
        ? '#56B4E9'
        : '#38BDF8'
      : colorBlindMode
        ? '#E69F00'
        : '#FB923C';
  const reticleColor = colorBlindMode ? '#CC79A7' : '#F43F5E';

  ctx.save();

  // Optional Assassin opening blink arc & landing ring
  if (blinkTo && (blinkTo.q !== fromCoord.q || blinkTo.r !== fromCoord.r)) {
    const pb = axialToPixel(blinkTo.q, blinkTo.r, layout.radius, layout.originX, layout.originY);
    const midX = (p1.x + pb.x) / 2 + (pb.y - p1.y) * 0.12;
    const midY = (p1.y + pb.y) / 2 - (pb.x - p1.x) * 0.12;

    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.quadraticCurveTo(midX, midY, pb.x, pb.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const br = layout.radius * 0.36;
    ctx.fillStyle = 'rgba(192, 132, 252, 0.16)';
    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(pb.x, pb.y, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#E9D5FF';
    ctx.fillText('BLINK', pb.x, pb.y);
  }

  // Vector line from attacker center toward enemy perimeter
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy);
  const ux = dist > 0.01 ? dx / dist : 0;
  const uy = dist > 0.01 ? dy / dist : -1;
  const startPad = layout.radius * 0.42;
  const endPad = layout.radius * 0.6;
  const sx = dist > startPad + endPad ? p1.x + ux * startPad : p1.x;
  const sy = dist > startPad + endPad ? p1.y + uy * startPad : p1.y;
  const ex = dist > startPad + endPad ? p2.x - ux * endPad : p2.x;
  const ey = dist > startPad + endPad ? p2.y - uy * endPad : p2.y;

  ctx.shadowColor = lineColor;
  ctx.shadowBlur = 8;
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 4]);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.setLineDash([]);

  // Sharp directional arrowhead
  const angle = Math.atan2(dy, dx);
  const headLen = 9;
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(angle);
  ctx.fillStyle = lineColor;
  ctx.beginPath();
  ctx.moveTo(4, 0);
  ctx.lineTo(-headLen, -5);
  ctx.lineTo(-headLen * 0.65, 0);
  ctx.lineTo(-headLen, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Corner target reticle brackets around enemy unit
  const rSize = layout.radius * 0.58;
  const bLen = Math.max(6, layout.radius * 0.2);
  ctx.shadowColor = reticleColor;
  ctx.shadowBlur = 8;
  ctx.strokeStyle = reticleColor;
  ctx.lineWidth = 2.2;
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  for (const [cxSign, cySign] of corners) {
    const bx = p2.x + cxSign * rSize;
    const by = p2.y + cySign * rSize;
    ctx.beginPath();
    ctx.moveTo(bx - cxSign * bLen, by);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx, by - cySign * bLen);
    ctx.stroke();
  }

  // High-contrast micro label pill above targeted enemy
  ctx.shadowBlur = 0;
  ctx.font = '700 9px "JetBrains Mono", monospace';
  const labelW = ctx.measureText(badgeText).width + 10;
  const labelH = 14;
  const lx = p2.x - labelW / 2;
  const ly = p2.y - layout.radius * 0.88 - labelH;
  ctx.fillStyle = 'rgba(11, 15, 23, 0.94)';
  ctx.strokeStyle = reticleColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(lx, ly, labelW, labelH, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFE4E6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, p2.x, ly + labelH / 2 + 0.5);

  ctx.restore();
}

export const HexBoardCanvas: React.FC<HexBoardCanvasProps> = ({
  phase,
  playerFormation,
  aiFormation,
  lastKnownAiFormation,
  showLastAiOverlay,
  battleSnapshot,
  selectedUnitId,
  armedBenchClass,
  warningUnitIds,
  settings,
  playerWeights,
  aiWeights,
  onPlaceNewUnit,
  onMoveUnit,
  onSelectUnit,
  onRecallUnit,
  onHoverUnit,
  onDragUnitStateChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 640, height: 500 });
  const [hoveredHex, setHoveredHex] = useState<AxialCoord | null>(null);
  const [draggingUnitId, setDraggingUnitId] = useState<string | null>(null);
  const [dragBenchActive, setDragBenchActive] = useState(false);
  const [dragOverlay, setDragOverlay] = useState<{
    unitId: string;
    x: number;
    y: number;
    overBench: boolean;
  } | null>(null);
  const dragMetaRef = useRef<{
    unitId: string;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const animRef = useRef<{
    lastTick: number | null;
    tweens: Map<string, UnitVisualTween>;
    strikes: TransientStrikeEffect[];
    deathRings: TransientDeathRing[];
    superBursts: TransientSuperBurst[];
  }>({
    lastTick: null,
    tweens: new Map(),
    strikes: [],
    deathRings: [],
    superBursts: [],
  });
  const renderFrameRef = useRef<(now: number) => boolean>(() => false);

  useEffect(() => {
    let mounted = true;
    void loadUnitSprites().then(() => {
      if (mounted) renderFrameRef.current(performance.now());
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        const h = Math.floor(entry.contentRect.height);
        if (w > 100 && h > 100) {
          setSize({ width: w, height: h });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = computeBoardLayout(size.width, size.height);

  // Sync visual tweens whenever a new battle snapshot arrives
  useEffect(() => {
    const isBattleView = (phase === 'BATTLE' || phase === 'RESULT') && battleSnapshot !== null;
    const anim = animRef.current;
    if (!isBattleView || !battleSnapshot) {
      anim.lastTick = null;
      anim.tweens.clear();
      anim.strikes = [];
      anim.deathRings = [];
      anim.superBursts = [];
      return;
    }

    const now = performance.now();
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resetAll =
      anim.lastTick === null ||
      battleSnapshot.tick === 0 ||
      battleSnapshot.tick < anim.lastTick ||
      battleSnapshot.tick - anim.lastTick > 2;

    if (resetAll) {
      anim.tweens.clear();
      anim.strikes = [];
      anim.deathRings = [];
      anim.superBursts = [];
      for (const u of battleSnapshot.units) {
        anim.tweens.set(u.id, {
          fromQ: u.q,
          fromR: u.r,
          toQ: u.q,
          toR: u.r,
          moveStartMs: now,
          moveDurationMs: 0,
          hpGhostStart: u.hp,
          hpGhostDropMs: now,
          lastHp: u.hp,
          lastAttackCount: u.attackCount,
          lastEnergy: u.energy,
          lastAlive: u.alive,
        });
      }
      anim.lastTick = battleSnapshot.tick;
      return;
    }

    for (const u of battleSnapshot.units) {
      const prev = anim.tweens.get(u.id);
      if (!prev) {
        anim.tweens.set(u.id, {
          fromQ: u.q,
          fromR: u.r,
          toQ: u.q,
          toR: u.r,
          moveStartMs: now,
          moveDurationMs: 0,
          hpGhostStart: u.hp,
          hpGhostDropMs: now,
          lastHp: u.hp,
          lastAttackCount: u.attackCount,
          lastEnergy: u.energy,
          lastAlive: u.alive,
        });
        continue;
      }

      // Compute current visual axial pos before starting new tween
      let curQ = prev.toQ;
      let curR = prev.toR;
      if (prev.moveDurationMs > 0) {
        const mt = easeOutCubic((now - prev.moveStartMs) / prev.moveDurationMs);
        curQ = prev.fromQ + (prev.toQ - prev.fromQ) * mt;
        curR = prev.fromR + (prev.toR - prev.fromR) * mt;
      }

      const shadowSlashCast = u.classId === 'assassin' && u.tier === 3 && battleSnapshot.effects.some(({ shadowSlash }) =>
        shadowSlash?.assassinId === u.id && shadowSlash.timestampMs === battleSnapshot.elapsedMs);
      if (shadowSlashCast) prev.lungeStartMs = undefined;
      if (!reduced && !shadowSlashCast && (u.q !== prev.toQ || u.r !== prev.toR)) {
        const stepDist = hexDistance({ q: prev.toQ, r: prev.toR }, { q: u.q, r: u.r });
        prev.fromQ = curQ;
        prev.fromR = curR;
        prev.toQ = u.q;
        prev.toR = u.r;
        prev.moveStartMs = now;
        prev.moveDurationMs = stepDist > 1 ? 95 : 155;
      } else if (reduced || shadowSlashCast) {
        prev.fromQ = u.q;
        prev.fromR = u.r;
        prev.toQ = u.q;
        prev.toR = u.r;
        prev.moveDurationMs = 0;
      }

      // Trailing HP ghost bar when damaged
      const currentGhost =
        prev.hpGhostStart > prev.lastHp
          ? prev.lastHp +
            (prev.hpGhostStart - prev.lastHp) *
              (1 - easeOutCubic((now - prev.hpGhostDropMs) / 340))
          : prev.lastHp;
      if (u.hp < prev.lastHp) {
        prev.hpGhostStart = Math.max(currentGhost, prev.lastHp);
        prev.hpGhostDropMs = now;
      } else if (u.hp > prev.lastHp) {
        prev.hpGhostStart = u.hp;
        prev.hpGhostDropMs = now;
      }

      // Melee strike slash + lunge when a range-1 unit lands a basic attack
      if (!reduced && u.alive && u.attackCount > prev.lastAttackCount) prev.attackStartMs = now;
      if (!reduced && u.alive && u.range === 1 && u.attackCount > prev.lastAttackCount && u.targetId) {
        const tgt = battleSnapshot.units.find((e) => e.id === u.targetId);
        if (tgt) {
          anim.strikes.push({
            fromQ: u.q,
            fromR: u.r,
            toQ: tgt.q,
            toR: tgt.r,
            team: u.team,
            startMs: now,
            durationMs: 170,
          });
          prev.lungeToQ = tgt.q;
          prev.lungeToR = tgt.r;
          prev.lungeStartMs = now;
        }
      }

      // Super cast halo burst when energy drains to 0 from full
      if (!reduced && !shadowSlashCast && u.alive && prev.lastEnergy >= u.maxEnergy && u.energy === 0) {
        anim.superBursts.push({
          unitId: u.id,
          q: u.q,
          r: u.r,
          startMs: now,
          durationMs: 260,
        });
      }

      // Eliminated pulse ring when unit falls (icon disappears cleanly)
      if (!reduced && prev.lastAlive && !u.alive) {
        anim.deathRings.push({
          q: u.q,
          r: u.r,
          team: u.team,
          startMs: now,
          durationMs: 280,
        });
      }

      prev.lastHp = u.hp;
      prev.lastAttackCount = u.attackCount;
      prev.lastEnergy = u.energy;
      prev.lastAlive = u.alive;
    }

    // Prune expired transient effects
    anim.strikes = anim.strikes.filter((s) => now - s.startMs < s.durationMs);
    anim.deathRings = anim.deathRings.filter((d) => now - d.startMs < d.durationMs);
    anim.superBursts = anim.superBursts.filter((b) => now - b.startMs < b.durationMs);
    anim.lastTick = battleSnapshot.tick;
  }, [phase, battleSnapshot]);

  // Define frame renderer (called both by prop changes and 60fps RAF without React setState)
  renderFrameRef.current = (now: number): boolean => {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.floor(size.width * dpr);
    const targetH = Math.floor(size.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isBattleView = (phase === 'BATTLE' || phase === 'RESULT') && battleSnapshot !== null;
    const hasSuperReady =
      isBattleView &&
      Boolean(battleSnapshot?.units.some((u) => u.alive && u.energy >= u.maxEnergy));
    const superPulse = hasSuperReady
      ? reduced
        ? 0.6
        : 0.5 + 0.5 * Math.sin(now * 0.007)
      : 0;
    const allHexes = getAllHexes();

    // Determine hovered or selected unit for range / front-rear overlays
    let inspectUnit: { q: number; r: number; range: number; facingDir: number; team: Team } | null = null;
    if (isBattleView && battleSnapshot) {
      const target =
        battleSnapshot.units.find((u) => u.alive && u.id === selectedUnitId) ??
        (hoveredHex
          ? battleSnapshot.units.find((u) => u.alive && u.q === hoveredHex.q && u.r === hoveredHex.r)
          : undefined);
      if (target) {
        inspectUnit = {
          q: target.q,
          r: target.r,
          range: target.range,
          facingDir: target.facingDir,
          team: target.team,
        };
      }
    } else {
      const pTarget =
        playerFormation.find((u) => u.id === selectedUnitId) ??
        (hoveredHex
          ? playerFormation.find((u) => u.q === hoveredHex.q && u.r === hoveredHex.r)
          : undefined);
      const visibleAi =
        phase === 'PLAN'
          ? showLastAiOverlay
            ? lastKnownAiFormation
            : []
          : phase === 'PSO_TUNING'
            ? aiFormation
            : [];
      const aTarget = !pTarget
        ? visibleAi.find((u) => u.id === selectedUnitId) ??
          (hoveredHex ? visibleAi.find((u) => u.q === hoveredHex.q && u.r === hoveredHex.r) : undefined)
        : undefined;
      const found = pTarget ?? aTarget;
      if (found) {
        const team: Team = pTarget ? 'player' : 'ai';
        inspectUnit = {
          q: found.q,
          r: found.r,
          range: CLASS_DEFS[found.classId].range,
          facingDir: defaultFacingDir(team),
          team,
        };
      }
    }

    const frontHexKeys = new Set<string>();
    const rearHexKeys = new Set<string>();
    if (inspectUnit && settings.showFacingArcs) {
      for (const d of getFrontDirs(inspectUnit.facingDir)) {
        frontHexKeys.add(hexKey(inspectUnit.q + HEX_DIRS[d].q, inspectUnit.r + HEX_DIRS[d].r));
      }
      for (const d of getRearDirs(inspectUnit.facingDir)) {
        rearHexKeys.add(hexKey(inspectUnit.q + HEX_DIRS[d].q, inspectUnit.r + HEX_DIRS[d].r));
      }
    }

    // 1. Draw Hex Tiles with subtle bevel & hover lift
    const isPlacing =
      phase === 'PLAN' && (draggingUnitId !== null || armedBenchClass !== null || dragBenchActive);

    for (const h of allHexes) {
      const basePos = axialToPixel(h.q, h.r, layout.radius, layout.originX, layout.originY);
      const zone = phase === 'PLAN' ? getZoneForHex(h.q, h.r) : null;
      const isHovered = hoveredHex && hoveredHex.q === h.q && hoveredHex.r === h.r;
      const x = basePos.x;
      const y = isHovered && phase === 'PLAN' ? basePos.y - 1.5 : basePos.y;
      const isDropHighlight = isPlacing && zone === 'player';
      const isBlockedHover = isPlacing && !isDropHighlight && isHovered;

      const tileRadius = layout.radius - (phase === 'PLAN' ? 0.8 : 2);
      drawHexPath(ctx, x, y, tileRadius);

      let fill =
        zone === 'ai'
          ? 'rgba(151, 106, 177, 0.11)'
          : zone === 'player'
            ? 'rgba(102, 150, 125, 0.13)'
            : 'rgba(148, 127, 173, 0.07)';
      if (phase === 'PLAN') {
        fill = zone === 'player'
          ? 'rgba(54, 89, 92, 0.50)'
          : zone === 'ai' ? 'rgba(68, 43, 75, 0.47)' : 'rgba(36, 30, 52, 0.72)';
      }
      if (settings.colorBlindMode) {
        fill =
          zone === 'ai'
            ? 'rgba(213, 94, 0, 0.1)'
            : zone === 'player'
              ? 'rgba(0, 114, 178, 0.1)'
              : 'rgba(148, 163, 184, 0.09)';
      }
      ctx.fillStyle = fill;
      ctx.fill();

      // Subtle inner top bevel for hologram depth
      if (phase !== 'PLAN') {
        drawHexPath(ctx, x, y, layout.radius - 4.5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      drawHexPath(ctx, x, y, tileRadius);

      // Range overlay
      if (inspectUnit && settings.showRangeOverlay) {
        const dist = hexDistance(inspectUnit, h);
        if (dist > 0 && dist <= inspectUnit.range) {
          ctx.fillStyle = 'rgba(169, 215, 226, 0.14)';
          ctx.fill();
        }
      }

      // Front / Rear arc overlay
      const hk = hexKey(h.q, h.r);
      if (frontHexKeys.has(hk)) {
        ctx.fillStyle = 'rgba(130, 203, 176, 0.18)';
        ctx.fill();
      } else if (rearHexKeys.has(hk)) {
        ctx.fillStyle = 'rgba(201, 156, 218, 0.18)';
        ctx.fill();
      }

      // Valid drop highlight or blocked feedback
      if (isDropHighlight) {
        ctx.fillStyle = isHovered ? 'rgba(244, 201, 143, 0.28)' : 'rgba(244, 201, 143, 0.08)';
        ctx.fill();
      } else if (isBlockedHover) {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.18)';
        ctx.fill();
      }

      ctx.lineWidth = isHovered ? 2 : 1.1;
      ctx.strokeStyle = isBlockedHover
        ? '#F43F5E'
        : isHovered
          ? '#F4C98F'
          : isDropHighlight
            ? 'rgba(244, 201, 143, 0.45)'
            : zone === 'ai'
              ? settings.colorBlindMode
                ? 'rgba(230, 159, 0, 0.28)'
                : 'rgba(201, 156, 218, 0.34)'
              : zone === 'player'
                ? settings.colorBlindMode
                  ? 'rgba(86, 180, 233, 0.28)'
                  : 'rgba(169, 215, 226, 0.32)'
                : 'rgba(174, 147, 204, 0.2)';
      ctx.stroke();

      // Blocked placement cross on hovered neutral/AI hex
      if (isBlockedHover) {
        const xr = layout.radius * 0.22;
        ctx.save();
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.88)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - xr, y - xr);
        ctx.lineTo(x + xr, y + xr);
        ctx.moveTo(x + xr, y - xr);
        ctx.lineTo(x - xr, y + xr);
        ctx.stroke();
        ctx.restore();
      }

      // Axial coordinates toggle
      if (settings.showCoordinates) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.font = `500 ${Math.max(8, Math.round(layout.radius * 0.2))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`${h.q},${h.r}`, x, y + layout.radius * 0.78);
      }
    }

    if (isBattleView && battleSnapshot?.isSuddenDeath) {
      const sdLabel = 'TIME UP · SUDDEN DEATH HP DRAIN';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      const w = ctx.measureText(sdLabel).width + 18;
      const bx = (size.width - w) / 2;
      const by = 10;
      ctx.fillStyle = 'rgba(69, 10, 26, 0.9)';
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(bx, by, w, 20, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFE4E6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sdLabel, size.width / 2, by + 10.5);
    }
    ctx.restore();

    // 3. Draw Units
    let needsMoreFrames = hasSuperReady && !reduced;
    if (isBattleView && battleSnapshot) {
      const anim = animRef.current;
      const unitPixelPos = new Map<string, { x: number; y: number; hpGhost?: number }>();

      for (const u of battleSnapshot.units) {
        if (!u.alive) continue;
        const tw = anim.tweens.get(u.id);
        let vx: number;
        let vy: number;
        let hpGhost: number | undefined = undefined;

        if (tw && !reduced) {
          const base = axialToPixel(tw.toQ, tw.toR, layout.radius, layout.originX, layout.originY);
          if (tw.moveDurationMs > 0 && now - tw.moveStartMs < tw.moveDurationMs) {
            const mt = easeOutCubic((now - tw.moveStartMs) / tw.moveDurationMs);
            const fromPx = axialToPixel(tw.fromQ, tw.fromR, layout.radius, layout.originX, layout.originY);
            vx = fromPx.x + (base.x - fromPx.x) * mt;
            vy = fromPx.y + (base.y - fromPx.y) * mt;
            needsMoreFrames = true;
          } else {
            vx = base.x;
            vy = base.y;
          }

          if (
            tw.lungeStartMs !== undefined &&
            tw.lungeToQ !== undefined &&
            tw.lungeToR !== undefined &&
            now - tw.lungeStartMs < 150
          ) {
            const lt = (now - tw.lungeStartMs) / 150;
            const thrust = Math.sin(lt * Math.PI) * 5;
            const tgtPx = axialToPixel(
              tw.lungeToQ,
              tw.lungeToR,
              layout.radius,
              layout.originX,
              layout.originY
            );
            const dx = tgtPx.x - vx;
            const dy = tgtPx.y - vy;
            const d = Math.hypot(dx, dy);
            if (d > 1) {
              vx += (dx / d) * thrust;
              vy += (dy / d) * thrust;
            }
            needsMoreFrames = true;
          }

          if (tw.hpGhostStart > u.hp && now - tw.hpGhostDropMs < 340) {
            const gt = easeOutCubic((now - tw.hpGhostDropMs) / 340);
            hpGhost = u.hp + (tw.hpGhostStart - u.hp) * (1 - gt);
            needsMoreFrames = true;
          }
        } else {
          const base = axialToPixel(u.q, u.r, layout.radius, layout.originX, layout.originY);
          vx = base.x;
          vy = base.y;
        }

        unitPixelPos.set(u.id, { x: vx, y: vy, hpGhost });
      }

      // Eliminated unit collapse rings (on empty hexes so dead icons stay gone)
      anim.deathRings = anim.deathRings.filter((d) => now - d.startMs < d.durationMs);
      for (const dr of anim.deathRings) {
        const dp = (now - dr.startMs) / dr.durationMs;
        const pos = axialToPixel(dr.q, dr.r, layout.radius, layout.originX, layout.originY);
        const col =
          dr.team === 'player'
            ? settings.colorBlindMode
              ? '#56B4E9'
              : '#38BDF8'
            : settings.colorBlindMode
              ? '#E69F00'
              : '#FB923C';
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - dp);
        drawHexPath(ctx, pos.x, pos.y, layout.radius * (0.55 + dp * 0.45));
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.4 * (1 - dp * 0.5);
        ctx.stroke();
        ctx.restore();
        needsMoreFrames = true;
      }

      // Draw only living units so hexes vacated by dead units appear unoccupied
      for (const u of battleSnapshot.units) {
        if (!u.alive) continue;
        const shadowSlash = u.classId === 'assassin' && u.tier === 3
          ? battleSnapshot.effects.find(({ shadowSlash: cast }) =>
              cast?.assassinId === u.id && cast.finalPosition.q === u.q && cast.finalPosition.r === u.r)
          : undefined;
        if (!reduced && shadowSlash && shadowSlash.ttlTicks > 1) continue;
        const vis = unitPixelPos.get(u.id) ?? {
          ...axialToPixel(u.q, u.r, layout.radius, layout.originX, layout.originY),
          hpGhost: undefined,
        };
        const ambushReady = u.classId === 'assassin' && u.vanishBonusReady;
        const stealthed = u.classId === 'assassin' && u.vanishTicks > 0;
        const frenzied = u.classId === 'barbarian' && u.frenzyTicks > 0;
        const tween = anim.tweens.get(u.id);
        const burst = anim.superBursts.find((entry) => entry.unitId === u.id && now - entry.startMs < entry.durationMs);
        const attackElapsed = now - (tween?.attackStartMs ?? -Infinity);
        const hopElapsed = now - (tween?.moveStartMs ?? -Infinity);
        let spriteAnimation: SpriteAnimation = 'idle';
        let spriteFrame = Math.floor(battleSnapshot.tick / 2) % 8;
        if (!reduced && shadowSlash?.ttlTicks === 1) {
          spriteAnimation = 'super';
          spriteFrame = 7;
        } else if (burst) {
          spriteAnimation = 'super';
          spriteFrame = 8 * (now - burst.startMs) / burst.durationMs;
        } else if (attackElapsed < 150) {
          spriteAnimation = 'attack';
          spriteFrame = 8 * attackElapsed / 150;
        } else if (tween && hopElapsed < tween.moveDurationMs) {
          spriteAnimation = 'hop';
          spriteFrame = 8 * hopElapsed / tween.moveDurationMs;
        } else if (u.hitFlashTicks > 0) {
          spriteAnimation = 'hit';
          spriteFrame = (3 - u.hitFlashTicks) * 2;
        }

        drawUnitShape(ctx, vis.x, vis.y, layout.radius, u.classId, u.team, u.tier, u.facingDir, {
          colorBlind: settings.colorBlindMode,
          alive: true,
          hitFlash: u.hitFlashTicks > 0,
          frozen: u.freezeTicks > 0,
          stunned: u.stunTicks > 0,
          taunted: u.tauntTicks > 0,
          slowed: u.slowTicks > 0 || u.atkSlowTicks > 0 || u.moveSlowTicks > 0,
          shield: u.shield,
          selected: u.id === selectedUnitId,
          hp: u.hp,
          hpGhost: vis.hpGhost,
          maxHp: u.maxHp,
          energy: u.energy,
          maxEnergy: u.maxEnergy,
          atkSpeedStacks: u.atkSpeedStacks,
          attackCount: u.attackCount,
          frenzied,
          ambushReady,
          stealthed,
          isBattle: true,
          superPulse,
          spriteAnimation,
          spriteFrame,
        });
      }

      // Prune transient melee strike records (melee swipe visuals now render deterministically via battleSnapshot.effects)
      anim.strikes = [];

      // Super cast golden activation halo
      anim.superBursts = anim.superBursts.filter((b) => now - b.startMs < b.durationMs);
      for (const sb of anim.superBursts) {
        const bp = (now - sb.startMs) / sb.durationMs;
        const pos = axialToPixel(sb.q, sb.r, layout.radius, layout.originX, layout.originY);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - bp);
        ctx.strokeStyle = '#F5C542';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, layout.radius * (0.45 + bp * 0.65), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        needsMoreFrames = true;
      }

      // Selected unit's target indicator (current target mid-battle, or first target at tick 0)
      if (selectedUnitId) {
        const sel = battleSnapshot.units.find((u) => u.alive && u.id === selectedUnitId);
        if (sel) {
          const selPx = unitPixelPos.get(sel.id);
          const liveTgt = sel.targetId
            ? battleSnapshot.units.find((u) => u.alive && u.id === sel.targetId)
            : null;
          if (liveTgt) {
            const tgtPx = unitPixelPos.get(liveTgt.id);
            drawTargetIndicator(
              ctx,
              layout,
              { q: sel.q, r: sel.r },
              { q: liveTgt.q, r: liveTgt.r },
              sel.team,
              battleSnapshot.tick <= 1 ? '1ST TARGET' : 'TARGET',
              settings.colorBlindMode,
              undefined,
              selPx,
              tgtPx
            );
          } else {
            const pUnits: PlacedUnit[] = battleSnapshot.units
              .filter((u) => u.alive && u.team === 'player')
              .map((u) => ({ id: u.id, classId: u.classId, tier: u.tier, q: u.q, r: u.r }));
            const aUnits: PlacedUnit[] = battleSnapshot.units
              .filter((u) => u.alive && u.team === 'ai')
              .map((u) => ({ id: u.id, classId: u.classId, tier: u.tier, q: u.q, r: u.r }));
            const pred = predictFirstTarget(sel.id, pUnits, aUnits, playerWeights, aiWeights);
            if (pred) {
              const tgtPx = unitPixelPos.get(pred.targetId);
              drawTargetIndicator(
                ctx,
                layout,
                { q: sel.q, r: sel.r },
                { q: pred.targetQ, r: pred.targetR },
                sel.team,
                '1ST TARGET',
                settings.colorBlindMode,
                pred.blinkTo,
                selPx,
                tgtPx
              );
            }
          }
        }
      }

      for (const eff of battleSnapshot.effects) {
        drawVisualEffect(ctx, eff, layout, settings.showDamageNumbers, settings.colorBlindMode, reduced);
      }
    } else {
      // Planning / AI Preparing / PSO Tuning view
      if (phase === 'PLAN' && showLastAiOverlay && lastKnownAiFormation.length > 0) {
        for (const u of lastKnownAiFormation) {
          const pos = axialToPixel(u.q, u.r, layout.radius, layout.originX, layout.originY);
          const st = CLASS_DEFS[u.classId];
          const maxHp = st.hp + (u.tier === 2 ? 6 : u.tier === 3 ? 12 : 0);
          drawUnitShape(ctx, pos.x, pos.y, layout.radius, u.classId, 'ai', u.tier, defaultFacingDir('ai'), {
            colorBlind: settings.colorBlindMode,
            ghostOverlay: true,
            prepPortrait: true,
            selected: u.id === selectedUnitId,
            hp: maxHp,
            maxHp,
            energy: 0,
            maxEnergy: st.energyCost,
          });
        }
      }

      if (phase === 'PSO_TUNING') {
        for (const u of aiFormation) {
          const pos = axialToPixel(u.q, u.r, layout.radius, layout.originX, layout.originY);
          const st = CLASS_DEFS[u.classId];
          const maxHp = st.hp + (u.tier === 2 ? 6 : u.tier === 3 ? 12 : 0);
          drawUnitShape(ctx, pos.x, pos.y, layout.radius, u.classId, 'ai', u.tier, defaultFacingDir('ai'), {
            colorBlind: settings.colorBlindMode,
            selected: u.id === selectedUnitId,
            hp: maxHp,
            maxHp,
            energy: 0,
            maxEnergy: st.energyCost,
          });
        }
      }

      // Draw player's placed units
      for (const u of playerFormation) {
        const pos = axialToPixel(u.q, u.r, layout.radius, layout.originX, layout.originY);
        const st = CLASS_DEFS[u.classId];
        const maxHp = st.hp + (u.tier === 2 ? 6 : u.tier === 3 ? 12 : 0);
        drawUnitShape(ctx, pos.x, pos.y, layout.radius, u.classId, 'player', u.tier, defaultFacingDir('player'), {
          colorBlind: settings.colorBlindMode,
          selected: u.id === selectedUnitId,
          warning: warningUnitIds.has(u.id),
          prepPortrait: phase === 'PLAN',
          hp: maxHp,
          maxHp,
          energy: 0,
          maxEnergy: st.energyCost,
        });
      }

      // First-target indicator for selected player OR AI unit during PLAN / PSO_TUNING
      if (selectedUnitId) {
        const visibleAi =
          phase === 'PLAN'
            ? showLastAiOverlay
              ? lastKnownAiFormation
              : []
            : phase === 'PSO_TUNING'
              ? aiFormation
              : [];
        const selPlayer = playerFormation.find((u) => u.id === selectedUnitId);
        const selAi = visibleAi.find((u) => u.id === selectedUnitId);
        const selUnit = selPlayer ?? selAi;
        if (selUnit && visibleAi.length > 0 && playerFormation.length > 0) {
          const pred = predictFirstTarget(
            selUnit.id,
            playerFormation,
            visibleAi,
            playerWeights,
            aiWeights
          );
          if (pred) {
            drawTargetIndicator(
              ctx,
              layout,
              { q: selUnit.q, r: selUnit.r },
              { q: pred.targetQ, r: pred.targetR },
              pred.unitTeam,
              '1ST TARGET',
              settings.colorBlindMode,
              pred.blinkTo
            );
          }
        }
      }

      // Placement Ghost Token on hovered valid player hex
      if (phase === 'PLAN' && hoveredHex && isHexInTeamZone(hoveredHex.q, hoveredHex.r, 'player')) {
        const occupied = playerFormation.some((u) => u.q === hoveredHex.q && u.r === hoveredHex.r);
        const draggedUnit = draggingUnitId
          ? playerFormation.find((u) => u.id === draggingUnitId)
          : null;
        const ghostClass = draggedUnit?.classId ?? armedBenchClass ?? getActiveBenchDragClass();
        const ghostTier = draggedUnit?.tier ?? 1;

        if (ghostClass && !occupied) {
          const pos = axialToPixel(
            hoveredHex.q,
            hoveredHex.r,
            layout.radius,
            layout.originX,
            layout.originY
          );
          drawUnitShape(
            ctx,
            pos.x,
            pos.y - 1.5,
            layout.radius,
            ghostClass,
            'player',
            ghostTier,
            defaultFacingDir('player'),
            {
              colorBlind: settings.colorBlindMode,
              placementGhost: true,
              prepPortrait: true,
            }
          );
        }
      }
    }

    return needsMoreFrames;
  };

  // Drive canvas rendering and 60fps tweening without React state updates
  useEffect(() => {
    let rafId = 0;
    const step = (now: number) => {
      const keepGoing = renderFrameRef.current(now);
      if (keepGoing) {
        rafId = requestAnimationFrame(step);
      }
    };
    const keepGoing = renderFrameRef.current(performance.now());
    if (keepGoing) {
      rafId = requestAnimationFrame(step);
    }
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    size,
    layout,
    phase,
    playerFormation,
    aiFormation,
    lastKnownAiFormation,
    showLastAiOverlay,
    battleSnapshot,
    selectedUnitId,
    armedBenchClass,
    hoveredHex,
    draggingUnitId,
    dragBenchActive,
    warningUnitIds,
    settings,
    playerWeights,
    aiWeights,
  ]);

  const getHexFromPointer = (clientX: number, clientY: number): AxialCoord | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    return pixelToAxial(px, py, layout.radius, layout.originX, layout.originY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hex = getHexFromPointer(e.clientX, e.clientY);
    setHoveredHex(hex);

    if (!hex) {
      onHoverUnit(null);
      return;
    }

    const isBattleView = (phase === 'BATTLE' || phase === 'RESULT') && battleSnapshot !== null;
    if (isBattleView && battleSnapshot) {
      const bu: BattleUnitState | undefined = battleSnapshot.units.find(
        (u) => u.alive && u.q === hex.q && u.r === hex.r
      );
      if (bu) {
        onHoverUnit({
          team: bu.team,
          classId: bu.classId,
          tier: bu.tier,
          q: bu.q,
          r: bu.r,
          hp: bu.hp,
          maxHp: bu.maxHp,
          shield: bu.shield,
          energy: bu.energy,
          maxEnergy: bu.maxEnergy,
          liveUnit: bu,
          allLiveUnits: battleSnapshot.units,
          screenX: e.clientX,
          screenY: e.clientY,
        });
        return;
      }
    } else {
      const pu = playerFormation.find((u) => u.q === hex.q && u.r === hex.r);
      if (pu) {
        onHoverUnit({
          team: 'player',
          classId: pu.classId,
          tier: pu.tier,
          q: pu.q,
          r: pu.r,
          screenX: e.clientX,
          screenY: e.clientY,
        });
        return;
      }
      if (phase === 'PSO_TUNING') {
        const au = aiFormation.find((u) => u.q === hex.q && u.r === hex.r);
        if (au) {
          onHoverUnit({
            team: 'ai',
            classId: au.classId,
            tier: au.tier,
            q: au.q,
            r: au.r,
            screenX: e.clientX,
            screenY: e.clientY,
          });
          return;
        }
      }
      if (phase === 'PLAN' && showLastAiOverlay) {
        const ghost = lastKnownAiFormation.find((u) => u.q === hex.q && u.r === hex.r);
        if (ghost) {
          onHoverUnit({
            team: 'ai',
            classId: ghost.classId,
            tier: ghost.tier,
            q: ghost.q,
            r: ghost.r,
            screenX: e.clientX,
            screenY: e.clientY,
          });
          return;
        }
      }
    }

    onHoverUnit(null);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2) return;
    const hex = getHexFromPointer(e.clientX, e.clientY);
    if (!hex) {
      onSelectUnit(null);
      return;
    }

    if ((phase === 'BATTLE' || phase === 'RESULT') && battleSnapshot) {
      const bu = battleSnapshot.units.find((u) => u.alive && u.q === hex.q && u.r === hex.r);
      onSelectUnit(bu ? bu.id : null);
      return;
    }

    if (phase !== 'PLAN') {
      const pu = playerFormation.find((u) => u.q === hex.q && u.r === hex.r);
      if (pu) {
        onSelectUnit(pu.id);
        return;
      }
      if (phase === 'PSO_TUNING') {
        const au = aiFormation.find((u) => u.q === hex.q && u.r === hex.r);
        if (au) {
          onSelectUnit(au.id);
          return;
        }
      }
      onSelectUnit(null);
      return;
    }

    const existing = playerFormation.find((u) => u.q === hex.q && u.r === hex.r);
    if (existing) {
      onSelectUnit(existing.id);
      setDraggingUnitId(existing.id);
      dragMetaRef.current = {
        unitId: existing.id,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
      };
    } else if (showLastAiOverlay) {
      const aiGhost = lastKnownAiFormation.find((u) => u.q === hex.q && u.r === hex.r);
      if (aiGhost) {
        onSelectUnit(aiGhost.id);
      } else if (armedBenchClass && isHexInTeamZone(hex.q, hex.r, 'player')) {
        onPlaceNewUnit(armedBenchClass, hex.q, hex.r);
      } else {
        onSelectUnit(null);
      }
    } else if (armedBenchClass && isHexInTeamZone(hex.q, hex.r, 'player')) {
      onPlaceNewUnit(armedBenchClass, hex.q, hex.r);
    } else {
      onSelectUnit(null);
    }
  };

  const dragCallbacksRef = useRef({
    playerFormation,
    onMoveUnit,
    onRecallUnit,
    onDragUnitStateChange,
    getHexFromPointer,
  });
  dragCallbacksRef.current = {
    playerFormation,
    onMoveUnit,
    onRecallUnit,
    onDragUnitStateChange,
    getHexFromPointer,
  };

  useEffect(() => {
    if (!draggingUnitId || phase !== 'PLAN') {
      dragMetaRef.current = null;
      setDragOverlay(null);
      dragCallbacksRef.current.onDragUnitStateChange?.(null);
      if (draggingUnitId && phase !== 'PLAN') {
        setDraggingUnitId(null);
      }
      return;
    }

    const isPointOverBench = (clientX: number, clientY: number): boolean => {
      const benchEl = document.querySelector('[data-tutorial-target="left-bench"]');
      if (!benchEl) return false;
      const rect = benchEl.getBoundingClientRect();
      return (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      );
    };

    const handleWindowPointerMove = (ev: PointerEvent) => {
      const meta = dragMetaRef.current;
      if (!meta) return;
      const moved =
        meta.moved || Math.hypot(ev.clientX - meta.startX, ev.clientY - meta.startY) > 5;
      meta.moved = moved;
      if (!moved) return;

      const overBench = isPointOverBench(ev.clientX, ev.clientY);
      setDragOverlay({ unitId: meta.unitId, x: ev.clientX, y: ev.clientY, overBench });
      dragCallbacksRef.current.onDragUnitStateChange?.({ unitId: meta.unitId, overBench });
    };

    const cleanup = () => {
      dragMetaRef.current = null;
      setDraggingUnitId(null);
      setDragOverlay(null);
      dragCallbacksRef.current.onDragUnitStateChange?.(null);
    };

    const handleWindowPointerUp = (ev: PointerEvent) => {
      const meta = dragMetaRef.current;
      const moved = meta?.moved ?? false;
      const overBench = moved ? isPointOverBench(ev.clientX, ev.clientY) : false;

      if (overBench) {
        dragCallbacksRef.current.onRecallUnit(draggingUnitId);
      } else {
        const hex = dragCallbacksRef.current.getHexFromPointer(ev.clientX, ev.clientY);
        if (hex && isHexInTeamZone(hex.q, hex.r, 'player')) {
          const dragged = dragCallbacksRef.current.playerFormation.find(
            (u) => u.id === draggingUnitId
          );
          if (dragged && (dragged.q !== hex.q || dragged.r !== hex.r)) {
            dragCallbacksRef.current.onMoveUnit(draggingUnitId, hex.q, hex.r);
          }
        }
      }
      cleanup();
    };

    const handleWindowKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        cleanup();
      }
    };

    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', cleanup);
    window.addEventListener('keydown', handleWindowKeyDown);
    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', cleanup);
      window.removeEventListener('keydown', handleWindowKeyDown);
    };
  }, [draggingUnitId, phase]);

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (phase !== 'PLAN') return;
    const hex = getHexFromPointer(e.clientX, e.clientY);
    if (!hex) return;
    const existing = playerFormation.find((u) => u.q === hex.q && u.r === hex.r);
    if (existing) {
      onRecallUnit(existing.id);
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    if (phase !== 'PLAN') return;
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    setDragBenchActive(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (phase !== 'PLAN') return;
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    setDragBenchActive(true);
    const hex = getHexFromPointer(e.clientX, e.clientY);
    setHoveredHex(hex);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setDragBenchActive(false);
    setHoveredHex(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragBenchActive(false);
    setHoveredHex(null);
    if (phase !== 'PLAN') return;

    let classId: UnitClassId | null = null;
    if (e.dataTransfer) {
      try {
        const raw =
          e.dataTransfer.getData('application/epoch-class') ||
          e.dataTransfer.getData('text/plain') ||
          e.dataTransfer.getData('text');
        if (raw && isValidClassId(raw)) {
          classId = raw;
        }
      } catch {
        // Fall back cleanly
      }
    }
    if (!classId) {
      classId = getActiveBenchDragClass();
    }
    setActiveBenchDragClass(null);
    if (!classId) return;

    const hex = getHexFromPointer(e.clientX, e.clientY);
    if (hex) {
      onPlaceNewUnit(classId, hex.q, hex.r);
    }
  };

  return (
    <div
      ref={containerRef}
      data-tutorial-target="board-canvas"
      className="relative w-full h-full min-h-[340px] select-none"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <canvas
        ref={canvasRef}
        style={{ width: size.width, height: size.height }}
        className={`block w-full h-full ${
          phase === 'PLAN' && (draggingUnitId || armedBenchClass) ? 'cursor-crosshair' : 'cursor-pointer'
        }`}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => {
          setHoveredHex(null);
          onHoverUnit(null);
        }}
        onPointerDown={handlePointerDown}
        onContextMenu={handleContextMenu}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      />
      {dragOverlay &&
        phase === 'PLAN' &&
        !hoveredHex &&
        (() => {
          const u = playerFormation.find((item) => item.id === dragOverlay.unitId);
          if (!u) return null;
          return (
            <div
              className="fixed pointer-events-none flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-md)] border shadow-lg backdrop-blur-md"
              style={{
                left: dragOverlay.x + 12,
                top: dragOverlay.y + 12,
                zIndex: 'var(--z-tooltip)',
                backgroundColor: dragOverlay.overBench
                  ? 'rgba(127, 29, 29, 0.92)'
                  : 'rgba(15, 23, 42, 0.92)',
                borderColor: dragOverlay.overBench ? '#FB7185' : 'var(--player-bright)',
              }}
            >
              <UnitShapeIcon
                classId={u.classId}
                team="player"
                tier={u.tier}
                size={24}
                colorBlindMode={settings.colorBlindMode}
              />
              <div className="text-[11px] font-semibold text-white whitespace-nowrap">
                {dragOverlay.overBench
                  ? `Discard ${CLASS_DEFS[u.classId].playerName} T${u.tier}`
                  : 'Drop on Bench to discard'}
              </div>
            </div>
          );
        })()}
    </div>
  );
};
