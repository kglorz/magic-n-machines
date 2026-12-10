/**
 * Shared Pixel Art VFX & Aura Helpers for AutoBattler Units (100x100 Native + 8-Frame Support)
 */
import { Direction8, DIRECTION_MAP } from './directions';
import { ColorRGBA, PixelGrid, SPRITE_SIZE, ScaledPixelGrid } from './pixel';

export type DrawTarget = PixelGrid | ScaledPixelGrid;

export function mirrorCanvasX(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    ctx.translate(src.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(src, 0, 0);
    ctx.restore();
  }
  return c;
}

export function isShieldAuraBehind(dir: Direction8): boolean {
  return dir === 'N' || dir === 'NE' || dir === 'NW';
}

const VFX_PAL = {
  barrierRim: [72, 199, 255, 235] as ColorRGBA,
  barrierHi: [214, 244, 255, 240] as ColorRGBA,
  barrierFill: [56, 189, 248, 68] as ColorRGBA,
  redBarrierRim: [239, 68, 68, 240] as ColorRGBA,
  redBarrierHi: [254, 202, 202, 245] as ColorRGBA,
  redBarrierFill: [220, 38, 38, 72] as ColorRGBA,
  surpriseGold: [250, 204, 21, 240] as ColorRGBA,
  swipeCore: [255, 255, 255, 245] as ColorRGBA,
  swipeMid: [186, 230, 253, 210] as ColorRGBA,
  swipeTrail: [96, 165, 250, 145] as ColorRGBA,
};

export function drawBlueBarrierBubble(
  target: DrawTarget,
  cx: number,
  cy: number,
  rx = 12,
  ry = 13,
  shimmerTick = 0
): void {
  target.ellipse(cx, cy, rx - 1, ry - 1, VFX_PAL.barrierFill, true);
  target.ring(cx, cy, rx, ry, 1.15, VFX_PAL.barrierRim, true);

  const pulse = shimmerTick % 2 === 0 ? 0 : 0.8;
  target.set(cx - rx * 0.55, cy - ry * 0.55 + pulse, VFX_PAL.barrierHi);
  target.set(cx - rx * 0.45, cy - ry * 0.65, VFX_PAL.barrierHi);
  target.set(cx - rx * 0.3, cy - ry * 0.72, VFX_PAL.barrierHi);
  target.set(cx + rx * 0.5, cy + ry * 0.45, VFX_PAL.barrierHi);
}

export function drawRedBarrierBubble(
  target: DrawTarget,
  cx: number,
  cy: number,
  rx = 12,
  ry = 13,
  shimmerTick = 0
): void {
  // E-403 Red Circular Holographic Projection Shield (circular rim + digital scanlines + holographic emitter glints)
  const scanPhase = shimmerTick % 2;

  // Translucent holographic horizontal scan-band fill clipped inside circular barrier
  const minY = Math.floor(cy - ry + 1);
  const maxY = Math.ceil(cy + ry - 1);
  for (let py = minY; py <= maxY; py += 0.5) {
    const ny = (py - cy) / Math.max(1, ry - 0.8);
    if (Math.abs(ny) >= 1) continue;
    const maxSpanX = (rx - 0.8) * Math.sqrt(Math.max(0, 1 - ny * ny));
    const isScanBand = Math.floor(py + scanPhase) % 2 === 0;
    const fillCol: ColorRGBA = isScanBand ? [239, 68, 68, 86] : [185, 28, 28, 34];
    for (let px = cx - maxSpanX; px <= cx + maxSpanX; px += 0.5) {
      target.set(px, py, fillCol);
    }
  }

  // Crisp glowing red circular outer rim
  target.ring(cx, cy, rx, ry, 1.15, VFX_PAL.redBarrierRim, true);

  // Inner segmented circular holographic ring & sweeping scanlines
  const innerRx = rx * 0.84;
  const innerRy = ry * 0.84;
  const segCount = 8;
  for (let i = 0; i < segCount; i++) {
    if (i % 2 !== scanPhase) continue;
    const a0 = (Math.PI * 2 * i) / segCount + 0.08;
    const a1 = (Math.PI * 2 * (i + 1)) / segCount - 0.08;
    const steps = 6;
    for (let s = 0; s < steps; s++) {
      const t0 = a0 + ((a1 - a0) * s) / steps;
      const t1 = a0 + ((a1 - a0) * (s + 1)) / steps;
      target.line(
        cx + Math.cos(t0) * innerRx,
        cy + Math.sin(t0) * innerRy,
        cx + Math.cos(t1) * innerRx,
        cy + Math.sin(t1) * innerRy,
        [252, 165, 165, 145]
      );
    }
  }

  // Bright holographic emitter nodes around the circular rim + horizontal digital scanlines
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    const vx = cx + Math.cos(a) * rx;
    const vy = cy + Math.sin(a) * ry;
    target.set(vx, vy, i % 2 === scanPhase ? VFX_PAL.redBarrierHi : VFX_PAL.redBarrierRim);
  }
  const scanY = cy - ry * 0.42 + scanPhase * 2.2;
  target.line(cx - rx * 0.54, scanY, cx + rx * 0.28, scanY, VFX_PAL.redBarrierHi);
  const scanY2 = cy + ry * 0.34 - scanPhase * 1.4;
  target.line(cx - rx * 0.25, scanY2, cx + rx * 0.52, scanY2, [252, 165, 165, 200]);

  // Specular top-left circular bubble glint matching blue barrier polish
  const pulse = scanPhase === 0 ? 0 : 0.7;
  target.set(cx - rx * 0.55, cy - ry * 0.55 + pulse, VFX_PAL.redBarrierHi);
  target.set(cx - rx * 0.42, cy - ry * 0.68, VFX_PAL.redBarrierHi);
}

export function drawBarrierBreakCanvas(w = SPRITE_SIZE, h = SPRITE_SIZE): HTMLCanvasElement {
  const g = new ScaledPixelGrid(w, h);
  const cx = 16;
  const cy = 16;
  const shards = [
    [-10, -8, -13, -11],
    [10, -8, 13, -11],
    [-12, 1, -15, 2],
    [12, 1, 15, 2],
    [-8, 9, -11, 12],
    [8, 9, 11, 12],
    [0, -12, 0, -15],
  ];
  for (const [x0, y0, x1, y1] of shards) {
    g.line(cx + x0, cy + y0, cx + x1, cy + y1, VFX_PAL.barrierHi);
    g.set(cx + x1, cy + y1, VFX_PAL.barrierRim);
  }
  return g.toCanvas();
}

export function drawRedBarrierBreakCanvas(w = SPRITE_SIZE, h = SPRITE_SIZE): HTMLCanvasElement {
  const g = new ScaledPixelGrid(w, h);
  const cx = 16;
  const cy = 16;
  // Fragmented red holographic scan-bars & radial spark shards bursting from the circular barrier
  const holoBars: Array<[number, number, number, number]> = [
    [-12, -9, -7, -9],
    [7, -10, 12, -10],
    [-14, -1, -9, -1],
    [9, 0, 14, 0],
    [-11, 8, -6, 8],
    [6, 9, 12, 9],
    [-3, -13, 3, -13],
    [-3, 13, 3, 13],
  ];
  for (const [x0, y0, x1, y1] of holoBars) {
    g.line(cx + x0, cy + y0, cx + x1, cy + y1, VFX_PAL.redBarrierRim);
    g.set(cx + x0, cy + y0, VFX_PAL.redBarrierHi);
  }
  const radialShards: Array<[number, number, number, number]> = [
    [-10, -8, -13, -11],
    [10, -8, 13, -11],
    [-8, 9, -11, 12],
    [8, 9, 11, 12],
  ];
  for (const [x0, y0, x1, y1] of radialShards) {
    g.line(cx + x0, cy + y0, cx + x1, cy + y1, VFX_PAL.redBarrierHi);
    g.set(cx + x1, cy + y1, VFX_PAL.redBarrierRim);
  }
  return g.toCanvas();
}

function drawShieldDeflectSparks(
  target: DrawTarget,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  ax: number,
  ay: number,
  maxW: number,
  topY: number,
  sparkPhase: 1 | 2
): void {
  const gold = VFX_PAL.surpriseGold;
  const white = VFX_PAL.swipeCore;
  const cyan = VFX_PAL.barrierHi;

  if (base === 'E') {
    if (sparkPhase === 1) {
      target.set(ax + 2, ay - 1, white);
      target.set(ax + 3, ay - 1, gold);
      target.line(ax + 3, ay - 2, ax + 5, ay - 4, gold);
      target.set(ax + 6, ay - 5, white);
      target.line(ax + 3, ay + 1, ax + 5, ay + 3, gold);
      target.set(ax + 6, ay + 4, cyan);
      target.set(ax + 5, ay - 1, cyan);
    } else {
      target.set(ax + 6, ay - 4, cyan);
      target.set(ax + 8, ay - 3, gold);
      target.set(ax + 7, ay + 4, gold);
      target.set(ax + 8, ay + 5, cyan);
      target.set(ax + 6, ay + 1, white);
    }
    return;
  }

  if (base === 'W') {
    if (sparkPhase === 1) {
      target.set(ax - 2, ay - 1, white);
      target.set(ax - 3, ay - 1, gold);
      target.line(ax - 3, ay - 2, ax - 5, ay - 4, gold);
      target.set(ax - 6, ay - 5, white);
      target.line(ax - 3, ay + 1, ax - 5, ay + 3, gold);
      target.set(ax - 6, ay + 4, cyan);
      target.set(ax - 5, ay - 1, cyan);
    } else {
      target.set(ax - 6, ay - 4, cyan);
      target.set(ax - 8, ay - 3, gold);
      target.set(ax - 7, ay + 4, gold);
      target.set(ax - 8, ay + 5, cyan);
      target.set(ax - 6, ay + 1, white);
    }
    return;
  }

  if (base === 'S') {
    if (sparkPhase === 1) {
      target.set(ax, ay - 1, white);
      target.set(ax + 1, ay, gold);
      target.line(ax + 3, ay - 1, ax + 5, ay - 3, gold);
      target.set(ax + 6, ay - 4, white);
      target.line(ax - 3, ay - 2, ax - 5, ay - 4, gold);
      target.set(ax - 6, ay - 5, cyan);
      target.line(ax + 4, ay + 2, ax + 6, ay + 4, gold);
      target.line(ax - 4, ay + 1, ax - 6, ay + 3, gold);
    } else {
      target.set(ax + 7, ay - 2, gold);
      target.set(ax + 9, ay, cyan);
      target.set(ax + 8, ay + 5, gold);
      target.set(ax - 7, ay - 3, gold);
      target.set(ax - 8, ay - 1, cyan);
      target.set(ax - 8, ay + 4, gold);
    }
    return;
  }

  if (base === 'SE') {
    if (sparkPhase === 1) {
      target.set(ax + 2, ay - 1, white);
      target.set(ax + 3, ay - 1, gold);
      target.line(ax + 3, ay - 2, ax + 5, ay - 4, gold);
      target.set(ax + 6, ay - 5, white);
      target.line(ax + 4, ay, ax + 6, ay + 1, gold);
      target.line(ax + 2, ay + 3, ax + 4, ay + 5, gold);
      target.set(ax + 5, ay + 6, cyan);
    } else {
      target.set(ax + 7, ay - 3, gold);
      target.set(ax + 8, ay - 1, cyan);
      target.set(ax + 7, ay + 2, gold);
      target.set(ax + 6, ay + 6, cyan);
    }
    return;
  }

  if (sparkPhase === 1) {
    target.line(ax + maxW + 1, ay - 3, ax + maxW + 3, ay - 5, gold);
    target.set(ax + maxW + 3, ay - 5, white);
    target.line(ax - maxW - 1, ay - 2, ax - maxW - 3, ay - 4, gold);
    target.set(ax + 1, ay + topY - 1, cyan);
    target.set(ax + 2, ay + topY - 2, gold);
  } else {
    target.set(ax + maxW + 4, ay - 3, gold);
    target.set(ax - maxW - 4, ay - 2, cyan);
    target.set(ax + 3, ay + topY - 3, gold);
  }
}

export function drawHeaterShieldAuraShape(
  target: DrawTarget,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  frame: number,
  isHitFlash = false,
  sparkPhase: 0 | 1 | 2 = 0
): void {
  const pulse = frame === 2 || frame === 3 || frame === 4;
  const activeSparkPhase: 0 | 1 | 2 =
    sparkPhase > 0 ? sparkPhase : isHitFlash ? 1 : 0;
  const rimCol: ColorRGBA = isHitFlash
    ? [255, 255, 255, 255]
    : pulse
    ? VFX_PAL.barrierHi
    : VFX_PAL.barrierRim;
  const fillCol: ColorRGBA = isHitFlash
    ? [186, 230, 253, 150]
    : pulse
    ? [56, 189, 248, 108]
    : [56, 189, 248, 84];
  const emblemCol: ColorRGBA = isHitFlash
    ? [255, 255, 255, 210]
    : [214, 244, 255, pulse ? 155 : 115];

  if (base === 'E') {
    const sx = cx + 6;
    const sy = cy + 1;
    for (let dy = -6; dy <= 7; dy += 0.5) {
      const bow = dy <= 1 ? (dy === -6 ? 1 : 2) : dy <= 4 ? 1 : 0;
      const xMin = sx - 1;
      const xMax = sx + bow;
      for (let x = xMin; x <= xMax; x += 0.5) {
        const isEdge = x >= xMax - 0.25 || dy <= -5.75 || dy >= 6.75;
        target.blend(x, sy + dy, isEdge ? rimCol : fillCol);
      }
    }
    if (activeSparkPhase === 1 || activeSparkPhase === 2) {
      drawShieldDeflectSparks(target, base, sx, sy, 2, -6, activeSparkPhase);
    }
    return;
  }

  if (base === 'W') {
    const sx = cx - 6;
    const sy = cy + 1;
    for (let dy = -6; dy <= 7; dy += 0.5) {
      const bow = dy <= 1 ? (dy === -6 ? 1 : 2) : dy <= 4 ? 1 : 0;
      const xMin = sx - bow;
      const xMax = sx + 1;
      for (let x = xMin; x <= xMax; x += 0.5) {
        const isEdge = x <= xMin + 0.25 || dy <= -5.75 || dy >= 6.75;
        target.blend(x, sy + dy, isEdge ? rimCol : fillCol);
      }
    }
    if (activeSparkPhase === 1 || activeSparkPhase === 2) {
      drawShieldDeflectSparks(target, base, sx, sy, 2, -6, activeSparkPhase);
    }
    return;
  }

  const maxW =
    base === 'S'
      ? 6
      : base === 'SE' || base === 'NE'
      ? 5
      : 4;
  const ax =
    base === 'S' || base === 'N'
      ? cx
      : base === 'SE'
      ? cx + 3
      : cx + 4;
  const ay = base === 'NE' ? cy : cy + 1;
  const topY = base === 'N' ? -5 : -6;
  const botY = base === 'N' ? 6 : 7;

  for (let dy = topY; dy <= botY; dy += 0.45) {
    let rowHalfW = maxW;
    if (dy <= topY + 0.35) {
      rowHalfW = Math.max(1, maxW - 1);
    } else if (dy > 0) {
      const t = dy / botY;
      rowHalfW = Math.max(0.2, maxW * (1 - Math.pow(t, 1.45)));
    }

    for (let dx = -rowHalfW; dx <= rowHalfW; dx += 0.45) {
      const isBorder =
        dy <= topY + 0.35 || dy >= botY - 0.35 || Math.abs(dx) >= rowHalfW - 0.35;
      const isEmblem =
        !isBorder &&
        ((Math.abs(dx) <= 0.4 && dy >= -3 && dy <= 4) ||
          (Math.abs(dy + 1) <= 0.45 && Math.abs(dx) <= Math.max(1, maxW - 2)));
      target.blend(
        ax + dx,
        ay + dy,
        isBorder ? rimCol : isEmblem ? emblemCol : fillCol
      );
    }
  }

  if (activeSparkPhase === 1 || activeSparkPhase === 2) {
    drawShieldDeflectSparks(target, base, ax, ay, maxW, topY, activeSparkPhase);
  }
}

const shieldAuraSpriteCache = new Map<string, HTMLCanvasElement>();
export function drawShieldAuraSprite(
  dir: Direction8,
  frame = 1,
  isHitFlash = false,
  sparkPhase: 0 | 1 | 2 = 0
): HTMLCanvasElement {
  const f = frame % 2 === 0 ? 2 : 1;
  const sp: 0 | 1 | 2 = sparkPhase > 0 ? sparkPhase : isHitFlash ? 1 : 0;
  const key = `100_${dir}_${f}_${isHitFlash ? 1 : 0}_${sp}`;
  const cached = shieldAuraSpriteCache.get(key);
  if (cached) return cached;

  const info = DIRECTION_MAP[dir];
  const g = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  drawHeaterShieldAuraShape(g, info.baseSide, 16, 17, f, isHitFlash, sp);
  const raw = g.toCanvas();
  const out = info.isFlippedX ? mirrorCanvasX(raw) : raw;
  shieldAuraSpriteCache.set(key, out);
  return out;
}

export interface MeleeSwipeArcOpts {
  phase?: 'impact' | 'follow';
  swingSign?: -1 | 1;
  radius?: number;
  maxHalfThick?: number;
  spread?: number;
  forwardShift?: number;
  sharpness?: number;
  palette?: {
    core: ColorRGBA;
    mid: ColorRGBA;
    edge: ColorRGBA;
  };
}

/**
 * Prominent crisp-white crescent melee slash swipe animation with minimal shading
 * (impact & follow-through phases) shared across all melee attackers.
 */
export function drawMeleeSwipeArc(
  fx: DrawTarget,
  dir: Direction8,
  cx: number,
  cy: number,
  frame: number,
  opts?: MeleeSwipeArcOpts
): void {
  const centerAngle = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
  const forwardShift = opts?.forwardShift ?? 1.4;
  let anchorX = cx + Math.cos(centerAngle) * forwardShift;
  let anchorY = cy - 0.6 + Math.sin(centerAngle) * forwardShift;
  const swingSign = opts?.swingSign ?? (dir === 'E' || dir === 'SE' ? 1 : -1);
  const spread = opts?.spread ?? 1.28;
  let radius = Math.min(opts?.radius ?? 11.2, 11.4);
  let maxHalfThick = Math.min(opts?.maxHalfThick ?? 2.2, 2.3);
  const phase = opts?.phase ?? (frame === 5 ? 'follow' : 'impact');

  // Compute exact outer bounding box of the full arc + spark tips and fit inside [0.7, 31.3]
  // so melee swipe effects are always drawn in full and never cut off on any direction edge.
  const MARGIN = 0.7;
  const MAX_COORD = 32 - MARGIN;
  const checkR = phase === 'impact' ? radius + Math.max(maxHalfThick, 1.5) : radius + 0.45 + maxHalfThick * 0.58;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const startAngle = phase === 'impact' ? centerAngle - swingSign * spread : centerAngle - swingSign * (spread * 0.16);
  const endAngle = phase === 'impact' ? centerAngle + swingSign * spread : centerAngle + swingSign * (spread * 1.12);
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    const a = startAngle + u * (endAngle - startAngle);
    const th = Math.sin(u * Math.PI) * (phase === 'impact' ? maxHalfThick : maxHalfThick * 0.58);
    const r = (phase === 'impact' ? radius : radius + 0.45) + th;
    const px = anchorX + Math.cos(a) * r;
    const py = anchorY + Math.sin(a) * r;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  if (phase === 'impact') {
    const tipA1 = centerAngle + swingSign * spread * 1.02;
    const tipR = radius + 1.5;
    const tx = anchorX + Math.cos(tipA1) * tipR;
    const ty = anchorY + Math.sin(tipA1) * tipR;
    minX = Math.min(minX, tx);
    maxX = Math.max(maxX, tx);
    minY = Math.min(minY, ty);
    maxY = Math.max(maxY, ty);
  }

  const availSpan = MAX_COORD - MARGIN;
  const spanW = maxX - minX;
  const spanH = maxY - minY;
  if (spanW > availSpan || spanH > availSpan) {
    const fitScale = Math.min(availSpan / Math.max(1, spanW), availSpan / Math.max(1, spanH));
    radius *= fitScale;
    maxHalfThick *= fitScale;
    const centerShiftX = ((minX + maxX) * 0.5 - anchorX) * (1 - fitScale);
    const centerShiftY = ((minY + maxY) * 0.5 - anchorY) * (1 - fitScale);
    anchorX += centerShiftX;
    anchorY += centerShiftY;
    minX = anchorX + (minX - anchorX) * fitScale;
    maxX = anchorX + (maxX - anchorX) * fitScale;
    minY = anchorY + (minY - anchorY) * fitScale;
    maxY = anchorY + (maxY - anchorY) * fitScale;
  }
  if (minX < MARGIN) anchorX += MARGIN - minX;
  else if (maxX > MAX_COORD) anchorX -= maxX - MAX_COORD;
  if (minY < MARGIN) anchorY += MARGIN - minY;
  else if (maxY > MAX_COORD) anchorY -= maxY - MAX_COORD;

  // Final safety clamp if checkR exceeds edge on center axis
  if (anchorX + Math.cos(centerAngle) * checkR > MAX_COORD && Math.cos(centerAngle) > 0.2) {
    anchorX = Math.min(anchorX, MAX_COORD - Math.cos(centerAngle) * checkR);
  }
  if (anchorY + Math.sin(centerAngle) * checkR > MAX_COORD && Math.sin(centerAngle) > 0.2) {
    anchorY = Math.min(anchorY, MAX_COORD - Math.sin(centerAngle) * checkR);
  }

  const sharpness = opts?.sharpness ?? 1.0;
  const pureWhite: ColorRGBA = opts?.palette?.core ?? [255, 255, 255, 255];
  const softWhite: ColorRGBA = opts?.palette?.mid ?? [241, 245, 249, 232];
  const edgeShade: ColorRGBA = opts?.palette?.edge ?? [226, 232, 240, 165];
  const isCustomPalette = Boolean(opts?.palette);

  if (phase === 'impact') {
    const steps = 46;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = centerAngle + swingSign * (-spread + u * spread * 2);
      const thickness = Math.pow(Math.max(0, Math.sin(u * Math.PI)), sharpness) * maxHalfThick;
      if (thickness < 0.12) continue;
      const rOuter = radius + thickness;
      const rInner = radius - thickness;
      const span = rOuter - rInner;

      for (let r = rInner; r <= rOuter; r += 0.28) {
        const px = anchorX + Math.cos(a) * r;
        const py = anchorY + Math.sin(a) * r;
        const frac = span > 0 ? (r - rInner) / span : 1;
        if (isCustomPalette) {
          // Razor-sharp leading outer edge glint + vivid mid + deep crimson trail
          if (frac >= 0.74) {
            fx.set(px, py, pureWhite);
          } else if (frac >= 0.26) {
            fx.blend(px, py, softWhite);
          } else {
            fx.blend(px, py, edgeShade);
          }
        } else {
          if (frac >= 0.24) {
            fx.set(px, py, pureWhite);
          } else if (frac >= 0.1) {
            fx.blend(px, py, softWhite);
          } else {
            fx.blend(px, py, edgeShade);
          }
        }
      }
    }
    const tipA1 = centerAngle + swingSign * spread * 1.02;
    const tipA2 = centerAngle + swingSign * spread * 0.9;
    fx.set(anchorX + Math.cos(tipA1) * (radius + 1.5), anchorY + Math.sin(tipA1) * (radius + 1.5), pureWhite);
    fx.set(anchorX + Math.cos(tipA2) * (radius + 1.0), anchorY + Math.sin(tipA2) * (radius + 1.0), softWhite);
  } else {
    const startA = centerAngle - swingSign * (spread * 0.16);
    const endA = centerAngle + swingSign * (spread * 1.12);
    const steps = 34;
    const followR = radius + 0.45;
    const followHalfThick = maxHalfThick * 0.58;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = startA + u * (endA - startA);
      const thickness = Math.pow(Math.max(0, Math.sin(u * Math.PI)), sharpness) * followHalfThick;
      if (thickness < 0.1) continue;
      const rOuter = followR + thickness;
      const rInner = followR - thickness;
      const span = rOuter - rInner;

      for (let r = rInner; r <= rOuter; r += 0.28) {
        const px = anchorX + Math.cos(a) * r;
        const py = anchorY + Math.sin(a) * r;
        const frac = span > 0 ? (r - rInner) / span : 1;
        if (isCustomPalette) {
          if (frac >= 0.72) {
            fx.set(px, py, pureWhite);
          } else {
            fx.blend(px, py, frac >= 0.24 ? softWhite : edgeShade);
          }
        } else {
          if (frac >= 0.28) {
            fx.set(px, py, pureWhite);
          } else {
            fx.blend(px, py, frac >= 0.12 ? softWhite : edgeShade);
          }
        }
      }
    }
  }
}

const RAGE_AURA_PAL = {
  outer: [153, 27, 27, 190] as ColorRGBA,
  mid: [220, 38, 38, 220] as ColorRGBA,
  bright: [239, 68, 68, 230] as ColorRGBA,
  core: [254, 202, 202, 235] as ColorRGBA,
  wispOuter: [185, 28, 28, 170] as ColorRGBA,
  wispBright: [248, 113, 113, 215] as ColorRGBA,
};

function drawSmallRedWisp(
  target: DrawTarget,
  baseX: number,
  baseY: number,
  driftX: number,
  height: number,
  phase: number,
  maxHalfW = 0.55
): void {
  const grid = target instanceof ScaledPixelGrid ? target.grid : target;
  const s = target instanceof ScaledPixelGrid ? target.scale : 1;
  const hPx = Math.max(5, Math.round(height * s));

  for (let i = 0; i < hPx; i++) {
    const t = i / hPx;
    const curve = Math.sin(t * Math.PI * 1.45 + phase) * 0.45 * s;
    const px = Math.round((baseX + driftX * t) * s + curve);
    const py = Math.round(baseY * s - i);

    // Slim teardrop profile: thin root -> modest belly -> sharp 1px wisp tip
    const profile =
      t < 0.25
        ? 0.45 + (t / 0.25) * 0.55
        : Math.max(0.15, 1 - (t - 0.25) / 0.75);
    const halfW = Math.max(0, Math.round(profile * maxHalfW * s));

    for (let dx = -halfW; dx <= halfW; dx++) {
      const isEdge = halfW > 0 && Math.abs(dx) === halfW;
      const col = isEdge
        ? RAGE_AURA_PAL.outer
        : t >= 0.15 && t <= 0.42 && Math.abs(dx) === 0
        ? RAGE_AURA_PAL.core
        : t < 0.65
        ? RAGE_AURA_PAL.bright
        : RAGE_AURA_PAL.mid;
      grid.blend(px + dx, py, col);
    }
  }
}

/**
 * Small, discrete curling red rage wisps & tiny floating embers around the Barbarian,
 * matching the clean non-bulky red wisp aura style from the reference sprite sheet.
 */
export function drawBarbarianRageFlames(
  bg: DrawTarget,
  fgOverlay: DrawTarget,
  cx: number,
  cy: number,
  frame: number
): void {
  const f = ((frame % 8) + 8) % 8;
  const bobL = Math.sin((f / 8) * Math.PI * 2) * 0.6;
  const bobR = Math.cos((f / 8) * Math.PI * 2) * 0.6;

  // Lower-side slim red wisps hugging the outer legs/hips
  drawSmallRedWisp(
    bg,
    cx - 6.8,
    cy + 7.4 + bobL * 0.5,
    -1.0,
    3.6 + (f % 3) * 0.45,
    f * 0.85,
    0.58
  );
  drawSmallRedWisp(
    bg,
    cx + 6.9,
    cy + 7.2 - bobR * 0.5,
    1.1,
    3.5 + ((f + 1) % 3) * 0.45,
    f * 0.85 + 2.1,
    0.58
  );

  // Mid/shoulder-height small detached curling wisps on left & right flanks
  drawSmallRedWisp(
    bg,
    cx - 8.1,
    cy + 1.8 - bobL,
    -0.9,
    3.1 + ((f + 2) % 3) * 0.4,
    f * 0.95 + 1.1,
    0.48
  );
  drawSmallRedWisp(
    bg,
    cx + 8.1,
    cy + 1.4 + bobR,
    0.9,
    3.0 + (f % 3) * 0.4,
    f * 0.95 + 3.4,
    0.48
  );

  // Upper wolf-hood edge small wisp tongues (alternating sides subtly)
  drawSmallRedWisp(
    bg,
    cx - 6.7,
    cy - 4.4 - ((f % 4) * 0.35),
    -0.7,
    2.4 + (f % 2) * 0.5,
    f * 0.7 + 0.4,
    0.4
  );
  drawSmallRedWisp(
    bg,
    cx + 6.6,
    cy - 4.2 - (((f + 2) % 4) * 0.35),
    0.7,
    2.4 + ((f + 1) % 2) * 0.5,
    f * 0.7 + 2.8,
    0.4
  );

  // Subtle 1-2 subtle foreground curl accents near the ankles/hips & tiny crisp rising embers
  fgOverlay.blend(cx - 5.9, cy + 6.2 + bobL * 0.4, RAGE_AURA_PAL.bright);
  fgOverlay.blend(cx + 5.9, cy + 6.0 - bobR * 0.4, RAGE_AURA_PAL.bright);

  const emberRiseL = (f % 4) * 0.85;
  const emberRiseR = ((f + 2) % 4) * 0.85;
  fgOverlay.blend(cx - 8.6, cy - 1.5 - emberRiseL, RAGE_AURA_PAL.wispBright);
  fgOverlay.blend(cx + 8.7, cy - 2.0 - emberRiseR, RAGE_AURA_PAL.core);
  bg.blend(cx - 7.6, cy - 7.8 - ((f + 1) % 3) * 0.7, RAGE_AURA_PAL.bright);
  bg.blend(cx + 7.5, cy - 7.4 - ((f + 3) % 3) * 0.7, RAGE_AURA_PAL.wispOuter);
}

const barbFlameSpriteCache = new Map<number, { bg: HTMLCanvasElement; fg: HTMLCanvasElement }>();
export function drawBarbarianRageFlameSprites(frame: number): {
  bg: HTMLCanvasElement;
  fg: HTMLCanvasElement;
} {
  const f = ((frame % 8) + 8) % 8;
  const cached = barbFlameSpriteCache.get(f);
  if (cached) return cached;

  const bg = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const fg = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  drawBarbarianRageFlames(bg, fg, 16, 18, f);
  const out = { bg: bg.toCanvas(), fg: fg.toCanvas() };
  barbFlameSpriteCache.set(f, out);
  return out;
}

/**
 * Trailing red rage aura wisps left behind when the enraged Barbarian moves.
 */
export function drawBarbarianMoveFlameWisps(
  fx: DrawTarget,
  cx: number,
  cy: number,
  trailX: number,
  trailY: number,
  frame: number
): void {
  const f = ((frame % 8) + 8) % 8;
  const tx = trailX === 0 && trailY === 0 ? -1 : trailX;
  const ty = trailY;

  const wispOffsets = [
    { step: 6, dy: 4 - (f % 3) * 0.7, col: RAGE_AURA_PAL.wispBright, core: true },
    { step: 8.8, dy: 2 - ((f + 1) % 3) * 0.8, col: RAGE_AURA_PAL.wispOuter, core: false },
    { step: 11.2, dy: -0.5 - (f % 4) * 0.7, col: RAGE_AURA_PAL.bright, core: false },
  ];

  for (const w of wispOffsets) {
    const wx = cx + tx * w.step;
    const wy = cy + ty * (w.step * 0.45) + w.dy;
    fx.blend(wx, wy, w.col);
    fx.blend(wx + Math.sign(tx || -1) * 0.8, wy - 0.8, RAGE_AURA_PAL.wispOuter);
    if (w.core) {
      fx.blend(wx, wy - 0.8, RAGE_AURA_PAL.core);
    }
  }
}

/**
 * Crisp floating callout bubble with the classic 4-corner red anger mark
 * shown on the Barbarian's roar activation frames.
 */
export function drawAngryRoarCallout(
  fx: DrawTarget,
  vx: number,
  vy: number,
  tailDir: -1 | 1 = -1
): void {
  const grid = fx instanceof ScaledPixelGrid ? fx.grid : fx;
  const s = fx instanceof ScaledPixelGrid ? fx.scale : 1;
  const x = Math.round(vx * s);
  const y = Math.round(vy * s);
  const bw = Math.round(8.5 * s); // ~27px at 100x100
  const bh = Math.round(7.2 * s); // ~22px at 100x100

  const border: ColorRGBA = [220, 38, 38, 255];
  const fill: ColorRGBA = [254, 242, 242, 252];
  const red: ColorRGBA = [220, 38, 38, 255];
  const hiRed: ColorRGBA = [239, 68, 68, 255];

  // Outer bubble with rounded corners
  grid.rect(x + 2, y, bw - 4, 2, border);
  grid.rect(x, y + 2, bw, bh - 4, border);
  grid.rect(x + 2, y + bh - 2, bw - 4, 2, border);
  grid.rect(x + 2, y + 2, bw - 4, bh - 4, fill);

  // Pointer tail pointing toward roaring head
  const tailX = tailDir < 0 ? x + Math.round(bw * 0.25) : x + Math.round(bw * 0.72);
  grid.rect(tailX - 2, y + bh - 2, 5, 3, fill);
  grid.line(tailX - 3, y + bh, tailX, y + bh + 4, border);
  grid.line(tailX + 3, y + bh, tailX, y + bh + 4, border);
  grid.set(tailX, y + bh + 2, fill);
  grid.set(tailX, y + bh + 1, fill);

  // Crisp rotated (~28 deg) 4-quadrant angry mark icon inside bubble
  const icx = x + Math.floor(bw / 2);
  const icy = y + Math.floor(bh / 2);
  const rIn = Math.max(2, Math.round(s * 0.72));
  const rOut = Math.max(4, Math.round(s * 1.9));
  const cosA = Math.cos(0.49);
  const sinA = Math.sin(0.49);
  const rot = (lx: number, ly: number): [number, number] => [
    Math.round(icx + lx * cosA - ly * sinA),
    Math.round(icy + lx * sinA + ly * cosA),
  ];
  const corners: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [cxDir, cyDir] of corners) {
    const [vx, vy] = rot(cxDir * rIn, cyDir * rIn);
    const [ax, ay] = rot(cxDir * rOut, cyDir * rIn * 0.75);
    const [bx, by] = rot(cxDir * rIn * 0.75, cyDir * rOut);
    grid.line(ax, ay, vx, vy, red);
    grid.line(vx, vy, bx, by, red);
    const [hx, hy] = rot(cxDir * (rIn + 0.8), cyDir * (rIn + 0.8));
    grid.set(hx, hy, hiRed);
  }
}

/**
 * Heavy open crescent slash smear trailing behind the Barbarian's horizontal
 * spinning axe (strictly an open directional tail arc — never a closed circle).
 */
export function drawHeavyAxeSpinSmear(
  bgAura: DrawTarget,
  fx: DrawTarget,
  cx: number,
  cy: number,
  axeAngle: number,
  sweepRad = 2.05,
  tiltY = 0.36
): void {
  const steps = 44;
  const rMid = 11.4;
  const pureWhite: ColorRGBA = [255, 255, 255, 242];
  const iceWhite: ColorRGBA = [241, 245, 249, 210];
  const steelMid: ColorRGBA = [203, 213, 225, 165];
  const slateTrail: ColorRGBA = [148, 163, 184, 110];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps; // 0 = trailing tail, 1 = leading axe head
    // Trail sits behind axeAngle in counter-clockwise spin (+delta)
    const a = axeAngle + (1 - u) * sweepRad;
    const isFront = Math.sin(a) >= -0.08;
    const target = isFront ? fx : bgAura;

    const taper = Math.pow(u, 0.85) * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.62);
    const halfSpan = 0.25 + taper * 2.15;
    const rOuter = rMid + halfSpan;
    const rInner = rMid - halfSpan * 0.72;

    for (let r = rInner; r <= rOuter; r += 0.32) {
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r * tiltY;
      const col =
        u > 0.62 && r >= rOuter - 0.85
          ? pureWhite
          : u > 0.4 && r >= rOuter - 1.5
          ? iceWhite
          : r >= rInner + 0.75
          ? steelMid
          : slateTrail;
      target.blend(px, py, col);
    }
  }

  // Crisp directional speed-line flecks streaming off the leading edge
  const back1 = axeAngle + sweepRad * 0.36;
  const back2 = axeAngle + sweepRad * 0.68;
  const t1 = Math.sin(back1) >= 0 ? fx : bgAura;
  const t2 = Math.sin(back2) >= 0 ? fx : bgAura;
  t1.blend(cx + Math.cos(back1) * 14.0, cy + Math.sin(back1) * 14.0 * tiltY, pureWhite);
  t1.blend(cx + Math.cos(back1 + 0.14) * 13.7, cy + Math.sin(back1 + 0.14) * 13.7 * tiltY, iceWhite);
  t2.blend(cx + Math.cos(back2) * 12.6, cy + Math.sin(back2) * 12.6 * tiltY, steelMid);
}

/**
 * Sharper crimson-red version of the Barbarian's heavy spin smear for the Assassin's
 * twin-dagger Shadow Slash super, tightly bounded so zero pixels clip at canvas edges.
 */
export function drawSharpRedSpinSmear(
  bgAura: DrawTarget,
  fx: DrawTarget,
  cx: number,
  cy: number,
  bladeAngle: number,
  sweepRad = 2.0,
  tiltY = 0.4,
  scale = 1.0
): void {
  const steps = 44;
  const rMid = 10.6 * (0.9 + 0.1 * scale);
  const maxOuter = rMid + 1.65 * scale;
  const ax = Math.max(0.8 + maxOuter, Math.min(31.2 - maxOuter, cx));
  const ay = Math.max(0.8 + maxOuter * tiltY, Math.min(31.2 - maxOuter * tiltY, cy));

  const razorGlint: ColorRGBA = [254, 226, 226, 248];
  const crimsonBright: ColorRGBA = [239, 68, 68, 240];
  const crimsonMid: ColorRGBA = [220, 38, 38, 205];
  const crimsonTrail: ColorRGBA = [153, 27, 27, 138];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps; // 0 = needle-sharp trailing tail, 1 = leading dagger edge
    const a = bladeAngle + (1 - u) * sweepRad;
    const isFront = Math.sin(a) >= -0.08;
    const target = isFront ? fx : bgAura;

    const taper = Math.pow(u, 1.15) * Math.sin(Math.min(1, u * 1.18) * Math.PI * 0.56);
    const halfSpan = (0.12 + taper * 1.42) * scale;
    const rOuter = rMid + halfSpan;
    const rInner = rMid - halfSpan * 0.62;

    for (let r = rInner; r <= rOuter; r += 0.28) {
      const px = ax + Math.cos(a) * r;
      const py = ay + Math.sin(a) * r * tiltY;
      const col =
        u > 0.68 && r >= rOuter - 0.5
          ? razorGlint
          : u > 0.36 && r >= rOuter - 1.1
          ? crimsonBright
          : r >= rInner + 0.45
          ? crimsonMid
          : crimsonTrail;
      target.blend(px, py, col);
    }
  }

  // Razor-sharp crimson speed-line flecks streaming off the leading spin arc
  const back1 = bladeAngle + sweepRad * 0.32;
  const back2 = bladeAngle + sweepRad * 0.66;
  const t1 = Math.sin(back1) >= 0 ? fx : bgAura;
  const t2 = Math.sin(back2) >= 0 ? fx : bgAura;
  const f1x = Math.max(0.8, Math.min(31.2, ax + Math.cos(back1) * (rMid + 2.2 * scale)));
  const f1y = Math.max(0.8, Math.min(31.2, ay + Math.sin(back1) * (rMid + 2.2 * scale) * tiltY));
  const f1bx = Math.max(0.8, Math.min(31.2, ax + Math.cos(back1 + 0.13) * (rMid + 1.8 * scale)));
  const f1by = Math.max(0.8, Math.min(31.2, ay + Math.sin(back1 + 0.13) * (rMid + 1.8 * scale) * tiltY));
  const f2x = Math.max(0.8, Math.min(31.2, ax + Math.cos(back2) * (rMid + 1.1 * scale)));
  const f2y = Math.max(0.8, Math.min(31.2, ay + Math.sin(back2) * (rMid + 1.1 * scale) * tiltY));
  t1.blend(f1x, f1y, razorGlint);
  t1.blend(f1bx, f1by, crimsonBright);
  t2.blend(f2x, f2y, crimsonMid);
}

const YELLOW_WISP_PAL = {
  outer: [202, 138, 4, 185] as ColorRGBA,
  mid: [234, 179, 8, 220] as ColorRGBA,
  bright: [250, 204, 21, 235] as ColorRGBA,
  core: [254, 249, 195, 245] as ColorRGBA,
  speedWhite: [254, 252, 232, 225] as ColorRGBA,
  speedGold: [253, 224, 71, 205] as ColorRGBA,
};

function drawSmallYellowWisp(
  target: DrawTarget,
  baseX: number,
  baseY: number,
  driftX: number,
  height: number,
  phase: number,
  maxHalfW = 0.48
): void {
  const grid = target instanceof ScaledPixelGrid ? target.grid : target;
  const s = target instanceof ScaledPixelGrid ? target.scale : 1;
  const hPx = Math.max(4, Math.round(height * s));

  for (let i = 0; i < hPx; i++) {
    const t = i / hPx;
    const curve = Math.sin(t * Math.PI * 1.45 + phase) * 0.42 * s;
    const px = Math.round((baseX + driftX * t) * s + curve);
    const py = Math.round(baseY * s - i);

    const profile =
      t < 0.25
        ? 0.45 + (t / 0.25) * 0.55
        : Math.max(0.14, 1 - (t - 0.25) / 0.75);
    const halfW = Math.max(0, Math.round(profile * maxHalfW * s));

    for (let dx = -halfW; dx <= halfW; dx++) {
      const isEdge = halfW > 0 && Math.abs(dx) === halfW;
      const col = isEdge
        ? YELLOW_WISP_PAL.outer
        : t >= 0.14 && t <= 0.45 && Math.abs(dx) === 0
        ? YELLOW_WISP_PAL.core
        : t < 0.65
        ? YELLOW_WISP_PAL.bright
        : YELLOW_WISP_PAL.mid;
      grid.blend(px + dx, py, col);
    }
  }
}

/**
 * Rapid Rhythm growing yellow wisp aura & small speed lines (stacks 1..4).
 */
export function drawArcherRapidWispAura(
  bg: DrawTarget,
  fxOverlay: DrawTarget,
  cx: number,
  cy: number,
  stackLevel: number,
  frame: number
): void {
  const stack = Math.max(1, Math.min(4, Math.round(stackLevel)));
  const f = ((frame % 8) + 8) % 8;
  const bobL = Math.sin((f / 8) * Math.PI * 2) * 0.55;
  const bobR = Math.cos((f / 8) * Math.PI * 2) * 0.55;
  const scaleBoost = (stack - 1) * 0.55;

  // Stack 1+: Lower slim yellow wisps beside ankles/cloak hem
  drawSmallYellowWisp(
    bg,
    cx - 5.9,
    cy + 7.1 + bobL * 0.4,
    -0.85,
    2.1 + scaleBoost + (f % 2) * 0.35,
    f * 0.9,
    0.34 + stack * 0.055
  );
  drawSmallYellowWisp(
    bg,
    cx + 6.0,
    cy + 7.0 - bobR * 0.4,
    0.85,
    2.0 + scaleBoost + ((f + 1) % 2) * 0.35,
    f * 0.9 + 2.1,
    0.34 + stack * 0.055
  );

  // Stack 2+: Mid-flank curling yellow wisps
  if (stack >= 2) {
    drawSmallYellowWisp(
      bg,
      cx - 7.3,
      cy + 1.8 - bobL * 0.7,
      -0.8,
      2.3 + (stack - 2) * 0.55 + (f % 3) * 0.3,
      f * 1.05 + 1.1,
      0.36 + stack * 0.045
    );
    drawSmallYellowWisp(
      bg,
      cx + 7.4,
      cy + 1.5 + bobR * 0.7,
      0.8,
      2.2 + (stack - 2) * 0.55 + ((f + 1) % 3) * 0.3,
      f * 1.05 + 3.2,
      0.36 + stack * 0.045
    );
  }

  // Stack 3+: Upper hair/cloak-edge curling wisps + ankle foreground sparks
  if (stack >= 3) {
    drawSmallYellowWisp(
      bg,
      cx - 6.3,
      cy - 4.0 - (f % 3) * 0.3,
      -0.7,
      2.1 + (stack - 3) * 0.55 + (f % 2) * 0.4,
      f * 0.8 + 0.5,
      0.38
    );
    drawSmallYellowWisp(
      bg,
      cx + 6.4,
      cy - 3.8 - ((f + 2) % 3) * 0.3,
      0.7,
      2.1 + (stack - 3) * 0.55 + ((f + 1) % 2) * 0.4,
      f * 0.8 + 2.7,
      0.38
    );
    fxOverlay.blend(cx - 5.4, cy + 5.8 + bobL * 0.3, YELLOW_WISP_PAL.bright);
    fxOverlay.blend(cx + 5.4, cy + 5.6 - bobR * 0.3, YELLOW_WISP_PAL.bright);
  }

  // Stack 4: Peak luminous outer wisps & glowing golden core embers
  if (stack >= 4) {
    drawSmallYellowWisp(
      fxOverlay,
      cx - 8.2,
      cy + 4.4 + bobL * 0.5,
      -1.0,
      2.4 + (f % 2) * 0.45,
      f * 1.2 + 0.3,
      0.34
    );
    drawSmallYellowWisp(
      fxOverlay,
      cx + 8.3,
      cy + 4.1 - bobR * 0.5,
      1.0,
      2.4 + ((f + 1) % 2) * 0.45,
      f * 1.2 + 2.5,
      0.34
    );
    fxOverlay.blend(cx - 7.8, cy - 6.6 - (f % 3) * 0.6, YELLOW_WISP_PAL.core);
    fxOverlay.blend(cx + 7.8, cy - 6.4 - ((f + 1) % 3) * 0.6, YELLOW_WISP_PAL.core);
  }

  // Small vertical/crisp speed lines growing in number & length per stack
  const speedSlots: Array<[number, number, number]> = [
    [-7.6, -2.5, 1.8],
    [7.7, -3.2, 1.8],
    [-8.6, 2.2, 2.1],
    [8.7, 1.9, 2.1],
    [-6.6, -7.2, 2.0],
    [6.7, -7.0, 2.0],
    [-9.3, -1.0, 2.3],
  ];
  const lineCount = Math.min(speedSlots.length, 1 + stack * 1 + (stack >= 3 ? 1 : 0) + (stack >= 4 ? 1 : 0));
  for (let i = 0; i < lineCount; i++) {
    const [ox, oy, len] = speedSlots[i];
    const jitter = ((f + i * 2) % 3) * 0.7;
    const x0 = cx + ox;
    const y0 = cy + oy - jitter;
    const x1 = x0;
    const y1 = y0 - len - (stack - 1) * 0.25;
    fxOverlay.line(x0, y0, x1, y1, i % 2 === 0 ? YELLOW_WISP_PAL.speedWhite : YELLOW_WISP_PAL.speedGold);
  }

  // Rising golden embers
  fxOverlay.blend(cx - 6.8, cy - 0.8 - (f % 4) * 0.75, YELLOW_WISP_PAL.core);
  if (stack >= 2) {
    bg.blend(cx + 7.1, cy - 1.5 - ((f + 2) % 4) * 0.75, YELLOW_WISP_PAL.speedGold);
  }
}

const archerWispSpriteCache = new Map<string, { bg: HTMLCanvasElement; fg: HTMLCanvasElement }>();
export function drawArcherRapidWispSprites(
  stackLevel: number,
  frame: number
): { bg: HTMLCanvasElement; fg: HTMLCanvasElement } {
  const stack = Math.max(1, Math.min(4, Math.round(stackLevel)));
  const f = ((frame % 8) + 8) % 8;
  const key = `${stack}_${f}`;
  const cached = archerWispSpriteCache.get(key);
  if (cached) return cached;

  const bg = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const fg = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  drawArcherRapidWispAura(bg, fg, 16, 18, stack, f);
  const out = { bg: bg.toCanvas(), fg: fg.toCanvas() };
  archerWispSpriteCache.set(key, out);
  return out;
}

const MAGE_FIRE_PAL = {
  core: [255, 255, 224, 248] as ColorRGBA,
  yellow: [253, 224, 71, 240] as ColorRGBA,
  amber: [251, 146, 60, 232] as ColorRGBA,
  orange: [249, 115, 22, 220] as ColorRGBA,
  red: [234, 88, 12, 185] as ColorRGBA,
  emberGlow: [254, 215, 170, 215] as ColorRGBA,
};

const MAGE_FROST_PAL = {
  core: [255, 255, 255, 248] as ColorRGBA,
  iceHi: [224, 242, 254, 230] as ColorRGBA,
  iceLit: [186, 230, 253, 210] as ColorRGBA,
  iceMid: [125, 211, 252, 185] as ColorRGBA,
  iceDeep: [56, 189, 248, 150] as ColorRGBA,
  mistSoft: [186, 230, 253, 115] as ColorRGBA,
};

/**
 * Fiery Cascade passive VFX: wraps the Mage's staff orb in dynamic orange flames
 * that flicker differently every frame (0..7) and cascades fiery embers backward
 * like a glowing trail.
 */
export function drawMageOrbFlameCascade(
  bg: DrawTarget,
  fx: DrawTarget,
  orbX: number,
  orbY: number,
  backDirX: number,
  backDirY: number,
  frame: number
): void {
  const f = ((frame % 8) + 8) % 8;
  const mag = Math.hypot(backDirX, backDirY) || 1;
  const bx = backDirX / mag;
  const by = backDirY / mag;
  const px = -by;
  const py = bx;

  // Deterministic per-frame tongue heights & offsets so every frame flickers differently
  const tongueAngles = [
    -Math.PI * 0.5 + ((f * 13) % 5 - 2) * 0.16,
    -Math.PI * 0.5 - 0.65 + (((f + 3) * 7) % 5 - 2) * 0.15,
    -Math.PI * 0.5 + 0.65 + (((f + 5) * 11) % 5 - 2) * 0.15,
    Math.atan2(by, bx) + (((f + 2) * 5) % 3 - 1) * 0.25,
    Math.atan2(by, bx) + 0.55 - ((f % 3) * 0.18),
  ];
  const tongueReach = [
    2.4 + ((f * 3) % 3) * 0.55,
    2.0 + (((f + 1) * 5) % 3) * 0.5,
    2.1 + (((f + 2) * 7) % 3) * 0.48,
    2.5 + ((f % 4) * 0.42),
    1.85 + (((f + 3) % 3) * 0.45),
  ];

  // Warm orange halo wrapping the orb
  bg.ellipse(orbX, orbY, 2.5 + (f % 2) * 0.25, 2.5 + ((f + 1) % 2) * 0.25, MAGE_FIRE_PAL.red, true);
  fx.ring(orbX, orbY, 2.05 + (f % 2) * 0.18, 2.05 + ((f + 1) % 2) * 0.18, 0.85, MAGE_FIRE_PAL.orange, true);

  // Flickering flame tongues licking around the orb
  for (let i = 0; i < tongueAngles.length; i++) {
    const a = tongueAngles[i];
    const len = tongueReach[i];
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const sway = Math.sin(t * Math.PI * 1.4 + f * 1.35 + i) * 0.45;
      const fxPos = orbX + Math.cos(a) * (0.95 + len * t) + Math.sin(a) * sway;
      const fyPos = orbY + Math.sin(a) * (0.95 + len * t) - Math.cos(a) * sway - t * 0.55;
      const col =
        t < 0.32
          ? MAGE_FIRE_PAL.yellow
          : t < 0.68
          ? MAGE_FIRE_PAL.amber
          : MAGE_FIRE_PAL.orange;
      fx.blend(fxPos, fyPos, col);
      if (t < 0.45) {
        fx.blend(fxPos + 0.3, fyPos, MAGE_FIRE_PAL.core);
      }
    }
  }

  // Fiery embers cascading backward off the orb like a curved trail
  for (let e = 0; e < 9; e++) {
    const phase = ((e / 9) + f * 0.125) % 1;
    const dist = 1.8 + phase * 8.4;
    const wave = Math.sin(phase * 7.0 + f * 1.1 + e * 1.7) * (0.65 + phase * 1.35);
    const arcUp = phase * phase * 2.2;
    const ex = orbX + bx * dist + px * wave;
    const ey = orbY + by * dist + py * wave - arcUp;
    const col =
      phase < 0.26
        ? MAGE_FIRE_PAL.core
        : phase < 0.5
        ? MAGE_FIRE_PAL.yellow
        : phase < 0.78
        ? MAGE_FIRE_PAL.amber
        : MAGE_FIRE_PAL.red;
    const target = phase < 0.45 ? fx : bg;
    target.blend(ex, ey, col);
    if (e % 3 === 0 && phase < 0.72) {
      target.blend(ex + bx * 0.45, ey + by * 0.35, MAGE_FIRE_PAL.emberGlow);
    }
  }
}

/**
 * Draws a crisp faceted pixel-art ice shard rotated along `angleRad` in native pixel resolution.
 */
function drawFacetedOrbitIceShard(
  target: DrawTarget,
  cxBp: number,
  cyBp: number,
  angleRad: number,
  lengthBp: number,
  halfWidthBp: number,
  alphaScale = 1.0
): void {
  const isScaled = target instanceof ScaledPixelGrid;
  const grid = isScaled ? target.grid : target;
  const s = isScaled ? target.scale : 1;

  const px0 = cxBp * s;
  const py0 = cyBp * s;
  const ux = Math.cos(angleRad);
  const uy = Math.sin(angleRad);
  const nx = -uy;
  const ny = ux;
  const L = Math.max(2, lengthBp * s);
  const W = Math.max(1.4, halfWidthBp * s);
  const aScale = Math.max(0.25, Math.min(1, alphaScale));

  const xMin = Math.floor(px0 - L - W - 1);
  const xMax = Math.ceil(px0 + L + W + 1);
  const yMin = Math.floor(py0 - L - W - 1);
  const yMax = Math.ceil(py0 + L + W + 1);

  for (let y = yMin; y <= yMax; y++) {
    for (let x = xMin; x <= xMax; x++) {
      const dx = x - px0;
      const dy = y - py0;
      const u = (dx * ux + dy * uy) / L;
      const v = (dx * nx + dy * ny) / W;

      if (u > 1.0 || u < -0.68) continue;
      const env = u >= 0 ? 1.0 - u : 1.0 + u / 0.68;
      if (env <= 0 || Math.abs(v) > env) continue;

      let col: ColorRGBA;
      if (u > 0.68 || (v < -env * 0.42 && u > -0.15)) {
        col = [255, 255, 255, Math.round(248 * aScale)];
      } else if (Math.abs(v) > env * 0.66) {
        col = v < 0
          ? [224, 242, 254, Math.round(238 * aScale)]
          : [2, 132, 199, Math.round(232 * aScale)];
      } else if (v < 0) {
        col = [186, 230, 253, Math.round(228 * aScale)];
      } else {
        col = [56, 189, 248, Math.round(218 * aScale)];
      }
      grid.blend(x, y, col);
    }
  }
}

/**
 * Glacial Nova super VFX: frost-blue orb charge and crisp faceted ice shards circling
 * around the floating Mage during casting and impact.
 */
export function drawMageGlacialShards(
  bg: DrawTarget,
  fx: DrawTarget,
  cx: number,
  cy: number,
  _groundY: number,
  orbX: number,
  orbY: number,
  frame: number
): void {
  const f = ((frame % 12) + 12) % 12;

  // Frost-blue orb charge glints around raised staff orb (frames 0..10)
  if (f <= 10) {
    const isHoverPeak = f >= 3 && f <= 8;
    const r = isHoverPeak ? 2.55 : 1.9;
    fx.ellipse(orbX, orbY, r, r, MAGE_FROST_PAL.iceDeep, true);
    fx.ring(orbX, orbY, r + 0.55, r + 0.55, 0.6, MAGE_FROST_PAL.iceHi, true);
    if (isHoverPeak) {
      const spin = f * 0.45;
      for (let k = 0; k < 4; k++) {
        const a = spin + (k * Math.PI) / 2;
        fx.line(
          orbX + Math.cos(a) * 1.2,
          orbY + Math.sin(a) * 1.2,
          orbX + Math.cos(a) * 3.1,
          orbY + Math.sin(a) * 3.1,
          MAGE_FROST_PAL.core
        );
      }
    }
  }

  // Faceted ice shards circling around the levitating Mage (gather 1..2, peak orbit 3..8, dissipate 9..10)
  if (f >= 1 && f <= 9) {
    const isPeak = f >= 3 && f <= 8;
    const shardCount = isPeak ? 7 : 5;
    const orbitRx = isPeak ? 10.2 : f === 2 || f === 9 ? 8.8 : 7.6;
    const orbitRy = isPeak ? 3.4 : 2.8;
    const alphaScale = isPeak ? 1.0 : f === 2 ? 0.85 : f === 9 ? 0.72 : 0.65;

    for (let i = 0; i < shardCount; i++) {
      const a = (i / shardCount) * Math.PI * 2 + f * 0.58;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const sx = cx + cosA * orbitRx;
      const tierY = (i % 3 - 1) * 1.65;
      const sy = cy + 0.6 + sinA * orbitRy + tierY + Math.sin(f * 0.8 + i) * 0.45;
      const target = sinA >= 0 ? fx : bg;

      // Tilt shard slightly along swirl direction while pointing skyward
      const shardAngle = Math.atan2(-1.15 + sinA * 0.16, cosA * 0.35 - sinA * 0.45);
      const len = isPeak ? 2.65 + (i % 2) * 0.45 : 2.15;
      const hw = isPeak ? 0.78 : 0.64;

      drawFacetedOrbitIceShard(target, sx, sy, shardAngle, len, hw, alphaScale);

      if (isPeak && i % 2 === (f % 2)) {
        target.blend(sx + Math.cos(shardAngle) * (len * 0.9), sy + Math.sin(shardAngle) * (len * 0.9), MAGE_FROST_PAL.core);
      }
    }
  } else if (f === 0) {
    // Frame 0: Tiny initial crystal sparkles forming at sides as she gathers power
    bg.blend(cx - 5.2, cy + 1.4, MAGE_FROST_PAL.iceHi);
    fx.blend(cx + 5.2, cy + 0.8, MAGE_FROST_PAL.core);
  } else if (f === 10) {
    // Frame 10: Crisp dissipating crystal glints on landing without any ground circle
    fx.blend(cx - 4.6, cy + 2.2, MAGE_FROST_PAL.iceHi);
    fx.blend(cx + 4.8, cy + 1.6, MAGE_FROST_PAL.iceLit);
    fx.blend(cx - 1.6, cy - 1.2, MAGE_FROST_PAL.core);
  }
}

export const drawMageGlacialMist = drawMageGlacialShards;

export function drawLevelUpGlow(
  bg: DrawTarget,
  cx: number,
  cy: number,
  intensity: number,
  theme: 'gold' | 'teal'
): void {
  if (intensity <= 0.02) return;
  const k = Math.max(0, Math.min(1, intensity));
  const outerCol: ColorRGBA =
    theme === 'gold'
      ? [245, 158, 11, Math.round(42 * k)]
      : [20, 184, 166, Math.round(44 * k)];
  const midCol: ColorRGBA =
    theme === 'gold'
      ? [250, 204, 21, Math.round(68 * k)]
      : [45, 212, 191, Math.round(70 * k)];
  const innerCol: ColorRGBA =
    theme === 'gold'
      ? [254, 240, 138, Math.round(92 * k)]
      : [204, 251, 241, Math.round(94 * k)];

  bg.ellipse(cx, cy - 0.5, 6.2 + k * 1.8, 7.2 + k * 2.0, outerCol, true);
  bg.ellipse(cx, cy - 0.5, 4.5 + k * 1.2, 5.4 + k * 1.4, midCol, true);
  bg.ellipse(cx, cy - 0.8, 2.8 + k * 0.7, 3.6 + k * 0.9, innerCol, true);
}

function drawFourPointSparkle(
  target: DrawTarget,
  x: number,
  y: number,
  arm: number,
  col: ColorRGBA,
  coreCol: ColorRGBA
): void {
  target.line(x - arm, y, x + arm, y, col);
  target.line(x, y - arm, x, y + arm, col);
  target.blend(x, y, coreCol);
}

export function drawLevelUpSparkles(
  fx: DrawTarget,
  cx: number,
  cy: number,
  frame: number,
  theme: 'gold' | 'teal'
): void {
  const edgeCol: ColorRGBA =
    theme === 'gold' ? [250, 204, 21, 240] : [45, 212, 191, 240];
  const brightCol: ColorRGBA =
    theme === 'gold' ? [254, 249, 195, 255] : [204, 251, 241, 255];
  const coreCol: ColorRGBA = [255, 255, 255, 255];

  if (frame === 5) {
    drawFourPointSparkle(fx, cx - 7.5, cy - 7.5, 1.4, edgeCol, coreCol);
    drawFourPointSparkle(fx, cx + 8.0, cy - 5.5, 1.6, brightCol, coreCol);
    drawFourPointSparkle(fx, cx - 8.2, cy + 3.8, 1.2, brightCol, coreCol);
    drawFourPointSparkle(fx, cx + 6.8, cy + 5.2, 1.3, edgeCol, coreCol);
    drawFourPointSparkle(fx, cx + 0.5, cy - 10.5, 1.2, brightCol, coreCol);
    fx.blend(cx - 4.2, cy - 1.5, coreCol);
    fx.blend(cx + 4.0, cy - 8.5, brightCol);
  } else if (frame === 6) {
    drawFourPointSparkle(fx, cx - 6.4, cy - 4.8, 0.9, edgeCol, brightCol);
    drawFourPointSparkle(fx, cx + 6.8, cy - 2.2, 0.9, edgeCol, brightCol);
    fx.blend(cx + 3.2, cy - 7.2, brightCol);
  }
}

export function drawValorLightMotes(
  bg: DrawTarget,
  fx: DrawTarget,
  cx: number,
  cy: number,
  targetX: number,
  targetY: number,
  frame: number
): void {
  if (frame < 2 || frame > 4) return;
  const goldDeep: ColorRGBA = [245, 158, 11, 215];
  const goldMid: ColorRGBA = [250, 204, 21, 240];
  const goldCore: ColorRGBA = [255, 251, 215, 255];
  const t = (frame - 2) / 2;

  const offsets = [
    { ox: -4.2, oy: -10.5, tx: -1.6, ty: -2.0 },
    { ox: 4.0, oy: -11.0, tx: 1.8, ty: -1.5 },
    { ox: -1.4, oy: -12.2, tx: -0.4, ty: -0.5 },
    { ox: 1.8, oy: -9.8, tx: 0.9, ty: 0.6 },
  ];

  offsets.forEach((m, idx) => {
    const prog = Math.min(1, t * 0.85 + (idx % 2) * 0.14);
    const sx = cx + m.ox + (targetX + m.tx - (cx + m.ox)) * prog;
    const sy = cy + m.oy + (targetY + m.ty - (cy + m.oy)) * prog;
    const target = idx % 2 === 0 ? fx : bg;
    target.blend(sx, sy - 0.8, goldDeep);
    target.blend(sx, sy, idx === 2 ? goldCore : goldMid);
    if (frame === 3) {
      target.blend(sx + 0.5, sy - 0.4, goldCore);
    }
  });
}

export function drawNanoChipset(
  fx: DrawTarget,
  x: number,
  y: number,
  phase = 0,
  scale = 1
): void {
  const hw = 1.25 * scale;
  const hh = 0.95 * scale;
  const darkSlate: ColorRGBA = [15, 23, 42, 245];
  const rimTeal: ColorRGBA = [20, 184, 166, 250];
  const coreBright: ColorRGBA =
    phase % 2 === 0 ? [94, 234, 212, 255] : [204, 251, 241, 255];
  const pinGold: ColorRGBA = [167, 243, 208, 240];

  fx.rect(x - hw - 0.35, y - hh * 0.6, hw * 2 + 0.7, hh * 1.2, pinGold);
  fx.rect(x - hw, y - hh, hw * 2, hh * 2, darkSlate);
  fx.ring(x, y, hw, hh, 0.35 * scale, rimTeal, true);
  fx.rect(x - hw * 0.45, y - hh * 0.45, hw * 0.9, hh * 0.9, coreBright);
  fx.blend(x, y, [255, 255, 255, 245]);
}
