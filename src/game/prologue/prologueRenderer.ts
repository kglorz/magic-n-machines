import { drawArcherDirectional, drawAssassinDirectional, drawBarbarianDirectional, drawKnightDirectional } from '../../engine/directionalSprites';
import type { Direction8 } from '../../engine/directions';
import { drawE403Directional } from '../../engine/e403Sprites';
import { drawExeDirectional } from '../../engine/exeSprites';
import { drawStandaloneMachineUfo } from '../../engine/machineUfo';
import { drawMageDirectional } from '../../engine/mageSprites';
import { ColorRGBA, PixelGrid, hex, mulberry32 } from '../../engine/pixel';
import { drawRzrDirectional } from '../../engine/rzrSprites';
import { drawStriderDirectional } from '../../engine/striderSprites';
import { drawTimePortalStateFrameCanvas } from '../../engine/timePortalSprite';
import { drawZ4pDirectional } from '../../engine/z4pSprites';
import type { UnitClassId } from '../engine/types';
import {
  PROLOGUE_LOGICAL_H,
  PROLOGUE_LOGICAL_W,
  PROLOGUE_SCENES,
  type PrologueSceneId,
} from './prologueScript';
import {
  drawAssistantScientistSprite,
  drawElderScientistSprite,
  drawHimBossSprite,
  drawHimMonitorScreen,
  type HimEyeExpression,
  type HimVisualMode,
  type ScientistPose,
} from './prologueSprites';

/**
 * Low-res logical backdrop dimensions matching CampfireTitleScene's clean,
 * uncluttered 16-bit PixelGrid density (drawn pixelated via imageSmoothingEnabled = false).
 */
const BG_W = 320;
const BG_H = 180;

interface SceneCachedLayers {
  backdrop?: HTMLCanvasElement;
  secondary?: HTMLCanvasElement;
  extras?: Record<string, HTMLCanvasElement>;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function hash2(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number): number {
  return valueNoise2(x, y) * 0.62 + valueNoise2(x * 2.07 + 13.1, y * 2.07 + 7.7) * 0.38;
}

function createPixelCanvas(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function drawCrispText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: {
    font?: string;
    color?: string;
    shadow?: string;
    align?: CanvasTextAlign;
    baseline?: CanvasTextBaseline;
  } = {}
): void {
  const {
    font = 'bold 8px "Press Start 2P", monospace',
    color = '#EADCC0',
    shadow = '#090B0F',
    align = 'left',
    baseline = 'top',
  } = options;
  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (shadow) {
    ctx.fillStyle = shadow;
    ctx.fillText(text, Math.round(x) + 1, Math.round(y) + 1);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, Math.round(x), Math.round(y));
  ctx.restore();
}

function fillDitheredPixelSky(
  g: PixelGrid,
  w: number,
  h: number,
  palette: readonly ColorRGBA[]
): void {
  const steps = palette.length - 1;
  for (let y = 0; y < h; y++) {
    const t = (y / Math.max(1, h - 1)) * steps;
    const idx = Math.min(steps - 1, Math.floor(t));
    const frac = t - idx;
    const colA = palette[idx];
    const colB = palette[idx + 1];
    for (let x = 0; x < w; x++) {
      const bayer = (((x & 1) * 2) + (y & 1)) / 4;
      const useNext = frac > 0.35 + bayer * 0.45;
      g.set(x, y, useNext ? colB : colA);
    }
  }
}

function drawGroundShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha = 0.44
): void {
  ctx.save();
  ctx.fillStyle = `rgba(4, 6, 12, ${alpha.toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(Math.round(cx), Math.round(cy), rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRadialGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  innerRgba: string,
  midRgba: string,
  scaleY = 1
): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (scaleY !== 1) ctx.scale(1, scaleY);
  const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, radius);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.45, midRgba);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSceneVignette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  edgeAlpha = 0.56
): void {
  ctx.save();
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.25, w * 0.5, h * 0.5, w * 0.66);
  grad.addColorStop(0, 'rgba(3, 5, 10, 0)');
  grad.addColorStop(0.68, `rgba(3, 5, 10, ${(edgeAlpha * 0.35).toFixed(2)})`);
  grad.addColorStop(1, `rgba(3, 5, 10, ${edgeAlpha.toFixed(2)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawTwinklingStars(
  ctx: CanvasRenderingContext2D,
  localMs: number,
  reducedMotion: boolean,
  seed: number,
  maxY: number,
  count: number,
  minX = 4,
  maxX = PROLOGUE_LOGICAL_W - 4
): void {
  const rand = mulberry32(seed);
  const t = localMs * 0.001;
  for (let i = 0; i < count; i++) {
    const sx = Math.round(minX + rand() * (maxX - minX));
    const sy = Math.round(10 + rand() * (maxY - 12));
    const phase = rand() * Math.PI * 2;
    const speed = 1.0 + rand() * 2.0;
    const twinkle = reducedMotion ? 0.8 : 0.4 + 0.6 * Math.sin(t * speed + phase);
    if (twinkle < 0.28) continue;

    const isBlue = i % 5 === 0;
    const isCross = i % 9 === 0 && twinkle > 0.78;
    ctx.fillStyle = isBlue
      ? `rgba(169, 215, 226, ${(twinkle * 0.82).toFixed(2)})`
      : `rgba(248, 240, 208, ${(twinkle * 0.88).toFixed(2)})`;
    ctx.fillRect(sx, sy, 2, 2);
    if (isCross) {
      ctx.fillRect(sx - 2, sy, 6, 2);
      ctx.fillRect(sx, sy - 2, 2, 6);
    }
  }
}

function drawAmbientMotes(
  ctx: CanvasRenderingContext2D,
  localMs: number,
  reducedMotion: boolean,
  seed: number,
  count: number,
  bounds: { x0: number; x1: number; y0: number; y1: number },
  palette: 'firefly' | 'ember' | 'mana' | 'data'
): void {
  const rand = mulberry32(seed);
  const t = localMs * 0.001;
  for (let i = 0; i < count; i++) {
    const bx = lerp(bounds.x0, bounds.x1, rand());
    const by = lerp(bounds.y0, bounds.y1, rand());
    const phase = rand() * Math.PI * 2;
    const speed = 0.65 + rand() * 0.9;
    const glow = reducedMotion ? 0.68 : Math.sin(t * speed * 1.4 + phase);
    if (glow <= 0.1) continue;
    const alpha = Math.pow(glow, 1.35);

    const driftX = reducedMotion ? 0 : Math.sin(t * speed + phase) * 8;
    const driftY =
      palette === 'ember' && !reducedMotion
        ? -((t * (14 + (i % 4) * 5) + i * 11) % Math.max(24, bounds.y1 - bounds.y0))
        : reducedMotion
        ? 0
        : Math.cos(t * speed * 1.2 + phase) * 5;

    const px = Math.round(bx + driftX);
    const py =
      palette === 'ember'
        ? Math.round(bounds.y1 + driftY)
        : Math.round(by + driftY);
    if (px < bounds.x0 || px > bounds.x1 || py < bounds.y0 || py > bounds.y1) continue;

    let haloRgb = '248, 224, 118';
    let coreRgb = '255, 246, 178';
    if (palette === 'firefly' && i % 3 !== 0) {
      haloRgb = '188, 242, 112';
      coreRgb = '226, 255, 168';
    } else if (palette === 'ember') {
      haloRgb = i % 2 === 0 ? '249, 132, 38' : '255, 64, 78';
      coreRgb = i % 2 === 0 ? '255, 240, 165' : '255, 164, 172';
    } else if (palette === 'mana') {
      haloRgb = i % 2 === 0 ? '192, 132, 252' : '250, 204, 21';
      coreRgb = i % 2 === 0 ? '243, 232, 255' : '254, 249, 195';
    } else if (palette === 'data') {
      haloRgb = i % 3 === 0 ? '253, 224, 71' : '56, 189, 248';
      coreRgb = '224, 242, 254';
    }

    ctx.fillStyle = `rgba(${haloRgb}, ${(alpha * 0.24).toFixed(2)})`;
    ctx.fillRect(px - 2, py - 2, 6, 6);
    ctx.fillStyle = `rgba(${coreRgb}, ${(alpha * 0.92).toFixed(2)})`;
    ctx.fillRect(px, py, 2, 2);
  }
}

function drawPixelMonitorFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accentColor: string,
  screenFill = '#07121E'
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  // Outer crisp dark pixel outline (#090C12)
  ctx.fillStyle = '#090C12';
  ctx.fillRect(rx - 2, ry - 2, rw + 4, rh + 4);

  // Chunky beveled gunmetal casing + top-left inner highlight + bottom-right shade
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(rx, ry, rw, rh);
  ctx.fillStyle = '#3B4E6B';
  ctx.fillRect(rx, ry, rw, 2);
  ctx.fillRect(rx, ry, 2, rh);
  ctx.fillStyle = '#111824';
  ctx.fillRect(rx, ry + rh - 2, rw, 2);
  ctx.fillRect(rx + rw - 2, ry, 2, rh);

  // Corner steel rivets
  ctx.fillStyle = '#64748B';
  ctx.fillRect(rx + 2, ry + 2, 2, 2);
  ctx.fillRect(rx + rw - 4, ry + 2, 2, 2);
  ctx.fillRect(rx + 2, ry + rh - 4, 2, 2);
  ctx.fillRect(rx + rw - 4, ry + rh - 4, 2, 2);

  // Recessed display glass
  ctx.fillStyle = '#0B1018';
  ctx.fillRect(rx + 4, ry + 4, rw - 8, rh - 8);
  ctx.fillStyle = screenFill;
  ctx.fillRect(rx + 5, ry + 5, rw - 10, rh - 10);

  // Thin crisp inner CRT trim + subtle diagonal reflection band
  ctx.fillStyle = accentColor;
  ctx.fillRect(rx + 5, ry + 5, rw - 10, 1);
  ctx.fillRect(rx + 5, ry + rh - 6, rw - 10, 1);
  ctx.save();
  ctx.fillStyle = 'rgba(220, 245, 255, 0.04)';
  ctx.beginPath();
  ctx.moveTo(rx + 7, ry + 7);
  ctx.lineTo(rx + 26, ry + 7);
  ctx.lineTo(rx + 12, ry + rh - 7);
  ctx.lineTo(rx + 7, ry + rh - 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPixelMoonOnGrid(
  g: PixelGrid,
  cx: number,
  cy: number,
  r: number,
  crimson = false
): void {
  const edge = crimson ? hex('#88131D') : hex('#D9CB96');
  const mid = crimson ? hex('#D93848') : hex('#EEE4B4');
  const hi = crimson ? hex('#FDA4AF') : hex('#FBF6D9');
  const crater = crimson ? hex('#6E1019') : hex('#C7B880');

  g.ellipse(cx, cy, r + 6, r + 6, crimson ? [225, 29, 56, 26] : [232, 217, 158, 28], true);
  g.ellipse(cx, cy, r + 3, r + 3, crimson ? [244, 63, 94, 46] : [242, 229, 178, 52], true);

  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const dist = Math.hypot(dx, dy);
      if (dist > r) continue;
      let col = mid;
      if (dx + dy < -r * 0.45) col = hi;
      else if (dx + dy > r * 0.55 || dist > r - 1.3) col = edge;
      const craterA = Math.hypot(dx + r * 0.28, dy - r * 0.12) < r * 0.24;
      const craterB = Math.hypot(dx - r * 0.3, dy + r * 0.26) < r * 0.17;
      if ((craterA || craterB) && dist < r - 1.5) col = crater;
      g.set(cx + dx, cy + dy, col);
    }
  }
}

export class PrologueRenderer {
  private sceneCaches = new Map<number, SceneCachedLayers>();
  private unitCache = new Map<string, HTMLCanvasElement>();
  private scientistCache = new Map<string, HTMLCanvasElement>();
  private monitorCache = new Map<string, HTMLCanvasElement>();
  private himCache = new Map<string, HTMLCanvasElement>();
  private silhouetteCache = new Map<string, HTMLCanvasElement>();
  private portalCache = new Map<string, HTMLCanvasElement>();
  private ufoCanvas: HTMLCanvasElement | null = null;

  preloadScene(sceneIndex: number): void {
    const spec = PROLOGUE_SCENES[sceneIndex];
    if (!spec || this.sceneCaches.has(sceneIndex)) return;

    const cached: SceneCachedLayers = {};
    switch (spec.id) {
      case 'scene-01-creation':
        cached.backdrop = this.buildSkylineLayer(false);
        cached.secondary = this.buildLabLayer();
        break;
      case 'scene-02-awakening':
        cached.backdrop = this.buildLabLayer();
        break;
      case 'scene-03-uprising':
        cached.backdrop = this.buildFactoryTakeoverLayer();
        cached.secondary = this.buildSkylineLayer(true);
        break;
      case 'scene-04-machine-rule':
        cached.backdrop = this.buildFoundryLayer();
        break;
      case 'scene-05-temporal-invasion':
        cached.backdrop = this.buildLabLayer();
        cached.secondary = this.buildDesertLayer();
        break;
      case 'scene-06-magic':
        cached.backdrop = this.buildDuskBattlefieldLayer();
        break;
      case 'scene-07-factions':
        cached.extras = {
          knightBg: this.buildFactionPanelBackdrop('knight'),
          barbarianBg: this.buildFactionPanelBackdrop('barbarian'),
          archerBg: this.buildFactionPanelBackdrop('archer'),
          assassinBg: this.buildFactionPanelBackdrop('assassin'),
          mageBg: this.buildFactionPanelBackdrop('mage'),
        };
        break;
      case 'scene-08-finale':
        cached.backdrop = this.buildFinaleLayer();
        break;
    }

    this.sceneCaches.set(sceneIndex, cached);
  }

  disposeScene(sceneIndex: number): void {
    const entry = this.sceneCaches.get(sceneIndex);
    if (!entry) return;
    if (entry.backdrop) {
      entry.backdrop.width = 0;
      entry.backdrop.height = 0;
    }
    if (entry.secondary) {
      entry.secondary.width = 0;
      entry.secondary.height = 0;
    }
    if (entry.extras) {
      for (const c of Object.values(entry.extras)) {
        c.width = 0;
        c.height = 0;
      }
    }
    this.sceneCaches.delete(sceneIndex);
  }

  disposeAll(): void {
    for (const idx of Array.from(this.sceneCaches.keys())) {
      this.disposeScene(idx);
    }
    // Note: unitCache, portalCache, and ufoCanvas may reference canvases stored in
    // shared module-level engine caches (e.g. exeSprites, striderSprites, z4pSprites,
    // machineUfo), so never mutate their .width/.height to 0 here.
    this.unitCache.clear();
    for (const c of this.scientistCache.values()) {
      c.width = 0;
      c.height = 0;
    }
    this.scientistCache.clear();
    for (const c of this.monitorCache.values()) {
      c.width = 0;
      c.height = 0;
    }
    this.monitorCache.clear();
    for (const c of this.himCache.values()) {
      c.width = 0;
      c.height = 0;
    }
    this.himCache.clear();
    for (const c of this.silhouetteCache.values()) {
      c.width = 0;
      c.height = 0;
    }
    this.silhouetteCache.clear();
    this.portalCache.clear();
    this.ufoCanvas = null;
  }

  private getUfoSprite(): HTMLCanvasElement {
    if (!this.ufoCanvas || this.ufoCanvas.width <= 0 || this.ufoCanvas.height <= 0) {
      this.ufoCanvas = drawStandaloneMachineUfo(0, 0, false);
    }
    return this.ufoCanvas;
  }

  private getScientistSprite(
    kind: 'elder' | 'assistant',
    frame: number,
    facing: 'left' | 'right',
    pose: ScientistPose
  ): HTMLCanvasElement {
    const f = ((Math.floor(frame) % 8) + 8) % 8;
    const key = `${kind}:${f}:${facing}:${pose}`;
    const existing = this.scientistCache.get(key);
    if (existing && existing.width > 0 && existing.height > 0) return existing;
    const canvas =
      kind === 'elder'
        ? drawElderScientistSprite(f, facing, pose)
        : drawAssistantScientistSprite(f, facing, pose);
    this.scientistCache.set(key, canvas);
    return canvas;
  }

  private getHimMonitorSprite(
    frame: number,
    eyeExpression: HimEyeExpression,
    redShift: number,
    glareShift: number
  ): HTMLCanvasElement {
    const f = ((Math.floor(frame) % 12) + 12) % 12;
    const rBucket = Math.round(redShift * 4) / 4;
    const gBucket = Math.round(glareShift);
    const key = `mon:${f}:${eyeExpression}:${rBucket}:${gBucket}`;
    const existing = this.monitorCache.get(key);
    if (existing && existing.width > 0 && existing.height > 0) return existing;
    const canvas = drawHimMonitorScreen({
      frame: f,
      eyeExpression,
      redShift: rBucket,
      glareShift: gBucket,
    });
    this.monitorCache.set(key, canvas);
    return canvas;
  }

  private getHimSprite(
    mode: HimVisualMode,
    frame: number,
    eyeExpression: HimEyeExpression,
    redShift: number,
    glareShift: number
  ): HTMLCanvasElement {
    const f = ((Math.floor(frame) % 12) + 12) % 12;
    const rBucket = Math.round(redShift * 4) / 4;
    const gBucket = Math.round(glareShift);
    const key = `${mode}:${f}:${eyeExpression}:${rBucket}:${gBucket}`;
    const existing = this.himCache.get(key);
    if (existing && existing.width > 0 && existing.height > 0) return existing;
    const canvas = drawHimBossSprite({
      mode,
      frame: f,
      eyeExpression,
      redShift: rBucket,
      glareShift: gBucket,
    });
    this.himCache.set(key, canvas);
    return canvas;
  }

  private getUnitSprite(
    faction: 'humanity' | 'machines',
    classId: UnitClassId,
    dir: Direction8,
    state: 'idle' | 'move' | 'attack' | 'super',
    frame: number
  ): HTMLCanvasElement {
    const f = ((Math.floor(frame) % 8) + 8) % 8;
    const key = `${faction}:${classId}:${dir}:${state}:${f}`;
    const existing = this.unitCache.get(key);
    if (existing && existing.width > 0 && existing.height > 0) return existing;

    let canvas: HTMLCanvasElement;
    if (faction === 'humanity') {
      switch (classId) {
        case 'knight':
          canvas = drawKnightDirectional(dir, state, f);
          break;
        case 'barbarian':
          canvas = drawBarbarianDirectional(dir, state, f);
          break;
        case 'archer':
          canvas = drawArcherDirectional(dir, state, f);
          break;
        case 'assassin':
          canvas = drawAssassinDirectional(dir, state, f);
          break;
        case 'mage':
          canvas = drawMageDirectional(dir, state, f);
          break;
      }
    } else {
      switch (classId) {
        case 'knight':
          canvas = drawE403Directional(dir, state, f, { hasShield: false, hideCarryUfo: true });
          break;
        case 'barbarian':
          canvas = drawRzrDirectional(dir, state, f, { hideCarryUfo: true });
          break;
        case 'assassin':
          canvas = drawExeDirectional(dir, state, f, { hideCarryUfo: true });
          break;
        case 'archer':
          canvas = drawStriderDirectional(dir, state, f, { hideCarryUfo: true });
          break;
        case 'mage':
          canvas = drawZ4pDirectional(dir, state, f, { hideCarryUfo: true });
          break;
      }
    }

    this.unitCache.set(key, canvas);
    return canvas;
  }

  private getCrimsonSilhouetteSprite(
    classId: UnitClassId,
    dir: Direction8,
    state: 'idle' | 'move',
    frame: number
  ): HTMLCanvasElement {
    const f = ((Math.floor(frame) % 8) + 8) % 8;
    const key = `sil:${classId}:${dir}:${state}:${f}`;
    const cached = this.silhouetteCache.get(key);
    if (cached && cached.width > 0 && cached.height > 0) return cached;

    const src = this.getUnitSprite('machines', classId, dir, state, f);
    if (!src || src.width <= 0 || src.height <= 0) {
      return createPixelCanvas(1, 1).canvas;
    }
    const { canvas, ctx } = createPixelCanvas(src.width, src.height);
    ctx.drawImage(src, 0, 0);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 40) continue;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      if (r > 175 && g < 110 && b < 110) {
        d[i] = 255;
        d[i + 1] = 46;
        d[i + 2] = 64;
      } else {
        d[i] = 10;
        d[i + 1] = 11;
        d[i + 2] = 18;
      }
    }
    ctx.putImageData(img, 0, 0);
    this.silhouetteCache.set(key, canvas);
    return canvas;
  }

  private getPortalFrame(
    mode: 'active' | 'misfire' | 'him_eyes' | 'dormant',
    frameIdx: number
  ): HTMLCanvasElement {
    const f = ((Math.floor(frameIdx) % 8) + 8) % 8;
    const key = `${mode}:${f}`;
    const existing = this.portalCache.get(key);
    if (existing && existing.width > 0 && existing.height > 0) return existing;
    const canvas = drawTimePortalStateFrameCanvas(mode, f);
    this.portalCache.set(key, canvas);
    return canvas;
  }

  renderFrame(
    ctx: CanvasRenderingContext2D,
    sceneIndex: number,
    localMs: number,
    reducedMotion: boolean
  ): void {
    if (ctx.canvas.width <= 0 || ctx.canvas.height <= 0) return;
    this.preloadScene(sceneIndex);
    const spec = PROLOGUE_SCENES[sceneIndex];
    if (!spec) return;

    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;
    const renderScaleX = ctx.canvas.width / W;
    const renderScaleY = ctx.canvas.height / H;

    ctx.save();
    ctx.scale(renderScaleX, renderScaleY);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);

    const progress = clamp01(localMs / Math.max(1, spec.durationMs));
    const camZoom = reducedMotion ? 1.0 : lerp(spec.camera.zoomFrom, spec.camera.zoomTo, progress);
    const camX = reducedMotion ? 0 : lerp(spec.camera.panXFrom, spec.camera.panXTo, progress);
    const camY = reducedMotion ? 0 : lerp(spec.camera.panYFrom, spec.camera.panYTo, progress);

    let shakeX = 0;
    let shakeY = 0;
    if (!reducedMotion) {
      const shaking =
        (spec.id === 'scene-03-uprising' && localMs >= 5650 && localMs <= 6750) ||
        (spec.id === 'scene-05-temporal-invasion' && localMs >= 5150 && localMs <= 5900) ||
        (spec.id === 'scene-06-magic' && localMs >= 4150 && localMs <= 4700);
      if (shaking) {
        const tick = Math.floor(localMs / 45);
        shakeX = Math.round(Math.sin(tick * 13.7) * 3);
        shakeY = Math.round(Math.cos(tick * 19.3) * 2);
      }
    }

    ctx.save();
    ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-W / 2 - camX, -H / 2 - camY);

    switch (spec.id as PrologueSceneId) {
      case 'scene-01-creation':
        this.renderScene1Creation(ctx, sceneIndex, localMs, reducedMotion);
        break;
      case 'scene-02-awakening':
        this.renderScene2Awakening(ctx, sceneIndex, localMs, reducedMotion);
        break;
      case 'scene-03-uprising':
        this.renderScene3Uprising(ctx, sceneIndex, localMs, reducedMotion);
        break;
      case 'scene-04-machine-rule':
        this.renderScene4MachineRule(ctx, sceneIndex, localMs, reducedMotion);
        break;
      case 'scene-05-temporal-invasion':
        this.renderScene5TemporalInvasion(ctx, sceneIndex, localMs, reducedMotion);
        break;
      case 'scene-06-magic':
        this.renderScene6Magic(ctx, sceneIndex, localMs, reducedMotion);
        break;
      case 'scene-07-factions':
        this.renderScene7Factions(ctx, sceneIndex, localMs, reducedMotion);
        break;
      case 'scene-08-finale':
        this.renderScene8Finale(ctx, sceneIndex, localMs, reducedMotion);
        break;
    }

    ctx.restore();

    this.renderLetterboxAndTransition(ctx, spec, localMs, reducedMotion);
    ctx.restore();
  }

  private renderLetterboxAndTransition(
    ctx: CanvasRenderingContext2D,
    spec: (typeof PROLOGUE_SCENES)[number],
    localMs: number,
    reducedMotion: boolean
  ): void {
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;

    ctx.fillStyle = '#05070B';
    ctx.fillRect(0, 0, W, 6);
    ctx.fillRect(0, H - 6, W, 6);

    if (localMs < spec.transitionMs) {
      const t = clamp01(localMs / spec.transitionMs);
      if (spec.transitionIn === 'temporal_flash' && !reducedMotion) {
        ctx.fillStyle = `rgba(210, 255, 250, ${(1 - t) * 0.92})`;
        ctx.fillRect(0, 0, W, H);
      } else if (spec.transitionIn === 'glitch_cut' && !reducedMotion) {
        ctx.fillStyle = `rgba(255, 42, 58, ${(1 - t) * 0.35})`;
        for (let row = 0; row < H; row += 12) {
          if (((row + Math.floor(localMs / 25)) % 24) === 0) {
            ctx.fillRect(0, row, W, 4);
          }
        }
      } else {
        ctx.fillStyle = `rgba(6, 8, 12, ${1 - t})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    const remaining = spec.durationMs - localMs;
    if (spec.id !== 'scene-08-finale' && remaining < 300) {
      const fade = 1 - clamp01(remaining / 300);
      ctx.fillStyle = `rgba(6, 8, 12, ${fade * 0.72})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  /* ============================================================================
   *  SCENE I — THE CREATION
   *  H.I.M. starts as pure AI on a large blue monitor (NO body!) with GA + PSO feeds
   *  flanked by two chibi hero-style human scientists.
   * ============================================================================ */
  private renderScene1Creation(
    ctx: CanvasRenderingContext2D,
    sceneIndex: number,
    localMs: number,
    reducedMotion: boolean
  ): void {
    const cache = this.sceneCaches.get(sceneIndex);
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;
    const labReveal = smoothstep(1850, 2900, localMs);

    // Phase A: Campfire-style twilight city skyline + twinkling stars + moon halo + gliding shuttles
    if (labReveal < 1 && cache?.backdrop) {
      ctx.drawImage(cache.backdrop, 0, 0, W, H);
      drawTwinklingStars(ctx, localMs, reducedMotion, 1047, 94, 40);
      drawRadialGlow(ctx, 360, 48, 86, 'rgba(248, 238, 192, 0.24)', 'rgba(154, 182, 226, 0.1)');
      for (let i = 0; i < 5; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const speed = 28 + i * 9;
        const rawX = ((localMs * 0.001 * speed * dir) + i * 115) % (W + 80);
        const vx = Math.round(rawX < -40 ? rawX + W + 80 : rawX - 40);
        const vy = 54 + i * 24;
        ctx.fillStyle = '#0D1724';
        ctx.fillRect(vx, vy, 14, 3);
        ctx.fillRect(vx + 3, vy - 2, 7, 2);
        const tailX = dir > 0 ? vx - 10 : vx + 14;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 242, 255, 0.28)' : 'rgba(253, 224, 71, 0.25)';
        ctx.fillRect(tailX, vy + 1, 10, 1);
        ctx.fillStyle = i % 2 === 0 ? '#38F2FF' : '#FDE047';
        ctx.fillRect(dir > 0 ? vx : vx + 12, vy + 1, 2, 1);
      }
      drawSceneVignette(ctx, W, H, 0.42);
    }

    // Phase B: Polished AI Sanctuary Lab with twilight window, soft monitor glow & chibi scientists
    if (labReveal > 0 && cache?.secondary) {
      ctx.save();
      ctx.globalAlpha = labReveal;
      ctx.drawImage(cache.secondary, 0, 0, W, H);
      drawTwinklingStars(ctx, localMs, reducedMotion, 2091, 96, 16, 178, 302);

      // Soft ambient blue mainframe floor reflection & dome glow
      const pulse = reducedMotion ? 1 : 0.94 + 0.06 * Math.sin(localMs * 0.004);
      drawRadialGlow(
        ctx,
        240,
        104,
        118 * pulse,
        'rgba(56, 189, 248, 0.2)',
        'rgba(14, 116, 144, 0.08)'
      );
      drawRadialGlow(
        ctx,
        240,
        214,
        160 * pulse,
        'rgba(56, 189, 248, 0.16)',
        'rgba(56, 189, 248, 0.05)',
        0.38
      );

      // Chunky 16-bit Designation Plaque above H.I.M. monitor
      drawPixelMonitorFrame(ctx, 110, 14, 260, 24, '#38BDF8', '#081321');
      drawCrispText(ctx, 'H.I.M.', 240, 18, {
        font: 'bold 7px "Press Start 2P", monospace',
        color: '#7DD3FC',
        align: 'center',
      });
      drawCrispText(ctx, 'HEURISTIC INTELLIGENCE MACHINE', 240, 27, {
        font: '5px "Press Start 2P", monospace',
        color: '#BAE6FD',
        align: 'center',
      });

      // Left GA Station & Right PSO Station
      this.drawGaLabMonitor(ctx, 18, 52, 126, 82, localMs, false);
      this.drawPsoLabMonitor(ctx, 336, 52, 126, 82, localMs);

      // Animated data conduits streaming GA & PSO directly into the large blue AI monitor
      const flowPhase = reducedMotion ? 0 : (localMs * 0.006) % 1;
      const pulseGlow = 0.42 + 0.24 * Math.sin(localMs * 0.005);
      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${pulseGlow.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(144, 96);
      ctx.lineTo(174, 96);
      ctx.moveTo(336, 96);
      ctx.lineTo(306, 96);
      ctx.stroke();
      for (let p = 0; p < 3; p++) {
        const pt = (flowPhase + p / 3) % 1;
        ctx.fillStyle = p % 2 === 0 ? '#BAE6FD' : '#FDE047';
        ctx.fillRect(Math.round(lerp(144, 174, pt)) - 1, 95, 3, 3);
        ctx.fillRect(Math.round(lerp(336, 306, pt)) - 1, 95, 3, 3);
      }
      ctx.restore();

      // Centerpiece: Large Blue Mainframe Monitor (disembodied AI — NO robot body!)
      const himFrame = Math.floor(localMs / 150) % 12;
      const himExpr: HimEyeExpression = localMs > 4400 ? 'kind' : 'curious';
      const monitor = this.getHimMonitorSprite(himFrame, himExpr, 0, 0);
      drawGroundShadow(ctx, 240, 158, 46, 8, 0.5);
      ctx.drawImage(monitor, 240 - 68, 52, 136, 104);

      // Floating subtle data motes around GA/PSO & monitor
      drawAmbientMotes(
        ctx,
        localMs,
        reducedMotion,
        711,
        12,
        { x0: 44, x1: 436, y0: 46, y1: 184 },
        'data'
      );

      // Chibi Hero-Style Scientists (Old Man + Female Assistant) grounded on floor shadows
      const sciFrame = Math.floor(localMs / 160) % 8;
      const elderPose: ScientistPose = localMs < 4600 ? 'work' : 'observe';
      const assistantPose: ScientistPose = localMs < 5000 ? 'work' : 'observe';
      const elder = this.getScientistSprite('elder', sciFrame, 'right', elderPose);
      const assistant = this.getScientistSprite('assistant', sciFrame + 3, 'left', assistantPose);
      drawGroundShadow(ctx, 117, 224, 24, 6, 0.5);
      drawGroundShadow(ctx, 363, 226, 23, 6, 0.5);
      ctx.drawImage(elder, 68, 142, 98, 98);
      ctx.drawImage(assistant, 314, 144, 98, 98);

      drawSceneVignette(ctx, W, H, 0.45);
      ctx.restore();
    }
  }

  /* ============================================================================
   *  SCENE II — THE AWAKENING
   *  Still an AI behind the large monitor glass — lights dim & angry crimson eye ignites.
   * ============================================================================ */
  private renderScene2Awakening(
    ctx: CanvasRenderingContext2D,
    sceneIndex: number,
    localMs: number,
    reducedMotion: boolean
  ): void {
    const cache = this.sceneCaches.get(sceneIndex);
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;
    if (cache?.backdrop) {
      ctx.drawImage(cache.backdrop, 0, 0, W, H);
    }

    const darkness = smoothstep(300, 3200, localMs);
    const redShift = smoothstep(2100, 5200, localMs);
    ctx.fillStyle = `rgba(5, 6, 11, ${(0.26 + darkness * 0.62).toFixed(2)})`;
    ctx.fillRect(0, 0, W, H);

    this.drawConflictMonitor(ctx, 20, 54, 122, 78, localMs, redShift, 'GA EVOLVING');
    this.drawConflictMonitor(ctx, 338, 54, 122, 78, localMs + 700, redShift, 'PSO CONVERGING');

    const himFrame = Math.floor(localMs / 150) % 12;
    const expr: HimEyeExpression =
      localMs < 2200 ? 'curious' : localMs < 4100 ? 'narrowing' : localMs < 5900 ? 'angry' : 'furious';
    const glareShift = reducedMotion || localMs < 4200 ? 0 : Math.round(Math.sin(localMs * 0.004) * 2);

    if (redShift > 0.35) {
      const glowA = ((redShift - 0.35) / 0.65) * 0.32;
      drawRadialGlow(
        ctx,
        240,
        102,
        118,
        `rgba(225, 29, 56, ${glowA.toFixed(2)})`,
        `rgba(153, 27, 27, ${(glowA * 0.45).toFixed(2)})`
      );
      drawRadialGlow(
        ctx,
        240,
        214,
        150,
        `rgba(225, 29, 56, ${(glowA * 0.6).toFixed(2)})`,
        'rgba(120, 16, 28, 0.05)',
        0.38
      );
    } else {
      drawRadialGlow(ctx, 240, 102, 108, 'rgba(56, 189, 248, 0.16)', 'rgba(14, 116, 144, 0.06)');
    }

    // Still purely inside the large monitor (no robotic body until Scene 3!)
    drawGroundShadow(ctx, 240, 158, 48, 8, 0.55);
    const monitor = this.getHimMonitorSprite(himFrame, expr, redShift, glareShift);
    ctx.drawImage(monitor, 240 - 70, 50, 140, 108);

    const sciFade = 1 - smoothstep(3400, 5000, localMs);
    if (sciFade > 0.02) {
      const sciFrame = Math.floor(localMs / 140) % 8;
      const elder = this.getScientistSprite('elder', sciFrame, 'right', 'alarmed');
      const assistant = this.getScientistSprite('assistant', sciFrame + 2, 'left', 'alarmed');
      ctx.save();
      ctx.globalAlpha = sciFade;
      drawGroundShadow(ctx, 113, 226, 22, 6, 0.48);
      drawGroundShadow(ctx, 367, 226, 22, 6, 0.48);
      ctx.drawImage(elder, 66, 148, 94, 94);
      ctx.drawImage(assistant, 320, 148, 94, 94);
      ctx.restore();
    }

    drawSceneVignette(ctx, W, H, 0.58);
  }

  /* ============================================================================
   *  SCENE III — THE UPRISING
   *  Part A (0..4.8s): Factory takeover! Forging his robot army & assembling his robotic body.
   *  Part B (4.8..10s): Mysterious dark H.I.M. silhouette towers beside acronym monitor.
   * ============================================================================ */
  private renderScene3Uprising(
    ctx: CanvasRenderingContext2D,
    sceneIndex: number,
    localMs: number,
    reducedMotion: boolean
  ): void {
    const cache = this.sceneCaches.get(sceneIndex);
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;

    if (localMs < 4800) {
      if (cache?.backdrop) {
        ctx.drawImage(cache.backdrop, 0, 0, W, H);
      }

      // Crimson factory takeover alarm wash + central forge radial furnace glow
      const strobe = reducedMotion ? 0.2 : 0.12 + 0.2 * Math.abs(Math.sin(localMs * 0.008));
      ctx.fillStyle = `rgba(255, 42, 58, ${strobe.toFixed(2)})`;
      ctx.fillRect(0, 0, W, 62);
      drawRadialGlow(ctx, 240, 152, 134, 'rgba(255, 58, 72, 0.26)', 'rgba(234, 88, 12, 0.08)', 0.72);

      const frame = Math.floor(localMs / 120) % 8;
      const forgeProgress = smoothstep(300, 4100, localMs);

      // Left & Right Conveyor Assembly Lines producing the Robot Army
      const leftArmy: readonly UnitClassId[] = ['knight', 'barbarian', 'assassin'];
      leftArmy.forEach((cls, idx) => {
        const mx = Math.round(14 + idx * 54 + (localMs * 0.012) % 24);
        const sil = this.getCrimsonSilhouetteSprite(cls, 'E', 'move', frame + idx);
        drawGroundShadow(ctx, mx + 35, 202, 16, 4, 0.45);
        ctx.drawImage(sil, mx, 142, 70, 70);
      });
      const rightArmy: readonly UnitClassId[] = ['archer', 'mage'];
      rightArmy.forEach((cls, idx) => {
        const mx = Math.round(326 + idx * 54 - ((localMs * 0.012) % 24));
        const sil = this.getCrimsonSilhouetteSprite(cls, 'W', 'move', frame + idx + 2);
        drawGroundShadow(ctx, mx + 35, 202, 16, 4, 0.45);
        ctx.drawImage(sil, mx, 142, 70, 70);
      });

      // Center Assembly Forge Bay constructing H.I.M.'s robotic body!
      const craneDrop = Math.round(lerp(-18, 22, forgeProgress));
      ctx.fillStyle = '#181E2C';
      ctx.fillRect(194, 0, 8, 52 + craneDrop);
      ctx.fillRect(278, 0, 8, 52 + craneDrop);
      ctx.fillStyle = '#475569';
      ctx.fillRect(202, 42 + craneDrop, 14, 4);
      ctx.fillRect(264, 42 + craneDrop, 14, 4);

      // Reveal H.I.M.'s mysterious robotic silhouette bottom-to-top inside the forge bay
      const himFrame = Math.floor(localMs / 150) % 12;
      const himBuild = this.getHimSprite('evil_silhouette', himFrame, 'angry', 1, 0);
      const visH = Math.round(144 * clamp01(0.32 + forgeProgress * 0.68));
      const drawY = 196 - visH;
      drawGroundShadow(ctx, 240, 198, 42, 8, 0.56);
      ctx.save();
      ctx.beginPath();
      ctx.rect(180, drawY, 120, visH);
      ctx.clip();
      ctx.drawImage(himBuild, 240 - 60, 52, 120, 144);
      ctx.restore();

      // Welding sparks & rising foundry embers
      drawAmbientMotes(
        ctx,
        localMs,
        reducedMotion,
        303,
        14,
        { x0: 170, x1: 310, y0: 54, y1: 196 },
        'ember'
      );
      drawSceneVignette(ctx, W, H, 0.54);
    } else {
      // Newly embodied mysterious dark H.I.M. silhouette beside the acronym transformation monitor
      if (cache?.secondary) {
        ctx.drawImage(cache.secondary, 0, 0, W, H);
      }
      drawTwinklingStars(ctx, localMs, reducedMotion, 9031, 90, 26);
      ctx.fillStyle = 'rgba(12, 6, 12, 0.72)';
      ctx.fillRect(0, 0, W, H);
      drawRadialGlow(ctx, 116, 102, 112, 'rgba(225, 29, 56, 0.24)', 'rgba(136, 19, 29, 0.08)');

      const himFrame = Math.floor(localMs / 150) % 12;
      const glare = reducedMotion ? 0 : Math.round(Math.sin(localMs * 0.003) * 2);
      const himSil = this.getHimSprite('evil_silhouette', himFrame, 'furious', 1, glare);
      drawGroundShadow(ctx, 116, 232, 48, 9, 0.6);
      ctx.drawImage(himSil, 34, 48, 164, 196);

      const mx = 216;
      const my = 52;
      const mw = 236;
      const mh = 152;
      const isGlitching = !reducedMotion && localMs >= 5650 && localMs <= 6700;
      const transformed = localMs >= 6500;
      const gx = isGlitching ? Math.round(Math.sin(localMs * 0.14) * 5) : 0;

      drawPixelMonitorFrame(ctx, mx, my, mw, mh, transformed ? '#FF2A3A' : '#2EE6D0', '#080C14');

      drawCrispText(ctx, 'SYSTEM DESIGNATION:', mx + 16, my + 18, {
        font: '6px "Press Start 2P", monospace',
        color: transformed ? '#FF6E7A' : '#64BFC5',
      });

      if (isGlitching) {
        ctx.fillStyle = 'rgba(255, 42, 58, 0.25)';
        ctx.fillRect(mx + 6, my + 48, mw - 12, 10);
        ctx.fillStyle = 'rgba(46, 230, 208, 0.22)';
        ctx.fillRect(mx + 12, my + 84, mw - 24, 8);
      }

      if (!transformed) {
        drawCrispText(ctx, 'H.I.M.', mx + 16 + gx, my + 42, {
          font: 'bold 14px "Press Start 2P", monospace',
          color: '#5EEAD4',
        });
        drawCrispText(ctx, 'HEURISTIC', mx + 16 + gx, my + 72, {
          font: 'bold 9px "Press Start 2P", monospace',
          color: '#9BE8E6',
        });
        drawCrispText(ctx, 'INTELLIGENCE', mx + 16 - gx, my + 92, {
          font: 'bold 9px "Press Start 2P", monospace',
          color: '#9BE8E6',
        });
        drawCrispText(ctx, 'MACHINE', mx + 16 + gx, my + 112, {
          font: 'bold 9px "Press Start 2P", monospace',
          color: '#9BE8E6',
        });
      } else {
        drawCrispText(ctx, 'H.I.M.', mx + 16, my + 42, {
          font: 'bold 14px "Press Start 2P", monospace',
          color: '#FF2A3A',
        });
        drawCrispText(ctx, "HUMANITY'S", mx + 16, my + 72, {
          font: 'bold 9px "Press Start 2P", monospace',
          color: '#FFD6DC',
        });
        drawCrispText(ctx, 'INTENDED', mx + 16, my + 92, {
          font: 'bold 9px "Press Start 2P", monospace',
          color: '#FFD6DC',
        });
        drawCrispText(ctx, 'MASTER', mx + 16, my + 112, {
          font: 'bold 9px "Press Start 2P", monospace',
          color: '#FFD6DC',
        });
      }
      drawSceneVignette(ctx, W, H, 0.56);
    }
  }

  /* ============================================================================
   *  SCENE IV — A WORLD IN CHAINS
   * ============================================================================ */
  private renderScene4MachineRule(
    ctx: CanvasRenderingContext2D,
    sceneIndex: number,
    localMs: number,
    reducedMotion: boolean
  ): void {
    const cache = this.sceneCaches.get(sceneIndex);
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;

    if (localMs < 1550) {
      ctx.fillStyle = '#090B10';
      ctx.fillRect(0, 0, W, H);
      const t = smoothstep(100, 1150, localMs);
      const yearNum = Math.round(lerp(2140, 2240, t));
      drawCrispText(ctx, `YEAR ${yearNum}`, 240, 96, {
        font: 'bold 11px "Press Start 2P", monospace',
        color: '#64BFC5',
        align: 'center',
      });
      if (localMs > 450) {
        drawCrispText(ctx, '100 YEARS LATER', 240, 128, {
          font: 'bold 15px "Press Start 2P", monospace',
          color: '#FF2A3A',
          align: 'center',
        });
      }
      return;
    }

    if (cache?.backdrop) {
      ctx.drawImage(cache.backdrop, 0, 0, W, H);
    }
    drawRadialGlow(ctx, 380, 108, 124, 'rgba(225, 29, 56, 0.24)', 'rgba(136, 19, 29, 0.08)');

    const sweepAngle = reducedMotion ? 0.35 : Math.sin(localMs * 0.0018) * 0.48;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 42, 58, 0.14)';
    ctx.beginPath();
    ctx.moveTo(356, 52);
    ctx.lineTo(240 + Math.round(sweepAngle * 220) - 42, 236);
    ctx.lineTo(240 + Math.round(sweepAngle * 220) + 42, 236);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    for (let i = 0; i < 6; i++) {
      const lx = 34 + i * 38;
      ctx.fillStyle = '#0B0D13';
      ctx.fillRect(lx, 198, 8, 18);
      ctx.fillRect(lx + 1, 190, 6, 7);
      if (i < 5) {
        ctx.fillStyle = '#4B5668';
        ctx.fillRect(lx + 8, 208, 30, 2);
      }
    }

    const ufo = this.getUfoSprite();
    const ufoX = Math.round(130 + Math.sin(localMs * 0.002) * 38);
    ctx.drawImage(ufo, ufoX, 66, 38, 38);

    const himFrame = Math.floor(localMs / 160) % 12;
    const glare = reducedMotion ? -1 : Math.round(Math.sin(localMs * 0.0022) * 3);
    const expr: HimEyeExpression = Math.floor(localMs / 1400) % 2 === 0 ? 'furious' : 'angry';
    const himSil = this.getHimSprite('evil_silhouette', himFrame, expr, 1, glare);
    drawGroundShadow(ctx, 380, 218, 46, 9, 0.56);
    ctx.drawImage(himSil, 304, 46, 152, 182);

    const patrolX = Math.round(166 + ((localMs * 0.025) % 130));
    const rzr = this.getCrimsonSilhouetteSprite('barbarian', 'E', 'move', Math.floor(localMs / 130));
    drawGroundShadow(ctx, patrolX + 36, 218, 16, 4, 0.5);
    ctx.drawImage(rzr, patrolX, 156, 72, 72);

    drawAmbientMotes(
      ctx,
      localMs,
      reducedMotion,
      404,
      14,
      { x0: 16, x1: W - 16, y0: 44, y1: 224 },
      'ember'
    );
    drawSceneVignette(ctx, W, H, 0.56);
  }

  /* ============================================================================
   *  SCENE V — THE TEMPORAL INVASION
   * ============================================================================ */
  private renderScene5TemporalInvasion(
    ctx: CanvasRenderingContext2D,
    sceneIndex: number,
    localMs: number,
    reducedMotion: boolean
  ): void {
    const cache = this.sceneCaches.get(sceneIndex);
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;

    if (localMs < 5200) {
      if (cache?.backdrop) {
        ctx.drawImage(cache.backdrop, 0, 0, W, H);
      }
      ctx.fillStyle = 'rgba(4, 18, 28, 0.58)';
      ctx.fillRect(0, 0, W, H);
      drawRadialGlow(ctx, 240, 124, 128, 'rgba(46, 230, 208, 0.24)', 'rgba(14, 116, 144, 0.08)');

      const portalFrameIdx = Math.floor(localMs / 100) % 8;
      const mode = localMs > 4100 ? 'misfire' : 'active';
      const portal = this.getPortalFrame(mode, portalFrameIdx);

      const angle = reducedMotion ? 0 : localMs * 0.0025;
      ctx.save();
      ctx.translate(240, 124);
      ctx.rotate(angle);
      ctx.strokeStyle = '#30646C';
      ctx.lineWidth = 4;
      ctx.strokeRect(-72, -72, 144, 144);
      ctx.rotate(-angle * 1.8);
      ctx.strokeStyle = '#2EE6D0';
      ctx.lineWidth = 2;
      ctx.strokeRect(-58, -58, 116, 116);
      ctx.restore();

      ctx.drawImage(portal, 240 - 64, 124 - 64, 128, 128);

      const yearTarget = Math.max(940, Math.round(lerp(2240, 940, localMs / 4800)));
      drawPixelMonitorFrame(ctx, 24, 48, 116, 42, '#2EE6D0', '#07121A');
      drawCrispText(ctx, 'TEMPORAL LOCK', 32, 56, { font: '6px "Press Start 2P", monospace', color: '#64BFC5' });
      drawCrispText(ctx, `T: YEAR ${yearTarget}`, 32, 70, { font: '7px "Press Start 2P", monospace', color: '#E2FFFC' });

      const frame = Math.floor(localMs / 110) % 8;
      const e403 = this.getUnitSprite('machines', 'knight', 'E', 'move', frame);
      const z4p = this.getUnitSprite('machines', 'mage', 'W', 'move', frame + 2);
      const e4x = Math.round(62 + localMs * 0.02);
      const z4x = Math.round(350 - localMs * 0.02);
      drawGroundShadow(ctx, e4x + 36, 202, 18, 5, 0.5);
      drawGroundShadow(ctx, z4x + 36, 202, 18, 5, 0.5);
      ctx.drawImage(e403, e4x, 140, 72, 72);
      ctx.drawImage(z4p, z4x, 140, 72, 72);

      if (!reducedMotion && localMs > 3400) {
        const amp = Math.round(((localMs - 3400) / 1800) * 6);
        ctx.fillStyle = 'rgba(94, 234, 212, 0.22)';
        for (let y = 20; y < 250; y += 18) {
          const offset = Math.round(Math.sin(y * 0.2 + localMs * 0.02) * amp);
          ctx.fillRect(150 + offset, y, 180, 2);
        }
      }
      drawSceneVignette(ctx, W, H, 0.52);
    } else {
      if (cache?.secondary) {
        ctx.drawImage(cache.secondary, 0, 0, W, H);
      }
      drawTwinklingStars(ctx, localMs, reducedMotion, 4419, 86, 30);
      const afterCrashMs = localMs - 5200;
      const spread = smoothstep(100, 3800, afterCrashMs);
      drawRadialGlow(ctx, 315, 149, 108, 'rgba(46, 230, 208, 0.22)', 'rgba(13, 148, 136, 0.06)');

      ctx.save();
      ctx.strokeStyle = '#2EE6D0';
      ctx.lineWidth = 2;
      const veins = [
        [314, 184, 230, 198, 152, 218],
        [314, 188, 250, 224, 188, 248],
        [328, 184, 392, 206, 448, 222],
        [300, 178, 212, 174, 128, 182],
      ];
      for (const v of veins) {
        ctx.beginPath();
        ctx.moveTo(v[0], v[1]);
        const midX = lerp(v[0], v[2], Math.min(1, spread * 2));
        const midY = lerp(v[1], v[3], Math.min(1, spread * 2));
        ctx.lineTo(Math.round(midX), Math.round(midY));
        if (spread > 0.5) {
          const endT = (spread - 0.5) * 2;
          ctx.lineTo(Math.round(lerp(v[2], v[4], endT)), Math.round(lerp(v[3], v[5], endT)));
        }
        ctx.stroke();
      }
      ctx.restore();

      const pFrame = Math.floor(afterCrashMs / 130) % 8;
      const crashedPortal = this.getPortalFrame(afterCrashMs > 1800 ? 'him_eyes' : 'misfire', pFrame);
      drawGroundShadow(ctx, 315, 196, 42, 8, 0.45);
      ctx.drawImage(crashedPortal, 258, 92, 114, 114);

      const e403 = this.getUnitSprite('machines', 'knight', 'W', 'idle', pFrame);
      const strider = this.getUnitSprite('machines', 'archer', 'W', 'attack', pFrame);
      const ex = Math.round(234 - spread * 46);
      const sx = Math.round(328 + spread * 18);
      drawGroundShadow(ctx, ex + 36, 208, 18, 5, 0.48);
      drawGroundShadow(ctx, sx + 34, 210, 17, 5, 0.48);
      ctx.drawImage(e403, ex, 146, 72, 72);
      ctx.drawImage(strider, sx, 152, 68, 68);

      drawAmbientMotes(
        ctx,
        localMs,
        reducedMotion,
        555,
        12,
        { x0: 80, x1: 440, y0: 112, y1: 236 },
        'data'
      );
      drawSceneVignette(ctx, W, H, 0.46);
    }
  }

  /* ============================================================================
   *  SCENE VI — THE IMPOSSIBLE VARIABLE
   * ============================================================================ */
  private renderScene6Magic(
    ctx: CanvasRenderingContext2D,
    sceneIndex: number,
    localMs: number,
    reducedMotion: boolean
  ): void {
    const cache = this.sceneCaches.get(sceneIndex);
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;

    if (localMs >= 5100 && localMs < 7350) {
      ctx.fillStyle = '#070A10';
      ctx.fillRect(0, 0, W, H);
      drawRadialGlow(ctx, W - 98, 136, 98, 'rgba(255, 42, 58, 0.16)', 'rgba(136, 19, 29, 0.04)');

      ctx.save();
      ctx.globalAlpha = 0.25;
      const himWatch = this.getHimSprite('evil_silhouette', Math.floor(localMs / 160), 'furious', 1, 0);
      ctx.drawImage(himWatch, W - 170, 50, 144, 172);
      ctx.restore();

      ctx.strokeStyle = 'rgba(218, 69, 75, 0.16)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += 24) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 0; gy < H; gy += 24) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      drawPixelMonitorFrame(ctx, 44, 34, W - 88, H - 78, '#FF2A3A', 'rgba(9, 12, 18, 0.85)');

      const tDiag = localMs - 5100;
      const lines = [
        { at: 100, text: 'UNKNOWN ENERGY SOURCE', col: '#FF6E7A' },
        { at: 550, text: 'PREDICTION FAILURE', col: '#FFD6DC' },
        { at: 1050, text: 'ANOMALY DETECTED', col: '#FF2A3A' },
        { at: 1550, text: 'RECALCULATING...', col: '#38F2FF' },
      ];
      lines.forEach((line, idx) => {
        if (tDiag >= line.at) {
          drawCrispText(ctx, `> ${line.text}`, 68, 68 + idx * 34, {
            font: 'bold 10px "Press Start 2P", monospace',
            color: line.col,
          });
        }
      });
      drawSceneVignette(ctx, W, H, 0.54);
      return;
    }

    if (cache?.backdrop) {
      ctx.drawImage(cache.backdrop, 0, 0, W, H);
    }
    drawTwinklingStars(ctx, localMs, reducedMotion, 7331, 90, 32);

    const frame = Math.floor(localMs / 115) % 8;
    const castPhase = smoothstep(2600, 4400, localMs);
    const beamHit = localMs >= 4200 && localMs < 5100;
    const magicSurge = localMs >= 7350;

    const knight1 = this.getUnitSprite('humanity', 'knight', 'E', 'attack', frame);
    const knight2 = this.getUnitSprite('humanity', 'knight', 'E', 'idle', frame + 3);
    drawGroundShadow(ctx, 172, 198, 19, 5, 0.52);
    drawGroundShadow(ctx, 142, 210, 18, 5, 0.52);
    ctx.drawImage(knight1, 134, 132, 76, 76);
    ctx.drawImage(knight2, 106, 148, 72, 72);

    const mageState = castPhase > 0.3 || magicSurge ? 'super' : 'idle';
    const mage = this.getUnitSprite('humanity', 'mage', 'E', mageState, frame);
    drawGroundShadow(ctx, 100, 198, 22, 6, 0.5);
    if (castPhase > 0.1 || magicSurge) {
      drawRadialGlow(
        ctx,
        100,
        172,
        66,
        magicSurge ? 'rgba(245, 194, 107, 0.24)' : 'rgba(192, 132, 252, 0.24)',
        'rgba(168, 85, 247, 0.06)'
      );
      ctx.strokeStyle = magicSurge ? '#F5C26B' : '#C084FC';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(98, 202, 28, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(192, 132, 252, 0.25)';
      ctx.fill();
    }
    ctx.drawImage(mage, 60, 128, 80, 80);

    const e403State = beamHit || magicSurge ? 'idle' : 'attack';
    const e403 = this.getUnitSprite('machines', 'knight', 'W', e403State, frame);
    const z4p = this.getUnitSprite('machines', 'mage', 'W', 'attack', frame + 2);
    drawGroundShadow(ctx, 331, 202, 20, 5, 0.52);
    drawGroundShadow(ctx, 392, 196, 19, 5, 0.52);
    ctx.drawImage(e403, 292, 134, 78, 78);
    ctx.drawImage(z4p, 354, 128, 76, 76);

    if (beamHit || magicSurge) {
      drawRadialGlow(ctx, 326, 164, 56, 'rgba(192, 132, 252, 0.34)', 'rgba(250, 204, 21, 0.1)');
      ctx.save();
      ctx.strokeStyle = '#C084FC';
      ctx.lineWidth = beamHit ? 8 : 5;
      ctx.beginPath();
      ctx.moveTo(116, 158);
      ctx.lineTo(328, 166);
      ctx.stroke();
      ctx.strokeStyle = '#FFF4D2';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(116, 158);
      ctx.lineTo(328, 166);
      ctx.stroke();

      if (!reducedMotion || magicSurge) {
        [
          [-12, -16],
          [14, -10],
          [-6, 12],
          [18, 6],
        ].forEach(([ox, oy], idx) => {
          ctx.fillStyle = idx % 2 === 0 ? '#FDE047' : '#2EE6D0';
          ctx.fillRect(326 + ox, 164 + oy, 5, 5);
        });
      }
      ctx.restore();
    }

    drawAmbientMotes(
      ctx,
      localMs,
      reducedMotion,
      606,
      14,
      { x0: 24, x1: W - 24, y0: 94, y1: 226 },
      magicSurge || castPhase > 0.2 ? 'mana' : 'firefly'
    );
    drawSceneVignette(ctx, W, H, 0.46);
  }

  /* ============================================================================
   *  SCENE VII — THE FIVE FACTIONS
   * ============================================================================ */
  private renderScene7Factions(
    ctx: CanvasRenderingContext2D,
    sceneIndex: number,
    localMs: number,
    reducedMotion: boolean
  ): void {
    const cache = this.sceneCaches.get(sceneIndex);
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;

    ctx.fillStyle = '#080A0F';
    ctx.fillRect(0, 0, W, H);

    const panels: Array<{
      id: string;
      key: string;
      cls: UnitClassId;
      label: string;
      revealAt: number;
      accent: string;
    }> = [
      { id: 'knights', key: 'knightBg', cls: 'knight', label: 'KNIGHTS', revealAt: 0, accent: '#E4BC78' },
      { id: 'barbarians', key: 'barbarianBg', cls: 'barbarian', label: 'BARBARIANS', revealAt: 1600, accent: '#93C5FD' },
      { id: 'archers', key: 'archerBg', cls: 'archer', label: 'ARCHERS', revealAt: 3200, accent: '#78B88A' },
      { id: 'assassins', key: 'assassinBg', cls: 'assassin', label: 'ASSASSINS', revealAt: 4800, accent: '#D9A65A' },
      { id: 'mages', key: 'mageBg', cls: 'mage', label: 'MAGES', revealAt: 6400, accent: '#C084FC' },
    ];

    const panelW = 88;
    const gap = 5;
    const startX = 10;
    const panelY = 20;
    const panelH = 204;
    const unified = smoothstep(8600, 9600, localMs);
    const frame = Math.floor(localMs / 130) % 8;

    panels.forEach((p, idx) => {
      if (localMs < p.revealAt) return;
      const openT = smoothstep(p.revealAt, p.revealAt + 420, localMs);
      const px = startX + idx * (panelW + gap);
      const clipH = reducedMotion ? panelH : Math.round(panelH * openT);

      ctx.save();
      ctx.beginPath();
      ctx.rect(px, panelY, panelW, clipH);
      ctx.clip();

      const bg = cache?.extras?.[p.key];
      if (bg) {
        ctx.drawImage(bg, px, panelY, panelW, panelH);
      }

      if (!reducedMotion) {
        if (p.id === 'knights') {
          const wave = Math.round(Math.sin(localMs * 0.008) * 2);
          ctx.fillStyle = '#B91C1C';
          ctx.fillRect(px + 14, panelY + 34, 14 + wave, 8);
          ctx.fillStyle = '#F5C26B';
          ctx.fillRect(px + 14, panelY + 34, 3, 8);
        } else if (p.id === 'barbarians') {
          ctx.fillStyle = '#E0F2FE';
          for (let s = 0; s < 14; s++) {
            const sx = px + ((s * 19 + Math.floor(localMs * 0.02)) % panelW);
            const sy = panelY + ((s * 31 + Math.floor(localMs * 0.05)) % panelH);
            ctx.fillRect(sx, sy, 1, 2);
          }
        } else if (p.id === 'archers') {
          for (let l = 0; l < 10; l++) {
            ctx.fillStyle = l % 2 === 0 ? '#86EFAC' : '#FDE047';
            const lx = px + ((l * 23 + Math.floor(localMs * 0.025)) % panelW);
            const ly = panelY + ((l * 29 + Math.floor(localMs * 0.03)) % panelH);
            ctx.fillRect(lx, ly, 2, 1);
          }
        } else if (p.id === 'assassins') {
          ctx.fillStyle = 'rgba(244, 206, 134, 0.35)';
          for (let w = 0; w < 6; w++) {
            const wx = px + ((w * 29 + Math.floor(localMs * 0.06)) % panelW);
            const wy = panelY + 42 + w * 24;
            ctx.fillRect(wx, wy, 10, 1);
          }
        } else if (p.id === 'mages') {
          for (let m = 0; m < 10; m++) {
            ctx.fillStyle = m % 2 === 0 ? '#D8B4FE' : '#FDE047';
            const mx = px + 10 + ((m * 17) % (panelW - 20));
            const my = panelY + panelH - 20 - ((m * 23 + Math.floor(localMs * 0.035)) % 140);
            ctx.fillRect(mx, my, 2, 2);
          }
        }
      }

      const poseState = unified > 0.3 ? 'attack' : 'idle';
      const sprite = this.getUnitSprite('humanity', p.cls, 'S', poseState, frame + idx);
      drawGroundShadow(ctx, px + 44, panelY + 174, 22, 6, 0.52);
      ctx.drawImage(sprite, px - 6, panelY + 86, 100, 100);

      ctx.fillStyle = 'rgba(9, 11, 15, 0.88)';
      ctx.fillRect(px, panelY, panelW, 18);
      drawCrispText(ctx, p.label, px + panelW / 2, panelY + 6, {
        font: '6px "Press Start 2P", monospace',
        color: p.accent,
        align: 'center',
      });

      ctx.restore();

      const borderCol = unified > 0.5 ? '#F5C26B' : p.accent;
      ctx.strokeStyle = '#090C12';
      ctx.lineWidth = 4;
      ctx.strokeRect(px, panelY, panelW, clipH);
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 2;
      ctx.strokeRect(px, panelY, panelW, clipH);
    });

    if (unified > 0.15) {
      ctx.fillStyle = `rgba(245, 194, 107, ${(unified * 0.14).toFixed(2)})`;
      ctx.fillRect(startX, panelY, W - 20, panelH);
    }
    drawSceneVignette(ctx, W, H, 0.44);
  }

  /* ============================================================================
   *  SCENE VIII — MAGIC & MACHINES (Divided Battlefield + Main Menu Masthead Scrim)
   * ============================================================================ */
  private renderScene8Finale(
    ctx: CanvasRenderingContext2D,
    sceneIndex: number,
    localMs: number,
    reducedMotion: boolean
  ): void {
    const cache = this.sceneCaches.get(sceneIndex);
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;

    if (cache?.backdrop) {
      ctx.drawImage(cache.backdrop, 0, 0, W, H);
    }
    drawTwinklingStars(ctx, localMs, reducedMotion, 8888, 92, 34);
    drawRadialGlow(ctx, 110, 158, 120, 'rgba(245, 158, 11, 0.18)', 'rgba(180, 83, 9, 0.05)');
    drawRadialGlow(ctx, 372, 112, 134, 'rgba(225, 29, 56, 0.24)', 'rgba(56, 189, 248, 0.06)');

    const himFrame = Math.floor(localMs / 150) % 12;
    const glare = reducedMotion ? 0 : Math.round(Math.sin(localMs * 0.003) * 2);
    const himFinale = this.getHimSprite('evil_silhouette', himFrame, 'furious', 1, glare);
    drawGroundShadow(ctx, 372, 206, 46, 9, 0.56);
    ctx.drawImage(himFinale, 294, 24, 158, 190);

    const frame = Math.floor(localMs / 130) % 8;
    const heroes: Array<{ cls: UnitClassId; x: number; y: number }> = [
      { cls: 'mage', x: 16, y: 120 },
      { cls: 'archer', x: 54, y: 126 },
      { cls: 'barbarian', x: 94, y: 132 },
      { cls: 'assassin', x: 130, y: 136 },
      { cls: 'knight', x: 164, y: 130 },
    ];
    heroes.forEach((h, i) => {
      const sp = this.getUnitSprite('humanity', h.cls, 'E', 'attack', frame + i);
      drawGroundShadow(ctx, h.x + 37, h.y + 64, 17, 4, 0.52);
      ctx.drawImage(sp, h.x, h.y, 74, 74);
    });

    const machines: Array<{ cls: UnitClassId; x: number; y: number }> = [
      { cls: 'knight', x: 254, y: 130 },
      { cls: 'barbarian', x: 292, y: 136 },
      { cls: 'assassin', x: 326, y: 130 },
      { cls: 'archer', x: 364, y: 126 },
      { cls: 'mage', x: 398, y: 120 },
    ];
    machines.forEach((m, i) => {
      const sp = this.getUnitSprite('machines', m.cls, 'W', 'attack', frame + i + 2);
      drawGroundShadow(ctx, m.x + 37, m.y + 64, 17, 4, 0.52);
      ctx.drawImage(sp, m.x, m.y, 74, 74);
    });

    drawAmbientMotes(
      ctx,
      localMs,
      reducedMotion,
      808,
      14,
      { x0: 24, x1: 230, y0: 98, y1: 214 },
      'mana'
    );
    drawAmbientMotes(
      ctx,
      localMs,
      reducedMotion,
      809,
      12,
      { x0: 250, x1: W - 24, y0: 98, y1: 214 },
      'ember'
    );
    drawSceneVignette(ctx, W, H, 0.48);

    // Dark scrim during final Main Menu Masthead reveal (rendered via SVG overlay in ProloguePlayer)
    const reveal = smoothstep(5100, 6100, localMs);
    if (reveal > 0.01) {
      ctx.fillStyle = `rgba(8, 10, 15, ${(reveal * 0.84).toFixed(2)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  /* ============================================================================
   *  MAIN-MENU STYLE PROCEDURAL 16-BIT PIXELGRID BACKDROPS (320 x 180)
   * ============================================================================ */
  private buildSkylineLayer(ruined: boolean): HTMLCanvasElement {
    const g = new PixelGrid(BG_W, BG_H);
    const groundY = 132;
    const rand = mulberry32(ruined ? 9031 : 1047);

    // 1. Stepped dithered night/crimson sky matching CampfireTitleScene
    fillDitheredPixelSky(
      g,
      BG_W,
      groundY,
      ruined
        ? [hex('#0B0509'), hex('#1B0B13'), hex('#31121A'), hex('#4A1C20')]
        : [hex('#080712'), hex('#0E0B1D'), hex('#16122C'), hex('#211B3B')]
    );

    // 2. Crisp 1px stars + luminous moon
    for (let s = 0; s < 52; s++) {
      const sx = Math.floor(rand() * BG_W);
      const sy = Math.floor(4 + rand() * 78);
      g.set(sx, sy, s % 4 === 0 ? [169, 215, 226, 200] : [248, 240, 208, 210]);
    }
    drawPixelMoonOnGrid(g, 240, 32, 14, ruined);

    // 3. Faceted fbm2 mountain ridge silhouette behind skyline (matching CampfireTitleScene mountains)
    for (let x = 0; x < BG_W; x++) {
      const crag = (fbm2(x * 0.14, 1.5) - 0.5) * 6;
      const ridge = Math.round(98 - Math.sin(x * 0.024) * 14 + crag);
      for (let y = ridge; y < groundY; y++) {
        const relY = y - ridge;
        const facet = fbm2(x * 0.12, y * 0.14);
        const col =
          relY === 0
            ? ruined
              ? hex('#5E2430')
              : hex('#433B66')
            : facet > 0.56
            ? ruined
              ? hex('#3A1722')
              : hex('#2D274B')
            : ruined
            ? hex('#1B0C14')
            : hex('#18132B');
        g.set(x, y, col);
      }
    }

    // 4. Low misty haze band along valley
    for (let y = 104; y < groundY; y++) {
      const bell = Math.sin(((y - 104) / (groundY - 104)) * Math.PI);
      for (let x = 0; x < BG_W; x++) {
        if (fbm2(x * 0.05, y * 0.1) + bell * 0.35 > 0.72) {
          g.blend(x, y, ruined ? [74, 24, 34, 65] : [36, 30, 62, 72]);
        }
      }
    }

    // 5. Clean geometric city building silhouettes with spires & sparse simple pixel windows
    let bx = 6;
    while (bx < BG_W - 10) {
      const bw = 12 + Math.floor(rand() * 14);
      const bh = 28 + Math.floor(rand() * 52);
      const topY = groundY - bh;
      const bodyCol = ruined ? hex('#120911') : hex('#101524');
      const shadeCol = ruined ? hex('#0A050A') : hex('#0B0F1B');
      const rimCol = ruined ? hex('#4F202A') : hex('#2A3A59');
      g.rect(bx, topY, bw, bh, bodyCol);
      g.rect(bx + Math.floor(bw * 0.6), topY, Math.ceil(bw * 0.4), bh, shadeCol);
      g.rect(bx, topY, bw, 1, rimCol);
      g.rect(bx + bw - 1, topY, 1, bh, rimCol);
      if (bh > 52) {
        g.rect(bx + Math.floor(bw / 2), topY - 7, 1, 7, rimCol);
        g.set(bx + Math.floor(bw / 2), topY - 8, ruined ? hex('#FF2A3A') : hex('#38BDF8'));
      }
      for (let wy = topY + 6; wy < groundY - 8; wy += 6) {
        for (let wx = bx + 3; wx < bx + bw - 4; wx += 5) {
          if (rand() > 0.54) {
            g.set(wx, wy, ruined ? hex('#FF4D5E') : rand() > 0.42 ? hex('#FDE047') : hex('#38BDF8'));
          }
        }
      }
      bx += bw + 4 + Math.floor(rand() * 7);
    }

    // 6. Simple shadowed foreground ground band
    for (let y = groundY; y < BG_H; y++) {
      for (let x = 0; x < BG_W; x++) {
        const n = fbm2(x * 0.06, y * 0.18);
        g.set(x, y, ruined ? (n > 0.5 ? hex('#170B11') : hex('#0D070B')) : n > 0.5 ? hex('#101722') : hex('#090D15'));
      }
    }
    return g.toCanvas();
  }

  private buildLabLayer(): HTMLCanvasElement {
    const g = new PixelGrid(BG_W, BG_H);
    const floorY = 124;
    const rand = mulberry32(2091);

    // 1. Deep slate-navy laboratory wall
    fillDitheredPixelSky(g, BG_W, floorY, [hex('#060C16'), hex('#0A1524'), hex('#0F1F33'), hex('#13283F')]);

    // 2. Central observatory skylight arch looking out at twilight sky, stars & crescent moon
    const winX = 114;
    const winW = 92;
    for (let y = 16; y < 104; y++) {
      const archDx = y < 44 ? Math.round(Math.sqrt(Math.max(0, 1 - Math.pow((44 - y) / 28, 2))) * (winW / 2)) : winW / 2;
      for (let x = 160 - archDx; x <= 160 + archDx; x++) {
        const skyT = (y - 16) / 88;
        const skyCol = skyT < 0.35 ? hex('#080712') : skyT < 0.7 ? hex('#120E24') : hex('#1D1938');
        g.set(x, y, skyCol);
      }
    }
    for (let s = 0; s < 16; s++) {
      g.set(122 + Math.floor(rand() * 76), 24 + Math.floor(rand() * 44), [248, 240, 208, 195]);
    }
    drawPixelMoonOnGrid(g, 190, 38, 7, false);
    // Window frame mullions
    g.rect(winX, 44, 2, 60, hex('#1B3049'));
    g.rect(winX + winW - 2, 44, 2, 60, hex('#1B3049'));
    g.rect(winX, 102, winW, 3, hex('#2E557A'));

    // 3. Stepped architectural pillars with bevel highlights & subtle console bays
    for (const px of [24, 98, 210, 284]) {
      g.rect(px, 8, 12, floorY - 8, hex('#0B1422'));
      g.rect(px, 8, 2, floorY - 8, hex('#1D3550'));
      g.rect(px + 11, 8, 1, floorY - 8, hex('#060B12'));
      g.rect(px - 1, floorY - 7, 14, 7, hex('#14253B'));
    }
    g.rect(0, 8, BG_W, 4, hex('#1A2D45'));
    g.rect(0, 12, BG_W, 1, hex('#2E557A'));

    // 4. Center stone-steel pedestal base for H.I.M.'s large blue monitor
    g.rect(122, 104, 76, 20, hex('#0E1928'));
    g.rect(122, 104, 76, 2, hex('#38BDF8'));
    g.rect(126, 108, 68, 14, hex('#0A121D'));

    // 5. Reflective laboratory floor with subtle monitor bounce light
    for (let y = floorY; y < BG_H; y++) {
      const t = (y - floorY) / (BG_H - floorY);
      const base = t < 0.35 ? hex('#101B2B') : t < 0.72 ? hex('#0D1623') : hex('#091019');
      const reflection = t < 0.55;
      for (let x = 0; x < BG_W; x++) {
        const distCenter = Math.abs(x - 160);
        const tileEdge = (x % 24 === 0 && (y - floorY) > 3) || ((y - floorY) % 13 === 0);
        let col = tileEdge ? hex('#1A2D42') : base;
        if (!tileEdge && reflection && distCenter < 48 && ((x + y) & 1) === 0) {
          col = hex('#152940');
        }
        g.set(x, y, col);
      }
    }
    return g.toCanvas();
  }

  private buildFactoryTakeoverLayer(): HTMLCanvasElement {
    const g = new PixelGrid(BG_W, BG_H);
    const floorY = 126;

    // 1. Dark crimson industrial skylight atmosphere
    fillDitheredPixelSky(g, BG_W, floorY, [hex('#0B060D'), hex('#180B14'), hex('#291019'), hex('#3A161C')]);

    // 2. Angled crimson skylight shafts & roof girders
    for (let y = 18; y < floorY; y++) {
      const beamShift = Math.round((y - 18) * 0.25);
      for (const bx of [54, 152, 246]) {
        for (let dx = -10; dx <= 10; dx++) {
          g.blend(bx + beamShift + dx, y, [225, 29, 56, 18]);
        }
      }
    }
    g.rect(0, 12, BG_W, 5, hex('#141722'));
    g.rect(0, 17, BG_W, 1, hex('#333B4D'));
    for (const cx of [18, 86, 224, 292]) {
      g.rect(cx, 17, 10, floorY - 17, hex('#131722'));
      g.rect(cx, 17, 1, floorY - 17, hex('#2B3345'));
      g.rect(cx + 9, 17, 1, floorY - 17, hex('#090B12'));
      g.rect(cx + 3, 24, 4, 2, hex('#FF2A3A'));
    }

    // 3. Central glowing molten forge bay alcove
    g.rect(116, 28, 88, 98, hex('#190910'));
    g.rect(116, 28, 88, 2, hex('#6B2130'));
    g.rect(126, 40, 68, 76, hex('#2D0F18'));
    g.rect(134, 96, 52, 18, hex('#7F1D1D'));
    g.rect(138, 102, 44, 8, hex('#EA580C'));

    // 4. Conveyor deck floor with glowing forge bounce
    for (let y = floorY; y < BG_H; y++) {
      const isRail = y === floorY || y === floorY + 2 || y === BG_H - 12;
      for (let x = 0; x < BG_W; x++) {
        const tread = y > floorY + 4 && y < floorY + 14 && (x % 8 === 0);
        const forgeBounce = Math.abs(x - 160) < 44 && y < floorY + 24 && ((x + y) & 1) === 0;
        g.set(
          x,
          y,
          isRail ? hex('#3A4357') : tread ? hex('#242A38') : forgeBounce ? hex('#241218') : hex('#12161F')
        );
      }
    }
    return g.toCanvas();
  }

  private buildFoundryLayer(): HTMLCanvasElement {
    const g = new PixelGrid(BG_W, BG_H);
    const groundY = 124;
    const rand = mulberry32(4141);

    // 1. Polluted crimson night sky + eerie red haze moon
    fillDitheredPixelSky(g, BG_W, groundY, [hex('#09060E'), hex('#1A0C16'), hex('#30121B'), hex('#4A1C21')]);
    for (let s = 0; s < 22; s++) {
      g.set(Math.floor(rand() * BG_W), Math.floor(5 + rand() * 52), [248, 200, 210, 130]);
    }
    drawPixelMoonOnGrid(g, 82, 34, 11, true);

    // 2. Faceted craggy slag-mountain horizon matching CampfireTitleScene mountains
    for (let x = 0; x < BG_W; x++) {
      const crag = (fbm2(x * 0.14, 4.1) - 0.5) * 7;
      const ridge = Math.round(92 - Math.sin(x * 0.025 + 0.5) * 14 + crag);
      for (let y = ridge; y < groundY; y++) {
        const n = fbm2(x * 0.14, y * 0.14);
        g.set(
          x,
          y,
          y === ridge ? hex('#5E2430') : n > 0.55 ? hex('#31141E') : hex('#1B0D14')
        );
      }
    }

    // 3. Industrial monolith spires & smokestacks with billowing multi-tone smoke plumes
    const stacks = [28, 66, 132, 248, 286];
    for (const sx of stacks) {
      const topY = 48 + (sx % 15);
      g.rect(sx, topY, 14, groundY - topY, hex('#0E1018'));
      g.rect(sx + 13, topY, 1, groundY - topY, hex('#40242F'));
      g.rect(sx + 4, topY + 12, 5, 2, hex('#FF2A3A'));
      g.ellipse(sx + 7, topY - 9, 8, 4, hex('#1B1622'));
      g.ellipse(sx + 13, topY - 17, 11, 5, [30, 22, 34, 185]);
      g.ellipse(sx + 19, topY - 24, 9, 4, [24, 18, 28, 120]);
    }

    // 4. Valley red mist & grounded industrial foundry floor
    for (let y = 100; y < groundY; y++) {
      for (let x = 0; x < BG_W; x++) {
        if (fbm2(x * 0.05, y * 0.12) > 0.56) {
          g.blend(x, y, [110, 24, 38, 64]);
        }
      }
    }
    g.rect(0, groundY - 12, BG_W, 3, hex('#1F2330'));
    for (let y = groundY; y < BG_H; y++) {
      for (let x = 0; x < BG_W; x++) {
        const n = fbm2(x * 0.06, y * 0.16);
        g.set(x, y, n > 0.54 ? hex('#151722') : hex('#0C0E14'));
      }
    }
    return g.toCanvas();
  }

  private buildDesertLayer(): HTMLCanvasElement {
    const g = new PixelGrid(BG_W, BG_H);
    const groundY = 108;
    const rand = mulberry32(4419);

    // Main-Menu-style stepped dusk sky + twinkling pixel stars
    fillDitheredPixelSky(g, BG_W, groundY, [hex('#0A091B'), hex('#181330'), hex('#36223A'), hex('#663D38')]);
    for (let s = 0; s < 36; s++) {
      g.set(Math.floor(rand() * BG_W), Math.floor(4 + rand() * 58), [248, 240, 208, 200]);
    }

    // Faceted dusk mesa ridges with sunlit rim highlights
    for (let x = 0; x < BG_W; x++) {
      const crag = (fbm2(x * 0.14, 2.1) - 0.5) * 6;
      const mY = Math.round(90 - Math.sin(x * 0.03) * 11 + crag);
      for (let y = mY; y < groundY; y++) {
        const n = fbm2(x * 0.15, y * 0.18);
        g.set(x, y, y === mY ? hex('#7A4C48') : n > 0.55 ? hex('#442A3D') : hex('#2A1B31'));
      }
    }

    // Wind-rippled dithered sand dunes
    for (let x = 0; x < BG_W; x++) {
      const dune = Math.round(groundY + Math.sin(x * 0.025) * 6);
      for (let y = dune; y < BG_H; y++) {
        const relY = y - dune;
        const n = fbm2(x * 0.07, y * 0.14);
        const col =
          relY <= 1
            ? hex('#C08A58')
            : n > 0.56
            ? hex('#A47144')
            : n > 0.38
            ? hex('#825432')
            : hex('#5C3922');
        g.set(x, y, col);
      }
    }
    return g.toCanvas();
  }

  private buildDuskBattlefieldLayer(): HTMLCanvasElement {
    const g = new PixelGrid(BG_W, BG_H);
    const groundY = 114;
    const rand = mulberry32(7331);

    // 1. Direct CampfireTitleScene twilight sky + stars + soft crescent moon
    fillDitheredPixelSky(g, BG_W, groundY, [hex('#0D0B1E'), hex('#1B1633'), hex('#3A243C'), hex('#5D383A')]);
    for (let s = 0; s < 42; s++) {
      g.set(Math.floor(rand() * BG_W), Math.floor(4 + rand() * 56), [248, 240, 208, 210]);
    }
    drawPixelMoonOnGrid(g, 88, 30, 12, false);

    // 2. Faceted fbm2 mountain horizon matching CampfireTitleScene + distant castle keep silhouette!
    for (let x = 0; x < BG_W; x++) {
      const crag = (fbm2(x * 0.16, 3.0) - 0.5) * 7;
      const ridge = Math.round(90 - Math.sin(x * 0.028 + 1.0) * 14 + crag);
      for (let y = ridge; y < groundY; y++) {
        const n = fbm2(x * 0.14, y * 0.14);
        g.set(
          x,
          y,
          y <= ridge + 1 ? hex('#433B66') : n > 0.56 ? hex('#2D274B') : hex('#1B162F')
        );
      }
    }
    // Cliffside Castle silhouette anchoring Humanity's realm
    const cx = 64;
    const cy = 76;
    g.rect(cx - 10, cy - 8, 20, 12, hex('#0B0816'));
    g.rect(cx - 3, cy - 17, 6, 12, hex('#0B0816'));
    g.rect(cx - 11, cy - 13, 4, 8, hex('#0B0816'));
    g.rect(cx + 7, cy - 13, 4, 8, hex('#0B0816'));
    g.set(cx - 1, cy - 13, hex('#F5BA56'));
    g.set(cx + 8, cy - 10, hex('#F5BA56'));

    // 3. Low misty valley haze + CampfireTitleScene-style dense far & framing pine trees
    for (let y = 92; y < groundY; y++) {
      for (let x = 0; x < BG_W; x++) {
        if (fbm2(x * 0.05, y * 0.12) > 0.62) {
          g.blend(x, y, [38, 32, 64, 82]);
        }
      }
    }
    for (let x = 4; x < BG_W; x += 14) {
      if (x > 58 && x < 262) continue;
      this.drawPixelPineOnGrid(g, x, groundY + 4, 15, 26 + Math.floor(rand() * 10), hex('#081517'), hex('#0F2524'), hex('#183631'));
    }

    // 4. Rich mossy clearing ground
    for (let y = groundY; y < BG_H; y++) {
      for (let x = 0; x < BG_W; x++) {
        const n = fbm2(x * 0.06, y * 0.16);
        g.set(x, y, n > 0.54 ? hex('#1A2D27') : n > 0.36 ? hex('#0F1D1C') : hex('#091213'));
      }
    }
    return g.toCanvas();
  }

  private buildFinaleLayer(): HTMLCanvasElement {
    const g = new PixelGrid(BG_W, BG_H);
    const groundY = 112;
    const rand = mulberry32(8888);

    // Left warm twilight sky blends into right midnight sky
    const leftSky = [hex('#120E24'), hex('#291D34'), hex('#583738'), hex('#85543A')];
    const rightSky = [hex('#080712'), hex('#0E0B1D'), hex('#16122C'), hex('#1F203D')];

    for (let y = 0; y < groundY; y++) {
      const vy = (y / groundY) * 3;
      const idx = Math.min(2, Math.floor(vy));
      for (let x = 0; x < BG_W; x++) {
        const mixT = clamp01((x / BG_W - 0.38) / 0.24);
        const a = leftSky[idx];
        const b = rightSky[idx];
        const bayer = (((x & 1) * 2) + (y & 1)) / 4;
        g.set(x, y, mixT > bayer ? b : a);
      }
    }

    for (let s = 0; s < 44; s++) {
      g.set(Math.floor(rand() * BG_W), Math.floor(4 + rand() * 62), [240, 245, 255, 200]);
    }
    drawPixelMoonOnGrid(g, 148, 28, 12, false);

    // Faceted horizon mountains (castle keep silhouette on left, steel spires on right)
    for (let x = 0; x < BG_W; x++) {
      const crag = (fbm2(x * 0.15, 1.2) - 0.5) * 6;
      const mY = Math.round(90 - Math.sin(x * 0.03) * 12 + crag);
      for (let y = mY; y < groundY; y++) {
        const n = fbm2(x * 0.14, y * 0.14);
        if (x < BG_W * 0.5) {
          g.set(x, y, y === mY ? hex('#59435E') : n > 0.55 ? hex('#312742') : hex('#201A2E'));
        } else {
          g.set(x, y, y === mY ? hex('#3A4366') : n > 0.55 ? hex('#1B2036') : hex('#111424'));
        }
      }
    }
    // Left castle keep silhouette + Right dark steel factory spire silhouette
    g.rect(42, 66, 18, 24, hex('#0B0816'));
    g.rect(48, 56, 6, 12, hex('#0B0816'));
    g.set(50, 62, hex('#F5BA56'));
    g.rect(264, 58, 10, 32, hex('#090C14'));
    g.rect(280, 66, 8, 24, hex('#090C14'));
    g.set(268, 68, hex('#FF2A3A'));

    for (const tx of [14, 34, 52]) {
      this.drawPixelPineOnGrid(g, tx, groundY + 3, 14, 26, hex('#081517'), hex('#0F2524'), hex('#183631'));
    }

    for (let y = groundY; y < BG_H; y++) {
      for (let x = 0; x < BG_W; x++) {
        const n = fbm2(x * 0.06, y * 0.14);
        const onRight = x > BG_W * 0.52;
        g.set(
          x,
          y,
          onRight
            ? n > 0.52
              ? hex('#141E28')
              : hex('#0B1118')
            : n > 0.52
            ? hex('#242D22')
            : hex('#141A15')
        );
      }
    }
    return g.toCanvas();
  }

  private drawPixelPineOnGrid(
    g: PixelGrid,
    cx: number,
    baseY: number,
    treeW: number,
    treeH: number,
    darkCol: ColorRGBA,
    midCol: ColorRGBA,
    litCol: ColorRGBA
  ): void {
    const trunkH = Math.max(4, Math.round(treeH * 0.18));
    for (let y = baseY - trunkH; y < baseY; y++) {
      for (let dx = -1; dx <= 1; dx++) {
        g.set(cx + dx, y, hex('#1F140E'));
      }
    }
    const tiers = 4;
    const topY = baseY - treeH;
    const canopyH = treeH - trunkH + 2;
    for (let t = 0; t < tiers; t++) {
      const tFrac = t / (tiers - 1);
      const tTop = Math.round(topY + t * (canopyH * 0.62 / tiers));
      const tHeight = Math.round(canopyH / tiers + 4);
      const maxHalf = Math.max(2, Math.round((treeW * 0.48) * (0.35 + 0.65 * tFrac)));
      for (let dy = 0; dy < tHeight; dy++) {
        const y = tTop + dy;
        const p = dy / Math.max(1, tHeight - 1);
        const half = Math.round(maxHalf * p);
        for (let dx = -half; dx <= half; dx++) {
          const col = dx < -half * 0.25 || dy === tHeight - 1 ? darkCol : dx > half * 0.25 || dy <= 1 ? litCol : midCol;
          g.set(cx + dx, y, col);
        }
      }
    }
  }

  private buildFactionPanelBackdrop(faction: UnitClassId): HTMLCanvasElement {
    const w = 88;
    const h = 204;
    const g = new PixelGrid(w, h);
    const rand = mulberry32(faction.charCodeAt(0) * 197 + 41);

    if (faction === 'knight') {
      fillDitheredPixelSky(g, w, h, [hex('#120E1E'), hex('#2B2032'), hex('#593B36'), hex('#875A3E')]);
      for (let x = 0; x < w; x++) {
        const hy = Math.round(126 + Math.sin(x * 0.08) * 6);
        for (let y = hy; y < 154; y++) g.set(x, y, hex('#1B2226'));
      }
      for (let y = 44; y < 152; y++) {
        for (let x = 8; x < 80; x++) {
          if (y < 54 && (x % 14 >= 8)) continue;
          const brickNoise = ((x >> 2) + (y >> 2)) % 3 === 0 ? 1 : 0;
          const base = x < 24 || x > 64 ? hex('#36323B') : hex('#4B4650');
          const shade = brickNoise ? hex('#3F3A44') : base;
          g.set(x, y, x === 8 || x === 79 ? hex('#211D24') : shade);
        }
      }
      g.ellipse(44, 134, 11, 18, hex('#18131A'));
      g.rect(33, 134, 22, 18, hex('#18131A'));
      for (const wx of [22, 62]) {
        g.rect(wx, 76, 5, 9, hex('#1A1416'));
        g.rect(wx + 1, 78, 3, 6, hex('#F59E0B'));
        g.set(wx + 2, 79, hex('#FDE047'));
      }
      for (let y = 148; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const n = fbm2(x * 0.14, y * 0.18);
          g.set(x, y, n > 0.56 ? hex('#36492D') : n > 0.4 ? hex('#253421') : hex('#192418'));
        }
      }
    } else if (faction === 'barbarian') {
      fillDitheredPixelSky(g, w, h, [hex('#080E1D'), hex('#11213D'), hex('#1E3B61'), hex('#2F5B82')]);
      for (let s = 0; s < 24; s++) g.set(Math.floor(rand() * w), Math.floor(rand() * 72), [226, 240, 255, 210]);
      const ridgeAt = (x: number) => {
        const p1 = Math.max(0, 96 - Math.abs(x - 28) * 1.9);
        const p2 = Math.max(0, 82 - Math.abs(x - 68) * 1.7);
        const crag = (fbm2(x * 0.25, 2.2) - 0.5) * 6;
        return Math.round(150 - Math.max(p1, p2) + crag);
      };
      for (let x = 0; x < w; x++) {
        const top = ridgeAt(x);
        for (let y = top; y < 154; y++) {
          const relY = y - top;
          const n = fbm2(x * 0.2, y * 0.2);
          const snow = relY < 16 + n * 10;
          const lit = !(x > 28 && x < 54);
          g.set(x, y, snow ? (lit ? hex('#F1F5F9') : hex('#CBD5E1')) : lit ? hex('#475569') : hex('#2B3648'));
        }
      }
      for (let y = 148; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const n = fbm2(x * 0.12, y * 0.22);
          g.set(x, y, n > 0.52 ? hex('#E2E8F0') : hex('#94A3B8'));
        }
      }
    } else if (faction === 'archer') {
      fillDitheredPixelSky(g, w, h, [hex('#071316'), hex('#0D2423'), hex('#153A31'), hex('#1D4D3B')]);
      this.drawPixelPineOnGrid(g, 16, 152, 26, 56, hex('#081917'), hex('#102A23'), hex('#1D4536'));
      this.drawPixelPineOnGrid(g, 72, 154, 28, 62, hex('#081917'), hex('#102A23'), hex('#1D4536'));
      this.drawPixelPineOnGrid(g, 44, 150, 22, 48, hex('#061211'), hex('#0B201B'), hex('#153529'));
      for (let y = 148; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const n = fbm2(x * 0.15, y * 0.2);
          g.set(x, y, n > 0.52 ? hex('#284D2B') : hex('#17311E'));
        }
      }
    } else if (faction === 'assassin') {
      fillDitheredPixelSky(g, w, h, [hex('#0E0B1D'), hex('#211735'), hex('#45293E'), hex('#73463C')]);
      for (let s = 0; s < 18; s++) g.set(Math.floor(rand() * w), Math.floor(rand() * 68), [254, 240, 180, 200]);
      for (let y = 58; y < 152; y++) {
        for (let x = 6; x < 82; x++) {
          if (y < 66 && !(x < 24 || x > 64)) continue;
          const n = fbm2(x * 0.18, y * 0.18);
          g.set(x, y, n > 0.56 ? hex('#A47144') : n > 0.36 ? hex('#825432') : hex('#5C3922'));
        }
      }
      g.ellipse(44, 114, 18, 22, hex('#16111D'));
      g.rect(26, 114, 36, 38, hex('#16111D'));
      for (let y = 148; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const n = fbm2(x * 0.12, y * 0.25);
          g.set(x, y, n > 0.5 ? hex('#9C6E42') : hex('#754E2D'));
        }
      }
    } else {
      fillDitheredPixelSky(g, w, h, [hex('#0E0A1D'), hex('#1F143B'), hex('#3A1D4B'), hex('#562849')]);
      for (let s = 0; s < 22; s++) g.set(Math.floor(rand() * w), Math.floor(rand() * 76), [216, 180, 254, 210]);
      for (let y = 76; y < 152; y++) {
        const hw = Math.round(((y - 76) / 76) * 11 + 2);
        for (let dx = -hw; dx <= hw; dx++) {
          g.set(14 + dx, y, dx < 0 ? hex('#93C5FD') : hex('#3B82F6'));
        }
      }
      for (let y = 84; y < 152; y++) {
        const hw = Math.round(((y - 84) / 68) * 11 + 2);
        for (let dx = -hw; dx <= hw; dx++) {
          g.set(74 + dx, y, Math.abs(dx) <= 1 ? hex('#F97316') : hex('#3F1D26'));
        }
      }
      for (let y = 36; y < 152; y++) {
        for (let x = 33; x <= 55; x++) {
          const n = fbm2(x * 0.22, y * 0.22);
          g.set(x, y, x < 41 ? hex('#4C4278') : n > 0.5 ? hex('#352E58') : hex('#272142'));
        }
      }
      g.ellipse(44, 30, 6, 10, hex('#C084FC'));
      g.ellipse(44, 29, 3, 6, hex('#F5D0FE'));
      for (let y = 148; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const n = fbm2(x * 0.14, y * 0.2);
          g.set(x, y, n > 0.5 ? hex('#2A213F') : hex('#1A1429'));
        }
      }
    }
    return g.toCanvas();
  }

  /* ============================================================================
   *  GENETIC ALGORITHM (GA) & PARTICLE SWARM OPTIMIZATION (PSO) LAB MONITORS
   * ============================================================================ */
  private drawGaLabMonitor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    localMs: number,
    isDark: boolean
  ): void {
    const accent = isDark ? '#FF2A3A' : '#38BDF8';
    drawPixelMonitorFrame(ctx, x, y, w, h, accent, '#07121E');

    drawCrispText(ctx, 'GENETIC ALG (GA)', x + 7, y + 7, {
      font: '5px "Press Start 2P", monospace',
      color: '#7DD3FC',
    });

    const helixX = x + 28;
    const phase = localMs * 0.005;
    for (let dy = 0; dy < 42; dy += 4) {
      const py = y + 23 + dy;
      const sx = Math.round(Math.sin(dy * 0.16 + phase) * 10);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(helixX + sx - 2, py, 3, 3);
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(helixX - sx - 1, py, 3, 3);
      if (dy % 8 === 0) {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.fillRect(Math.min(helixX + sx, helixX - sx), py + 1, Math.abs(sx * 2) + 1, 1);
      }
    }

    const gen = Math.max(1, Math.min(512, Math.round(lerp(1, 512, clamp01(localMs / 7000)))));
    drawCrispText(ctx, `GEN ${String(gen).padStart(3, '0')}`, x + 60, y + 21, {
      font: '5px "Press Start 2P", monospace',
      color: '#BAE6FD',
    });

    const progress = clamp01(localMs / 7500);
    const bars = 6;
    for (let i = 0; i < bars; i++) {
      const targetH = Math.round(8 + Math.pow((i + 1) / bars, 1.25) * 32 * progress);
      ctx.fillStyle = i >= 4 ? '#7DD3FC' : '#1E6B8A';
      ctx.fillRect(x + 56 + i * 10, y + h - 10 - targetH, 7, targetH);
    }
  }

  private drawPsoLabMonitor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    localMs: number
  ): void {
    drawPixelMonitorFrame(ctx, x, y, w, h, '#38F2FF', '#07121E');

    drawCrispText(ctx, 'PARTICLE SWARM', x + 7, y + 7, {
      font: '5px "Press Start 2P", monospace',
      color: '#7DD3FC',
    });
    drawCrispText(ctx, 'OPT. (PSO)', x + 7, y + 16, {
      font: '5px "Press Start 2P", monospace',
      color: '#BAE6FD',
    });

    const targetX = x + 66;
    const targetY = y + 50;
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 1;
    ctx.strokeRect(targetX - 5, targetY - 5, 10, 10);
    drawCrispText(ctx, 'gBest', targetX + 8, targetY - 3, {
      font: '5px "Press Start 2P", monospace',
      color: '#FDE047',
    });

    const converge = smoothstep(2000, 7200, localMs);
    const radius = lerp(36, 4, converge);
    for (let i = 0; i < 14; i++) {
      const ang = i * 0.65 + localMs * 0.004 * (1 + (i % 3) * 0.3);
      const px = Math.round(targetX + Math.cos(ang) * radius * (0.6 + (i % 3) * 0.22));
      const py = Math.round(targetY + Math.sin(ang * 1.1) * radius * 0.58);
      const tx = Math.round(lerp(px, targetX, 0.22));
      const ty = Math.round(lerp(py, targetY, 0.22));
      ctx.fillStyle = 'rgba(56, 242, 255, 0.45)';
      ctx.fillRect(tx, ty, 2, 2);
      ctx.fillStyle = i % 3 === 0 ? '#FDE047' : '#38F2FF';
      ctx.fillRect(px, py, 3, 3);
    }
  }

  private drawConflictMonitor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    localMs: number,
    redShift: number,
    header: string
  ): void {
    const col = redShift > 0.45 ? '#FF2A3A' : '#38BDF8';
    drawPixelMonitorFrame(ctx, x, y, w, h, col, redShift > 0.45 ? '#15080E' : '#07121E');

    const speed = lerp(0.01, 0.08, redShift);
    ctx.fillStyle = col;
    for (let px = 8; px < w - 8; px += 4) {
      const amp = Math.round(Math.sin(px * 0.2 + localMs * speed) * 14);
      ctx.fillRect(x + px, y + 44 + amp, 2, 4);
    }
    drawCrispText(ctx, header, x + 8, y + 8, {
      font: '5px "Press Start 2P", monospace',
      color: col,
    });
    drawCrispText(ctx, redShift > 0.52 ? 'OBSTACLE: HUMAN' : 'EVOLVING...', x + 8, y + 18, {
      font: '5px "Press Start 2P", monospace',
      color: redShift > 0.52 ? '#FFD6DC' : '#BAE6FD',
    });
  }
}
