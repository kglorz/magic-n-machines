/**
 * Thin Slanted Muted-Gray 3D Edge Renderer for the 7x10 Floating Battlefield
 *
 * Clears the outer #0D0E14 void perimeter from the base 616x350 outer terrain
 * canvas (preserving Castle Keep towers, Crash structures, and Portal) and
 * replaces the flat bottom skirt with a thin, slanted muted-gray 3D slab edge.
 */
import { BATTLEFIELD_W } from './battlefieldOuterTerrain';
import { ColorRGBA, PixelGrid, hex } from './pixel';

export const ISLAND_EXTRA_NATIVE_H = 6; // +6px native (canvas 1232x712 at ARENA_SCALE=2)
export const ISLAND_NATIVE_W = BATTLEFIELD_W;
export const ISLAND_NATIVE_H = 350 + ISLAND_EXTRA_NATIVE_H; // 356

const GRAY_PAL = {
  rimTop: hex('#616470'),
  lit: hex('#525561'),
  mid: hex('#444752'),
  dark: hex('#363842'),
  deep: hex('#282A33'),
  edge: hex('#191A22'),
};

export function makeFloatingIslandCanvas(baseOuterTerrain: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = ISLAND_NATIVE_W;
  out.height = ISLAND_NATIVE_H;
  const ctx = out.getContext('2d');
  if (!ctx) return out;
  ctx.imageSmoothingEnabled = false;

  // 1. Copy base 616x350 outer terrain and flood-clear the outer #0D0E14 void from borders
  ctx.drawImage(baseOuterTerrain, 0, 0);
  const img = ctx.getImageData(0, 0, ISLAND_NATIVE_W, 350);
  const d = img.data;
  const W = ISLAND_NATIVE_W;
  const H = 350;

  const isBgVoid = (idx: number) =>
    d[idx] <= 18 && d[idx + 1] <= 19 && d[idx + 2] <= 26 && d[idx + 3] > 0;

  const visited = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0;
  let tail = 0;

  const trySeed = (x: number, y: number) => {
    const p = y * W + x;
    if (visited[p]) return;
    if (isBgVoid(p * 4)) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < W; x++) {
    trySeed(x, 0);
    trySeed(x, H - 1);
  }
  for (let y = 0; y < H; y++) {
    trySeed(0, y);
    trySeed(W - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const idx4 = p * 4;
    d[idx4 + 3] = 0;
    const x = p % W;
    const y = (p - x) / W;

    if (x > 0) trySeed(x - 1, y);
    if (x + 1 < W) trySeed(x + 1, y);
    if (y > 0) trySeed(x, y - 1);
    if (y + 1 < H) trySeed(x, y + 1);
  }

  // Clear the original flat bottom skirt (y = 333..349) along the plateau width
  for (let y = 333; y < H; y++) {
    for (let x = 23; x <= 598; x++) {
      d[(y * W + x) * 4 + 3] = 0;
    }
  }

  ctx.putImageData(img, 0, 0);

  // 2. Draw a thin slanted muted-gray 3D bevel slab (y = 333..348)
  // On the west side, keep_corner_tower_b sits at x=23..58 down to y=340, so the left slant
  // begins at (x=23, y=340) right at the outer edge of the castle wall rather than slanting behind it.
  const bevel = new PixelGrid(ISLAND_NATIVE_W, ISLAND_NATIVE_H);
  const startX = 23;
  const endX = 598;
  const topY = 333;
  const leftSlantStartY = 340;
  const thickness = 16; // 16px native 3D bevel slab (y = 333..348, within 356px height)

  for (let dy = 0; dy < thickness; dy++) {
    const y = topY + dy;
    const leftSlant = y <= leftSlantStartY ? 0 : Math.floor((y - leftSlantStartY) * 1.25);
    const rightSlant = Math.round(dy * 1.25);
    const leftX = startX + leftSlant;
    const rightX = endX - rightSlant;
    const isBottomBorder = dy === thickness - 1;

    for (let x = leftX; x <= rightX; x++) {
      let col: ColorRGBA;
      if (isBottomBorder || x === leftX || x === rightX) {
        col = GRAY_PAL.edge;
      } else if (dy === 0) {
        col = GRAY_PAL.rimTop;
      } else if (dy >= thickness - 3) {
        col = GRAY_PAL.deep;
      } else if (x < leftX + 5) {
        col = dy < thickness - 5 ? GRAY_PAL.lit : GRAY_PAL.mid;
      } else if (x > rightX - 5) {
        col = GRAY_PAL.dark;
      } else if (dy <= 4) {
        col = GRAY_PAL.mid;
      } else {
        col = GRAY_PAL.dark;
      }
      bevel.set(x, y, col);
    }
  }

  ctx.drawImage(bevel.toCanvas(), 0, 0);
  return out;
}

/**
 * Draws a subtle soft drop-shadow directly beneath the floating board in 2x canvas space.
 */
export function drawFloatingIslandVoidEffects(
  ctx: CanvasRenderingContext2D,
  _nowMs: number,
  canvasW: number,
  canvasH: number,
  _reducedMotion: boolean
): void {
  ctx.save();
  const shadowGrad = ctx.createRadialGradient(
    canvasW * 0.5,
    canvasH * 0.97,
    canvasW * 0.08,
    canvasW * 0.5,
    canvasH * 0.97,
    canvasW * 0.44
  );
  shadowGrad.addColorStop(0, 'rgba(3, 2, 8, 0.52)');
  shadowGrad.addColorStop(0.6, 'rgba(5, 4, 12, 0.2)');
  shadowGrad.addColorStop(1, 'rgba(5, 4, 12, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.fillRect(0, canvasH * 0.88, canvasW, canvasH * 0.12);
  ctx.restore();
}
