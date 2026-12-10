/**
 * Procedural Pixel Art Drawing Primitives & Palette Utilities
 * AutoBattler Sprite Suite Engine
 */

export function mulberry32(a: number) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type ColorRGBA = [number, number, number, number];

export function hex(h: string, a = 255): ColorRGBA {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}

export function rgbaToString(col: ColorRGBA): string {
  return `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${(col[3] / 255).toFixed(2)})`;
}

export function rgbaToHex(col: ColorRGBA): string {
  const r = col[0].toString(16).padStart(2, '0');
  const g = col[1].toString(16).padStart(2, '0');
  const b = col[2].toString(16).padStart(2, '0');
  return `#${r}${g}${b}`.toUpperCase();
}

export class PixelGrid {
  w: number;
  h: number;
  data: Uint8ClampedArray<ArrayBuffer>;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  fill(col: ColorRGBA): void {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        this.set(x, y, col);
      }
    }
  }

  set(x: number, y: number, col: ColorRGBA): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.data[i] = col[0];
    this.data[i + 1] = col[1];
    this.data[i + 2] = col[2];
    this.data[i + 3] = col[3] ?? 255;
  }

  blend(x: number, y: number, col: ColorRGBA): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const sa = (col[3] ?? 255) / 255;
    const da = this.data[i + 3] / 255;
    const outA = sa + da * (1 - sa);
    if (outA <= 0) return;
    this.data[i] = (col[0] * sa + this.data[i] * da * (1 - sa)) / outA;
    this.data[i + 1] = (col[1] * sa + this.data[i + 1] * da * (1 - sa)) / outA;
    this.data[i + 2] = (col[2] * sa + this.data[i + 2] * da * (1 - sa)) / outA;
    this.data[i + 3] = outA * 255;
  }

  rect(x: number, y: number, w: number, h: number, col: ColorRGBA): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    for (let yy = ry; yy < ry + rh; yy++) {
      for (let xx = rx; xx < rx + rw; xx++) {
        this.set(xx, yy, col);
      }
    }
  }

  ellipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    col: ColorRGBA,
    blend = false
  ): void {
    const x0 = Math.floor(cx - rx - 1);
    const x1 = Math.ceil(cx + rx + 1);
    const y0 = Math.floor(cy - ry - 1);
    const y1 = Math.ceil(cy + ry + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1.0) {
          if (blend) {
            this.blend(x, y, col);
          } else {
            this.set(x, y, col);
          }
        }
      }
    }
  }

  ring(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    thickness: number,
    col: ColorRGBA,
    blend = true
  ): void {
    const x0 = Math.floor(cx - rx - 2);
    const x1 = Math.ceil(cx + rx + 2);
    const y0 = Math.floor(cy - ry - 2);
    const y1 = Math.ceil(cy + ry + 2);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const outer = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        const inner =
          ((x - cx) / Math.max(0.5, rx - thickness)) ** 2 +
          ((y - cy) / Math.max(0.5, ry - thickness)) ** 2;
        if (outer <= 1.0 && inner >= 1.0) {
          if (blend) this.blend(x, y, col);
          else this.set(x, y, col);
        }
      }
    }
  }

  /** Superellipse (power > 2) for structured crowns/helmets without overly round balloon silhouettes. */
  squircle(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    col: ColorRGBA,
    power = 2.8
  ): void {
    const x0 = Math.floor(cx - rx - 1);
    const x1 = Math.ceil(cx + rx + 1);
    const y0 = Math.floor(cy - ry - 1);
    const y1 = Math.ceil(cy + ry + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = Math.abs(x - cx) / rx;
        const dy = Math.abs(y - cy) / ry;
        if (Math.pow(dx, power) + Math.pow(dy, power) <= 1.0) {
          this.set(x, y, col);
        }
      }
    }
  }

  /** Tapered cheek-to-chin / jawline fill from cy (topW) down to cy + h (botW). */
  taperedJaw(
    cx: number,
    cy: number,
    topW: number,
    botW: number,
    h: number,
    col: ColorRGBA
  ): void {
    const y0 = Math.round(cy);
    const y1 = Math.round(cy + h);
    const span = Math.max(1, y1 - y0);
    for (let y = y0; y <= y1; y++) {
      const t = (y - y0) / span;
      // Straight cheek wall for upper 45%, then crisp tapered jawline down to chin
      const taper = t < 0.4 ? t * 0.25 : 0.1 + Math.pow((t - 0.4) / 0.6, 1.15) * 0.9;
      const hw = topW + (botW - topW) * taper;
      const x0 = Math.round(cx - hw);
      const x1 = Math.round(cx + hw);
      for (let x = x0; x <= x1; x++) {
        this.set(x, y, col);
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, col: ColorRGBA): void {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0);
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    while (true) {
      this.set(x0, y0, col);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  outline(col: ColorRGBA, thickness = 1): void {
    const copy = new Uint8ClampedArray(this.data);
    const r = Math.max(1, Math.round(thickness));
    const rSq = thickness * thickness + 0.35;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = (y * this.w + x) * 4;
        if (copy[i + 3] === 0) {
          let adj = false;
          for (let dy = -r; dy <= r && !adj; dy++) {
            for (let dx = -r; dx <= r && !adj; dx++) {
              if (dx === 0 && dy === 0) continue;
              if (dx * dx + dy * dy > rSq) continue;
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && nx < this.w && ny >= 0 && ny < this.h) {
                if (copy[(ny * this.w + nx) * 4 + 3] > 180) {
                  adj = true;
                }
              }
            }
          }
          if (adj) this.set(x, y, col);
        }
      }
    }
  }

  /**
   * Applies a pure white or tinted silhouette flash across all opaque pixels
   */
  applyFlash(col: ColorRGBA, strength = 1.0): void {
    for (let i = 0; i < this.data.length; i += 4) {
      if (this.data[i + 3] > 100) {
        this.data[i] = Math.round(this.data[i] * (1 - strength) + col[0] * strength);
        this.data[i + 1] = Math.round(this.data[i + 1] * (1 - strength) + col[1] * strength);
        this.data[i + 2] = Math.round(this.data[i + 2] * (1 - strength) + col[2] * strength);
      }
    }
  }

  /**
   * Scales alpha of all pixels (useful for death fade-out)
   */
  scaleAlpha(factor: number): void {
    for (let i = 3; i < this.data.length; i += 4) {
      this.data[i] = Math.round(this.data[i] * factor);
    }
  }

  toCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.putImageData(new ImageData(this.data, this.w, this.h), 0, 0);
    }
    return c;
  }
}

export const SPRITE_SIZE = 100;
export const SPRITE_SCALE = SPRITE_SIZE / 32; // 3.125

/**
 * Dual-resolution drawing wrapper on a 100x100 PixelGrid:
 * - Scaled helpers (`set`, `rect`, `ellipse`, `ring`, `line`) map 32x32 blueprint coordinates cleanly to 100x100
 * - `.grid` exposes raw 100x100 pixels for high-detail faces, eyes, visors, scars, and armor trim
 */
export class ScaledPixelGrid {
  readonly grid: PixelGrid;
  readonly scale: number;

  constructor(w = SPRITE_SIZE, h = SPRITE_SIZE, baseSize = 32) {
    this.grid = new PixelGrid(w, h);
    this.scale = w / baseSize;
  }

  sx(vx: number): number {
    return Math.round(vx * this.scale);
  }

  sy(vy: number): number {
    return Math.round(vy * this.scale);
  }

  set(vx: number, vy: number, col: ColorRGBA): void {
    const x0 = Math.round((vx - 0.5) * this.scale);
    const x1 = Math.round((vx + 0.5) * this.scale);
    const y0 = Math.round((vy - 0.5) * this.scale);
    const y1 = Math.round((vy + 0.5) * this.scale);
    for (let y = y0; y <= y1 - 1; y++) {
      for (let x = x0; x <= x1 - 1; x++) {
        this.grid.set(x, y, col);
      }
    }
  }

  blend(vx: number, vy: number, col: ColorRGBA): void {
    const x0 = Math.round((vx - 0.5) * this.scale);
    const x1 = Math.round((vx + 0.5) * this.scale);
    const y0 = Math.round((vy - 0.5) * this.scale);
    const y1 = Math.round((vy + 0.5) * this.scale);
    for (let y = y0; y <= y1 - 1; y++) {
      for (let x = x0; x <= x1 - 1; x++) {
        this.grid.blend(x, y, col);
      }
    }
  }

  rect(vx: number, vy: number, vw: number, vh: number, col: ColorRGBA): void {
    const x0 = Math.round((vx - 0.5) * this.scale);
    const x1 = Math.round((vx + vw - 0.5) * this.scale);
    const y0 = Math.round((vy - 0.5) * this.scale);
    const y1 = Math.round((vy + vh - 0.5) * this.scale);
    this.grid.rect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0), col);
  }

  ellipse(
    vcx: number,
    vcy: number,
    vrx: number,
    vry: number,
    col: ColorRGBA,
    blend = false
  ): void {
    this.grid.ellipse(
      vcx * this.scale,
      vcy * this.scale,
      vrx * this.scale,
      vry * this.scale,
      col,
      blend
    );
  }

  ring(
    vcx: number,
    vcy: number,
    vrx: number,
    vry: number,
    vthick: number,
    col: ColorRGBA,
    blend = true
  ): void {
    this.grid.ring(
      vcx * this.scale,
      vcy * this.scale,
      vrx * this.scale,
      vry * this.scale,
      vthick * this.scale,
      col,
      blend
    );
  }

  line(vx0: number, vy0: number, vx1: number, vy1: number, col: ColorRGBA): void {
    const steps = Math.max(
      1,
      Math.ceil(Math.hypot(vx1 - vx0, vy1 - vy0) * this.scale * 1.5)
    );
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.set(vx0 + (vx1 - vx0) * t, vy0 + (vy1 - vy0) * t, col);
    }
  }

  outline(col: ColorRGBA): void {
    this.grid.outline(col, 2);
  }

  applyFlash(col: ColorRGBA, strength = 1.0): void {
    this.grid.applyFlash(col, strength);
  }

  scaleAlpha(factor: number): void {
    this.grid.scaleAlpha(factor);
  }

  toCanvas(): HTMLCanvasElement {
    return this.grid.toCanvas();
  }
}

export function extractPaletteColors(sheet: HTMLCanvasElement): string[] {
  const ctx = sheet.getContext('2d');
  if (!ctx) return [];
  const imgData = ctx.getImageData(0, 0, sheet.width, sheet.height).data;
  const colorSet = new Set<string>();

  // Sample pixel colors cleanly even on large 800x800 sheets
  for (let i = 0; i < imgData.length; i += 4) {
    const a = imgData[i + 3];
    if (a < 180) continue; // ignore translucent FX & shadows
    const r = imgData[i].toString(16).padStart(2, '0');
    const g = imgData[i + 1].toString(16).padStart(2, '0');
    const b = imgData[i + 2].toString(16).padStart(2, '0');
    colorSet.add(`#${r}${g}${b}`.toUpperCase());
  }

  return Array.from(colorSet).slice(0, 24);
}

const ETCH_GLYPHS_3X5: Record<string, string[]> = {
  R: ['110', '101', '110', '101', '101'],
  Z: ['111', '001', '010', '100', '111'],
  P: ['110', '101', '110', '100', '100'],
  E: ['111', '100', '110', '100', '111'],
  '0': ['111', '101', '101', '101', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '-': ['00', '00', '11', '00', '00'],
  '.': ['0', '0', '0', '0', '1'],
  X: ['101', '101', '010', '101', '101'],
};

/**
 * Etches a crisp 3x5 micro-font robot code name directly onto opaque armor pixels of a PixelGrid.
 * Draws a subtle metallic catch-light rim below each stroke and a deep recessed groove for the text.
 */
export function drawEtchedCodeName(
  grid: PixelGrid,
  cxPx: number,
  cyPx: number,
  text: string,
  grooveCol: ColorRGBA,
  rimCol: ColorRGBA,
  curveAmpPx = 0,
  mirrorX = false
): void {
  const chars = text.toUpperCase().split('');
  const glyphWidths = chars.map((ch) => (ETCH_GLYPHS_3X5[ch]?.[0].length ?? 3));
  const totalW = glyphWidths.reduce((s, w) => s + w, 0) + Math.max(0, chars.length - 1);
  const halfW = Math.max(1, totalW / 2);

  const grooveCoords: Array<{ x: number; y: number }> = [];
  let cursorX = Math.round(cxPx - totalW / 2);
  const topY = Math.round(cyPx - 2);

  for (let c = 0; c < chars.length; c++) {
    const ch = chars[c];
    const rows = ETCH_GLYPHS_3X5[ch];
    const gw = glyphWidths[c];
    if (rows) {
      for (let gy = 0; gy < rows.length; gy++) {
        for (let gx = 0; gx < gw; gx++) {
          if (rows[gy][gx] !== '1') continue;
          const rawX = cursorX + gx;
          const px = mirrorX ? Math.round(2 * cxPx - rawX) : rawX;
          const nx = (rawX - cxPx) / halfW;
          const py = topY + gy + Math.round(curveAmpPx * (nx * nx));
          grooveCoords.push({ x: px, y: py });
        }
      }
    }
    cursorX += gw + 1;
  }

  const isOpaque = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= grid.w || y >= grid.h) return false;
    return grid.data[(y * grid.w + x) * 4 + 3] > 180;
  };

  // Pass 1: subtle recessed lower bevel catch-light
  for (const pt of grooveCoords) {
    if (isOpaque(pt.x, pt.y + 1)) {
      grid.blend(pt.x, pt.y + 1, rimCol);
    }
  }
  // Pass 2: crisp engraved groove
  for (const pt of grooveCoords) {
    if (isOpaque(pt.x, pt.y)) {
      grid.set(pt.x, pt.y, grooveCol);
    }
  }
}

