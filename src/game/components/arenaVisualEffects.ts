import { getArcherSuperBowTipOffset } from '../../engine/archerSprites';
import { getAssassinStealthAuraSprite } from '../../engine/assassinSprites';
import {
  BOARD_EFFECT_BLUEPRINT,
  drawArcherVolley6TileBoardEffect,
  drawAssassinShadowSlashBoardEffect,
  drawBarbarianWhirlwindBoardEffect,
  drawExeCyberSlashBoardEffect,
  drawFallingGlacierSprite,
  drawFireballSpreadBoardEffect,
  drawFrozenZoneBoardEffect,
  drawGlacierImpactBoardEffect,
  drawRzrSawstormBoardEffect,
  drawStriderPlasmaVolley6TileBoardEffect,
  drawThunderZoneBoardEffect,
  drawZ4pCasterSignalBeam,
  drawZ4pChainLightningBoardEffect,
  drawZ4pSkyPillarExtension,
  drawZ4pThunderSignalBoardEffect,
  maskBoardEffectBehindBody,
} from '../../engine/boardEffects';
import { CALLOUT_TIP_ANCHOR, drawTauntedCalloutEffect } from '../../engine/calloutEffects';
import { DIRECTION_MAP, Direction8, vectorToDirection8 } from '../../engine/directions';
import { getUnitAnimFrameCount } from '../../engine/directionalSprites';
import { getExeVanishGhostSprite } from '../../engine/exeSprites';
import { GAME_UI_ICONS, type GameUiIconDef } from '../../engine/gameUiIcons';
import { drawSimpleShieldGrid } from '../../engine/gameUiTooltip';
import {
  ARENA_HEX_RADIUS,
  ARENA_UNIT_ANCHOR_Y,
  ARENA_UNIT_SPRITE_SCALE,
  gameAxialToArenaPixel,
  getArenaCombatSprite,
  getSpriteSuiteUnitDef,
} from '../../engine/hexArenaBoard';
import { PixelGrid, hex as hexColor } from '../../engine/pixel';
import { drawRzrBodyMask } from '../../engine/rzrSprites';
import { getStriderSuperMuzzleOffset } from '../../engine/striderSprites';
import { getZ4pSuperTipOffset } from '../../engine/z4pSprites';
import { facingAngleToDirection8, hexDirIndexToAngleRad } from '../../shared/assets';
import { CLASS_BALANCE } from '../engine/classes';
import { resolveTeamClassSide } from '../engine/factions';
import { DIR_ANGLES_RAD, getAllHexes, hexDistance } from '../engine/hex';
import type { AxialCoord, BattleUnitState, PlayerFaction, RetaliationProjectileState, Team, UnitClassId, VisualEffect } from '../engine/types';
import { getHexRangeOutline } from './hexRangeOutline';

export interface VisualCoordMapper {
  hexToPixel: (q: number, r: number) => { x: number; y: number };
  hexRadius: number;
  spriteScale: number;
  anchorY: number;
}

export const DEFAULT_ARENA_COORD_MAPPER: VisualCoordMapper = {
  hexToPixel: (q: number, r: number) => gameAxialToArenaPixel(q, r, 'castle_west'),
  hexRadius: ARENA_HEX_RADIUS,
  spriteScale: ARENA_UNIT_SPRITE_SCALE,
  anchorY: ARENA_UNIT_ANCHOR_Y,
};

export const TIER_RANK_ICON_BY_TEAM: Record<Team, Record<1 | 2 | 3, GameUiIconDef | undefined>> = {
  player: {
    1: GAME_UI_ICONS.find((ic) => ic.id === 'rank_humanity_novice'),
    2: GAME_UI_ICONS.find((ic) => ic.id === 'rank_humanity_elite'),
    3: GAME_UI_ICONS.find((ic) => ic.id === 'rank_humanity_master'),
  },
  ai: {
    1: GAME_UI_ICONS.find((ic) => ic.id === 'rank_machine_gen1'),
    2: GAME_UI_ICONS.find((ic) => ic.id === 'rank_machine_gen2'),
    3: GAME_UI_ICONS.find((ic) => ic.id === 'rank_machine_gen3'),
  },
};

export function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

const whiteHitFlashCache = new WeakMap<HTMLCanvasElement, Map<number, HTMLCanvasElement>>();

/**
 * Generates and caches a crisp bright-white hit-flash variant of any sprite canvas
 * (preserving ground-shadow alpha near the bottom edge so shadows never flash white).
 */
export function getWhiteHitFlashSprite(
  source: HTMLCanvasElement,
  hitFlashTicks: number
): HTMLCanvasElement {
  if (hitFlashTicks <= 0 || source.width <= 0 || source.height <= 0) return source;
  const level = hitFlashTicks >= 3 ? 3 : hitFlashTicks === 2 ? 2 : 1;
  let byLevel = whiteHitFlashCache.get(source);
  if (!byLevel) {
    byLevel = new Map<number, HTMLCanvasElement>();
    whiteHitFlashCache.set(source, byLevel);
  }
  const cached = byLevel.get(level);
  if (cached) return cached;

  const w = source.width;
  const h = source.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d');
  if (!octx) return source;
  octx.drawImage(source, 0, 0);

  try {
    const img = octx.getImageData(0, 0, w, h);
    const d = img.data;
    const mix = level === 3 ? 0.92 : level === 2 ? 0.74 : 0.5;
    const shadowCutoffY = Math.floor(h * 0.82);
    for (let y = 0; y < h; y++) {
      const minA = y <= shadowCutoffY ? 60 : 200;
      const rowOffset = y * w * 4;
      for (let x = 0; x < w; x++) {
        const idx = rowOffset + x * 4;
        const a = d[idx + 3];
        if (a > minA) {
          d[idx] = Math.round(d[idx] + (255 - d[idx]) * mix);
          d[idx + 1] = Math.round(d[idx + 1] + (255 - d[idx + 1]) * mix);
          d[idx + 2] = Math.round(d[idx + 2] + (255 - d[idx + 2]) * mix);
        }
      }
    }
    octx.putImageData(img, 0, 0);
  } catch {
    octx.save();
    octx.globalCompositeOperation = 'source-atop';
    octx.fillStyle = `rgba(255, 255, 255, ${level === 3 ? 0.88 : level === 2 ? 0.68 : 0.45})`;
    octx.fillRect(0, 0, w, h);
    octx.restore();
  }

  byLevel.set(level, out);
  return out;
}

export function hashEffectOffset(id: string): { dx: number; dy: number } {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  const slot = ((h % 5) + 5) % 5;
  const dx = (slot - 2) * 6.5;
  const dy = ((slot % 3) - 1) * 3;
  return { dx, dy };
}

export function getArenaHexPolygonPoints(center: { x: number; y: number }, radius: number) {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    pts.push({
      x: center.x + radius * Math.cos(a),
      y: center.y + radius * Math.sin(a),
    });
  }
  return pts;
}

export function traceHexPolygon(
  ctx: CanvasRenderingContext2D,
  center: { x: number; y: number },
  radius: number
): void {
  const pts = getArenaHexPolygonPoints(center, radius);
  ctx.beginPath();
  pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.closePath();
}

export type KnightPulseKind = 'taunt' | 'shield';
export type KnightPulseLayer = 'area' | 'icon';

export function getKnightPulseFootprint(
  effect: Pick<VisualEffect, 'q' | 'r' | 'type' | 'casterTier' | 'radiusHexes'>,
  mapper: Pick<VisualCoordMapper, 'hexToPixel' | 'hexRadius'>,
  boardHexes = getAllHexes(),
) {
  const tauntRadius = (effect.casterTier ?? 1) >= 2 ? CLASS_BALANCE.knightProvocationRadiusT2 : CLASS_BALANCE.knightProvocationRadiusT1;
  const radius = effect.radiusHexes ?? (effect.type === 'taunt_ring' ? tauntRadius : CLASS_BALANCE.knightAllyShieldRadiusT3);
  const origin = mapper.hexToPixel(0, 0);
  const qAxis = mapper.hexToPixel(1, 0);
  const rAxis = mapper.hexToPixel(0, 1);
  const outline = getHexRangeOutline(effect, radius, boardHexes).map((loop) =>
    loop.map(({ q, r }) => ({
      x: origin.x + q * (qAxis.x - origin.x) + r * (rAxis.x - origin.x),
      y: origin.y + q * (qAxis.y - origin.y) + r * (rAxis.y - origin.y),
    })),
  );
  return { center: mapper.hexToPixel(effect.q, effect.r), hexRadius: mapper.hexRadius, outline };
}

export type KnightPulseFootprint = ReturnType<typeof getKnightPulseFootprint>;

export function drawKnightPulse(
  ctx: CanvasRenderingContext2D,
  { center, hexRadius, outline }: KnightPulseFootprint,
  progress: number,
  team: Team,
  kind: KnightPulseKind,
  layer: KnightPulseLayer,
  playerFaction: PlayerFaction = 'magic',
): void {
  const fade = Math.min(1, Math.max(0, (1 - progress) * 2));
  if (fade <= 0.01) return;

  const isPlayer = resolveTeamClassSide(team, playerFaction) === 'player';
  const color = isPlayer ? '#48C7FF' : '#EF4444';
  const pulseAlpha = ctx.globalAlpha * fade;
  ctx.save();
  ctx.globalAlpha = pulseAlpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();

  if (layer === 'area') {
    let maxR = hexRadius * 1.8;
    const traceOutline = () => {
      ctx.beginPath();
      for (const loop of outline) {
        if (loop.length === 0) continue;
        const [first, ...vertices] = loop;
        ctx.moveTo(first.x, first.y);
        for (const { x, y } of vertices) ctx.lineTo(x, y);
        ctx.closePath();
      }
    };
    for (const loop of outline) {
      for (const pt of loop) {
        const d = Math.hypot(pt.x - center.x, pt.y - center.y);
        if (d > maxR) maxR = d;
      }
    }
    traceOutline();

    if (kind === 'taunt') {
      const expand = 0.34 + 0.66 * easeOutCubic(Math.min(1, Math.max(0, progress)));
      const waveR = Math.max(hexRadius * 0.45, maxR * expand);

      // Clip bubble texture cleanly inside the exact affected-hex footprint
      ctx.save();
      ctx.clip();

      if (isPlayer) {
        // Knight: translucent blue barrier bubble dome texture matching drawBlueBarrierBubble
        const domeGrad = ctx.createRadialGradient(
          center.x - maxR * 0.24,
          center.y - maxR * 0.24,
          maxR * 0.06,
          center.x,
          center.y,
          maxR
        );
        domeGrad.addColorStop(0, 'rgba(214, 244, 255, 0.22)');
        domeGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.26)');
        domeGrad.addColorStop(0.82, 'rgba(14, 165, 233, 0.38)');
        domeGrad.addColorStop(1, 'rgba(72, 199, 255, 0.52)');
        ctx.globalAlpha = pulseAlpha;
        ctx.fillStyle = domeGrad;
        ctx.fillRect(center.x - maxR - 4, center.y - maxR - 4, (maxR + 4) * 2, (maxR + 4) * 2);

        // Subtle curved soap-film caustic shimmer rings across the dome interior
        for (const ringMul of [0.34, 0.62]) {
          const innerWaveR = waveR * ringMul;
          if (innerWaveR <= 4) continue;
          ctx.beginPath();
          ctx.arc(center.x, center.y, innerWaveR, 0, Math.PI * 2);
          ctx.fillStyle = ringMul < 0.5 ? 'rgba(214, 244, 255, 0.09)' : 'rgba(56, 189, 248, 0.12)';
          ctx.fill();
          ctx.strokeStyle = ringMul < 0.5 ? 'rgba(214, 244, 255, 0.58)' : 'rgba(125, 211, 252, 0.72)';
          ctx.lineWidth = ringMul < 0.5 ? 1.3 : 1.6;
          ctx.stroke();
        }

        // Translucent floating micro-bubbles distributed inside the dome membrane
        const microBubbles = [
          { ang: -2.45, dist: 0.42, r: 4.8 },
          { ang: -1.78, dist: 0.72, r: 3.6 },
          { ang: -1.05, dist: 0.54, r: 4.2 },
          { ang: -0.35, dist: 0.78, r: 3.2 },
          { ang: 0.32, dist: 0.46, r: 4.4 },
          { ang: 0.95, dist: 0.74, r: 3.8 },
          { ang: 1.68, dist: 0.58, r: 3.4 },
          { ang: 2.38, dist: 0.79, r: 4.1 },
          { ang: 2.95, dist: 0.48, r: 3.1 },
          { ang: -2.92, dist: 0.84, r: 3.5 },
          { ang: -0.72, dist: 0.28, r: 2.8 },
          { ang: 1.32, dist: 0.3, r: 2.6 },
        ];
        const drift = 0.84 + progress * 0.24;
        for (let i = 0; i < microBubbles.length; i++) {
          const mb = microBubbles[i];
          const swirl = mb.ang + progress * (i % 2 === 0 ? 0.16 : -0.14);
          const br = mb.r * (0.88 + 0.16 * Math.sin(progress * Math.PI + i));
          const bx = center.x + Math.cos(swirl) * (maxR * mb.dist * drift);
          const by = center.y + Math.sin(swirl) * (maxR * mb.dist * drift);

          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(125, 211, 252, 0.84)';
          ctx.lineWidth = 1.1;
          ctx.stroke();

          // Tiny crisp top-left bubble specular highlight
          ctx.beginPath();
          ctx.arc(bx - br * 0.34, by - br * 0.34, Math.max(0.9, br * 0.26), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(214, 244, 255, 0.9)';
          ctx.fill();
        }

        // Expanding spherical bubble wave & specular bubble highlight arcs
        ctx.beginPath();
        ctx.arc(center.x, center.y, waveR, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(72, 199, 255, 0.95)';
        ctx.lineWidth = 2.1;
        ctx.stroke();

        // Inner bubble sheen arcs + secondary caustic reflections
        if (waveR > hexRadius * 0.55) {
          ctx.beginPath();
          ctx.arc(center.x, center.y, waveR * 0.84, -Math.PI * 0.84, -Math.PI * 0.24);
          ctx.strokeStyle = 'rgba(214, 244, 255, 0.86)';
          ctx.lineWidth = 1.8;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(center.x, center.y, waveR * 0.72, -Math.PI * 0.76, -Math.PI * 0.42);
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.62)';
          ctx.lineWidth = 1.3;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(center.x, center.y, waveR * 0.84, Math.PI * 0.12, Math.PI * 0.44);
          ctx.strokeStyle = 'rgba(214, 244, 255, 0.6)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        // Crisp pixel-bubble specular flecks
        const glintSpots = [
          { dx: -0.54, dy: -0.54, r: 2.5 },
          { dx: -0.4, dy: -0.66, r: 1.8 },
          { dx: -0.64, dy: -0.38, r: 1.5 },
          { dx: 0.48, dy: 0.44, r: 1.9 },
          { dx: 0.34, dy: 0.56, r: 1.3 },
        ];
        ctx.fillStyle = 'rgba(214, 244, 255, 0.9)';
        for (const sp of glintSpots) {
          ctx.beginPath();
          ctx.arc(center.x + waveR * sp.dx, center.y + waveR * sp.dy, sp.r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // E-403: crimson holographic projection bubble texture matching drawRedBarrierBubble
        const holoGrad = ctx.createRadialGradient(
          center.x,
          center.y,
          maxR * 0.08,
          center.x,
          center.y,
          maxR
        );
        holoGrad.addColorStop(0, 'rgba(185, 28, 28, 0.18)');
        holoGrad.addColorStop(0.55, 'rgba(239, 68, 68, 0.26)');
        holoGrad.addColorStop(1, 'rgba(239, 68, 68, 0.48)');
        ctx.globalAlpha = pulseAlpha;
        ctx.fillStyle = holoGrad;
        ctx.fillRect(center.x - maxR - 4, center.y - maxR - 4, (maxR + 4) * 2, (maxR + 4) * 2);

        // Horizontal holographic scan-bands + subtle phosphor holo-grid clipped to footprint
        const scanPhase = Math.floor(progress * 8) % 2;
        const bandTop = Math.floor(center.y - maxR - 2);
        const bandBot = Math.ceil(center.y + maxR + 2);
        const bandLeft = Math.floor(center.x - maxR - 2);
        const bandRight = Math.ceil(center.x + maxR + 2);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
        for (let py = bandTop + scanPhase * 2; py <= bandBot; py += 4) {
          ctx.fillRect(bandLeft, py, bandRight - bandLeft, 1.5);
        }
        ctx.fillStyle = 'rgba(252, 165, 165, 0.13)';
        for (let px = bandLeft + scanPhase * 6; px <= bandRight; px += 12) {
          ctx.fillRect(px, bandTop, 1.2, bandBot - bandTop);
        }

        // Crisp holographic telemetry node ticks at lattice intersections
        ctx.fillStyle = 'rgba(254, 202, 202, 0.38)';
        for (let py = bandTop + 6; py <= bandBot - 4; py += 12) {
          for (let px = bandLeft + 6 + scanPhase * 6; px <= bandRight - 4; px += 12) {
            ctx.fillRect(px, py, 2, 2);
          }
        }

        // Subtle radial holographic emitter spokes
        ctx.strokeStyle = 'rgba(252, 165, 165, 0.34)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i - Math.PI / 2;
          ctx.moveTo(center.x + Math.cos(a) * (waveR * 0.26), center.y + Math.sin(a) * (waveR * 0.26));
          ctx.lineTo(center.x + Math.cos(a) * (waveR * 0.96), center.y + Math.sin(a) * (waveR * 0.96));
        }
        ctx.stroke();

        // Expanding red holographic outer ring + counter-rotating segmented inner rings
        ctx.beginPath();
        ctx.arc(center.x, center.y, waveR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.96)';
        ctx.lineWidth = 2.1;
        ctx.stroke();

        ctx.save();
        ctx.setLineDash([Math.max(4, waveR * 0.22), Math.max(3, waveR * 0.16)]);
        ctx.lineDashOffset = -progress * 28;
        ctx.beginPath();
        ctx.arc(center.x, center.y, waveR * 0.84, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(252, 165, 165, 0.82)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.setLineDash([Math.max(3, waveR * 0.14), Math.max(3, waveR * 0.14)]);
        ctx.lineDashOffset = progress * 22;
        ctx.beginPath();
        ctx.arc(center.x, center.y, waveR * 0.54, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.78)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();

        // Inner core projector ring
        if (waveR * 0.28 > 4) {
          ctx.beginPath();
          ctx.arc(center.x, center.y, waveR * 0.28, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(254, 202, 202, 0.68)';
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }

        // Sweeping horizontal digital scanlines + crisp holographic glitch strips
        const sweepOffset = ((progress * 2.2) % 1) * 2 - 1;
        const sweepY = center.y + sweepOffset * (maxR * 0.78);
        ctx.fillStyle = 'rgba(254, 202, 202, 0.34)';
        ctx.fillRect(bandLeft, sweepY - 1.5, bandRight - bandLeft, 3);

        const scanY1 = center.y - waveR * 0.42 + scanPhase * 3;
        const scanY2 = center.y + waveR * 0.34 - scanPhase * 2;
        ctx.strokeStyle = 'rgba(254, 202, 202, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(center.x - waveR * 0.56, scanY1);
        ctx.lineTo(center.x + waveR * 0.34, scanY1);
        ctx.moveTo(center.x - waveR * 0.3, scanY2);
        ctx.lineTo(center.x + waveR * 0.54, scanY2);
        ctx.stroke();

        // Staggered holographic glitch-bar flecks inside the field
        const glitchBars = [
          { dx: -0.62, dy: -0.22, w: 12 },
          { dx: 0.28, dy: -0.56, w: 14 },
          { dx: -0.44, dy: 0.56, w: 11 },
          { dx: 0.32, dy: 0.18, w: 13 },
        ];
        ctx.fillStyle = 'rgba(254, 202, 202, 0.68)';
        for (let i = 0; i < glitchBars.length; i++) {
          const gb = glitchBars[i];
          const gx = center.x + waveR * gb.dx + (i % 2 === scanPhase ? 3 : -2);
          const gy = center.y + waveR * gb.dy;
          ctx.fillRect(gx, gy, gb.w, 1.5);
        }

        // 6 rim emitter nodes + top-left holographic specular glints
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i - Math.PI / 2;
          ctx.fillStyle = i % 2 === scanPhase ? 'rgba(254, 202, 202, 0.96)' : 'rgba(239, 68, 68, 0.96)';
          ctx.beginPath();
          ctx.arc(center.x + Math.cos(a) * waveR, center.y + Math.sin(a) * waveR, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(254, 202, 202, 0.88)';
        for (const sp of [
          { dx: -0.55, dy: -0.55, r: 2.0 },
          { dx: -0.42, dy: -0.68, r: 1.5 },
        ]) {
          ctx.beginPath();
          ctx.arc(center.x + waveR * sp.dx, center.y + waveR * sp.dy, sp.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();

      // Re-trace the hex-range perimeter (cleared by arc() calls inside clip) and stroke crisp outlines
      traceOutline();
      ctx.globalAlpha = pulseAlpha * 0.9;
      ctx.strokeStyle = '#101621';
      ctx.lineWidth = 4.4;
      ctx.stroke();
      ctx.globalAlpha = pulseAlpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.globalAlpha = pulseAlpha * 0.68;
      ctx.strokeStyle = isPlayer ? '#D6F4FF' : '#FCA5A5';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.globalAlpha = pulseAlpha * 0.26;
      ctx.fill();
      ctx.globalAlpha = pulseAlpha * 0.85;
      ctx.strokeStyle = '#101621';
      ctx.lineWidth = 4.2;
      ctx.stroke();
      ctx.globalAlpha = pulseAlpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
  } else {
    ctx.translate(center.x, center.y);
    const scale = hexRadius / 23;
    ctx.scale(scale, scale);
    if (kind === 'taunt') {
      ctx.moveTo(-9, -4);
      ctx.lineTo(-4, -4);
      ctx.lineTo(9, -8);
      ctx.lineTo(9, 5);
      ctx.lineTo(-4, 2);
      ctx.lineTo(-9, 2);
      ctx.closePath();
      ctx.moveTo(-6, 2);
      ctx.lineTo(-4, 8);
      ctx.lineTo(0, 8);
      ctx.lineTo(-2, 2.5);
    } else {
      ctx.moveTo(0, -9);
      ctx.quadraticCurveTo(3, -6, 8, -6);
      ctx.lineTo(8, 0);
      ctx.quadraticCurveTo(8, 5, 0, 9);
      ctx.quadraticCurveTo(-8, 5, -8, 0);
      ctx.lineTo(-8, -6);
      ctx.quadraticCurveTo(-3, -6, 0, -9);
      ctx.closePath();
    }
    ctx.strokeStyle = '#101621';
    ctx.lineWidth = 3.8;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.9;
    ctx.stroke();
  }

  ctx.restore();
}

export function drawTauntedStatus(
  ctx: CanvasRenderingContext2D,
  barLeft: number,
  hpBarTop: number,
  barWidth: number,
  unit: Pick<BattleUnitState, 'tauntTicks' | 'tauntDurationTicks'>,
  now: number,
  reduced: boolean,
): void {
  if (unit.tauntTicks <= 0) return;

  const legacyDuration = Math.round(CLASS_BALANCE.knightProvocationDurationT2Sec * 1000 / CLASS_BALANCE.tickMs);
  const progress = Math.min(1, unit.tauntTicks / Math.max(1, unit.tauntDurationTicks ?? legacyDuration));
  const trackY = hpBarTop - 8;
  const labelHeight = 9;
  const label = 'TAUNTED';
  const centerX = barLeft + barWidth / 2;

  ctx.save();
  ctx.font = '800 8px "DotGothic16", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const labelWidth = Math.min(barWidth, Math.ceil(ctx.measureText(label).width) + 4);

  ctx.fillStyle = '#000000';
  ctx.fillRect(barLeft, trackY, barWidth, 5);
  ctx.fillRect(Math.round(centerX - labelWidth / 2), trackY - labelHeight, labelWidth, labelHeight);
  ctx.fillStyle = '#FF3B3B';
  ctx.fillRect(barLeft + 1, trackY + 1, Math.max(1, Math.round((barWidth - 2) * progress)), 3);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(label, centerX, trackY - labelHeight / 2, labelWidth - 2);

  const callout = drawTauntedCalloutEffect(reduced ? 0 : Math.floor(now / 110) % 8);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    callout,
    barLeft + barWidth - 2 - CALLOUT_TIP_ANCHOR.x,
    hpBarTop + 14 - CALLOUT_TIP_ANCHOR.y,
  );
  ctx.restore();
}

/**
 * Subtle silhouette-friendly stealth effect particles around stealthed Assassin (purple mist) or .exe (teal digital jitter).
 */
export function drawStealthUnitVfx(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  team: Team,
  now: number,
  reduced: boolean,
  playerFaction: PlayerFaction = 'magic'
): void {
  if (reduced) return;
  ctx.save();
  if (resolveTeamClassSide(team, playerFaction) === 'ai') {
    const phase = Math.floor(now / 70) % 6;
    for (let i = 0; i < 3; i++) {
      const sy = centerY - 14 + i * 9 + ((phase + i) % 3) - 1;
      const sx = centerX - 11 + (((phase * 7 + i * 11) % 7) - 3);
      const sw = 14 + ((i + phase) % 3) * 4;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(45, 212, 191, 0.42)' : 'rgba(153, 246, 228, 0.36)';
      ctx.fillRect(Math.round(sx), Math.round(sy), sw, 1.5);
    }
    for (let i = 0; i < 4; i++) {
      const t = ((now / 450 + i * 0.25) % 1);
      const px = centerX + Math.sin(i * 2.1 + t * Math.PI * 2) * 13;
      const py = centerY + 6 - t * 24;
      ctx.fillStyle = `rgba(45, 212, 191, ${(0.72 * (1 - t)).toFixed(2)})`;
      ctx.fillRect(Math.round(px), Math.round(py), 2, 2);
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const t = ((now / 520 + i * 0.25) % 1);
      const ang = i * 1.6 + t * Math.PI * 1.5;
      const px = centerX + Math.cos(ang) * (8 + t * 7);
      const py = centerY + 4 - t * 22;
      ctx.fillStyle =
        i % 2 === 0
          ? `rgba(192, 132, 252, ${(0.68 * (1 - t)).toFixed(2)})`
          : `rgba(147, 51, 234, ${(0.58 * (1 - t)).toFixed(2)})`;
      ctx.fillRect(Math.round(px), Math.round(py), 2.5, 2.5);
    }
  }
  ctx.restore();
}

/**
 * Brief kill-only execution highlight rendered strictly when an Assassin / .exe elimination occurs.
 */
export function drawExecutionKillBurst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  team: Team,
  progress01: number,
  playerFaction: PlayerFaction = 'magic'
): void {
  const p = Math.max(0, Math.min(1, progress01));
  const fade = Math.max(0, 1 - p);
  if (fade <= 0.02) return;
  const r = 8 + easeOutCubic(p) * 18;
  ctx.save();
  if (resolveTeamClassSide(team, playerFaction) === 'ai') {
    // Machines crisp termination bracket flash
    ctx.strokeStyle = `rgba(248, 113, 113, ${(0.92 * fade).toFixed(3)})`;
    ctx.lineWidth = 2;
    const arm = 5;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const cx = x + sx * r;
      const cy = y - 6 + sy * r * 0.72;
      ctx.beginPath();
      ctx.moveTo(cx - sx * arm, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy - sy * arm);
      ctx.stroke();
    }
    ctx.strokeStyle = `rgba(45, 212, 191, ${(0.75 * fade).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.65, y - 6 - r * 0.45);
    ctx.lineTo(x + r * 0.65, y - 6 + r * 0.45);
    ctx.moveTo(x + r * 0.65, y - 6 - r * 0.45);
    ctx.lineTo(x - r * 0.65, y - 6 + r * 0.45);
    ctx.stroke();
  } else {
    // Humanity brief dark-violet + crimson execution flash ring
    ctx.strokeStyle = `rgba(192, 132, 252, ${(0.88 * fade).toFixed(3)})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y - 6, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(248, 113, 113, ${(0.85 * fade).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.85, y - 6 - r * 0.55);
    ctx.lineTo(x + r * 0.85, y - 6 + r * 0.55);
    ctx.moveTo(x + r * 0.85, y - 6 - r * 0.55);
    ctx.lineTo(x - r * 0.85, y - 6 + r * 0.55);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws the passive activation threshold slit across Barbarian / rzr health bars (at 50% max HP).
 */
export function drawBarbarianThresholdSlit(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  barW: number,
  hpH: number,
  threshold = CLASS_BALANCE.barbarianFrenzyHpThreshold
): void {
  const sx = Math.round(bx + barW * threshold);
  ctx.save();
  ctx.fillStyle = '#080A0C';
  ctx.fillRect(sx - 1, by - 0.5, 2.5, hpH + 1);
  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(sx - 0.5, by, 1.2, hpH);
  ctx.restore();
}

export function getUnitAttackAnimDurationMs(
  classId: UnitClassId,
  team: Team,
  speedScale = 1,
  atkSpeedStacks = 0,
  frenzied = false,
  playerFaction: PlayerFaction = 'magic'
): number {
  let baseMs = 460;
  if (classId === 'assassin') {
    baseMs = resolveTeamClassSide(team, playerFaction) === 'ai' ? 640 : 440;
  } else if (classId === 'archer') {
    baseMs = Math.max(320, Math.min(440, Math.round(440 / (1 + Math.max(0, atkSpeedStacks) * 0.15))));
  } else if (classId === 'barbarian') {
    baseMs = frenzied ? 420 : 460;
  }
  return Math.max(120, Math.round(baseMs / Math.max(0.5, speedScale)));
}

/**
 * Exact Hex Arena (Sprite Studio) .exe basic attack trajectory:
 * - frames 0..1: stays at origin while vanishing
 * - frames 2..3: snaps in front of target hex for decisive strike
 * - frames 4..7: aerial backflip arc back to origin hex
 */
export function computeExeAttackVisualPosition(
  originPx: { x: number; y: number },
  targetPx: { x: number; y: number },
  progress01: number,
  hexRadius = ARENA_HEX_RADIUS
): { x: number; y: number; frame: number; sub: number } {
  const totalFrames = 8;
  const clampedP = Math.max(0, Math.min(0.9999, progress01));
  const floatFrame = clampedP * totalFrames;
  const frame = Math.min(7, Math.floor(floatFrame));
  const sub = floatFrame - frame;
  const dxAtk = targetPx.x - originPx.x;
  const dyAtk = targetPx.y - originPx.y;
  const distAtk = Math.hypot(dxAtk, dyAtk) || 1;
  const scale = hexRadius / 38;
  const standOff = Math.min(15 * scale, distAtk * 0.25);
  const strikeX = targetPx.x - (dxAtk / distAtk) * standOff;
  const strikeY = targetPx.y - (dyAtk / distAtk) * standOff;
  if (frame <= 1) {
    return { x: originPx.x, y: originPx.y, frame, sub };
  }
  if (frame <= 3) {
    return { x: strikeX, y: strikeY, frame, sub };
  }
  const backT = Math.min(1, (frame - 4 + sub) / 3.2);
  return {
    x: strikeX + (originPx.x - strikeX) * backT,
    y: strikeY + (originPx.y - strikeY) * backT - Math.sin(backT * Math.PI) * 22 * scale,
    frame,
    sub,
  };
}

function getPendingFlowerRequiredDelta(
  q: number,
  r: number,
  sourceTeam: Team | undefined,
  effects: readonly VisualEffect[],
  requireExactTickDelta?: number,
  playerFaction: PlayerFaction = 'magic'
): number | null {
  for (const eff of effects) {
    if (eff.type !== 'flower_aoe') continue;
    if (sourceTeam && eff.team !== sourceTeam) continue;
    const dist = hexDistance({ q, r }, { q: eff.q, r: eff.r });
    if (dist > 1) continue;
    const frameDelta = Math.max(0, eff.maxTtlTicks - eff.ttlTicks);
    if (requireExactTickDelta !== undefined && frameDelta !== requireExactTickDelta) continue;
    const impactTicks = 14;
    if (frameDelta >= impactTicks) continue;
    const impactFrame12 = Math.min(11, Math.max(0, Math.floor((frameDelta / impactTicks) * 12)));
    // Z4P: center hex struck when huge lightning pillar plunges at impactFrame12 === 5 (tick delta 6),
    // ring-1 hexes struck when chains burst outward at impactFrame12 === 6 (tick delta 7).
    // Mage: falling glacier lands on target cluster at impactFrame12 === 6 (tick delta 7).
    const isCenterZ4pStrike = resolveTeamClassSide(eff.team, playerFaction) === 'ai' && dist === 0;
    const requiredImpactFrame = isCenterZ4pStrike ? 5 : 6;
    if (impactFrame12 < requiredImpactFrame) {
      return isCenterZ4pStrike ? 6 : 7;
    }
  }
  return null;
}

/**
 * Returns true while a frozen/paralyzed unit is inside a `flower_aoe` cluster
 * whose visual impact (Z4P thunder strike / Mage glacier slam) hasn't landed yet.
 */
export function isPendingFlowerAoeImpact(
  unit: Pick<BattleUnitState, 'q' | 'r' | 'freezeTicks' | 'freezeSourceTeam'>,
  effects: readonly VisualEffect[],
  playerFaction: PlayerFaction = 'magic'
): boolean {
  if (unit.freezeTicks <= 0) return false;
  return getPendingFlowerRequiredDelta(unit.q, unit.r, unit.freezeSourceTeam, effects, undefined, playerFaction) !== null;
}

export function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

export function drawArenaLightning(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  headColor = '#93c5fd',
  isTwin = false
): void {
  const drawSingleBolt = (sx: number, sy: number, tx: number, ty: number) => {
    const dx = tx - sx;
    const dy = ty - sy;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const px = -uy;
    const py = ux;

    const segs = 5;
    const pts: Array<{ x: number; y: number }> = [{ x: sx, y: sy }];
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const jitter = (i % 2 === 0 ? 1 : -1) * Math.min(7, dist * 0.08);
      pts.push({
        x: sx + dx * t + px * jitter,
        y: sy + dy * t + py * jitter,
      });
    }
    pts.push({ x: tx, y: ty });

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = 'rgba(59, 130, 246, 0.58)';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();

    ctx.strokeStyle = headColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(tx, ty, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  if (isTwin) {
    drawSingleBolt(fromX - 10, fromY - 6, toX, toY);
    drawSingleBolt(fromX + 10, fromY + 6, toX, toY);
  } else {
    drawSingleBolt(fromX, fromY, toX, toY);
  }
}

export function drawArenaTargetIndicator(
  ctx: CanvasRenderingContext2D,
  fromCoord: AxialCoord,
  toCoord: AxialCoord,
  attackerTeam: Team,
  badgeText: string,
  colorBlindMode: boolean,
  blinkTo?: AxialCoord,
  fromPixelOverride?: { x: number; y: number },
  toPixelOverride?: { x: number; y: number },
  coordMapper: VisualCoordMapper = DEFAULT_ARENA_COORD_MAPPER
): void {
  const p1 = fromPixelOverride ?? coordMapper.hexToPixel(fromCoord.q, fromCoord.r);
  const p2 = toPixelOverride ?? coordMapper.hexToPixel(toCoord.q, toCoord.r);
  const hexRadius = coordMapper.hexRadius;
  const lineColor =
    attackerTeam === 'player'
      ? colorBlindMode
        ? '#56B4E9'
        : '#34d399'
      : colorBlindMode
        ? '#E69F00'
        : '#fb7185';
  const reticleColor = colorBlindMode ? '#CC79A7' : '#F43F5E';

  ctx.save();

  if (blinkTo && (blinkTo.q !== fromCoord.q || blinkTo.r !== fromCoord.r)) {
    const pb = coordMapper.hexToPixel(blinkTo.q, blinkTo.r);
    const midX = (p1.x + pb.x) / 2 + (pb.y - p1.y) * 0.12;
    const midY = (p1.y + pb.y) / 2 - (pb.x - p1.x) * 0.12;

    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.quadraticCurveTo(midX, midY, pb.x, pb.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const br = hexRadius * 0.36;
    ctx.fillStyle = 'rgba(192, 132, 252, 0.18)';
    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(pb.x, pb.y, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 8px "Press Start 2P", "Silkscreen", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#E9D5FF';
    ctx.fillText('BLINK', pb.x, pb.y);
  }

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy);
  const ux = dist > 0.01 ? dx / dist : 0;
  const uy = dist > 0.01 ? dy / dist : -1;
  const startPad = hexRadius * 0.42;
  const endPad = hexRadius * 0.6;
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

  const rSize = hexRadius * 0.58;
  const bLen = Math.max(6, hexRadius * 0.2);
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

  ctx.shadowBlur = 0;
  ctx.font = '700 8px "Press Start 2P", "Silkscreen", monospace';
  const labelW = ctx.measureText(badgeText).width + 10;
  const labelH = 14;
  const lx = p2.x - labelW / 2;
  const ly = p2.y - hexRadius * 0.88 - labelH;
  ctx.fillStyle = 'rgba(11, 15, 23, 0.94)';
  ctx.strokeStyle = reticleColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  traceRoundedRect(ctx, lx, ly, labelW, labelH, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFE4E6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, p2.x, ly + labelH / 2 + 0.5);

  ctx.restore();
}

export interface AssassinSuperSequenceSpec {
  isExe: boolean;
  totalSteps: number;
  tpStep: number;
  vfxStartStep: number;
  hitStartStep: number;
  stepMs: number;
  totalDurationMs: number;
}

export interface AssassinSuperPoseState {
  step: number;
  atOrigin: boolean;
  animState: 'super' | 'idle';
  animFrame: number;
  showBoardEffect: boolean;
  boardEffectFrame: number;
  hitActive: boolean;
  hitAgeSteps: number;
}

export function getAssassinSuperSequenceSpec(
  team: Team,
  playerFaction: PlayerFaction = 'magic'
): AssassinSuperSequenceSpec {
  const isExe = resolveTeamClassSide(team, playerFaction) === 'ai';
  const totalSteps = isExe ? 10 : 12;
  const stepMs = isExe ? 75 : 65;
  return {
    isExe,
    totalSteps,
    tpStep: isExe ? 3 : 5,
    vfxStartStep: isExe ? 3 : 4,
    hitStartStep: 6,
    stepMs,
    totalDurationMs: totalSteps * stepMs,
  };
}

export function getAssassinSuperPoseState(
  team: Team,
  rawStep: number,
  playerFaction: PlayerFaction = 'magic'
): AssassinSuperPoseState {
  const spec = getAssassinSuperSequenceSpec(team, playerFaction);
  const step = Math.max(0, Math.min(spec.totalSteps - 1, Math.floor(rawStep)));
  const atOrigin = step < spec.tpStep;
  const animState: 'super' | 'idle' = spec.isExe && step >= 8 ? 'idle' : 'super';
  const animFrame = spec.isExe
    ? step >= 8
      ? (step - 8) % 8
      : step
    : step;
  const showBoardEffect = step >= spec.vfxStartStep;
  const boardEffectFrame = step;
  const hitActive = step >= spec.hitStartStep;
  const hitAgeSteps = hitActive ? step - spec.hitStartStep : -1;
  return {
    step,
    atOrigin,
    animState,
    animFrame,
    showBoardEffect,
    boardEffectFrame,
    hitActive,
    hitAgeSteps,
  };
}

export function drawArenaVisualEffect(
  ctx: CanvasRenderingContext2D,
  eff: VisualEffect,
  showDamageNumbers: boolean,
  colorBlindMode: boolean,
  reducedMotion: boolean,
  unitPixelPos?: Map<string, { x: number; y: number }>,
  liveUnits?: BattleUnitState[],
  liveEffects?: VisualEffect[],
  coordMapper: VisualCoordMapper = DEFAULT_ARENA_COORD_MAPPER,
  superStepOverride?: number,
  playerFaction: PlayerFaction = 'magic'
): void {
  const hexRadius = coordMapper.hexRadius;
  const spriteScale = coordMapper.spriteScale;
  const anchorY = coordMapper.anchorY;
  const effSize = Math.round(hexRadius * 5.3);
  const pos = coordMapper.hexToPixel(eff.q, eff.r);
  const frameDelta = Math.max(0, eff.maxTtlTicks - eff.ttlTicks);
  const progress = Math.max(0, Math.min(0.999, 1 - eff.ttlTicks / Math.max(1, eff.maxTtlTicks)));
  const frame12 = Math.min(11, Math.max(0, Math.floor(progress * 12)));
  const frame8 = Math.min(7, Math.max(0, Math.floor(progress * 8)));
  const effSide = resolveTeamClassSide(eff.team, playerFaction);
  const isMachinesEff = effSide === 'ai';

  // 1. Assassin / .exe Shadow Slash multi-clone blink & Sprite Studio board X-slash / BSOD
  if (eff.type === 'shadow_slash' && eff.shadowSlash) {
    const cast = eff.shadowSlash;
    const spec = getAssassinSuperSequenceSpec(eff.team, playerFaction);
    const fallbackStep = Math.min(
      spec.totalSteps - 1,
      Math.max(0, Math.floor((frameDelta / Math.max(1, eff.maxTtlTicks - 1)) * (spec.totalSteps - 1)))
    );
    const pose = getAssassinSuperPoseState(
      eff.team,
      reducedMotion ? spec.hitStartStep : (superStepOverride ?? fallbackStep),
      playerFaction
    );
    const origin = coordMapper.hexToPixel(cast.origin.q, cast.origin.r);
    const suiteDef = getSpriteSuiteUnitDef(effSide, 'assassin');
    const originDir = facingAngleToDirection8(hexDirIndexToAngleRad(cast.originFacingDir));

    const casterState = liveUnits?.find((u) => u.id === cast.assassinId);
    const casterHitTicks =
      casterState && casterState.alive && casterState.hitFlashTicks > 0
        ? casterState.hitFlashTicks
        : 0;

    if (!reducedMotion && pose.atOrigin) {
      const sp = getArenaCombatSprite(suiteDef, originDir, pose.animState, pose.animFrame, false, false, 0);
      const dw = Math.round(sp.width * spriteScale);
      const dh = Math.round(sp.height * spriteScale);
      const dx = Math.round(origin.x - dw / 2);
      const dy = Math.round(origin.y - dh * anchorY);
      ctx.save();
      ctx.fillStyle = 'rgba(10, 14, 18, 0.42)';
      ctx.beginPath();
      ctx.ellipse(origin.x, origin.y + 4, hexRadius * 0.42, hexRadius * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.imageSmoothingEnabled = false;
      const toDraw = cast.initialVanishActive
        ? isMachinesEff
          ? getExeVanishGhostSprite(sp, `ss_orig_${effSide}_${originDir}_${pose.animFrame}`, frame8)
          : getAssassinStealthAuraSprite(sp, `ss_orig_${effSide}_${originDir}_${pose.animFrame}`, frame8)
        : sp;
      const finalOriginDraw =
        casterHitTicks > 0 ? getWhiteHitFlashSprite(toDraw, casterHitTicks) : toDraw;
      ctx.drawImage(finalOriginDraw, dx, dy, dw, dh);
      ctx.restore();
    }

    if (!reducedMotion && !pose.atOrigin) {
      for (const [index, clone] of cast.clones.entries()) {
        const isWinner = index === cast.winningCloneIndex;
        // Secondary Assassin clones dissipate on final recovery step 11 while the real unit remains on the winning hex
        if (!spec.isExe && !isWinner && pose.step >= 11) continue;
        const landing = coordMapper.hexToPixel(clone.landingHex.q, clone.landingHex.r);
        const cloneDir = facingAngleToDirection8(hexDirIndexToAngleRad(clone.facingDir));
        const sp = getArenaCombatSprite(suiteDef, cloneDir, pose.animState, pose.animFrame, false, false, 0);
        const dw = Math.round(sp.width * spriteScale);
        const dh = Math.round(sp.height * spriteScale);
        const dx = Math.round(landing.x - dw / 2);
        const dy = Math.round(landing.y - dh * anchorY);
        const cloneAlpha = isWinner
          ? 1
          : spec.isExe
            ? pose.step === 9
              ? 0.28
              : pose.step === 8
                ? 0.56
                : 0.82
            : pose.step === 10
              ? 0.35
              : 0.68;

        ctx.save();
        ctx.globalAlpha = cloneAlpha;
        ctx.fillStyle = 'rgba(10, 14, 18, 0.42)';
        ctx.beginPath();
        ctx.ellipse(landing.x, landing.y + 4, hexRadius * 0.42, hexRadius * 0.17, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.imageSmoothingEnabled = false;
        const cloneDraw =
          isWinner && casterHitTicks > 0 ? getWhiteHitFlashSprite(sp, casterHitTicks) : sp;
        ctx.drawImage(cloneDraw, dx, dy, dw, dh);
        ctx.restore();
      }
    }

    if (pose.showBoardEffect) {
      for (const [index, clone] of cast.clones.entries()) {
        const isWinner = index === cast.winningCloneIndex;
        const targetPx = coordMapper.hexToPixel(clone.targetHex.q, clone.targetHex.r);
        const cloneDir = facingAngleToDirection8(hexDirIndexToAngleRad(clone.facingDir));
        const effCanvas = spec.isExe
          ? drawExeCyberSlashBoardEffect(pose.boardEffectFrame, cloneDir)
          : drawAssassinShadowSlashBoardEffect(pose.boardEffectFrame, cloneDir);
        ctx.save();
        if (!isWinner) ctx.globalAlpha = 0.78;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
          effCanvas,
          Math.round(targetPx.x - effSize / 2),
          Math.round(targetPx.y - effSize / 2),
          effSize,
          effSize
        );
        ctx.restore();
      }
    }

    if (pose.hitActive) {
      for (const clone of cast.clones) {
        const targetPx = coordMapper.hexToPixel(clone.targetHex.q, clone.targetHex.r);
        if (clone.killed) {
          const execP = Math.max(0, Math.min(1, pose.hitAgeSteps / 5));
          drawExecutionKillBurst(ctx, targetPx.x, targetPx.y, eff.team, execP, playerFaction);
        }
        if (showDamageNumbers) {
          const damage = Number(clone.actualHPDamage.toFixed(2));
          const rise = easeOutCubic(Math.min(1, pose.hitAgeSteps / 5)) * 22;
          ctx.save();
          ctx.globalAlpha = Math.max(0.25, 1 - pose.hitAgeSteps / 7);
          ctx.font = clone.critical
            ? '700 12px "Press Start 2P", "Silkscreen", monospace'
            : '700 10px "Press Start 2P", "Silkscreen", monospace';
          ctx.textAlign = 'center';
          const txt = clone.critical ? `${damage}!` : String(damage);
          ctx.fillStyle = '#000000';
          ctx.fillText(txt, targetPx.x + 1, targetPx.y - 24 - rise + 1);
          ctx.fillStyle = clone.critical ? '#F5C542' : '#f87171';
          ctx.fillText(txt, targetPx.x, targetPx.y - 24 - rise);
          ctx.restore();
        }
      }
    }
    return;
  }

  // 2. Barbarian Whirlwind / RZR Searing Saws (with body-behind mask)
  if (eff.type === 'barbarian_cleave') {
    const dirIdx = eff.directions?.[0] ?? 3;
    const facing8 = facingAngleToDirection8(hexDirIndexToAngleRad(dirIdx));
    if (isMachinesEff) {
      const rawEffCanvas = drawRzrSawstormBoardEffect(frame12, facing8);
      const bodyMask = drawRzrBodyMask(facing8, 'super', frame12);
      const dw = Math.round(bodyMask.width * spriteScale);
      const dh = Math.round(bodyMask.height * spriteScale);
      const bodyDrawX = Math.round(pos.x - dw / 2);
      const bodyDrawY = Math.round(pos.y - dh * anchorY);
      const effDrawX = Math.round(pos.x - effSize / 2);
      const effDrawY = Math.round(pos.y - effSize / 2);
      const masked = maskBoardEffectBehindBody(
        rawEffCanvas,
        bodyMask,
        effDrawX,
        effDrawY,
        effSize,
        effSize,
        bodyDrawX,
        bodyDrawY,
        dw,
        dh
      );
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(masked, effDrawX, effDrawY, effSize, effSize);
    } else {
      const effCanvas = drawBarbarianWhirlwindBoardEffect(frame12, facing8);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        effCanvas,
        Math.round(pos.x - effSize / 2),
        Math.round(pos.y - effSize / 2),
        effSize,
        effSize
      );
    }
    return;
  }

  // 3. Archer Piercing Barrage / Strider ==> Plasma Volley
  if (eff.type === 'cone_rays' && eff.rayAnglesRad && eff.rayLengths) {
    const meanAngle =
      eff.rayAnglesRad.length > 0
        ? eff.rayAnglesRad[Math.floor(eff.rayAnglesRad.length / 2)]
        : eff.team === 'ai'
          ? Math.PI
          : 0;
    const facing8 = vectorToDirection8(Math.cos(meanAngle), Math.sin(meanAngle));
    const tierLevel: 1 | 3 = eff.rayAnglesRad.length >= 5 ? 3 : 1;
    const bowOrMuzzle =
      isMachinesEff
        ? getStriderSuperMuzzleOffset(facing8, frame12, spriteScale, anchorY)
        : getArcherSuperBowTipOffset(facing8, frame12, spriteScale, anchorY);
    const originX = pos.x + bowOrMuzzle.dxPx;
    const originY = pos.y + bowOrMuzzle.dyPx;
    const pxPerBp = effSize / BOARD_EFFECT_BLUEPRINT;
    const rayLengthsBp = eff.rayLengths.map((len) => (len * hexRadius) / pxPerBp);
    const volleyFrame =
      isMachinesEff
        ? drawStriderPlasmaVolley6TileBoardEffect(
            frame12,
            meanAngle,
            eff.rayAnglesRad,
            rayLengthsBp,
            tierLevel
          )
        : drawArcherVolley6TileBoardEffect(
            frame12,
            meanAngle,
            eff.rayAnglesRad,
            rayLengthsBp,
            tierLevel
          );
    const drawW = volleyFrame.widthBp * pxPerBp;
    const drawH = volleyFrame.heightBp * pxPerBp;
    ctx.save();
    ctx.translate(originX, originY);
    ctx.rotate(meanAngle);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      volleyFrame.canvas,
      -volleyFrame.originBpX * pxPerBp,
      -volleyFrame.originBpY * pxPerBp,
      drawW,
      drawH
    );
    ctx.restore();
    return;
  }

  // 4. Mage Fireball Cascade / Z4P Chain Surge (once per attack on primary target, facing caster -> primary)
  if (eff.type === 'splash_arc' && eff.targetQ !== undefined && eff.targetR !== undefined) {
    if (liveEffects) {
      const firstMatch = liveEffects.find(
        (m) =>
          m.type === 'splash_arc' &&
          m.team === eff.team &&
          m.q === eff.q &&
          m.r === eff.r &&
          m.ttlTicks === eff.ttlTicks &&
          m.maxTtlTicks === eff.maxTtlTicks
      );
      if (firstMatch && firstMatch.id !== eff.id) return;
    }
    if (frameDelta < 2) return;
    const animSpan = Math.max(1, eff.maxTtlTicks - 2);
    const splashFrame12 = Math.min(11, Math.max(0, Math.floor(((frameDelta - 2) / animSpan) * 12)));
    let dir8: Direction8;
    if (eff.sourceQ !== undefined && eff.sourceR !== undefined) {
      const src = coordMapper.hexToPixel(eff.sourceQ, eff.sourceR);
      dir8 = vectorToDirection8(pos.x - src.x, pos.y - src.y);
    } else {
      const dest = coordMapper.hexToPixel(eff.targetQ, eff.targetR);
      dir8 = vectorToDirection8(dest.x - pos.x, dest.y - pos.y);
    }
    const tier: 1 | 2 = eff.casterTier ? (eff.casterTier >= 2 ? 2 : 1) : eff.isCrit ? 2 : 1;
    const effCanvas =
      isMachinesEff
        ? drawZ4pChainLightningBoardEffect(splashFrame12, dir8, tier)
        : drawFireballSpreadBoardEffect(splashFrame12, dir8, tier);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      effCanvas,
      Math.round(pos.x - effSize / 2),
      Math.round(pos.y - effSize / 2),
      effSize,
      effSize
    );
    return;
  }

  // 5. Mage Glacial Nova + Falling Glacier (+ T3 Frozen Zone) / Z4P Thunder Signal + Sky Pillar (+ T3 Thunder Zone)
  if (eff.type === 'flower_aoe') {
    const isTier3 = eff.maxTtlTicks > 14;
    const tier: 1 | 3 = isTier3 ? 3 : 1;
    const srcPos =
      eff.sourceQ !== undefined && eff.sourceR !== undefined
        ? coordMapper.hexToPixel(eff.sourceQ, eff.sourceR)
        : undefined;
    const dir8: Direction8 = srcPos
      ? vectorToDirection8(pos.x - srcPos.x, pos.y - srcPos.y)
      : eff.team === 'ai'
        ? 'SW'
        : 'SE';
    const impactTicks = 14;
    const isZonePhase = isTier3 && frameDelta >= impactTicks;

    if (isZonePhase) {
      const zoneTick = frameDelta - impactTicks;
      const zoneFade = eff.ttlTicks <= 8 ? Math.max(0.15, eff.ttlTicks / 8) : 1;
      const zoneCanvas =
        isMachinesEff
          ? drawThunderZoneBoardEffect(zoneTick)
          : drawFrozenZoneBoardEffect(Math.floor(zoneTick / 2) % 8);
      ctx.save();
      ctx.globalAlpha = zoneFade;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        zoneCanvas,
        Math.round(pos.x - effSize / 2),
        Math.round(pos.y - effSize / 2),
        effSize,
        effSize
      );
      ctx.restore();
      return;
    }

    const impactFrame12 = Math.min(11, Math.max(0, Math.floor((frameDelta / impactTicks) * 12)));
    if (isMachinesEff) {
      const effCanvas = drawZ4pThunderSignalBoardEffect(impactFrame12, dir8, tier);
      const drawX = Math.round(pos.x - effSize / 2);
      const drawY = Math.round(pos.y - effSize / 2);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(effCanvas, drawX, drawY, effSize, effSize);

      if (impactFrame12 >= 4 && impactFrame12 <= 8) {
        const skySprite = drawZ4pSkyPillarExtension(impactFrame12, tier);
        const sw = Math.round(effSize * (32 / BOARD_EFFECT_BLUEPRINT));
        const sh = Math.round(effSize * (56 / BOARD_EFFECT_BLUEPRINT));
        ctx.drawImage(
          skySprite,
          Math.round(pos.x - sw / 2),
          Math.round(drawY - sh + 3),
          sw,
          sh
        );
      }

      if (liveUnits && unitPixelPos && impactFrame12 >= 3 && impactFrame12 <= 9) {
        const caster =
          (eff.sourceId
            ? liveUnits.find((u) => u.id === eff.sourceId && u.alive)
            : undefined) ??
          liveUnits.find((u) => u.alive && u.team === eff.team && u.classId === 'mage' && u.energy === 0);
        const casterPx = caster ? unitPixelPos.get(caster.id) : undefined;
        if (caster && casterPx) {
          const cDir = facingAngleToDirection8(hexDirIndexToAngleRad(caster.facingDir));
          const tipOff = getZ4pSuperTipOffset(cDir, impactFrame12, spriteScale, anchorY);
          const beamCanvas = drawZ4pCasterSignalBeam(impactFrame12);
          const bw = Math.round(effSize * (24 / BOARD_EFFECT_BLUEPRINT));
          const bh = Math.round(effSize * (48 / BOARD_EFFECT_BLUEPRINT));
          ctx.drawImage(
            beamCanvas,
            Math.round(casterPx.x + tipOff.dxPx - bw / 2),
            Math.round(casterPx.y + tipOff.dyPx - bh + 4),
            bw,
            bh
          );
        }
      }
    } else {
      const isFalling = impactFrame12 === 4 || impactFrame12 === 5;
      const effCanvas = drawGlacierImpactBoardEffect(impactFrame12, tier, dir8, !isFalling);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        effCanvas,
        Math.round(pos.x - effSize / 2),
        Math.round(pos.y - effSize / 2),
        effSize,
        effSize
      );
      if (isFalling) {
        const fallingSprite = drawFallingGlacierSprite(dir8);
        const fallDirRad = (DIRECTION_MAP[dir8].degrees * Math.PI) / 180;
        const fallCos = Math.cos(fallDirRad);
        const fallSide = Math.abs(fallCos) > 0.25 ? Math.sign(fallCos) : 1;
        const fw = Math.round(effSize * (40 / BOARD_EFFECT_BLUEPRINT));
        const fh = Math.round(effSize * (48 / BOARD_EFFECT_BLUEPRINT));
        const skyLiftY = impactFrame12 === 4 ? hexRadius * 3.7 : hexRadius * 1.75;
        const skyShiftX =
          -fallSide * (impactFrame12 === 4 ? hexRadius * 1.05 : hexRadius * 0.45);
        ctx.drawImage(
          fallingSprite,
          Math.round(pos.x + skyShiftX - fw / 2),
          Math.round(pos.y - skyLiftY - fh * 0.85),
          fw,
          fh
        );
      }
    }
    return;
  }

  // 6. Ranged Projectiles
  if (eff.type === 'projectile' && eff.targetQ !== undefined && eff.targetR !== undefined) {
    const dest = coordMapper.hexToPixel(eff.targetQ, eff.targetR);
    const t = Math.min(1, progress * 1.2);
    const curX = pos.x + (dest.x - pos.x) * t;
    const curY = pos.y + (dest.y - pos.y) * t;
    const dx = dest.x - pos.x;
    const dy = dest.y - pos.y;
    const mag = Math.hypot(dx, dy) || 1;
    const ux = dx / mag;
    const uy = dy / mag;
    const px = -uy;
    const py = ux;

    ctx.save();
    if (
      eff.projectileStyle === 'twin_lightning' ||
      eff.projectileStyle === 'lightning_converge' ||
      (isMachinesEff && eff.classId === 'mage')
    ) {
      if (t < 0.75) {
        const tx = curX - ux * 16;
        const ty = curY - uy * 16;
        const mx1 = tx + ux * 5.2 + px * 2.4;
        const my1 = ty + uy * 5.2 + py * 2.4;
        const mx2 = tx + ux * 10.6 - px * 2.2;
        const my2 = ty + uy * 10.6 - py * 2.2;

        const drawZ4pBolt = (ox: number, oy: number) => {
          ctx.strokeStyle = 'rgba(59, 130, 246, 0.58)';
          ctx.lineWidth = 5.4;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(tx + ox, ty + oy);
          ctx.lineTo(mx1 + ox * 0.5, my1 + oy * 0.5);
          ctx.lineTo(mx2 + ox * 0.25, my2 + oy * 0.25);
          ctx.lineTo(curX, curY);
          ctx.stroke();

          ctx.strokeStyle = '#93c5fd';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(tx + ox, ty + oy);
          ctx.lineTo(mx1 + ox * 0.5, my1 + oy * 0.5);
          ctx.lineTo(mx2 + ox * 0.25, my2 + oy * 0.25);
          ctx.lineTo(curX, curY);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(mx1 + ox * 0.5, my1 + oy * 0.5);
          ctx.lineTo(mx2 + ox * 0.25, my2 + oy * 0.25);
          ctx.lineTo(curX, curY);
          ctx.stroke();
        };
        drawZ4pBolt(px * 8, py * 8);
        drawZ4pBolt(-px * 8, -py * 8);

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(curX, curY, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        drawArenaLightning(ctx, curX - ux * 16, curY - uy * 16, dest.x, dest.y, '#93c5fd', true);
      }
    } else if (
      !isMachinesEff &&
      (eff.classId === 'mage' || eff.projectileStyle === 'orb' || eff.projectileStyle === 'super_orb')
    ) {
      const fireTx = curX - ux * 16;
      const fireTy = curY - uy * 16;
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.58)';
      ctx.lineWidth = eff.projectileStyle === 'super_orb' ? 8.5 : 6.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fireTx, fireTy);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      ctx.fillStyle = 'rgba(234, 88, 12, 0.38)';
      ctx.beginPath();
      ctx.arc(curX, curY, eff.projectileStyle === 'super_orb' ? 9 : 7.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(curX, curY, eff.projectileStyle === 'super_orb' ? 7 : 5.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(curX, curY, eff.projectileStyle === 'super_orb' ? 3.8 : 2.9, 0, Math.PI * 2);
      ctx.fill();
    } else if (isMachinesEff || eff.projectileStyle === 'pulse') {
      const laserLen = 17;
      const ltx = curX - ux * laserLen;
      const lty = curY - uy * laserLen;

      ctx.strokeStyle = 'rgba(20, 184, 166, 0.45)';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ltx - ux * 4, lty - uy * 4);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(ltx, lty);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ltx + ux * 2.5, lty + uy * 2.5);
      ctx.lineTo(curX + ux * 1.5, curY + uy * 1.5);
      ctx.stroke();

      const rx = curX - ux * 6.5;
      const ry = curY - uy * 6.5;
      ctx.strokeStyle = '#99f6e4';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rx - px * 2.8, ry - py * 2.8);
      ctx.lineTo(rx + px * 2.8, ry + py * 2.8);
      ctx.stroke();
    } else {
      const tx = curX - ux * 13;
      const ty = curY - uy * 13;
      ctx.strokeStyle = eff.isCrit ? '#fbbf24' : '#d97706';
      ctx.lineWidth = eff.isCrit ? 3.4 : 3.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - ux * 2.5 + px * 3.0, ty - uy * 2.5 + py * 3.0);
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - ux * 2.5 - px * 3.0, ty - uy * 2.5 - py * 3.0);
      ctx.stroke();

      ctx.fillStyle = eff.isCrit ? '#fef08a' : '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(curX + ux * 4.0, curY + uy * 4.0);
      ctx.lineTo(curX - ux * 2.4 + px * 3.5, curY - uy * 2.4 + py * 3.5);
      ctx.lineTo(curX - ux * 2.4 - px * 3.5, curY - uy * 2.4 - py * 3.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 7. Melee Slash Swipe Arcs (suppress when paired with Assassin / .exe Sprite Studio teleport super,
  // and omit for .exe basic attacks which use Sprite Studio's baked teal slash + target sparks)
  if (eff.type === 'melee_swipe' && eff.targetQ !== undefined && eff.targetR !== undefined) {
    const dest = coordMapper.hexToPixel(eff.targetQ, eff.targetR);
    if (eff.classId === 'assassin' && eff.killed) {
      drawExecutionKillBurst(ctx, dest.x, dest.y, eff.team, progress, playerFaction);
    }
    if (isMachinesEff && eff.classId === 'assassin') {
      return;
    }
    if (
      liveEffects?.some(
        (m) =>
          m.type === 'teleport' &&
          m.team === eff.team &&
          m.targetQ === eff.q &&
          m.targetR === eff.r &&
          (m.victimQ === undefined || (m.victimQ === eff.targetQ && m.victimR === eff.targetR))
      )
    ) {
      return;
    }
    const sx = pos.x + (dest.x - pos.x) * 0.56;
    const sy = pos.y + (dest.y - pos.y) * 0.56;
    const angle = Math.atan2(dest.y - pos.y, dest.x - pos.x);
    const alpha = Math.max(0, 1 - progress * 0.9);
    const sweepEnd = angle - 1.05 + Math.min(1, progress * 1.45) * 2.1;
    const sweepStart = angle - 1.05 + Math.max(0, progress - 0.3) * 2.1;
    if (sweepEnd > sweepStart) {
      const isAssassinWhite = eff.classId === 'assassin';
      const baseColor = isAssassinWhite
        ? '#f1f5f9'
        : eff.isCrit
          ? '#F5C542'
          : isMachinesEff
            ? '#fb7185'
            : '#38bdf8';
      const isRedSlash = baseColor === '#fb7185';
      ctx.save();
      ctx.globalAlpha = alpha * (isRedSlash ? 0.8 : 0.65);
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = isAssassinWhite ? 4.5 : eff.isCrit ? 5.5 : isRedSlash ? 4.2 : 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(sx, sy, 17, sweepStart, sweepEnd);
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = isRedSlash ? '#fecaca' : '#ffffff';
      ctx.lineWidth = isRedSlash ? 2.2 : 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(sx, sy, 18.2, sweepStart + 0.08, sweepEnd);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  // 8. Teleport / T1-T2 Assassin X-Slash & .exe BSOD Cyber Slash (synced 1:1 with Sprite Studio step!)
  if (eff.type === 'teleport' && eff.targetQ !== undefined && eff.targetR !== undefined) {
    const dest = coordMapper.hexToPixel(eff.targetQ, eff.targetR);
    const swipeMatch = liveEffects?.find(
      (m) =>
        m.type === 'melee_swipe' &&
        m.team === eff.team &&
        m.q === eff.targetQ &&
        m.r === eff.targetR &&
        m.targetQ !== undefined &&
        m.targetR !== undefined
    );
    const slashCenter =
      eff.victimQ !== undefined && eff.victimR !== undefined
        ? coordMapper.hexToPixel(eff.victimQ, eff.victimR)
        : swipeMatch?.targetQ !== undefined && swipeMatch?.targetR !== undefined
          ? coordMapper.hexToPixel(swipeMatch.targetQ, swipeMatch.targetR)
          : dest;
    const dir8 = vectorToDirection8(slashCenter.x - dest.x, slashCenter.y - dest.y);

    const spec = getAssassinSuperSequenceSpec(eff.team, playerFaction);
    const fallbackStep = Math.min(
      spec.totalSteps - 1,
      Math.max(0, Math.floor((frameDelta / Math.max(1, eff.maxTtlTicks - 1)) * (spec.totalSteps - 1)))
    );
    const pose = getAssassinSuperPoseState(
      eff.team,
      reducedMotion ? spec.hitStartStep : (superStepOverride ?? fallbackStep),
      playerFaction
    );

    if (pose.showBoardEffect) {
      const effCanvas = spec.isExe
        ? drawExeCyberSlashBoardEffect(pose.boardEffectFrame, dir8)
        : drawAssassinShadowSlashBoardEffect(pose.boardEffectFrame, dir8);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        effCanvas,
        Math.round(slashCenter.x - effSize / 2),
        Math.round(slashCenter.y - effSize / 2),
        effSize,
        effSize
      );
    }
    if (eff.killed && pose.hitActive) {
      drawExecutionKillBurst(ctx, slashCenter.x, slashCenter.y, eff.team, Math.max(0, Math.min(1, pose.hitAgeSteps / 5)), playerFaction);
    }
    return;
  }

  // 8b. Assassin / .exe Decloak VFX (purple shadow dissipation vs teal digital pixel fragmentation)
  if (eff.type === 'stealth_end') {
    const fade = Math.max(0, 1 - progress);
    const spread = easeOutCubic(progress) * (hexRadius * 0.85);
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.35;
      const sx = pos.x + Math.cos(ang) * spread;
      const sy = pos.y - 6 + Math.sin(ang) * spread * 0.65;
      if (isMachinesEff) {
        ctx.fillStyle = i % 2 === 0 ? `rgba(45, 212, 191, ${(0.82 * fade).toFixed(2)})` : `rgba(153, 246, 228, ${(0.75 * fade).toFixed(2)})`;
        ctx.fillRect(Math.round(sx) - 2, Math.round(sy) - 1, 4, 2);
      } else {
        ctx.fillStyle = i % 2 === 0 ? `rgba(192, 132, 252, ${(0.82 * fade).toFixed(2)})` : `rgba(126, 34, 206, ${(0.72 * fade).toFixed(2)})`;
        ctx.fillRect(Math.round(sx) - 1.5, Math.round(sy) - 1.5, 3, 3);
      }
    }
    if (isMachinesEff) {
      ctx.strokeStyle = `rgba(45, 212, 191, ${(0.55 * fade).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pos.x - spread, pos.y - 6);
      ctx.lineTo(pos.x + spread, pos.y - 6);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (eff.type === 'shatter') {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - progress * 0.85);
    if (isMachinesEff) {
      for (const dir of DIR_ANGLES_RAD) {
        const d = hexRadius * (0.35 + progress * 0.65);
        drawArenaLightning(ctx, pos.x, pos.y, pos.x + Math.cos(dir) * d, pos.y + Math.sin(dir) * d, '#93c5fd');
      }
    } else {
      traceHexPolygon(ctx, pos, hexRadius * 0.75);
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // 7b. Knight / E-403 Shield Reflection Ripple (at shield surface contact edge)
  if (eff.type === 'shield_reflect_ripple') {
    const isAi = isMachinesEff;
    const fade = Math.max(0, 1 - progress);
    if (fade <= 0.02) return;
    const tgtPx =
      eff.targetQ !== undefined && eff.targetR !== undefined
        ? coordMapper.hexToPixel(eff.targetQ, eff.targetR)
        : pos;
    const ang = Math.atan2(tgtPx.y - pos.y, tgtPx.x - pos.x);
    const shieldRimR = hexRadius * 0.48;
    const rimX = pos.x + Math.cos(ang) * shieldRimR;
    const rimY = pos.y - hexRadius * 0.12 + Math.sin(ang) * shieldRimR * 0.85;
    const arcR = 4 + easeOutCubic(progress) * (hexRadius * 0.42);

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.strokeStyle = isAi ? '#EF4444' : '#38BDF8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(rimX, rimY, arcR, ang - 0.85, ang + 0.85);
    ctx.stroke();

    ctx.fillStyle = isAi ? '#FECACA' : '#E0F2FE';
    ctx.fillRect(Math.round(rimX) - 1, Math.round(rimY) - 1, 3, 3);
    ctx.restore();
    return;
  }

  // 7c. Knight / E-403 Retaliation Arrival Burst
  if (eff.type === 'retaliation_burst') {
    const isAi = isMachinesEff;
    const fade = Math.max(0, 1 - progress);
    if (fade <= 0.02) return;
    const count = eff.shardCount ?? 3;
    const spread = 3 + easeOutCubic(progress) * (hexRadius * 0.46);
    const cx = Math.round(pos.x);
    const cy = Math.round(pos.y - hexRadius * 0.12);

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.imageSmoothingEnabled = false;
    // Crisp central ring flash
    ctx.strokeStyle = isAi ? '#EF4444' : '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (isAi) {
      const r = spread * 0.72;
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
    } else {
      ctx.arc(cx, cy, spread * 0.65, 0, Math.PI * 2);
    }
    ctx.stroke();

    for (let i = 0; i < count + 1; i++) {
      const a = (i / (count + 1)) * Math.PI * 2 + (isAi ? 0.35 : 0);
      const sx = Math.round(cx + Math.cos(a) * spread);
      const sy = Math.round(cy + Math.sin(a) * spread * 0.82);
      ctx.fillStyle = i % 2 === 0 ? (isAi ? '#FECACA' : '#E0F2FE') : isAi ? '#DC2626' : '#0284C7';
      ctx.fillRect(sx - 1, sy - 1, 3, 3);
    }
    ctx.restore();
    return;
  }

  // 7d. Cancelled Retaliation Projectile Dissipation (no target dead fallback)
  if (eff.type === 'retaliation_cancel') {
    const isAi = isMachinesEff;
    const fade = Math.max(0, 1 - progress);
    if (fade <= 0.02) return;
    const count = eff.shardCount ?? 3;
    const drift = progress * hexRadius * 0.36;
    ctx.save();
    ctx.globalAlpha = fade * 0.78;
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * Math.PI * 2 + 0.4;
      const px = Math.round(pos.x + Math.cos(a) * drift);
      const py = Math.round(pos.y - hexRadius * 0.1 + Math.sin(a) * drift * 0.8 + progress * 4);
      ctx.fillStyle = isAi ? '#EF4444' : '#38BDF8';
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }
    ctx.restore();
    return;
  }

  if ((eff.type === 'damage' || eff.type === 'heal') && showDamageNumbers && eff.text) {
    let dmgProgress = progress;
    if (eff.type === 'damage' && liveEffects) {
      const pendingDelta = getPendingFlowerRequiredDelta(
        eff.q,
        eff.r,
        eff.team,
        liveEffects,
        frameDelta,
        playerFaction
      );
      if (pendingDelta !== null) {
        return;
      }
      // If this damage popup came from a flower_aoe cast on the same tick, start floating on impact tick
      const matchingFlower = liveEffects.find(
        (f) =>
          f.type === 'flower_aoe' &&
          f.team === eff.team &&
          hexDistance({ q: eff.q, r: eff.r }, { q: f.q, r: f.r }) <= 1 &&
          Math.max(0, f.maxTtlTicks - f.ttlTicks) === frameDelta
      );
      if (matchingFlower) {
        const landDelta =
          resolveTeamClassSide(matchingFlower.team, playerFaction) === 'ai' &&
          hexDistance({ q: eff.q, r: eff.r }, { q: matchingFlower.q, r: matchingFlower.r }) === 0
            ? 6
            : 7;
        dmgProgress = Math.max(
          0,
          Math.min(0.999, (frameDelta - landDelta) / Math.max(1, eff.maxTtlTicks - landDelta))
        );
      }
    }
    const jitter = hashEffectOffset(eff.id);
    const rise = easeOutCubic(dmgProgress) * 26;
    const xPos = pos.x + jitter.dx;
    const yPos = pos.y - 24 - rise + jitter.dy;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - dmgProgress * 0.85);
    ctx.font = eff.isCrit
      ? '700 12px "Press Start 2P", "Silkscreen", monospace'
      : '700 10px "Press Start 2P", "Silkscreen", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000000';
    ctx.fillText(eff.text, xPos + 1, yPos + 1);
    ctx.fillStyle =
      eff.type === 'heal'
        ? '#34D399'
        : eff.isCrit
          ? '#F5C542'
          : colorBlindMode
            ? '#F8FAFC'
            : '#f87171';
    ctx.fillText(eff.text, xPos, yPos);
    ctx.restore();
  }
}

/**
 * Renders an authoritative traveling retaliation shard cluster (3 shards for T1/T2, 5 for T3):
 * - Knight (`knight_blue_shards`): hard-edged blue crystalline diamond shards + restrained blue pixel trail.
 * - E-403 (`e403_red_shards`): angular technological red energy fragments + short red digital specks.
 */
export function drawRetaliationProjectile(
  ctx: CanvasRenderingContext2D,
  proj: RetaliationProjectileState,
  unitPixelPos?: Map<string, { x: number; y: number }>,
  coordMapper: VisualCoordMapper = DEFAULT_ARENA_COORD_MAPPER,
  reducedMotion = false
): void {
  if (proj.status !== 'traveling') return;

  const startPx = coordMapper.hexToPixel(proj.startQ, proj.startR);
  const tgtPx = unitPixelPos?.get(proj.targetId) ?? coordMapper.hexToPixel(proj.targetQ, proj.targetR);
  const curPxRaw = coordMapper.hexToPixel(proj.currentQ, proj.currentR);
  const dxFull = tgtPx.x - startPx.x;
  const dyFull = tgtPx.y - startPx.y;
  const ang = Math.atan2(tgtPx.y - curPxRaw.y, tgtPx.x - curPxRaw.x);
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);

  // On tick of launch (travelTicksElapsed === 0), shards emerge visibly off the outer shield rim.
  const rimLead = proj.travelTicksElapsed === 0 ? coordMapper.hexRadius * 0.42 : 0;
  const baseX = curPxRaw.x + ux * rimLead;
  const baseY = curPxRaw.y - coordMapper.hexRadius * 0.14 + uy * rimLead;

  const distRemaining = Math.hypot(tgtPx.x - curPxRaw.x, tgtPx.y - curPxRaw.y);
  const totalDist = Math.max(coordMapper.hexRadius, Math.hypot(dxFull, dyFull));
  const convergeFactor = Math.max(0.28, Math.min(1, distRemaining / Math.max(coordMapper.hexRadius * 1.4, totalDist * 0.45)));

  const isMachines = proj.visualStyle === 'e403_red_shards';
  const count = Math.max(3, Math.min(5, proj.shardCount));
  const spreadPx = (coordMapper.hexRadius * 0.24) * convergeFactor;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Short restrained trail specks (never obscured or blurry)
  if (!reducedMotion) {
    for (let t = 1; t <= 2; t++) {
      const trailDist = t * 5.5;
      const tx = Math.round(baseX - ux * trailDist);
      const ty = Math.round(baseY - uy * trailDist);
      ctx.globalAlpha = t === 1 ? 0.58 : 0.3;
      ctx.fillStyle = isMachines ? '#EF4444' : '#38BDF8';
      ctx.fillRect(tx - 1, ty - 1, 2, 2);
    }
  }

  ctx.globalAlpha = 1;
  const px = -uy;
  const py = ux;
  for (let i = 0; i < count; i++) {
    const idxNorm = count === 1 ? 0 : (i / (count - 1)) * 2 - 1; // [-1, 1]
    const lateral = idxNorm * spreadPx;
    const stagger = -Math.abs(idxNorm) * 4.5;
    const sx = baseX + ux * stagger + px * lateral;
    const sy = baseY + uy * stagger + py * lateral;

    ctx.save();
    ctx.translate(Math.round(sx), Math.round(sy));
    ctx.rotate(ang);
    if (isMachines) {
      // Angular red technological chevron/blade pixel shard
      ctx.fillStyle = '#7F1D1D';
      ctx.fillRect(-4, -3, 8, 6);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-3, -2, 7, 4);
      ctx.fillStyle = '#FCA5A5';
      ctx.fillRect(-1, -1, 4, 2);
      ctx.fillStyle = '#FEF2F2';
      ctx.fillRect(2, -1, 2, 1);
    } else {
      // Faceted blue crystalline pixel diamond shard
      ctx.fillStyle = '#0369A1';
      ctx.fillRect(-4, -2, 8, 4);
      ctx.fillRect(-2, -3, 4, 6);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-3, -1, 7, 2);
      ctx.fillRect(-1, -2, 3, 4);
      ctx.fillStyle = '#E0F2FE';
      ctx.fillRect(0, -1, 3, 2);
    }
    ctx.restore();
  }

  ctx.restore();
}

type PassiveBadgeKind = 'knight_blue_shield' | 'e403_red_shield' | 'archer_yellow_bow' | 'strider_teal_plasma';
const passiveCounterIconCache = new Map<PassiveBadgeKind, HTMLCanvasElement>();

function buildArcherBowIconGrid(): PixelGrid {
  const g = new PixelGrid(12, 12);
  const outline = hexColor('#1B1830');
  const stringCol = hexColor('#FEF9C3');
  const hi = hexColor('#FDE047');
  const mid = hexColor('#FACC15');
  const dark = hexColor('#CA8A04');
  const rows = [
    '..ooo.......',
    '.oHHBo......',
    '.oS.oBo.....',
    '.oS..oBo.o..',
    '.oS.ooBooHo.',
    'oBBSSSSBBHHo',
    '.oS.ooDooDo.',
    '.oS..oDo.o..',
    '.oS.oDo.....',
    '.oBBDo......',
    '..ooo.......',
    '............',
  ];
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 12; x++) {
      const ch = rows[y][x];
      if (ch === 'o') g.set(x, y, outline);
      else if (ch === 'S') g.set(x, y, stringCol);
      else if (ch === 'H') g.set(x, y, hi);
      else if (ch === 'B') g.set(x, y, mid);
      else if (ch === 'D') g.set(x, y, dark);
    }
  }
  return g;
}

function buildStriderPlasmaGunIconGrid(): PixelGrid {
  const g = new PixelGrid(12, 12);
  const outline = hexColor('#1B1830');
  const core = hexColor('#99F6E4');
  const hi = hexColor('#5EEAD4');
  const mid = hexColor('#14B8A6');
  const dark = hexColor('#0F766E');
  const rows = [
    '............',
    '.......ooo..',
    '.ooooooHHBo.',
    'oHBBCCBBBCHo',
    'oBBDCCBBBDBo',
    'oBDDDDDDDoo.',
    '.oBBoBDo....',
    '.oBDo.o.....',
    '.oDDo.......',
    '..oo........',
    '............',
    '............',
  ];
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 12; x++) {
      const ch = rows[y][x];
      if (ch === 'o') g.set(x, y, outline);
      else if (ch === 'C') g.set(x, y, core);
      else if (ch === 'H') g.set(x, y, hi);
      else if (ch === 'B') g.set(x, y, mid);
      else if (ch === 'D') g.set(x, y, dark);
    }
  }
  return g;
}

function getPassiveCounterIconCanvas(kind: PassiveBadgeKind): HTMLCanvasElement {
  const hit = passiveCounterIconCache.get(kind);
  if (hit) return hit;
  let grid: PixelGrid;
  if (kind === 'knight_blue_shield') {
    grid = drawSimpleShieldGrid('blue');
  } else if (kind === 'e403_red_shield') {
    grid = drawSimpleShieldGrid('red');
  } else if (kind === 'archer_yellow_bow') {
    grid = buildArcherBowIconGrid();
  } else {
    grid = buildStriderPlasmaGunIconGrid();
  }
  const c = grid.toCanvas();
  passiveCounterIconCache.set(kind, c);
  return c;
}

export interface FloatingPassiveCounterParams {
  visualX: number;
  topY: number;
  classId: UnitClassId;
  team: Team;
  playerFaction?: PlayerFaction;
  incomingAttackCount: number;
  atkSpeedStacks: number;
  now: number;
  reduced: boolean;
}

/**
 * Draws the floating top-right passive counter icon + count next to Knight / E-403
 * (7-hit taunt counter on simple blue/red shield) and Archer / ==> (yellow bow / teal plasma gun stacks).
 */
export function drawFloatingUnitPassiveCounter(
  ctx: CanvasRenderingContext2D,
  params: FloatingPassiveCounterParams
): void {
  const { visualX, topY, classId, team, playerFaction = 'magic', incomingAttackCount, atkSpeedStacks, now, reduced } = params;
  if (classId !== 'knight' && classId !== 'archer') return;

  const isMachinesSide = resolveTeamClassSide(team, playerFaction) === 'ai';
  let kind: PassiveBadgeKind;
  let count: number;
  let numFill: string;

  if (classId === 'knight') {
    const cycle = CLASS_BALANCE.knightProvocationEveryAttacks;
    const displayHits = incomingAttackCount <= 0 ? 0 : ((incomingAttackCount - 1) % cycle) + 1;
    kind = isMachinesSide ? 'e403_red_shield' : 'knight_blue_shield';
    count = displayHits;
    numFill = displayHits >= cycle ? '#FDE047' : isMachinesSide ? '#FECACA' : '#DBEAFE';
  } else {
    kind = isMachinesSide ? 'strider_teal_plasma' : 'archer_yellow_bow';
    count = Math.max(0, atkSpeedStacks);
    numFill = isMachinesSide ? '#99F6E4' : '#FEF08A';
  }

  const bob = reduced ? 0 : Math.sin(now / 360) * 1.1;
  const iconSize = 14;
  const ix = Math.round(visualX + 18);
  const iy = Math.round(topY + 2 + bob);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(getPassiveCounterIconCanvas(kind), ix, iy, iconSize, iconSize);

  const label = String(count);
  const tx = ix + iconSize + 1;
  const ty = iy + iconSize - 2;
  ctx.font = '800 9.5px "DotGothic16", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#080A0C';
  ctx.strokeText(label, tx, ty - 2);
  ctx.fillStyle = numFill;
  ctx.fillText(label, tx, ty - 2);
  ctx.restore();
}
