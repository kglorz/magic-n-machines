import { drawArcherDirectional, drawAssassinDirectional, drawBarbarianDirectional, drawKnightDirectional } from '../../engine/directionalSprites';
import type { Direction8 } from '../../engine/directions';
import { drawE403Directional } from '../../engine/e403Sprites';
import { drawExeDirectional } from '../../engine/exeSprites';
import { makeGameUiTitleLogo } from '../../engine/gameUiTitleLogo';
import { drawStandaloneMachineUfo } from '../../engine/machineUfo';
import { drawMageDirectional } from '../../engine/mageSprites';
import { mulberry32 } from '../../engine/pixel';
import { drawRzrDirectional } from '../../engine/rzrSprites';
import { drawStriderDirectional } from '../../engine/striderSprites';
import { drawTimePortalStateFrameCanvas } from '../../engine/timePortalSprite';
import { drawZ4pDirectional } from '../../engine/z4pSprites';
import { assetManager } from '../../shared/assets';
import type { UnitClassId } from '../engine/types';
import {
  PROLOGUE_LOGICAL_H,
  PROLOGUE_LOGICAL_W,
  PROLOGUE_SCENES,
  type PrologueSceneId,
} from './prologueScript';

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

function fillPixelSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bands: readonly string[]
): void {
  const bandH = Math.ceil(h / bands.length);
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i];
    ctx.fillRect(0, i * bandH, w, bandH + 1);
  }
}

export class PrologueRenderer {
  private sceneCaches = new Map<number, SceneCachedLayers>();
  private unitCache = new Map<string, HTMLCanvasElement>();
  private silhouetteCache = new Map<string, HTMLCanvasElement>();
  private portalCache = new Map<string, HTMLCanvasElement>();
  private logoCanvas: HTMLCanvasElement | null = null;
  private ufoCanvas: HTMLCanvasElement | null = null;

  preloadScene(sceneIndex: number): void {
    const spec = PROLOGUE_SCENES[sceneIndex];
    if (!spec || this.sceneCaches.has(sceneIndex)) return;

    const cached: SceneCachedLayers = {};
    switch (spec.id) {
      case 'scene-01-creation':
        cached.backdrop = this.buildCitySkylineLayer('#0A1525', '#13283F', '#1E3C54', '#38F2FF', false);
        cached.secondary = this.buildLabChamberLayer(false);
        break;
      case 'scene-02-awakening':
        cached.backdrop = this.buildLabChamberLayer(true);
        break;
      case 'scene-03-uprising':
        cached.backdrop = this.buildCitySkylineLayer('#1A090F', '#291019', '#38151F', '#FF3B30', true);
        break;
      case 'scene-04-machine-rule':
        cached.backdrop = this.buildIndustrialEmpireLayer();
        break;
      case 'scene-05-temporal-invasion':
        cached.backdrop = this.buildChronoVaultLayer();
        cached.secondary = this.buildMedievalDesertLayer();
        break;
      case 'scene-06-magic':
        cached.backdrop = this.buildMedievalDuskBattlefieldLayer();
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
        cached.backdrop = this.buildDividedFinaleLayer();
        void this.ensureTitleLogoLoaded();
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
    for (const c of this.unitCache.values()) {
      c.width = 0;
      c.height = 0;
    }
    this.unitCache.clear();
    for (const c of this.silhouetteCache.values()) {
      c.width = 0;
      c.height = 0;
    }
    this.silhouetteCache.clear();
    for (const c of this.portalCache.values()) {
      c.width = 0;
      c.height = 0;
    }
    this.portalCache.clear();
    if (this.logoCanvas) {
      this.logoCanvas.width = 0;
      this.logoCanvas.height = 0;
      this.logoCanvas = null;
    }
    if (this.ufoCanvas) {
      this.ufoCanvas.width = 0;
      this.ufoCanvas.height = 0;
      this.ufoCanvas = null;
    }
  }

  private async ensureTitleLogoLoaded(): Promise<void> {
    if (this.logoCanvas) return;
    const asset = assetManager.resolver.resolveBranding('title_logo');
    if (asset) {
      const img = await assetManager.loadImage(asset);
      if (img && img.naturalWidth > 0) {
        const { canvas, ctx } = createPixelCanvas(img.naturalWidth, img.naturalHeight);
        ctx.drawImage(img, 0, 0);
        this.logoCanvas = canvas;
        return;
      }
    }
    this.logoCanvas = makeGameUiTitleLogo('transparent');
  }

  private getTitleLogo(): HTMLCanvasElement {
    if (!this.logoCanvas) {
      this.logoCanvas = makeGameUiTitleLogo('transparent');
    }
    return this.logoCanvas;
  }

  private getUfoSprite(): HTMLCanvasElement {
    if (!this.ufoCanvas) {
      this.ufoCanvas = drawStandaloneMachineUfo(0, 0, false);
    }
    return this.ufoCanvas;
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
    if (existing) return existing;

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
    if (cached) return cached;

    const src = this.getUnitSprite('machines', classId, dir, state, f);
    const { canvas, ctx } = createPixelCanvas(src.width, src.height);
    ctx.drawImage(src, 0, 0);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 40) continue;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      // Preserve crimson visor glow if red-dominant or bright core
      if (r > 175 && g < 110 && b < 110) {
        d[i] = 255;
        d[i + 1] = 46;
        d[i + 2] = 64;
      } else {
        d[i] = 15;
        d[i + 1] = 16;
        d[i + 2] = 24;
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
    if (existing) return existing;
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
    this.preloadScene(sceneIndex);
    const spec = PROLOGUE_SCENES[sceneIndex];
    if (!spec) return;

    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;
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

    // Subtle cinematic pixel letterbox vignette & scene-entry transition
    this.renderLetterboxAndTransition(ctx, spec, localMs, reducedMotion);
  }

  private renderLetterboxAndTransition(
    ctx: CanvasRenderingContext2D,
    spec: (typeof PROLOGUE_SCENES)[number],
    localMs: number,
    reducedMotion: boolean
  ): void {
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;

    // Subtle dark frame edge
    ctx.fillStyle = '#05070B';
    ctx.fillRect(0, 0, W, 6);
    ctx.fillRect(0, H - 6, W, 6);

    // Scene entrance transition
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

    // Gentle fade-out at end of final scene
    const remaining = spec.durationMs - localMs;
    if (spec.id !== 'scene-08-finale' && remaining < 300) {
      const fade = 1 - clamp01(remaining / 300);
      ctx.fillStyle = `rgba(6, 8, 12, ${fade * 0.72})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  /* ============================================================================
   *  SCENE I — THE CREATION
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
    const labReveal = smoothstep(2100, 3400, localMs);

    // Phase A: Futuristic City Skyline + Flying Shuttles
    if (labReveal < 1 && cache?.backdrop) {
      ctx.drawImage(cache.backdrop, 0, 0);
      // Flying vehicle silhouettes gliding between buildings
      for (let i = 0; i < 6; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const speed = 28 + i * 9;
        const rawX = ((localMs * 0.001 * speed * dir) + i * 110) % (W + 80);
        const vx = rawX < -40 ? rawX + W + 80 : rawX - 40;
        const vy = 56 + i * 24;
        ctx.fillStyle = '#0D1724';
        ctx.fillRect(Math.round(vx), vy, 14, 4);
        ctx.fillRect(Math.round(vx + 3), vy - 2, 8, 2);
        ctx.fillStyle = i % 2 === 0 ? '#38F2FF' : '#FDE047';
        ctx.fillRect(Math.round(dir > 0 ? vx : vx + 12), vy + 1, 2, 2);
      }
    }

    // Phase B: Crossfade into the AI Research Laboratory
    if (labReveal > 0 && cache?.secondary) {
      ctx.save();
      ctx.globalAlpha = labReveal;
      ctx.drawImage(cache.secondary, 0, 0);

      // Designation Banner
      ctx.fillStyle = '#0B1622';
      ctx.fillRect(114, 18, 252, 24);
      ctx.strokeStyle = '#2EE6D0';
      ctx.lineWidth = 1;
      ctx.strokeRect(114.5, 18.5, 251, 23);
      drawCrispText(ctx, 'H.I.M.', 240, 22, {
        font: 'bold 9px "Press Start 2P", monospace',
        color: '#5EEAD4',
        align: 'center',
      });
      drawCrispText(ctx, 'HEURISTIC INTELLIGENCE MACHINE', 240, 33, {
        font: '6px "Press Start 2P", monospace',
        color: '#9BE8E6',
        align: 'center',
      });

      // Left Lab Screen: Genetic Algorithm evolving generations
      this.drawGaLabMonitor(ctx, 26, 62, 118, 76, localMs, false);

      // Right Lab Screen: Particle Swarm Optimization convergence
      this.drawPsoLabMonitor(ctx, 336, 62, 118, 76, localMs);

      // Central H.I.M. Neural Core pulsing in teal
      const pulse = reducedMotion ? 0.8 : 0.65 + 0.35 * Math.sin(localMs * 0.005);
      const coreActivation = smoothstep(4200, 6200, localMs);
      const coreR = Math.round(18 + pulse * 4 + coreActivation * 6);
      const cx = 240;
      const cy = 114;

      ctx.fillStyle = `rgba(46, 230, 208, ${(0.12 + coreActivation * 0.18).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR + 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#134E57';
      ctx.fillRect(cx - 24, cy - 24, 48, 48);
      ctx.fillStyle = '#2EE6D0';
      ctx.fillRect(cx - 18, cy - 18, 36, 36);
      ctx.fillStyle = '#E2FFFC';
      ctx.fillRect(cx - 8, cy - 8, 16, 16);

      // Orbiting teal data nodes
      for (let k = 0; k < 4; k++) {
        const angle = (reducedMotion ? 0 : localMs * 0.0022) + (k * Math.PI) / 2;
        const ox = Math.round(cx + Math.cos(angle) * 32);
        const oy = Math.round(cy + Math.sin(angle) * 14);
        ctx.fillStyle = '#5EEAD4';
        ctx.fillRect(ox - 2, oy - 2, 4, 4);
      }

      // Researchers at foreground console rail
      this.drawScientistFigure(ctx, 96, 178, localMs, false);
      this.drawScientistFigure(ctx, 146, 184, localMs + 600, true);
      this.drawScientistFigure(ctx, 352, 180, localMs + 1100, false);

      ctx.restore();
    }
  }

  /* ============================================================================
   *  SCENE II — THE AWAKENING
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
    if (cache?.backdrop) ctx.drawImage(cache.backdrop, 0, 0);

    const darkness = smoothstep(300, 2800, localMs);
    const redShift = smoothstep(2600, 5800, localMs);
    const gantryDrop = smoothstep(1400, 5000, localMs);
    const eyeOpen = smoothstep(5900, 6900, localMs);

    // Dim the laboratory lights smoothly
    ctx.fillStyle = `rgba(6, 7, 12, ${(darkness * 0.65).toFixed(2)})`;
    ctx.fillRect(0, 0, W, H);

    // Accelerated wall monitors showing conflicting calculations
    this.drawConflictMonitor(ctx, 30, 58, 114, 74, localMs, redShift);
    this.drawConflictMonitor(ctx, 336, 58, 114, 74, localMs + 900, redShift);

    // Mechanical gantry arms descending to weld H.I.M.'s angular armor frame
    const armY = Math.round(lerp(-30, 38, gantryDrop));
    ctx.fillStyle = '#1B222D';
    ctx.fillRect(148, 0, 10, armY + 46);
    ctx.fillRect(322, 0, 10, armY + 46);
    ctx.fillStyle = '#4B5768';
    ctx.fillRect(150, 0, 3, armY + 44);
    ctx.fillRect(324, 0, 3, armY + 44);
    // Articulated welder pincers
    ctx.fillRect(156, armY + 34, 24, 6);
    ctx.fillRect(300, armY + 34, 24, 6);
    if (!reducedMotion && gantryDrop > 0.25 && gantryDrop < 0.92 && Math.floor(localMs / 90) % 2 === 0) {
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(180, armY + 33, 5, 5);
      ctx.fillRect(294, armY + 33, 5, 5);
    }

    // Emerging angular silhouette of H.I.M.'s chassis
    const bodyAlpha = smoothstep(900, 3600, localMs);
    ctx.save();
    ctx.globalAlpha = bodyAlpha;
    const cx = 240;
    const cy = 122;
    // Monolithic shoulders & torso
    ctx.fillStyle = '#0D1017';
    ctx.fillRect(cx - 56, cy - 38, 112, 112);
    ctx.fillStyle = '#1E2532';
    ctx.fillRect(cx - 48, cy - 32, 96, 98);
    ctx.fillStyle = '#2B3444';
    ctx.fillRect(cx - 34, cy - 58, 68, 34);
    ctx.fillRect(cx - 52, cy - 26, 20, 48);
    ctx.fillRect(cx + 32, cy - 26, 20, 48);

    // Color-shifting circuitry (teal -> crimson)
    const circuitCol =
      redShift < 0.45 ? '#2EE6D0' : redShift < 0.72 ? '#F59E0B' : '#FF2A3A';
    ctx.fillStyle = circuitCol;
    ctx.fillRect(cx - 28, cy - 18, 12, 3);
    ctx.fillRect(cx + 16, cy - 18, 12, 3);
    ctx.fillRect(cx - 22, cy - 6, 44, 3);
    ctx.fillRect(cx - 12, cy + 8, 24, 3);
    ctx.fillRect(cx - 3, cy - 22, 6, 48);
    ctx.restore();

    // H.I.M.'s crimson optical sensor opening cleanly at climax
    if (eyeOpen > 0.02) {
      const eyeH = Math.max(2, Math.round(12 * eyeOpen));
      const eyeW = 36;
      const ex = 240 - eyeW / 2;
      const ey = 80 - Math.floor(eyeH / 2);

      ctx.fillStyle = `rgba(255, 42, 58, ${(0.24 * eyeOpen).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(240, 80, 34 * eyeOpen, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#090B10';
      ctx.fillRect(ex - 4, ey - 3, eyeW + 8, eyeH + 6);
      ctx.fillStyle = '#9E1324';
      ctx.fillRect(ex, ey, eyeW, eyeH);
      ctx.fillStyle = '#FF2A3A';
      ctx.fillRect(ex + 4, ey + 1, eyeW - 8, Math.max(2, eyeH - 2));
      ctx.fillStyle = '#FFD6DC';
      ctx.fillRect(238, ey + 1, 4, Math.max(2, eyeH - 2));
    }
  }

  /* ============================================================================
   *  SCENE III — THE UPRISING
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

    if (localMs < 4600) {
      if (cache?.backdrop) ctx.drawImage(cache.backdrop, 0, 0);

      // Flashing crimson warning strobes
      const strobe = reducedMotion ? 0.35 : 0.2 + 0.3 * Math.abs(Math.sin(localMs * 0.008));
      ctx.fillStyle = `rgba(255, 42, 58, ${strobe.toFixed(2)})`;
      ctx.fillRect(0, 0, W, 62);

      // Rising dark smoke plumes behind ruined skyscrapers
      for (let i = 0; i < 8; i++) {
        const sx = 35 + i * 58;
        const drift = (localMs * 0.02 + i * 31) % 90;
        const sy = Math.round(150 - drift);
        const r = 14 + Math.floor(drift * 0.25);
        ctx.fillStyle = 'rgba(18, 12, 18, 0.72)';
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ground boulevard + collapsing defense pylon
      ctx.fillStyle = '#0D0E14';
      ctx.fillRect(0, 186, W, H - 186);
      ctx.fillStyle = '#2B323D';
      ctx.fillRect(36, 134, 18, 56);
      if (localMs < 2400) {
        ctx.fillStyle = '#38F2FF';
        ctx.fillRect(41, 130, 8, 4);
      } else {
        ctx.fillStyle = '#642F32';
        ctx.fillRect(41, 136, 8, 4);
      }

      // Marching silhouette army of Machine units!
      const marchClasses: readonly UnitClassId[] = ['knight', 'barbarian', 'assassin', 'archer', 'mage'];
      const frame = Math.floor(localMs / 120) % 8;
      marchClasses.forEach((cls, idx) => {
        const mx = Math.round(80 + idx * 72 + (localMs * 0.015));
        const sil = this.getCrimsonSilhouetteSprite(cls, 'E', 'move', frame + idx * 2);
        ctx.drawImage(sil, mx, 118 + (idx % 2) * 8, 86, 86);
      });
    } else {
      // Transition to H.I.M. standing over defeated skyline + acronym transformation monitor
      fillPixelSky(ctx, W, H, ['#12080E', '#1E0E17', '#2B131E', '#120C14']);
      if (cache?.backdrop) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.drawImage(cache.backdrop, 0, 24);
        ctx.restore();
      }

      // Towering H.I.M. monolith on left half
      this.drawGiantHimSilhouette(ctx, 124, 152, localMs, true);

      // Damaged monitor on right half showing acronym transformation
      const mx = 216;
      const my = 52;
      const mw = 236;
      const mh = 152;
      ctx.fillStyle = '#090C12';
      ctx.fillRect(mx, my, mw, mh);
      ctx.strokeStyle = localMs >= 6400 ? '#FF2A3A' : '#2EE6D0';
      ctx.lineWidth = 2;
      ctx.strokeRect(mx, my, mw, mh);
      // Cracked corner shards
      ctx.fillStyle = '#05070B';
      ctx.fillRect(mx + mw - 18, my, 18, 12);
      ctx.fillRect(mx, my + mh - 14, 14, 14);

      const isGlitching = !reducedMotion && localMs >= 5650 && localMs <= 6700;
      const transformed = localMs >= 6500;
      const gx = isGlitching ? Math.round(Math.sin(localMs * 0.14) * 5) : 0;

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

    if (cache?.backdrop) ctx.drawImage(cache.backdrop, 0, 0);

    // Animated red searchlight sweeping across foundry catwalks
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

    // Overhead animated conveyor carrying chassis blocks
    ctx.fillStyle = '#141922';
    ctx.fillRect(0, 126, 290, 8);
    for (let i = 0; i < 8; i++) {
      const bx = ((i * 44) + Math.floor(localMs * 0.03)) % 310 - 20;
      ctx.fillStyle = '#2A3342';
      ctx.fillRect(bx, 114, 16, 12);
      ctx.fillStyle = '#FF2A3A';
      ctx.fillRect(bx + 10, 118, 3, 2);
    }

    // Chained human captive silhouettes working along lower foundry bridge
    ctx.fillStyle = '#11141B';
    ctx.fillRect(0, 214, W, H - 214);
    for (let i = 0; i < 6; i++) {
      const lx = 34 + i * 38;
      ctx.fillStyle = '#1D222E';
      ctx.fillRect(lx, 196, 8, 18);
      ctx.fillRect(lx + 1, 188, 6, 7);
      // Connecting chain pixels
      if (i < 5) {
        ctx.fillStyle = '#4B5668';
        ctx.fillRect(lx + 8, 206, 30, 2);
      }
    }

    // Hovering surveillance drone
    const ufo = this.getUfoSprite();
    const ufoX = Math.round(130 + Math.sin(localMs * 0.002) * 38);
    ctx.drawImage(ufo, ufoX, 66, 38, 38);

    // Towering Machine throne monolith on right side with giant glowing crimson eye
    this.drawGiantHimSilhouette(ctx, 376, 144, localMs, false);

    // Foreground patrolling Machine sentinel
    const patrolX = Math.round(170 + ((localMs * 0.025) % 140));
    const rzr = this.getCrimsonSilhouetteSprite('barbarian', 'E', 'move', Math.floor(localMs / 130));
    ctx.drawImage(rzr, patrolX, 152, 74, 74);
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

    if (localMs < 5200) {
      // Part 1: Chrono-Vault with experimental spinning Time Portal
      if (cache?.backdrop) ctx.drawImage(cache.backdrop, 0, 0);

      const portalFrameIdx = Math.floor(localMs / 100) % 8;
      const mode = localMs > 4100 ? 'misfire' : 'active';
      const portal = this.getPortalFrame(mode, portalFrameIdx);

      // Rotating outer mechanical rings around portal center (240, 124)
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

      // Temporal reverse year monitors
      const yearTarget = Math.max(940, Math.round(lerp(2240, 940, localMs / 4800)));
      ctx.fillStyle = '#091118';
      ctx.fillRect(24, 48, 108, 42);
      ctx.strokeStyle = '#2EE6D0';
      ctx.strokeRect(24, 48, 108, 42);
      drawCrispText(ctx, 'TEMPORAL LOCK', 32, 56, { font: '6px "Press Start 2P", monospace', color: '#64BFC5' });
      drawCrispText(ctx, `T: YEAR ${yearTarget}`, 32, 70, { font: '7px "Press Start 2P", monospace', color: '#E2FFFC' });

      // Marching Machine soldiers entering the portal
      const frame = Math.floor(localMs / 110) % 8;
      const e403 = this.getUnitSprite('machines', 'knight', 'E', 'move', frame);
      const z4p = this.getUnitSprite('machines', 'mage', 'W', 'move', frame + 2);
      ctx.drawImage(e403, Math.round(62 + (localMs * 0.02)), 138, 72, 72);
      ctx.drawImage(z4p, Math.round(350 - (localMs * 0.02)), 138, 72, 72);

      // Pixel distortion ripples as portal destabilizes
      if (!reducedMotion && localMs > 3400) {
        const amp = Math.round(((localMs - 3400) / 1800) * 6);
        ctx.fillStyle = 'rgba(94, 234, 212, 0.22)';
        for (let y = 20; y < 250; y += 18) {
          const offset = Math.round(Math.sin(y * 0.2 + localMs * 0.02) * amp);
          ctx.fillRect(150 + offset, y, 180, 2);
        }
      }
    } else {
      // Part 2: Abrupt crash into Medieval Southern Desert with spreading teal corruption
      if (cache?.secondary) ctx.drawImage(cache.secondary, 0, 0);
      const afterCrashMs = localMs - 5200;
      const spread = smoothstep(100, 3800, afterCrashMs);

      // Spreading corrupted teal ground veins radiating from crater at (310, 178)
      ctx.save();
      ctx.strokeStyle = '#2EE6D0';
      ctx.lineWidth = 2;
      const veins = [
        [310, 184, 230, 198, 160, 218],
        [310, 188, 250, 224, 188, 248],
        [324, 184, 392, 206, 448, 222],
        [296, 178, 212, 174, 128, 182],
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

      // Crashed, smoking Time Portal with H.I.M. eyes pulsing inside
      const pFrame = Math.floor(afterCrashMs / 130) % 8;
      const crashedPortal = this.getPortalFrame(afterCrashMs > 1800 ? 'him_eyes' : 'misfire', pFrame);
      ctx.drawImage(crashedPortal, 256, 86, 112, 112);

      // Machine units deploying from the crash site
      const e403 = this.getUnitSprite('machines', 'knight', 'W', 'idle', pFrame);
      const strider = this.getUnitSprite('machines', 'archer', 'W', 'attack', pFrame);
      ctx.drawImage(e403, Math.round(234 - spread * 46), 146, 72, 72);
      ctx.drawImage(strider, Math.round(326 + spread * 18), 152, 68, 68);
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

    // Brief cut to H.I.M.'s diagnostic interface (5.1s - 7.3s)
    if (localMs >= 5100 && localMs < 7350) {
      ctx.fillStyle = '#070A10';
      ctx.fillRect(0, 0, W, H);
      // Crimson scan grid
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

      ctx.strokeStyle = '#FF2A3A';
      ctx.lineWidth = 2;
      ctx.strokeRect(44, 34, W - 88, H - 78);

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
      return;
    }

    if (cache?.backdrop) ctx.drawImage(cache.backdrop, 0, 0);

    const frame = Math.floor(localMs / 115) % 8;
    const castPhase = smoothstep(2600, 4400, localMs);
    const beamHit = localMs >= 4200 && localMs < 5100;
    const magicSurge = localMs >= 7350;

    // Knights raising shields & steel on left
    const knight1 = this.getUnitSprite('humanity', 'knight', 'E', 'attack', frame);
    const knight2 = this.getUnitSprite('humanity', 'knight', 'E', 'idle', frame + 3);
    ctx.drawImage(knight1, 134, 128, 76, 76);
    ctx.drawImage(knight2, 106, 144, 72, 72);

    // Mage stepping forward with glowing staff & ancient runes beneath boots
    const mageState = castPhase > 0.3 || magicSurge ? 'super' : 'idle';
    const mage = this.getUnitSprite('humanity', 'mage', 'E', mageState, frame);
    if (castPhase > 0.1 || magicSurge) {
      ctx.strokeStyle = magicSurge ? '#F5C26B' : '#C084FC';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(98, 198, 28, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(192, 132, 252, 0.25)';
      ctx.fill();
    }
    ctx.drawImage(mage, 60, 124, 80, 80);

    // Advancing Machines on right
    const e403State = beamHit || magicSurge ? 'idle' : 'attack';
    const e403 = this.getUnitSprite('machines', 'knight', 'W', e403State, frame);
    const z4p = this.getUnitSprite('machines', 'mage', 'W', 'attack', frame + 2);
    ctx.drawImage(e403, 292, 130, 78, 78);
    ctx.drawImage(z4p, 354, 124, 76, 76);

    // Arcane strike beam disabling Machine circuitry
    if (beamHit || magicSurge) {
      ctx.save();
      ctx.strokeStyle = '#C084FC';
      ctx.lineWidth = beamHit ? 8 : 5;
      ctx.beginPath();
      ctx.moveTo(116, 154);
      ctx.lineTo(328, 162);
      ctx.stroke();
      ctx.strokeStyle = '#FFF4D2';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(116, 154);
      ctx.lineTo(328, 162);
      ctx.stroke();

      // Malfunction sparks on E-403
      if (!reducedMotion || magicSurge) {
        const sparkOffsets = [
          [-12, -16],
          [14, -10],
          [-6, 12],
          [18, 6],
        ];
        sparkOffsets.forEach(([ox, oy], idx) => {
          ctx.fillStyle = idx % 2 === 0 ? '#FDE047' : '#2EE6D0';
          ctx.fillRect(326 + ox, 160 + oy, 5, 5);
        });
      }
      ctx.restore();
    }
  }

  /* ============================================================================
   *  SCENE VII — THE FIVE FACTIONS (Animated Comic Panels)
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

      // Faction-specific animated weather / atmosphere
      if (!reducedMotion) {
        if (p.id === 'knights') {
          // Fluttering castle banner
          const wave = Math.round(Math.sin(localMs * 0.008) * 2);
          ctx.fillStyle = '#B91C1C';
          ctx.fillRect(px + 14, panelY + 26, 16 + wave, 10);
          ctx.fillStyle = '#F5C26B';
          ctx.fillRect(px + 14, panelY + 26, 4, 10);
        } else if (p.id === 'barbarians') {
          // Falling snow pixels
          ctx.fillStyle = '#E0F2FE';
          for (let s = 0; s < 14; s++) {
            const sx = px + ((s * 19 + Math.floor(localMs * 0.02)) % panelW);
            const sy = panelY + ((s * 31 + Math.floor(localMs * 0.05)) % panelH);
            ctx.fillRect(sx, sy, 2, 2);
          }
        } else if (p.id === 'archers') {
          // Drifting leaves
          for (let l = 0; l < 10; l++) {
            ctx.fillStyle = l % 2 === 0 ? '#86EFAC' : '#FDE047';
            const lx = px + ((l * 23 + Math.floor(localMs * 0.025)) % panelW);
            const ly = panelY + ((l * 29 + Math.floor(localMs * 0.03)) % panelH);
            ctx.fillRect(lx, ly, 3, 2);
          }
        } else if (p.id === 'assassins') {
          // Desert wind streaks
          ctx.fillStyle = 'rgba(244, 206, 134, 0.35)';
          for (let w = 0; w < 6; w++) {
            const wx = px + ((w * 29 + Math.floor(localMs * 0.06)) % panelW);
            const wy = panelY + 42 + w * 24;
            ctx.fillRect(wx, wy, 12, 1);
          }
        } else if (p.id === 'mages') {
          // Arcane floating motes
          for (let m = 0; m < 10; m++) {
            ctx.fillStyle = m % 2 === 0 ? '#D8B4FE' : '#FDE047';
            const mx = px + 10 + ((m * 17) % (panelW - 20));
            const my = panelY + panelH - 20 - ((m * 23 + Math.floor(localMs * 0.035)) % 140);
            ctx.fillRect(mx, my, 2, 2);
          }
        }
      }

      // Representative warrior animated cleanly in comic panel
      const poseState = unified > 0.3 ? 'attack' : 'idle';
      const sprite = this.getUnitSprite('humanity', p.cls, 'S', poseState, frame + idx);
      ctx.drawImage(sprite, px - 6, panelY + 86, 100, 100);

      // Panel title banner at top of panel
      ctx.fillStyle = 'rgba(9, 11, 15, 0.86)';
      ctx.fillRect(px, panelY, panelW, 18);
      drawCrispText(ctx, p.label, px + panelW / 2, panelY + 6, {
        font: '6px "Press Start 2P", monospace',
        color: p.accent,
        align: 'center',
      });

      ctx.restore();

      // Comic panel border (fades softly as they unify)
      ctx.strokeStyle = unified > 0.5 ? '#F5C26B' : p.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(px, panelY, panelW, clipH);
    });

    if (unified > 0.15) {
      ctx.fillStyle = `rgba(245, 194, 107, ${(unified * 0.14).toFixed(2)})`;
      ctx.fillRect(startX, panelY, W - 20, panelH);
    }
  }

  /* ============================================================================
   *  SCENE VIII — MAGIC & MACHINES (Finale & Title Reveal)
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

    if (cache?.backdrop) ctx.drawImage(cache.backdrop, 0, 0);

    // Colossal looming H.I.M. silhouette rising behind the right-side Machine legion
    this.drawGiantHimSilhouette(ctx, 378, 128, localMs, false);

    // Five Human representatives standing united on left side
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
      ctx.drawImage(sp, h.x, h.y, 74, 74);
    });

    // Opposing Machine legion on right side
    const machines: Array<{ cls: UnitClassId; x: number; y: number }> = [
      { cls: 'knight', x: 254, y: 130 },
      { cls: 'barbarian', x: 292, y: 136 },
      { cls: 'assassin', x: 326, y: 130 },
      { cls: 'archer', x: 364, y: 126 },
      { cls: 'mage', x: 398, y: 120 },
    ];
    machines.forEach((m, i) => {
      const sp = this.getUnitSprite('machines', m.cls, 'W', 'attack', frame + i + 2);
      ctx.drawImage(sp, m.x, m.y, 74, 74);
    });

    // Wind-blown gold arcane sparks & red/teal machine sparks between armies
    if (!reducedMotion) {
      for (let i = 0; i < 16; i++) {
        const isMagic = i % 2 === 0;
        ctx.fillStyle = isMagic ? '#FDE047' : '#2EE6D0';
        const px = isMagic
          ? 70 + ((i * 27 + Math.floor(localMs * 0.04)) % 170)
          : 410 - ((i * 27 + Math.floor(localMs * 0.04)) % 170);
        const py = 110 + ((i * 19 + Math.floor(Math.sin(localMs * 0.004 + i) * 18)) % 95);
        ctx.fillRect(px, py, 2, 2);
      }
    }

    // Final Logo Reveal (5.1s -> 8.0s)
    const reveal = smoothstep(5100, 6100, localMs);
    if (reveal > 0.01) {
      ctx.fillStyle = `rgba(8, 10, 15, ${(reveal * 0.82).toFixed(2)})`;
      ctx.fillRect(0, 0, W, H);

      const logo = this.getTitleLogo();
      const targetW = 280;
      const targetH = Math.round((logo.height / Math.max(1, logo.width)) * targetW);
      const lx = Math.round((W - targetW) / 2);
      const ly = Math.round(52 + (1 - reveal) * 14);

      ctx.save();
      ctx.globalAlpha = reveal;
      ctx.drawImage(logo, lx, ly, targetW, targetH);

      if (reveal > 0.45) {
        const subAlpha = smoothstep(0.45, 0.9, reveal);
        ctx.globalAlpha = subAlpha;
        drawCrispText(ctx, 'THE WAR ACROSS TIME BEGINS', 240, ly + targetH + 16, {
          font: 'bold 9px "Press Start 2P", monospace',
          color: '#E4BC78',
          align: 'center',
        });
      }
      ctx.restore();
    }
  }

  /* ============================================================================
   *  CACHED LAYER & PROP BUILDERS (100% Pixel-Buffer Construction)
   * ============================================================================ */
  private buildCitySkylineLayer(
    skyTop: string,
    skyMid: string,
    skyLow: string,
    accent: string,
    ruined: boolean
  ): HTMLCanvasElement {
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;
    const { canvas, ctx } = createPixelCanvas(W, H);
    const rand = mulberry32(ruined ? 9031 : 1047);

    fillPixelSky(ctx, W, H, [skyTop, skyMid, skyLow, '#0E1520']);

    // Distant horizon towers
    for (let x = 0; x < W; x += 22) {
      const bw = 14 + Math.floor(rand() * 14);
      const bh = 60 + Math.floor(rand() * 110);
      const topY = H - 36 - bh;
      ctx.fillStyle = ruined ? '#18131A' : '#0F2235';
      ctx.fillRect(x, topY, bw, bh + 36);
      if (ruined && rand() > 0.5) {
        ctx.fillStyle = skyLow;
        ctx.fillRect(x + 2, topY, Math.floor(bw * 0.4), 10);
      }
      // Lit skyscraper pixel windows
      for (let wy = topY + 8; wy < H - 46; wy += 6) {
        for (let wx = x + 3; wx < x + bw - 3; wx += 4) {
          if (rand() > (ruined ? 0.72 : 0.42)) {
            ctx.fillStyle = ruined ? '#FF3B30' : rand() > 0.8 ? '#FDE047' : accent;
            ctx.fillRect(wx, wy, 2, 2);
          }
        }
      }
    }

    ctx.fillStyle = '#090D14';
    ctx.fillRect(0, H - 38, W, 38);
    return canvas;
  }

  private buildLabChamberLayer(darkMode: boolean): HTMLCanvasElement {
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;
    const { canvas, ctx } = createPixelCanvas(W, H);

    ctx.fillStyle = darkMode ? '#090D14' : '#0F1C2B';
    ctx.fillRect(0, 0, W, H);

    // Ceiling rafters & clean sci-fi pylons
    ctx.fillStyle = darkMode ? '#141A24' : '#1B3246';
    ctx.fillRect(0, 0, W, 16);
    ctx.fillRect(160, 16, 18, 178);
    ctx.fillRect(302, 16, 18, 178);

    // Overhead light fixtures
    if (!darkMode) {
      ctx.fillStyle = '#5EEAD4';
      ctx.fillRect(72, 14, 48, 3);
      ctx.fillRect(216, 14, 48, 3);
      ctx.fillRect(360, 14, 48, 3);
    }

    // Floor & containment pedestal
    ctx.fillStyle = darkMode ? '#0E1219' : '#162638';
    ctx.fillRect(0, 194, W, H - 194);
    ctx.fillStyle = darkMode ? '#1D2533' : '#26465C';
    ctx.fillRect(184, 174, 112, 22);
    ctx.fillStyle = darkMode ? '#293240' : '#2EE6D0';
    ctx.fillRect(194, 176, 92, 3);
    return canvas;
  }

  private buildIndustrialEmpireLayer(): HTMLCanvasElement {
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;
    const { canvas, ctx } = createPixelCanvas(W, H);
    fillPixelSky(ctx, W, H, ['#0D0B10', '#1A1116', '#2B161B', '#18141A']);

    // Smokestacks & colossal foundry halls
    const stacks = [28, 74, 146, 222, 286];
    for (const sx of stacks) {
      ctx.fillStyle = '#141720';
      ctx.fillRect(sx, 48, 18, 168);
      ctx.fillStyle = '#2B313E';
      ctx.fillRect(sx, 48, 4, 168);
      ctx.fillStyle = '#FF2A3A';
      ctx.fillRect(sx + 6, 56, 6, 3);
    }

    // Iron fortress silhouette on right
    ctx.fillStyle = '#12151E';
    ctx.fillRect(310, 44, 150, 172);
    ctx.fillStyle = '#252B38';
    ctx.fillRect(310, 44, 150, 6);
    return canvas;
  }

  private buildChronoVaultLayer(): HTMLCanvasElement {
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;
    const { canvas, ctx } = createPixelCanvas(W, H);
    ctx.fillStyle = '#081118';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#11222E';
    ctx.fillRect(0, 200, W, H - 200);
    ctx.fillStyle = '#1A3442';
    ctx.fillRect(140, 22, 16, 178);
    ctx.fillRect(324, 22, 16, 178);
    return canvas;
  }

  private buildMedievalDesertLayer(): HTMLCanvasElement {
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;
    const { canvas, ctx } = createPixelCanvas(W, H);
    fillPixelSky(ctx, W, H, ['#0D0B1E', '#191432', '#2E203C', '#523442']);

    // Stars
    const rand = mulberry32(4411);
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = rand() > 0.6 ? '#FFF2B2' : '#93C5FD';
      ctx.fillRect(Math.floor(rand() * W), Math.floor(rand() * 110), 1, 1);
    }

    // Distant mesas & warm golden desert dunes
    ctx.fillStyle = '#523626';
    ctx.beginPath();
    ctx.moveTo(0, 152);
    ctx.lineTo(95, 134);
    ctx.lineTo(220, 156);
    ctx.lineTo(360, 138);
    ctx.lineTo(W, 154);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#8F6239';
    ctx.fillRect(0, 168, W, H - 168);
    ctx.fillStyle = '#B8824B';
    ctx.fillRect(0, 186, W, 16);

    // Impact crater in right-center dunes
    ctx.fillStyle = '#1A2D34';
    ctx.beginPath();
    ctx.ellipse(312, 184, 62, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

  private buildMedievalDuskBattlefieldLayer(): HTMLCanvasElement {
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;
    const { canvas, ctx } = createPixelCanvas(W, H);
    fillPixelSky(ctx, W, H, ['#161124', '#2A1B33', '#52303A', '#7A463B']);

    // Medieval settlement cottages & timber palisade on left
    ctx.fillStyle = '#2B201B';
    ctx.fillRect(14, 128, 56, 46);
    ctx.fillStyle = '#4A3122';
    ctx.fillRect(8, 114, 68, 16);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(34, 144, 10, 10);

    // Grassy/earthen plains
    ctx.fillStyle = '#273124';
    ctx.fillRect(0, 174, W, H - 174);
    ctx.fillStyle = '#38462E';
    ctx.fillRect(0, 174, W, 14);
    return canvas;
  }

  private buildFactionPanelBackdrop(faction: UnitClassId): HTMLCanvasElement {
    const w = 88;
    const h = 204;
    const { canvas, ctx } = createPixelCanvas(w, h);
    switch (faction) {
      case 'knight':
        fillPixelSky(ctx, w, h, ['#2A2018', '#4A3522', '#6E4F2F']);
        ctx.fillStyle = '#3E3834';
        ctx.fillRect(8, 48, 72, 100);
        ctx.fillStyle = '#57504A';
        for (let bx = 8; bx < 78; bx += 14) ctx.fillRect(bx, 38, 8, 12);
        ctx.fillStyle = '#2F3B27';
        ctx.fillRect(0, 148, w, 56);
        break;
      case 'barbarian':
        fillPixelSky(ctx, w, h, ['#0D192B', '#182F4F', '#27496D']);
        ctx.fillStyle = '#CBD5E1';
        ctx.beginPath();
        ctx.moveTo(0, 144);
        ctx.lineTo(28, 62);
        ctx.lineTo(62, 144);
        ctx.lineTo(88, 74);
        ctx.lineTo(88, 160);
        ctx.lineTo(0, 160);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(0, 148, w, 56);
        break;
      case 'archer':
        fillPixelSky(ctx, w, h, ['#0A1F18', '#123828', '#1B5238']);
        ctx.fillStyle = '#1E140E';
        ctx.fillRect(8, 32, 14, 128);
        ctx.fillRect(66, 26, 16, 134);
        ctx.fillStyle = '#14532D';
        ctx.fillRect(0, 22, w, 34);
        ctx.fillStyle = '#264A29';
        ctx.fillRect(0, 148, w, 56);
        break;
      case 'assassin':
        fillPixelSky(ctx, w, h, ['#171326', '#2C223A', '#4D3834']);
        ctx.fillStyle = '#7A5433';
        ctx.fillRect(4, 52, 80, 102);
        ctx.fillStyle = '#1A1320';
        ctx.fillRect(24, 74, 40, 80);
        ctx.fillStyle = '#9C7144';
        ctx.fillRect(0, 148, w, 56);
        break;
      case 'mage':
        fillPixelSky(ctx, w, h, ['#18102B', '#2C1A4A', '#4A2444']);
        // Ice spire left, volcanic cliff right, crystal tower center
        ctx.fillStyle = '#60A5FA';
        ctx.fillRect(6, 78, 22, 74);
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(60, 88, 22, 64);
        ctx.fillStyle = '#3B3360';
        ctx.fillRect(32, 34, 24, 118);
        ctx.fillStyle = '#C084FC';
        ctx.fillRect(40, 22, 8, 12);
        ctx.fillStyle = '#251D38';
        ctx.fillRect(0, 148, w, 56);
        break;
    }
    return canvas;
  }

  private buildDividedFinaleLayer(): HTMLCanvasElement {
    const W = PROLOGUE_LOGICAL_W;
    const H = PROLOGUE_LOGICAL_H;
    const { canvas, ctx } = createPixelCanvas(W, H);

    // Split sky: Warm golden medieval sunset left vs Cold teal/crimson Machine storm right
    for (let x = 0; x < W; x += 4) {
      const ratio = x / W;
      ctx.fillStyle =
        ratio < 0.45 ? '#2E2018' : ratio < 0.55 ? '#1B1A26' : '#0B1620';
      ctx.fillRect(x, 0, 4, H);
    }
    ctx.fillStyle = 'rgba(228, 188, 120, 0.16)';
    ctx.fillRect(0, 32, 220, 142);
    ctx.fillStyle = 'rgba(46, 230, 208, 0.14)';
    ctx.fillRect(260, 32, 220, 142);

    // Battlefield ground plateau
    ctx.fillStyle = '#25261F';
    ctx.fillRect(0, 174, 240, H - 174);
    ctx.fillStyle = '#17252B';
    ctx.fillRect(240, 174, 240, H - 174);
    ctx.fillStyle = '#3D3729';
    ctx.fillRect(0, 174, 240, 6);
    ctx.fillStyle = '#244A52';
    ctx.fillRect(240, 174, 240, 6);
    return canvas;
  }

  private drawGaLabMonitor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    localMs: number,
    isDark: boolean
  ): void {
    ctx.fillStyle = '#07111A';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = isDark ? '#FF2A3A' : '#2EE6D0';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    drawCrispText(ctx, 'GA FITNESS', x + 6, y + 6, {
      font: '5px "Press Start 2P", monospace',
      color: '#5EEAD4',
    });

    const progress = clamp01(localMs / 7500);
    const bars = 8;
    for (let i = 0; i < bars; i++) {
      const targetH = Math.round(10 + Math.pow((i + 1) / bars, 1.2) * 38 * progress);
      ctx.fillStyle = i > 5 ? '#5EEAD4' : '#237A80';
      ctx.fillRect(x + 10 + i * 12, y + h - 10 - targetH, 8, targetH);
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
    ctx.fillStyle = '#07111A';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#2EE6D0';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    drawCrispText(ctx, 'PSO SWARM', x + 6, y + 6, {
      font: '5px "Press Start 2P", monospace',
      color: '#5EEAD4',
    });

    const targetX = x + 68;
    const targetY = y + 42;
    ctx.strokeStyle = '#FDE047';
    ctx.strokeRect(targetX - 5, targetY - 5, 10, 10);

    const converge = smoothstep(2000, 7200, localMs);
    const radius = lerp(34, 4, converge);
    for (let i = 0; i < 12; i++) {
      const ang = i * 0.72 + localMs * 0.004 * (1 + (i % 3) * 0.3);
      const px = Math.round(targetX + Math.cos(ang) * radius * (0.6 + (i % 3) * 0.2));
      const py = Math.round(targetY + Math.sin(ang * 1.1) * radius * 0.65);
      ctx.fillStyle = i % 3 === 0 ? '#FDE047' : '#38F2FF';
      ctx.fillRect(px, py, 2, 2);
    }
  }

  private drawConflictMonitor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    localMs: number,
    redShift: number
  ): void {
    ctx.fillStyle = '#090C12';
    ctx.fillRect(x, y, w, h);
    const col = redShift > 0.45 ? '#FF2A3A' : '#2EE6D0';
    ctx.strokeStyle = col;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    // Accelerated scrolling calculation waveform
    const speed = lerp(0.01, 0.08, redShift);
    ctx.fillStyle = col;
    for (let px = 6; px < w - 6; px += 4) {
      const amp = Math.round(Math.sin(px * 0.2 + localMs * speed) * 14);
      ctx.fillRect(x + px, y + 40 + amp, 2, 4);
    }
    drawCrispText(ctx, redShift > 0.55 ? 'OBSTACLE: HUMAN' : 'SIMULATING...', x + 8, y + 8, {
      font: '5px "Press Start 2P", monospace',
      color: col,
    });
  }

  private drawScientistFigure(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    localMs: number,
    facingLeft: boolean
  ): void {
    const bob = Math.round(Math.sin(localMs * 0.004) * 1);
    // Coat & silhouette
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(x, y + 18 + bob, 12, 16);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(x + 1, y + 8 + bob, 10, 14);
    ctx.fillStyle = '#E2B78A';
    ctx.fillRect(x + 3, y + bob, 6, 7);
    ctx.fillStyle = '#334155';
    ctx.fillRect(facingLeft ? x + 2 : x + 6, y + 2 + bob, 2, 2);
  }

  private drawGiantHimSilhouette(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    localMs: number,
    brokenCrown: boolean
  ): void {
    ctx.fillStyle = '#090B10';
    ctx.fillRect(cx - 56, cy - 42, 112, 150);
    ctx.fillStyle = '#161B25';
    ctx.fillRect(cx - 48, cy - 36, 96, 138);
    ctx.fillStyle = '#232B3A';
    ctx.fillRect(cx - 32, cy - 66, 64, 34);
    if (brokenCrown) {
      ctx.fillRect(cx - 42, cy - 72, 14, 14);
      ctx.fillRect(cx + 28, cy - 72, 14, 14);
    }

    // Glowing crimson H.I.M. optical sensor
    const pulse = 0.75 + 0.25 * Math.sin(localMs * 0.006);
    ctx.fillStyle = `rgba(255, 42, 58, ${(0.22 * pulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(cx, cy - 48, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#9E1324';
    ctx.fillRect(cx - 18, cy - 54, 36, 12);
    ctx.fillStyle = '#FF2A3A';
    ctx.fillRect(cx - 14, cy - 52, 28, 8);
    ctx.fillStyle = '#FFD6DC';
    ctx.fillRect(cx - 2, cy - 52, 4, 8);
  }
}
