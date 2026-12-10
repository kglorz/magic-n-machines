import { ScaledPixelGrid, hex } from './pixel';

export const CAMP_LOG_PAL = {
  barkHi: hex('#8a5634'),
  barkLit: hex('#6e4226'),
  barkMid: hex('#4f2e1a'),
  barkDark: hex('#331c10'),
  barkSeam: hex('#22130b'),
  endLit: hex('#d4a976'),
  endMid: hex('#ad7f4f'),
  endDark: hex('#7a5330'),
  endCore: hex('#4f331b'),
};

export type FacingBase = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W';

/**
 * Shared Sprite Studio 100x100 wooden campfire log prop drawn directly onto `fg`
 * so `fg.outline(outlineColor)` gives the log the exact matching sprite outline.
 */
export function drawCampfireLogProp(
  fg: ScaledPixelGrid,
  base: FacingBase,
  cx: number,
  logCenterY: number,
  flipLookX = false
): void {
  const c = CAMP_LOG_PAL;
  const fSign = flipLookX ? -1 : 1;

  // Determine apparent length & slight perspective tilt per direction
  let halfLen = 7.4;
  let tiltY = 0; // Y delta from left end to right end
  let showLeftCap = false;
  let showRightCap = false;

  if (base === 'S' || base === 'N') {
    halfLen = 7.8;
    tiltY = 0;
    showLeftCap = true;
    showRightCap = true;
  } else if (base === 'SE' || base === 'NE') {
    halfLen = 6.9;
    tiltY = (base === 'SE' ? 1.0 : -1.0) * fSign;
    showLeftCap = fSign > 0;
    showRightCap = fSign < 0;
  } else {
    // Side profile (E or W): foreshortened log running angled slightly toward camera
    halfLen = 5.4;
    tiltY = base === 'E' ? 1.15 : -1.15;
    showLeftCap = base === 'E';
    showRightCap = base === 'W';
  }

  const r = 2.05;
  const steps = Math.ceil(halfLen * 2 * 4);
  for (let i = 0; i <= steps; i++) {
    const u = i / steps; // 0..1
    const t = u * 2 - 1; // -1..+1
    const lx = cx + t * halfLen;
    const ly = logCenterY + t * tiltY * 0.5;

    for (let dy = -r; dy <= r; dy += 0.35) {
      let col = c.barkMid;
      if (dy <= -r + 0.65) col = c.barkHi;
      else if (dy <= -0.15) col = c.barkLit;
      else if (dy >= r - 0.55) col = c.barkDark;
      else if (Math.abs(Math.sin(t * 9.5 + dy * 1.8)) > 0.86) col = c.barkSeam;
      fg.set(lx, ly + dy, col);
    }
  }

  // Cut wood-ring end caps
  const drawEndCap = (ex: number, ey: number, litLeft: boolean) => {
    fg.ellipse(ex, ey, 1.35, r * 0.96, c.endDark);
    fg.ellipse(ex + (litLeft ? -0.15 : 0.15), ey - 0.15, 1.05, r * 0.72, c.endMid);
    fg.ellipse(ex + (litLeft ? -0.25 : 0.25), ey - 0.3, 0.7, r * 0.45, c.endLit);
    fg.set(ex, ey, c.endCore);
  };

  if (showLeftCap) {
    drawEndCap(cx - halfLen, logCenterY - tiltY * 0.5, true);
  }
  if (showRightCap) {
    drawEndCap(cx + halfLen, logCenterY + tiltY * 0.5, false);
  }
}

export interface CampSitOptions {
  hideSittingBroom?: boolean;
  roastMarshmallow?: boolean;
  sitReaction?: 'calm' | 'wave' | 'frightened';
}

/**
 * Helper to draw a simple resting forearm + hand/gauntlet placed calmly on the seated unit's lap/knee.
 */
export function drawSeatedRestArm(
  fg: ScaledPixelGrid,
  shX: number,
  shY: number,
  handX: number,
  handY: number,
  armCol: [number, number, number, number],
  handCol: [number, number, number, number],
  shadeCol?: [number, number, number, number]
): void {
  const midX = (shX + handX) * 0.5 + (handX >= shX ? 0.45 : -0.45);
  const midY = (shY + handY) * 0.5 + 0.35;
  fg.line(shX, shY, midX, midY, shadeCol ?? armCol);
  fg.line(midX, midY, handX, handY, armCol);
  fg.ellipse(handX, handY, 0.92, 0.85, handCol);
}

/**
 * Draws a raised, cheering/waving arm & hand oscillating smoothly across an 8-frame hover loop.
 */
export function drawSeatedWaveArm(
  fg: ScaledPixelGrid,
  shX: number,
  shY: number,
  handBaseX: number,
  handBaseY: number,
  armCol: [number, number, number, number],
  handCol: [number, number, number, number],
  shadeCol: [number, number, number, number],
  frame: number
): void {
  const f = ((frame % 8) + 8) % 8;
  const waveDx = [-1.25, -0.45, 0.65, 1.4, 0.75, -0.35, -1.15, -0.55][f];
  const waveDy = [0.2, 0.0, -0.32, -0.42, -0.22, 0.08, 0.22, 0.08][f];
  const hx = handBaseX + waveDx;
  const hy = handBaseY + waveDy;
  const outSign = handBaseX >= shX ? 1 : -1;
  const elbowX = (shX + hx) * 0.5 + outSign * 0.85;
  const elbowY = Math.max(shY, hy) * 0.5 + Math.min(shY, hy) * 0.5 + 0.6;
  fg.line(shX, shY, elbowX, elbowY, shadeCol);
  fg.line(elbowX, elbowY, hx, hy, armCol);
  fg.ellipse(hx, hy, 0.98, 0.92, handCol);
}

/**
 * Draws an arm thrown upward in startle/fright with subtle recoil tremor.
 */
export function drawSeatedFrightenedArm(
  fg: ScaledPixelGrid,
  shX: number,
  shY: number,
  handX: number,
  handY: number,
  armCol: [number, number, number, number],
  handCol: [number, number, number, number],
  shadeCol: [number, number, number, number],
  frame: number,
  sideSign: -1 | 1
): void {
  const f = ((frame % 8) + 8) % 8;
  const jitterX = [0.25, -0.35, 0.3, -0.25, 0.2, -0.15, 0.1, 0][f] * sideSign;
  const jitterY = [-0.4, -0.6, -0.25, 0.1, -0.15, 0.1, 0, 0][f];
  const hx = handX + jitterX;
  const hy = handY + jitterY;
  const elbowX = (shX + hx) * 0.5 + sideSign * 0.75;
  const elbowY = (shY + hy) * 0.5 + 0.45;
  fg.line(shX, shY, elbowX, elbowY, shadeCol);
  fg.line(elbowX, elbowY, hx, hy, armCol);
  fg.ellipse(hx, hy, 0.96, 0.92, handCol);
}

/**
 * Draws a crooked, knotted wooden campfire twig with a plump, sculpted toasted marshmallow
 * skewered at the tip, gently bobbing toward the fire across the 8-frame sit animation.
 */
export function drawRoastingMarshmallowStick(
  fg: ScaledPixelGrid,
  handX: number,
  handY: number,
  dirX: number,
  dirY: number,
  len: number,
  frame: number
): void {
  const f = ((frame % 8) + 8) % 8;
  const mag = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / mag;
  const uy = dirY / mag;
  // Normal pointing roughly "upward" on screen so light/shadow stay consistent regardless of L/R facing
  let px = -uy;
  let py = ux;
  if (py > 0) {
    px = -px;
    py = -py;
  }

  // Gentle 8-frame roasting dip & hover motion
  const poke = [0, 0.24, 0.5, 0.72, 0.72, 0.46, 0.16, -0.05][f];
  const bob = [0, -0.18, -0.32, -0.18, 0.12, 0.28, 0.18, 0][f];

  const gripX = handX + ux * (0.2 + poke * 0.35);
  const gripY = handY + uy * (0.2 + poke * 0.35) + bob * 0.22;
  const buttX = gripX - ux * 1.15 - px * 0.28;
  const buttY = gripY - uy * 1.15 - py * 0.28;

  // Crooked multi-joint twig path
  const p1X = gripX + ux * (len * 0.34) + px * 0.62;
  const p1Y = gripY + uy * (len * 0.34) + py * 0.62 + bob * 0.1;
  const p2X = gripX + ux * (len * 0.7) - px * 0.68;
  const p2Y = gripY + uy * (len * 0.7) - py * 0.68 + bob * 0.22;
  const tipX = gripX + ux * len + px * 0.16;
  const tipY = gripY + uy * len + py * 0.16 + bob * 0.34;

  const drawTwigSeg = (ax: number, ay: number, bx: number, by: number) => {
    fg.line(ax - px * 0.2, ay - py * 0.2, bx - px * 0.2, by - py * 0.2, CAMP_LOG_PAL.barkDark);
    fg.line(ax, ay, bx, by, CAMP_LOG_PAL.barkMid);
    fg.line(ax + px * 0.15, ay + py * 0.15, bx + px * 0.15, by + py * 0.15, CAMP_LOG_PAL.barkHi);
  };

  drawTwigSeg(buttX, buttY, gripX, gripY);
  drawTwigSeg(gripX, gripY, p1X, p1Y);
  drawTwigSeg(p1X, p1Y, p2X, p2Y);
  drawTwigSeg(p2X, p2Y, tipX, tipY);

  // Small forked twig nub jutting out from the first crook bend
  const nubX = p1X + ux * 0.95 + px * 0.95;
  const nubY = p1Y + uy * 0.95 + py * 0.95;
  fg.line(p1X, p1Y, nubX, nubY, CAMP_LOG_PAL.barkMid);
  fg.set(nubX, nubY, CAMP_LOG_PAL.barkHi);

  // Sculpted cylindrical marshmallow skewered onto the tip
  const mCrust: [number, number, number, number] = [178, 138, 98, 255];
  const mColShade: [number, number, number, number] = [214, 198, 176, 255];
  const mColMid: [number, number, number, number] = [246, 238, 224, 255];
  const mColHi: [number, number, number, number] = [255, 255, 252, 255];
  const mColGold: [number, number, number, number] = [238, 160, 72, 255];
  const mColChar: [number, number, number, number] = [152, 82, 34, 255];

  const mx = tipX + ux * 0.55;
  const my = tipY + uy * 0.55;

  // Slightly thicker, pillow-like rounded marshmallow cylinder (3 overlapping slices along stick axis)
  for (let s = -0.45; s <= 0.55; s += 0.33) {
    const sx = mx + ux * s;
    const sy = my + uy * s;
    fg.ellipse(sx - px * 0.16, sy - py * 0.16, 0.98, 1.05, mColShade);
    fg.ellipse(sx, sy, 0.92, 0.95, mColMid);
  }
  // Puffy sunlit top rim highlight
  fg.ellipse(mx + px * 0.34, my + py * 0.34, 0.85, 0.56, mColHi);
  // Subtle toasted caramel edge along underside/outer face + crispy roast spot mid-cycle
  fg.ellipse(mx - px * 0.42 + ux * 0.12, my - py * 0.42 + uy * 0.12, 0.52, 0.36, mCrust);
  fg.ellipse(mx + ux * 0.48, my + uy * 0.48, 0.62, 0.62, f >= 2 && f <= 5 ? mColGold : [248, 210, 148, 255]);
  if (f >= 3 && f <= 4) {
    fg.set(mx + ux * 0.68, my + uy * 0.68, mColChar);
  }
  // Tiny visible skewer entry dot on rear marshmallow cap
  fg.set(mx - ux * 0.55, my - uy * 0.55, CAMP_LOG_PAL.barkDark);
}

/**
 * Pre-renders a standalone outlined crooked twig + sculpted toasted marshmallow sprite
 * for the airborne projectile when a startled hero accidentally flings their stick away.
 */
export function createThrownMarshmallowSprite(): HTMLCanvasElement {
  const fg = new ScaledPixelGrid(44, 44, 14);
  drawRoastingMarshmallowStick(fg, 2.8, 7.0, 1, 0, 6.6, 3);
  fg.outline(hex('#161922'));
  return fg.toCanvas();
}
