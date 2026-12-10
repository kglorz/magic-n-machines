import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CALLOUT_TIP_ANCHOR,
  drawAngryCalloutEffect,
} from '../../../engine/calloutEffects';
import { Direction8 } from '../../../engine/directions';
import { AnimState, getUnitAnimFrameCount } from '../../../engine/directionalSprites';
import { getExeVanishGhostSprite } from '../../../engine/exeSprites';
import { getRankBadgeCanvas, RANK_BADGE_ANIM_FRAMES, RANK_BADGE_ANIM_FRAME_MS } from '../../../engine/gameUiIcons';
import {
  getArenaCombatSprite,
  getBarrierAssets,
  getSpriteSuiteUnitDef,
} from '../../../engine/hexArenaBoard';
import { PixelGrid, SPRITE_SIZE, hex as hexCol } from '../../../engine/pixel';
import { getAssassinStealthAuraSprite } from '../../../engine/assassinSprites';
import {
  drawArcherRapidWispSprites,
  drawBarbarianRageFlameSprites,
} from '../../../engine/spriteVfx';
import {
  drawFrozenStatusSprites,
  drawParalyzedStatusSprites,
  drawStunnedStatusSprites,
} from '../../../engine/statusEffects';
import {
  drawAngryTargetDummyDirectional,
  drawTargetDummyDirectional,
  drawTargetDummyShadowCanvas,
  type TargetDummyVariant,
} from '../../../engine/targetDummySprites';
import {
  buildTrainingTileById,
  TRAINING_HEX_CX,
  TRAINING_HEX_CY,
  type TrainingTileId,
} from '../../../engine/trainingGroundsTiles';
import { assetManager, facingAngleToDirection8, hexDirIndexToAngleRad } from '../../../shared/assets';
import {
  AbilityDemoScenarioFactory,
  runAbilityDemoScenario,
  type AbilityDemoId,
} from '../../codex/abilityDemoScenarios';
import { CLASS_BALANCE } from '../../engine/classes';
import { axialToOffset, isValidHex, offsetToAxial } from '../../engine/hex';
import type { BattleSnapshot, BattleUnitState, Team, Tier, UnitClassId, VisualEffect } from '../../engine/types';
import {
  TIER_RANK_ICON_BY_TEAM,
  computeExeAttackVisualPosition,
  drawArenaTargetIndicator,
  drawArenaVisualEffect,
  drawBarbarianThresholdSlit,
  drawFloatingUnitPassiveCounter,
  drawKnightPulse,
  drawRetaliationProjectile,
  drawTauntedStatus,
  easeOutCubic,
  getAssassinSuperPoseState,
  getAssassinSuperSequenceSpec,
  getKnightPulseFootprint,
  getUnitAttackAnimDurationMs,
  getWhiteHitFlashSprite,
  isPendingFlowerAoeImpact,
  traceHexPolygon,
  type KnightPulseKind,
  type KnightPulseLayer,
  traceRoundedRect,
  type VisualCoordMapper,
} from '../arenaVisualEffects';

interface TrainingGroundsCanvasProps {
  active: boolean;
  team: Team;
  classId: UnitClassId;
  tier: Tier;
  abilityId: AbilityDemoId;
  hideTransportControls?: boolean;
}

const CANVAS_W = 620;
const CANVAS_H = 340;
const TRAINING_PITCH_X = 58;
const TRAINING_PITCH_Y = 50;
const TRAINING_TILE_RADIUS = 58 / Math.sqrt(3); // ~33.486 native px matching axial delta
const SIM_TICK_MS = CLASS_BALANCE.tickMs;

const dummySpriteCache = new Map<string, HTMLCanvasElement>();
let dummyShadowCache: HTMLCanvasElement | null = null;
let trainingTileCache: Record<TrainingTileId, HTMLCanvasElement> | null = null;

function getCachedTrainingTiles(): Record<TrainingTileId, HTMLCanvasElement> {
  if (!trainingTileCache) {
    trainingTileCache = {
      plain_grass_01: buildTrainingTileById('plain_grass_01').toCanvas(),
      plain_grass_02: buildTrainingTileById('plain_grass_02').toCanvas(),
      plain_grass_03: buildTrainingTileById('plain_grass_03').toCanvas(),
      training_tile: buildTrainingTileById('training_tile').toCanvas(),
    };
  }
  return trainingTileCache;
}

function getCachedDummySprite(
  dir: Direction8,
  state: AnimState,
  frame: number,
  variant: TargetDummyVariant = 'sad'
): HTMLCanvasElement {
  const key = `${variant}_${dir}_${state}_${frame}`;
  const hit = dummySpriteCache.get(key);
  if (hit) return hit;
  const c =
    variant === 'angry'
      ? drawAngryTargetDummyDirectional(dir, state, frame)
      : drawTargetDummyDirectional(dir, state, frame);
  dummySpriteCache.set(key, c);
  return c;
}

function getCachedDummyShadow(): HTMLCanvasElement {
  if (!dummyShadowCache) {
    dummyShadowCache = drawTargetDummyShadowCanvas();
  }
  return dummyShadowCache;
}

const trainingBackdropCache = new Map<Team, HTMLCanvasElement>();

function getTrainingBackdropCanvas(team: Team): HTMLCanvasElement {
  const cached = trainingBackdropCache.get(team);
  if (cached) return cached;

  const w = CANVAS_W;
  const h = CANVAS_H;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return out;
  ctx.imageSmoothingEnabled = false;

  const px = 2;
  if (team === 'player') {
    // 16-bit Medieval Stone Courtyard Backdrop (#1E1A22 base, ashlar flagstones, bronze sconces)
    ctx.fillStyle = '#18141C';
    ctx.fillRect(0, 0, w, h);

    // Ashlar stone blocks in 2px pixel alignment
    const tileW = 44;
    const tileH = 24;
    const stoneTones = ['#1E1A22', '#211C26', '#1B1720', '#241E29'];
    for (let row = 0; row * tileH < h; row++) {
      const offsetX = (row % 2) * (tileW / 2);
      for (let col = -1; col * tileW < w + tileW; col++) {
        const bx = col * tileW + offsetX;
        const by = row * tileH;
        const hash = ((row * 17 + col * 31) % stoneTones.length + stoneTones.length) % stoneTones.length;
        ctx.fillStyle = stoneTones[hash];
        ctx.fillRect(bx + px, by + px, tileW - px * 2, tileH - px * 2);
        // Top-left stone bevel glint
        ctx.fillStyle = '#2B2432';
        ctx.fillRect(bx + px, by + px, tileW - px * 2, px);
        ctx.fillRect(bx + px, by + px, px, tileH - px * 2);
        // Bottom-right mortar shadow
        ctx.fillStyle = '#120F16';
        ctx.fillRect(bx + px, by + tileH - px, tileW - px, px);
        ctx.fillRect(bx + tileW - px, by + px, px, tileH - px);
      }
    }

    // Subtle pixel-dithered vignette around perimeter
    ctx.fillStyle = 'rgba(13, 11, 16, 0.55)';
    for (let y = 0; y < h; y += px * 2) {
      for (let x = 0; x < w; x += px * 2) {
        const edge = x < 28 || x > w - 30 || y < 22 || y > h - 24;
        const outer = x < 12 || x > w - 14 || y < 10 || y > h - 12;
        if (outer || (edge && ((x + y) / (px * 2)) % 2 === 0)) {
          ctx.fillRect(x, y, px, px);
        }
      }
    }

    // Decorative bronze stone corner brackets
    const drawCornerBracket = (cx: number, cy: number, dx: number, dy: number) => {
      ctx.fillStyle = '#0D0B10';
      ctx.fillRect(cx, cy, 14, 14);
      ctx.fillStyle = '#8C5828';
      ctx.fillRect(cx + 2, cy + 2, 10, 10);
      ctx.fillStyle = '#E2B76B';
      ctx.fillRect(cx + (dx > 0 ? 2 : 6), cy + (dy > 0 ? 2 : 6), 6, 4);
      ctx.fillStyle = '#F5C26B';
      ctx.fillRect(cx + 4, cy + 4, 2, 2);
    };
    drawCornerBracket(6, 6, 1, 1);
    drawCornerBracket(w - 20, 6, -1, 1);
    drawCornerBracket(6, h - 20, 1, -1);
    drawCornerBracket(w - 20, h - 20, -1, -1);
  } else {
    // 16-bit Brushed Gunmetal Steel Test Bay Deck (#121822 base, bolted plates, cyan/crimson LED rails)
    ctx.fillStyle = '#0F141D';
    ctx.fillRect(0, 0, w, h);

    const plateW = 62;
    const plateH = 34;
    for (let row = 0; row * plateH < h; row++) {
      for (let col = 0; col * plateW < w; col++) {
        const bx = col * plateW;
        const by = row * plateH;
        const alt = (row + col) % 2 === 0;
        ctx.fillStyle = alt ? '#151D28' : '#121923';
        ctx.fillRect(bx + px, by + px, plateW - px * 2, plateH - px * 2);

        // Brushed steel horizontal grain streaks
        ctx.fillStyle = '#1B2534';
        ctx.fillRect(bx + 6, by + 8, plateW - 16, px);
        ctx.fillRect(bx + 12, by + 20, plateW - 22, px);

        // Top-left bevel highlight & bottom-right seam
        ctx.fillStyle = '#253142';
        ctx.fillRect(bx + px, by + px, plateW - px * 2, px);
        ctx.fillStyle = '#0B0E14';
        ctx.fillRect(bx, by + plateH - px, plateW, px);
        ctx.fillRect(bx + plateW - px, by, px, plateH);

        // Corner bolts on outer deck perimeter
        if (row === 0 || row === 9 || col === 0 || col === 9) {
          ctx.fillStyle = '#4A596E';
          ctx.fillRect(bx + 4, by + 4, 2, 2);
          ctx.fillRect(bx + plateW - 8, by + plateH - 8, 2, 2);
        }
      }
    }

    // Etched cyan alignment rails framing the combat bay
    ctx.fillStyle = 'rgba(56, 242, 255, 0.22)';
    ctx.fillRect(24, 16, w - 48, 2);
    ctx.fillRect(24, h - 18, w - 48, 2);
    ctx.fillRect(18, 22, 2, h - 44);
    ctx.fillRect(w - 20, 22, 2, h - 44);

    // Corner steel caps with glowing cyan / crimson LED pips
    const drawSteelLed = (cx: number, cy: number, led: string) => {
      ctx.fillStyle = '#0D0B10';
      ctx.fillRect(cx, cy, 14, 14);
      ctx.fillStyle = '#4B586B';
      ctx.fillRect(cx + 2, cy + 2, 10, 10);
      ctx.fillStyle = '#7A899E';
      ctx.fillRect(cx + 2, cy + 2, 8, 2);
      ctx.fillStyle = led;
      ctx.fillRect(cx + 5, cy + 5, 4, 4);
    };
    drawSteelLed(6, 6, '#38F2FF');
    drawSteelLed(w - 20, 6, '#FF3B30');
    drawSteelLed(6, h - 20, '#38F2FF');
    drawSteelLed(w - 20, h - 20, '#FF3B30');
  }

  trainingBackdropCache.set(team, out);
  return out;
}

type TransportSpriteKind = 'play' | 'pause' | 'step' | 'restart';
const transportSpriteUrlCache = new Map<string, string>();

function getTransportSpriteUrl(kind: TransportSpriteKind, isMachines: boolean): string {
  const cacheKey = `${kind}_${isMachines ? 'm' : 'h'}`;
  const hit = transportSpriteUrlCache.get(cacheKey);
  if (hit) return hit;

  const g = new PixelGrid(12, 12);
  const o = hexCol('#0D0B10');
  const hi = hexCol('#EDE3CE');
  const mid = isMachines ? hexCol('#38F2FF') : hexCol('#F5C26B');
  const shade = isMachines ? hexCol('#1A8F9E') : hexCol('#A66B2B');

  const maps: Record<TransportSpriteKind, readonly string[]> = {
    play: [
      '..oo........',
      '.oHMo.......',
      '.oHMMo......',
      '.oHMMMo.....',
      '.oHMMMMo....',
      '.oHMMMMMo...',
      '.oHMMMMo....',
      '.oHMMMo.....',
      '.oHMMo......',
      '.oHMo.......',
      '..oo........',
      '............',
    ],
    pause: [
      '.ooo..ooo...',
      'oHMo..oHMo..',
      'oHMo..oHMo..',
      'oHMo..oHMo..',
      'oHMo..oHMo..',
      'oHMo..oHMo..',
      'oHMo..oHMo..',
      'oHMo..oHMo..',
      'oSMo..oSMo..',
      'oSSo..oSSo..',
      '.ooo..ooo...',
      '............',
    ],
    step: [
      '.oo.....ooo.',
      'oHMo...oHMo.',
      'oHMMo..oHMo.',
      'oHMMMo.oHMo.',
      'oHMMMo.oHMo.',
      'oHMMMo.oHMo.',
      'oHMMo..oHMo.',
      'oHMo...oSMo.',
      'oSSo...oSSo.',
      '.oo.....ooo.',
      '............',
      '............',
    ],
    restart: [
      '...oooooo...',
      '.ooHHMMMMo..',
      'oHHMooSSMMo.',
      'oHMo....oSMo',
      'oMo......ooo',
      'oMo....ooo..',
      'oSMo..oHMMo.',
      '.oSMooHHMo..',
      '..oMMMMMo...',
      '...ooooo....',
      '............',
      '............',
    ],
  };

  const rows = maps[kind];
  for (let y = 0; y < 12; y++) {
    const row = rows[y] ?? '';
    for (let x = 0; x < 12; x++) {
      const ch = row[x];
      if (ch === 'o') g.set(x, y, o);
      else if (ch === 'H') g.set(x, y, hi);
      else if (ch === 'M') g.set(x, y, mid);
      else if (ch === 'S') g.set(x, y, shade);
    }
  }

  const src = g.toCanvas();
  const out = document.createElement('canvas');
  out.width = 24;
  out.height = 24;
  const octx = out.getContext('2d');
  let url = '';
  if (octx) {
    octx.imageSmoothingEnabled = false;
    octx.drawImage(src, 0, 0, 24, 24);
    url = out.toDataURL('image/png');
  }
  transportSpriteUrlCache.set(cacheKey, url);
  return url;
}

const PixelTransportSprite: React.FC<{
  kind: TransportSpriteKind;
  isMachines: boolean;
  size?: number;
}> = ({ kind, isMachines, size = 14 }) => {
  const url = typeof document !== 'undefined' ? getTransportSpriteUrl(kind, isMachines) : '';
  if (!url) return null;
  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className="block shrink-0"
      style={{ imageRendering: 'pixelated' }}
    />
  );
};

export const TrainingGroundsCanvas: React.FC<TrainingGroundsCanvasProps> = ({
  active,
  team,
  classId,
  tier,
  abilityId,
  hideTransportControls = false,
}) => {
  const demoRun = useMemo(() => {
    const scenario = AbilityDemoScenarioFactory.create({ team, classId, tier, abilityId });
    return runAbilityDemoScenario(scenario);
  }, [team, classId, tier, abilityId]);

  const { scenario, playbackSnapshots, summaryMetric } = demoRun;
  const totalFrames = Math.max(1, playbackSnapshots.length);

  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [snapIndex, setSnapIndex] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapIndexRef = useRef(0);
  const lastStepTimeRef = useRef(0);
  const lastScenarioKeyRef = useRef('');
  const deathTickMapRef = useRef<Map<string, number>>(new Map());
  const attackStartTickMapRef = useRef<Map<string, number>>(new Map());
  const attackAnimMapRef = useRef<
    Map<
      string,
      {
        startMs: number;
        durationMs: number;
        originQ: number;
        originR: number;
        targetQ?: number;
        targetR?: number;
        strikeWispsFired?: boolean;
        vanishWispMs?: number;
      }
    >
  >(new Map());
  const exeWispsRef = useRef<
    Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      bornMs: number;
      lifeMs: number;
      color: string;
    }>
  >([]);
  const barrierBreakTickRef = useRef<Map<string, number>>(new Map());
  const prevShieldRef = useRef<Map<string, number>>(new Map());
  const dummyMoveMapRef = useRef<
    Map<string, { fromQ: number; fromR: number; toQ: number; toR: number; startMs: number }>
  >(new Map());
  const superAnimMapRef = useRef<
    Map<
      string,
      {
        startMs: number;
        durationMs: number;
        originQ?: number;
        originR?: number;
        originFacing?: Direction8;
        totalSteps?: number;
        tpStep?: number;
        effectId?: string;
      }
    >
  >(new Map());
  const passiveAnimMapRef = useRef<Map<string, { startMs: number; durationMs: number }>>(new Map());
  const retainedSuperEffectsRef = useRef<
    Map<string, { eff: VisualEffect; startMs: number; durationMs: number; totalSteps: number }>
  >(new Map());
  const lastProcessedSnapIdxRef = useRef(-1);
  const tweenStartRef = useRef(0);

  const resetPlaybackTrackers = useCallback(() => {
    deathTickMapRef.current.clear();
    attackStartTickMapRef.current.clear();
    attackAnimMapRef.current.clear();
    exeWispsRef.current = [];
    barrierBreakTickRef.current.clear();
    prevShieldRef.current.clear();
    dummyMoveMapRef.current.clear();
    superAnimMapRef.current.clear();
    passiveAnimMapRef.current.clear();
    retainedSuperEffectsRef.current.clear();
    lastProcessedSnapIdxRef.current = -1;
  }, []);

  // Reset playback immediately whenever unit/faction/tier/ability changes or popup closes
  useEffect(() => {
    lastScenarioKeyRef.current = scenario.id;
    snapIndexRef.current = 0;
    lastStepTimeRef.current = performance.now();
    tweenStartRef.current = performance.now();
    resetPlaybackTrackers();
    setSnapIndex(0);
    setPlaying(active);
  }, [active, scenario.id, resetPlaybackTrackers]);

  useEffect(() => {
    return () => {
      resetPlaybackTrackers();
    };
  }, [resetPlaybackTrackers]);

  // Ensure unit/UI sprite sheets are preloaded cleanly
  useEffect(() => {
    if (!active) return;
    for (const anim of ['idle', 'move', 'attack', 'passive', 'super', 'hit', 'death'] as const) {
      const a = assetManager.resolveUnitSprite(team, classId, anim);
      if (a) void assetManager.loadImage(a);
    }
    if (classId === 'knight') {
      for (const anim of ['idle', 'attack', 'hit', 'death'] as const) {
        const allyAsset = assetManager.resolveUnitSprite(team, 'archer', anim);
        if (allyAsset) void assetManager.loadImage(allyAsset);
      }
    }
  }, [active, team, classId]);

  const handleRestart = useCallback(() => {
    snapIndexRef.current = 0;
    lastStepTimeRef.current = performance.now();
    tweenStartRef.current = performance.now();
    resetPlaybackTrackers();
    setSnapIndex(0);
    setPlaying(true);
  }, [resetPlaybackTrackers]);

  const handleStep = useCallback(() => {
    setPlaying(false);
    const next = (snapIndexRef.current + 1) % totalFrames;
    if (next === 0) {
      resetPlaybackTrackers();
    }
    snapIndexRef.current = next;
    tweenStartRef.current = performance.now();
    setSnapIndex(next);
  }, [totalFrames, resetPlaybackTrackers]);

  // Safety timeout watchdog for auto-looping stalled demos
  useEffect(() => {
    if (!active || !playing) return;
    const watchdog = window.setInterval(() => {
      if (performance.now() - lastStepTimeRef.current > scenario.safetyTimeoutMs) {
        handleRestart();
      }
    }, 1000);
    return () => window.clearInterval(watchdog);
  }, [active, playing, scenario.safetyTimeoutMs, handleRestart]);

  // Compute grid layout + coordinate mapper for current Training Ground bounds
  const layout = useMemo(() => {
    const { minCol, maxCol, minRow, maxRow } = scenario.bounds;
    const colsCount = maxCol - minCol + 1;
    const rowsCount = maxRow - minRow + 1;
    // Account for odd-r half-hex stagger and full 100x100 tile overhang around centers
    const spanW = (colsCount - 0.5) * TRAINING_PITCH_X + 76;
    const spanH = (rowsCount - 1) * TRAINING_PITCH_Y + 86;
    const tileScale = Math.max(
      0.95,
      Math.min(1.52, (CANVAS_W - 28) / spanW, (CANVAS_H - 36) / spanH)
    );

    const gridW = ((colsCount - 1) + 0.5) * TRAINING_PITCH_X * tileScale;
    const gridH = (rowsCount - 1) * TRAINING_PITCH_Y * tileScale;
    // Slight vertical shift down to leave top clearance for unit HP bars & floating numbers
    const originX = Math.round((CANVAS_W - gridW) / 2);
    const originY = Math.round((CANVAS_H - gridH) / 2 + 10);

    const hexRadius = TRAINING_TILE_RADIUS * tileScale;
    const spriteScale = tileScale * 0.88;
    const anchorY = 0.62;

    const hexToPixel = (q: number, r: number) => {
      const { col, row } = axialToOffset(q, r);
      const stagger = (r & 1) === 1 ? 0.5 : 0;
      return {
        x: originX + (col - minCol + stagger) * TRAINING_PITCH_X * tileScale,
        y: originY + (maxRow - row) * TRAINING_PITCH_Y * tileScale,
      };
    };

    const tiles: Array<{
      col: number;
      row: number;
      key: string;
      grassTileId: TrainingTileId;
      cx: number;
      cy: number;
    }> = [];
    for (let row = maxRow; row >= minRow; row--) {
      for (let col = minCol; col <= maxCol; col++) {
        const ax = offsetToAxial(col, row);
        const pos = hexToPixel(ax.q, ax.r);
        const key = `${col},${row}`;
        const grassTileId: TrainingTileId = ['plain_grass_01', 'plain_grass_02', 'plain_grass_03'][
          (((col * 7 + row * 13) % 3) + 3) % 3
        ] as TrainingTileId;
        tiles.push({ col, row, key, grassTileId, cx: pos.x, cy: pos.y });
      }
    }

    // Cumulative dirt circle plots per snapshot: whenever a dummy occupies or moves onto a tile, that tile keeps its dirt plot
    const dummyPlotsBySnap: Set<string>[] = [];
    const seenPlots = new Set<string>();
    for (const u of [...scenario.playerFormation, ...scenario.aiFormation]) {
      if (scenario.entityMeta[u.id]?.role === 'dummy') {
        const off = axialToOffset(u.q, u.r);
        seenPlots.add(`${off.col},${off.row}`);
      }
    }
    for (const s of playbackSnapshots) {
      for (const u of s.units) {
        if (scenario.entityMeta[u.id]?.role === 'dummy') {
          const off = axialToOffset(u.q, u.r);
          seenPlots.add(`${off.col},${off.row}`);
        }
      }
      dummyPlotsBySnap.push(new Set(seenPlots));
    }

    const mapper: VisualCoordMapper = {
      hexToPixel,
      hexRadius,
      spriteScale,
      anchorY,
    };

    const boardHexes = tiles.map(({ col, row }) => offsetToAxial(col, row)).filter(({ q, r }) => isValidHex(q, r));
    return { tileScale, tiles, boardHexes, dummyPlotsBySnap, mapper };
  }, [scenario, playbackSnapshots]);

  // Main 60fps canvas animation & playback loop
  useEffect(() => {
    if (!active) return;

    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let holdUntilMs = 0;

    const tickLoop = (now: number) => {
      rafId = window.requestAnimationFrame(tickLoop);

      // Advance snapshot clock when playing
      const tickDuration = SIM_TICK_MS / speed;
      if (playing) {
        if (holdUntilMs > 0) {
          if (now >= holdUntilMs) {
            holdUntilMs = 0;
            snapIndexRef.current = 0;
            lastStepTimeRef.current = now;
            tweenStartRef.current = now;
            resetPlaybackTrackers();
            setSnapIndex(0);
          }
        } else if (now - lastStepTimeRef.current >= tickDuration) {
          lastStepTimeRef.current = now;
          const next = snapIndexRef.current + 1;
          if (next < totalFrames) {
            snapIndexRef.current = next;
            tweenStartRef.current = now;
            setSnapIndex(next);
          }
          if (next >= totalFrames - 1) {
            holdUntilMs = now + scenario.resetDelayMs;
          }
        }
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const idx = Math.max(0, Math.min(totalFrames - 1, snapIndexRef.current));
      const snap: BattleSnapshot | undefined = playbackSnapshots[idx];
      const prevSnap: BattleSnapshot | undefined = idx > 0 ? playbackSnapshots[idx - 1] : undefined;
      if (!snap) return;

      const tweenProgress = playing
        ? Math.max(0, Math.min(1, (now - tweenStartRef.current) / Math.max(16, tickDuration)))
        : 1;

      // 1. Textured 16-bit Stone Courtyard / Steel Test Bay Backdrop
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(getTrainingBackdropCanvas(team), 0, 0, CANVAS_W, CANVAS_H);

      // 2. Render Training Grounds Hex Tiles (back-to-front so 2.5D soil borders overlap downward cleanly)
      const tilesMap = getCachedTrainingTiles();
      const tileDrawSize = Math.round(100 * layout.tileScale);
      const tileCenterOffX = TRAINING_HEX_CX * layout.tileScale;
      const tileCenterOffY = TRAINING_HEX_CY * layout.tileScale;
      const activePlotKeys = layout.dummyPlotsBySnap[idx];
      ctx.imageSmoothingEnabled = false;
      for (const cell of layout.tiles) {
        const tileId = activePlotKeys?.has(cell.key) ? 'training_tile' : cell.grassTileId;
        const img = tilesMap[tileId];
        ctx.drawImage(
          img,
          Math.round(cell.cx - tileCenterOffX),
          Math.round(cell.cy - tileCenterOffY),
          tileDrawSize,
          tileDrawSize
        );
      }

      // 3. Highlight active zone tiles (Mage T3 Frost / Static Field slow indicator)
      for (const eff of snap.effects) {
        if (eff.type === 'flower_aoe' && eff.maxTtlTicks > 14) {
          const p = layout.mapper.hexToPixel(eff.q, eff.r);
          ctx.save();
          traceHexPolygon(ctx, p, layout.mapper.hexRadius * 1.45);
          ctx.strokeStyle =
            eff.team === 'ai' ? 'rgba(56, 189, 248, 0.35)' : 'rgba(186, 230, 253, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 4. Track per-unit death ticks & shield break ticks
      for (const u of snap.units) {
        if (!u.alive && !deathTickMapRef.current.has(u.id)) {
          deathTickMapRef.current.set(u.id, snap.tick);
        } else if (u.alive) {
          deathTickMapRef.current.delete(u.id);
        }
        const prevSh = prevShieldRef.current.get(u.id) ?? 0;
        if (prevSh > 0 && u.shield === 0 && u.alive) {
          barrierBreakTickRef.current.set(u.id, now);
        }
        prevShieldRef.current.set(u.id, u.shield);
      }

      // 5. Compute interpolated visual positions for units (teleports snap cleanly, never dash!)
      const prevUnitById = new Map<string, BattleUnitState>();
      if (prevSnap) {
        for (const pu of prevSnap.units) prevUnitById.set(pu.id, pu);
      }

      const snapChanged = idx !== lastProcessedSnapIdxRef.current;
      if (snapChanged) {
        lastProcessedSnapIdxRef.current = idx;
      }

      if (!reduced && snapChanged) {
        for (const eff of snap.effects) {
          if (eff.type === 'shadow_slash' || eff.type === 'teleport') {
            const existing = retainedSuperEffectsRef.current.get(eff.id);
            if (existing) {
              existing.eff = eff;
            } else {
              const spec = getAssassinSuperSequenceSpec(eff.team);
              retainedSuperEffectsRef.current.set(eff.id, {
                eff,
                startMs: now,
                durationMs: Math.round(spec.totalDurationMs / speed),
                totalSteps: spec.totalSteps,
              });
            }
          }
        }
      }

      const superStepByEffectId = new Map<string, number>();
      const activeRenderEffects: VisualEffect[] = [...snap.effects];
      if (!reduced) {
        if (playing) {
          const seenInLive = new Set(activeRenderEffects.map((e) => e.id));
          for (const [id, r] of retainedSuperEffectsRef.current.entries()) {
            const elapsed = now - r.startMs;
            if (elapsed >= r.durationMs) {
              retainedSuperEffectsRef.current.delete(id);
              continue;
            }
            const step = Math.min(
              r.totalSteps - 1,
              Math.max(0, Math.floor((elapsed / Math.max(1, r.durationMs)) * r.totalSteps))
            );
            superStepByEffectId.set(id, step);
            if (!seenInLive.has(id)) {
              activeRenderEffects.push(r.eff);
            }
          }
        } else {
          for (const eff of snap.effects) {
            if (eff.type === 'shadow_slash' || eff.type === 'teleport') {
              const spec = getAssassinSuperSequenceSpec(eff.team);
              const frameDelta = Math.max(0, eff.maxTtlTicks - eff.ttlTicks);
              const step = Math.min(
                spec.totalSteps - 1,
                Math.max(0, Math.floor((frameDelta / Math.max(1, eff.maxTtlTicks - 1)) * (spec.totalSteps - 1)))
              );
              superStepByEffectId.set(eff.id, step);
            }
          }
        }
      }

      const unitPixelPos = new Map<string, { x: number; y: number }>();
      const teleportAtDest = new Set<string>();
      for (const eff of activeRenderEffects) {
        if (eff.type === 'teleport' && eff.targetQ !== undefined && eff.targetR !== undefined) {
          teleportAtDest.add(`${eff.targetQ},${eff.targetR}`);
        }
      }

      interface RenderEntry {
        unit: BattleUnitState;
        visualX: number;
        visualY: number;
        facing: Direction8;
        animState: AnimState;
        animFrame: number;
        isDummy: boolean;
        dummyVariant: TargetDummyVariant;
        isAlly: boolean;
        roleLabel: string;
      }

      const entries: RenderEntry[] = [];
      const barrierAssets = getBarrierAssets();

      for (const u of snap.units) {
        const meta = scenario.entityMeta[u.id];
        const isDummy = meta?.role === 'dummy';
        const isAlly = meta?.role === 'ally';
        const currPx = layout.mapper.hexToPixel(u.q, u.r);
        const pu = prevUnitById.get(u.id);

        let vx = currPx.x;
        let vy = currPx.y;

        if (snapChanged && isDummy && pu && (pu.q !== u.q || pu.r !== u.r)) {
          dummyMoveMapRef.current.set(u.id, {
            fromQ: pu.q,
            fromR: pu.r,
            toQ: u.q,
            toR: u.r,
            startMs: now,
          });
        }

        const dummyMoveDurMs = Math.round(380 / speed);
        const activeDummyMove = isDummy ? dummyMoveMapRef.current.get(u.id) : undefined;
        let dummyMoveT = -1;
        if (activeDummyMove) {
          const el = now - activeDummyMove.startMs;
          if (el < dummyMoveDurMs && activeDummyMove.toQ === u.q && activeDummyMove.toR === u.r) {
            dummyMoveT = Math.max(0, Math.min(1, el / dummyMoveDurMs));
            const fromPx = layout.mapper.hexToPixel(activeDummyMove.fromQ, activeDummyMove.fromR);
            const toPx = layout.mapper.hexToPixel(activeDummyMove.toQ, activeDummyMove.toR);
            const easedMove = easeOutCubic(dummyMoveT);
            vx = fromPx.x + (toPx.x - fromPx.x) * easedMove;
            vy = fromPx.y + (toPx.y - fromPx.y) * easedMove;
          } else {
            dummyMoveMapRef.current.delete(u.id);
          }
        }

        const snappedByTeleport =
          u.classId === 'assassin' &&
          (teleportAtDest.has(`${u.q},${u.r}`) ||
            snap.effects.some((e) => e.type === 'shadow_slash' && e.team === u.team));

        if (
          !isDummy &&
          pu &&
          (pu.q !== u.q || pu.r !== u.r) &&
          !snappedByTeleport &&
          tweenProgress < 1
        ) {
          const prevPx = layout.mapper.hexToPixel(pu.q, pu.r);
          vx = prevPx.x + (currPx.x - prevPx.x) * tweenProgress;
          vy = prevPx.y + (currPx.y - prevPx.y) * tweenProgress;
        }

        // Brief melee lunge toward target on swipe frame (skip .exe whose Sprite Studio frames handle dash/backflip)
        if (!isDummy && u.alive && !snappedByTeleport && !(u.team === 'ai' && u.classId === 'assassin')) {
          const swipe = snap.effects.find(
            (e) =>
              e.type === 'melee_swipe' &&
              e.q === u.q &&
              e.r === u.r &&
              e.targetQ !== undefined &&
              e.targetR !== undefined &&
              e.maxTtlTicks - e.ttlTicks <= 2
          );
          if (swipe && swipe.targetQ !== undefined && swipe.targetR !== undefined) {
            const tp = layout.mapper.hexToPixel(swipe.targetQ, swipe.targetR);
            const age = Math.max(0, swipe.maxTtlTicks - swipe.ttlTicks);
            const bump = age === 0 ? 0.18 : 0.08;
            vx += (tp.x - vx) * bump;
            vy += (tp.y - vy) * bump;
          }
        }

        unitPixelPos.set(u.id, { x: vx, y: vy });

        let facing = facingAngleToDirection8(hexDirIndexToAngleRad(u.facingDir));

        const dummyVariant: TargetDummyVariant = meta?.dummyVariant ?? 'sad';
        let animState: AnimState = 'idle';
        let animFrame = 0;

        let atkDurMs = getUnitAttackAnimDurationMs(
          u.classId,
          u.team,
          speed,
          u.atkSpeedStacks,
          u.frenzyTicks > 0
        );
        if (pu && u.attackCount > pu.attackCount) {
          attackStartTickMapRef.current.set(u.id, snap.tick);
          if (snapChanged && !isDummy && !reduced && u.alive) {
            const tgt = u.targetId ? snap.units.find((e) => e.id === u.targetId) : undefined;
            const swipeMatch = snap.effects.find(
              (e) =>
                e.type === 'melee_swipe' &&
                e.team === u.team &&
                e.q === u.q &&
                e.r === u.r &&
                e.targetQ !== undefined &&
                e.targetR !== undefined
            );
            attackAnimMapRef.current.set(u.id, {
              startMs: now,
              durationMs: atkDurMs,
              originQ: u.q,
              originR: u.r,
              targetQ: tgt?.q ?? swipeMatch?.targetQ,
              targetR: tgt?.r ?? swipeMatch?.targetR,
              strikeWispsFired: false,
              vanishWispMs: 0,
            });
          }
        }
        const existingTimedAttack = !isDummy ? attackAnimMapRef.current.get(u.id) : undefined;
        if (existingTimedAttack) atkDurMs = existingTimedAttack.durationMs;
        const atkStartTick = attackStartTickMapRef.current.get(u.id);
        const atkAgeTicks = atkStartTick !== undefined ? snap.tick - atkStartTick : -1;

        const teleportCastEff =
          u.classId === 'assassin' && u.tier < 3
            ? snap.effects.find(
                (e) =>
                  e.type === 'teleport' &&
                  e.team === u.team &&
                  e.targetQ === u.q &&
                  e.targetR === u.r &&
                  e.ttlTicks === e.maxTtlTicks
              )
            : undefined;
        const shadowSlashLive =
          u.classId === 'assassin' && u.tier === 3
            ? snap.effects.find((e) => e.type === 'shadow_slash' && e.shadowSlash?.assassinId === u.id)
            : undefined;
        const hasActiveShadowSlash =
          !isDummy &&
          !reduced &&
          u.classId === 'assassin' &&
          u.tier === 3 &&
          (playing
            ? Array.from(retainedSuperEffectsRef.current.values()).some(
                (r) => r.eff.type === 'shadow_slash' && r.eff.shadowSlash?.assassinId === u.id && now - r.startMs < r.durationMs
              )
            : Boolean(shadowSlashLive && shadowSlashLive.ttlTicks > 1));

        if (snapChanged && !isDummy && !reduced && u.alive) {
          const suiteDef = getSpriteSuiteUnitDef(u.team, u.classId);
          const shadowSlashFired =
            u.classId === 'assassin' &&
            u.tier === 3 &&
            snap.effects.some(
              (e) => e.type === 'shadow_slash' && e.shadowSlash?.assassinId === u.id && e.ttlTicks === e.maxTtlTicks
            );
          const superFired =
            !u.activeCast &&
            !shadowSlashFired &&
            ((pu && pu.energy >= u.maxEnergy && u.energy === 0) || Boolean(teleportCastEff));
          if (superFired) {
            if (u.classId === 'assassin') {
              const spec = getAssassinSuperSequenceSpec(u.team);
              superAnimMapRef.current.set(u.id, {
                startMs: now,
                durationMs: Math.round(spec.totalDurationMs / speed),
                originQ: teleportCastEff?.q ?? pu?.q ?? u.q,
                originR: teleportCastEff?.r ?? pu?.r ?? u.r,
                originFacing: facingAngleToDirection8(hexDirIndexToAngleRad(pu?.facingDir ?? u.facingDir)),
                totalSteps: spec.totalSteps,
                tpStep: spec.tpStep,
                effectId: teleportCastEff?.id,
              });
            } else {
              const totalSuperF = getUnitAnimFrameCount(suiteDef, 'super');
              superAnimMapRef.current.set(u.id, {
                startMs: now,
                durationMs: Math.round((totalSuperF >= 12 ? 780 : 540) / speed),
              });
            }
          }

          const mageCascade =
            u.classId === 'mage' &&
            Boolean(pu && u.attackCount > pu.attackCount) &&
            snap.effects.some(
              (e) => e.type === 'splash_arc' && e.team === u.team && e.ttlTicks === e.maxTtlTicks
            );
          const archerRamp =
            u.classId === 'archer' && Boolean(pu && u.atkSpeedStacks > pu.atkSpeedStacks);
          const frenzyStart =
            u.classId === 'barbarian' && Boolean(pu && pu.frenzyTicks === 0 && u.frenzyTicks > 0);
          const vanishTrigger =
            u.classId === 'assassin' &&
            ((snap.tick <= 2 && u.vanishTicks > 0 && !passiveAnimMapRef.current.has(u.id)) ||
              Boolean(pu && u.killVanishTicks > pu.killVanishTicks && u.killVanishTicks > 0));
          if (frenzyStart || vanishTrigger) {
            passiveAnimMapRef.current.set(u.id, {
              startMs: now,
              durationMs: Math.round(640 / speed),
            });
          } else if (mageCascade || archerRamp) {
            passiveAnimMapRef.current.set(u.id, {
              startMs: now + atkDurMs,
              durationMs: Math.round(640 / speed),
            });
          }
        }

        const timedSuperEntry = !isDummy ? superAnimMapRef.current.get(u.id) : undefined;
        let assassinSuperPose: ReturnType<typeof getAssassinSuperPoseState> | null = null;
        if (!isDummy && !reduced && u.classId === 'assassin' && u.tier < 3) {
          if (
            playing &&
            timedSuperEntry &&
            timedSuperEntry.totalSteps !== undefined &&
            now - timedSuperEntry.startMs < timedSuperEntry.durationMs
          ) {
            const p01 = Math.max(0, (now - timedSuperEntry.startMs) / Math.max(1, timedSuperEntry.durationMs));
            assassinSuperPose = getAssassinSuperPoseState(
              u.team,
              Math.min(timedSuperEntry.totalSteps - 1, Math.floor(p01 * timedSuperEntry.totalSteps))
            );
          } else if (!playing && timedSuperEntry?.effectId) {
            const stepFromSnap = superStepByEffectId.get(timedSuperEntry.effectId);
            if (stepFromSnap !== undefined) {
              assassinSuperPose = getAssassinSuperPoseState(u.team, stepFromSnap);
            }
          }
        }

        if (assassinSuperPose?.atOrigin && timedSuperEntry?.originQ !== undefined && timedSuperEntry.originR !== undefined) {
          const origPx = layout.mapper.hexToPixel(timedSuperEntry.originQ, timedSuperEntry.originR);
          vx = origPx.x;
          vy = origPx.y;
          if (timedSuperEntry.originFacing) facing = timedSuperEntry.originFacing;
          unitPixelPos.set(u.id, { x: vx, y: vy });
        }

        if (hasActiveShadowSlash) {
          continue;
        }

        const pendingFlowerImpact = isPendingFlowerAoeImpact(u, snap.effects);

        if (isDummy) {
          if (!u.alive) {
            animState = 'death';
            const dTick = deathTickMapRef.current.get(u.id) ?? snap.tick;
            animFrame = Math.min(9, Math.max(0, snap.tick - dTick));
          } else if (dummyMoveT >= 0) {
            animState = 'move';
            animFrame = Math.min(7, Math.max(0, Math.floor(dummyMoveT * 8)));
          } else if (dummyVariant === 'angry' && atkAgeTicks >= 0 && atkAgeTicks < 6) {
            animState = 'attack';
            animFrame = Math.min(7, Math.floor((atkAgeTicks / 6) * 8));
          } else if (u.hitFlashTicks > 0 && !pendingFlowerImpact) {
            animState = 'hit';
            animFrame = Math.max(0, Math.min(3, 3 - u.hitFlashTicks));
          } else {
            animState = 'idle';
            animFrame = Math.floor(now / 140) % 6;
          }
        } else {
          const suiteDef = getSpriteSuiteUnitDef(u.team, u.classId);
          const timedSuper = superAnimMapRef.current.get(u.id);
          const timedPassive = passiveAnimMapRef.current.get(u.id);
          const isExe = u.team === 'ai' && u.classId === 'assassin';
          const exeAtkTickSpan = 13;

          if (!u.alive) {
            animState = 'death';
            const dTick = deathTickMapRef.current.get(u.id) ?? snap.tick;
            const totalF = getUnitAnimFrameCount(suiteDef, 'death');
            animFrame = Math.min(totalF - 1, Math.max(0, Math.floor((snap.tick - dTick) * 0.9)));
          } else if (u.activeCast?.kind === 'super') {
            animState = 'super';
            const totalF = getUnitAnimFrameCount(suiteDef, 'super');
            const progress01 =
              (u.activeCast.durationTicks - u.activeCast.remainingTicks) /
              Math.max(1, u.activeCast.durationTicks);
            animFrame = Math.min(totalF - 1, Math.max(0, Math.floor(progress01 * totalF)));
          } else if (assassinSuperPose) {
            animState = assassinSuperPose.animState;
            animFrame = assassinSuperPose.animFrame;
          } else if (timedSuper && now - timedSuper.startMs < timedSuper.durationMs) {
            animState = 'super';
            const totalF = getUnitAnimFrameCount(suiteDef, 'super');
            const p01 = Math.max(0, (now - timedSuper.startMs) / Math.max(1, timedSuper.durationMs));
            animFrame = Math.min(totalF - 1, Math.floor(p01 * totalF));
          } else if (u.activeCast?.kind === 'passive') {
            animState = 'passive';
            const totalF = getUnitAnimFrameCount(suiteDef, 'passive');
            const progress01 =
              (u.activeCast.durationTicks - u.activeCast.remainingTicks) /
              Math.max(1, u.activeCast.durationTicks);
            animFrame = Math.min(totalF - 1, Math.max(0, Math.floor(progress01 * totalF)));
          } else if (
            timedPassive &&
            now >= timedPassive.startMs &&
            now - timedPassive.startMs < timedPassive.durationMs
          ) {
            animState = 'passive';
            const totalF = getUnitAnimFrameCount(suiteDef, 'passive');
            const p01 = Math.max(0, (now - timedPassive.startMs) / Math.max(1, timedPassive.durationMs));
            animFrame = Math.min(totalF - 1, Math.floor(p01 * totalF));
          } else if (
            playing &&
            existingTimedAttack &&
            now >= existingTimedAttack.startMs &&
            now - existingTimedAttack.startMs < existingTimedAttack.durationMs
          ) {
            animState = 'attack';
            const totalF = getUnitAnimFrameCount(suiteDef, 'attack');
            const p01 = (now - existingTimedAttack.startMs) / Math.max(1, existingTimedAttack.durationMs);
            animFrame = Math.min(totalF - 1, Math.floor(p01 * totalF));
            if (
              isExe &&
              !reduced &&
              existingTimedAttack.targetQ !== undefined &&
              existingTimedAttack.targetR !== undefined
            ) {
              const originPx = layout.mapper.hexToPixel(existingTimedAttack.originQ, existingTimedAttack.originR);
              const tgtPx = layout.mapper.hexToPixel(existingTimedAttack.targetQ, existingTimedAttack.targetR);
              const exePos = computeExeAttackVisualPosition(originPx, tgtPx, p01, layout.mapper.hexRadius);
              vx = exePos.x;
              vy = exePos.y;
              unitPixelPos.set(u.id, { x: vx, y: vy });
              if (
                exePos.frame <= 1 &&
                (!existingTimedAttack.vanishWispMs || now - existingTimedAttack.vanishWispMs >= 45)
              ) {
                existingTimedAttack.vanishWispMs = now;
                exeWispsRef.current.push({
                  x: vx + (Math.random() - 0.5) * 14,
                  y: vy + (Math.random() - 0.5) * 8,
                  vx: (Math.random() - 0.5) * 26,
                  vy: -16 - Math.random() * 14,
                  size: 2.2,
                  bornMs: now,
                  lifeMs: 280,
                  color: Math.random() < 0.5 ? '#5eead4' : '#e0fffe',
                });
              } else if (exePos.frame >= 3 && !existingTimedAttack.strikeWispsFired) {
                existingTimedAttack.strikeWispsFired = true;
                const atkAngle = Math.atan2(tgtPx.y - originPx.y, tgtPx.x - originPx.x);
                for (let k = 0; k < 6; k++) {
                  const spread = atkAngle + (k - 2.5) * 0.34;
                  exeWispsRef.current.push({
                    x: tgtPx.x + (Math.random() - 0.5) * 8,
                    y: tgtPx.y - 6 + (Math.random() - 0.5) * 6,
                    vx: Math.cos(spread) * 52,
                    vy: Math.sin(spread) * 34 - 10,
                    size: 2.5,
                    bornMs: now,
                    lifeMs: 260,
                    color: k % 2 === 0 ? '#5eead4' : '#e0fffe',
                  });
                }
              }
            }
          } else if (!playing && atkAgeTicks >= 0 && atkAgeTicks < (isExe ? exeAtkTickSpan : 9)) {
            animState = 'attack';
            const totalF = getUnitAnimFrameCount(suiteDef, 'attack');
            const p01 = atkAgeTicks / (isExe ? exeAtkTickSpan : 9);
            animFrame = Math.min(totalF - 1, Math.floor(p01 * totalF));
            if (
              isExe &&
              !reduced &&
              existingTimedAttack &&
              existingTimedAttack.targetQ !== undefined &&
              existingTimedAttack.targetR !== undefined
            ) {
              const originPx = layout.mapper.hexToPixel(existingTimedAttack.originQ, existingTimedAttack.originR);
              const tgtPx = layout.mapper.hexToPixel(existingTimedAttack.targetQ, existingTimedAttack.targetR);
              const exePos = computeExeAttackVisualPosition(originPx, tgtPx, p01, layout.mapper.hexRadius);
              vx = exePos.x;
              vy = exePos.y;
              unitPixelPos.set(u.id, { x: vx, y: vy });
            }
          } else if (pu && (pu.q !== u.q || pu.r !== u.r) && !snappedByTeleport) {
            animState = 'move';
            const totalF = getUnitAnimFrameCount(suiteDef, 'move');
            animFrame = Math.floor(now / 95) % totalF;
          } else if (u.hitFlashTicks > 0 && !pendingFlowerImpact) {
            animState = 'hit';
            const totalF = getUnitAnimFrameCount(suiteDef, 'hit');
            animFrame = Math.min(totalF - 1, Math.max(0, 3 - u.hitFlashTicks));
          } else {
            animState = 'idle';
            const totalF = getUnitAnimFrameCount(suiteDef, 'idle');
            animFrame = Math.floor(now / 135) % totalF;
          }
        }

        entries.push({
          unit: u,
          visualX: vx,
          visualY: vy,
          facing,
          animState,
          animFrame,
          isDummy,
          dummyVariant,
          isAlly,
          roleLabel: meta?.label ?? u.classId,
        });
      }

      // Depth-sort back-to-front by Y (dead units slightly behind live units)
      entries.sort((a, b) => {
        if (a.unit.alive !== b.unit.alive) return a.unit.alive ? 1 : -1;
        return a.visualY - b.visualY;
      });

      const knightPulses = snap.effects.flatMap((eff) => {
        const kind: KnightPulseKind | null = eff.type === 'taunt_ring' ? 'taunt'
          : eff.type === 'aoe_ring' && eff.classId === 'knight' ? 'shield'
          : null;
        return kind ? [{
          kind,
          footprint: getKnightPulseFootprint(eff, layout.mapper, layout.boardHexes),
          progress: 1 - eff.ttlTicks / Math.max(1, eff.maxTtlTicks),
          team: eff.team,
        }] : [];
      });
      const drawKnightPulses = (layer: KnightPulseLayer) => {
        for (const { footprint, progress, team, kind } of knightPulses) {
          drawKnightPulse(ctx, footprint, progress, team, kind, layer);
        }
      };
      drawKnightPulses('area');

      // 7. Render Shadows, Sprites, Status Overlays, Barriers
      for (const entry of entries) {
        const { unit: u, visualX, visualY, facing, animState, animFrame, isDummy, dummyVariant } = entry;
        if (!u.alive && !isDummy) continue;

        if (isDummy) {
          const dScale = layout.tileScale * 0.92;
          const dw = Math.round(100 * dScale);
          const dh = Math.round(100 * dScale);
          const dx = Math.round(visualX - dw / 2);
          const dy = Math.round(visualY - dh * 0.6);

          ctx.imageSmoothingEnabled = false;
          if (u.alive) {
            ctx.drawImage(getCachedDummyShadow(), dx, dy, dw, dh);
          }

          const pendingFlower = isPendingFlowerAoeImpact(u, snap.effects);
          const freezeFromAi = u.freezeSourceTeam ? u.freezeSourceTeam === 'ai' : team === 'ai';
          const frozenSprites =
            u.alive && u.freezeTicks > 0 && !freezeFromAi && !pendingFlower
              ? drawFrozenStatusSprites(Math.floor(now / 120) % 8)
              : null;
          const paralyzedSprites =
            u.alive && u.freezeTicks > 0 && freezeFromAi && !pendingFlower
              ? drawParalyzedStatusSprites(Math.floor(now / 75) % 8)
              : null;
          const stunnedSprites =
            u.alive && u.stunTicks > 0
              ? drawStunnedStatusSprites(Math.floor(now / 100) % 8)
              : null;
          const jitterX =
            paralyzedSprites && Math.floor(now / 55) % 2 === 0 ? 1 : paralyzedSprites ? -1 : 0;

          if (frozenSprites) ctx.drawImage(frozenSprites.bg, dx, dy, dw, dh);
          if (paralyzedSprites) ctx.drawImage(paralyzedSprites.bg, dx, dy, dw, dh);
          if (stunnedSprites) ctx.drawImage(stunnedSprites.bg, dx, dy, dw, dh);

          const dummySprite = getCachedDummySprite(facing, animState, animFrame, dummyVariant);
          const finalDummySprite =
            u.alive && u.hitFlashTicks > 0 && !pendingFlower
              ? getWhiteHitFlashSprite(dummySprite, u.hitFlashTicks)
              : dummySprite;
          ctx.drawImage(finalDummySprite, dx + jitterX, dy, dw, dh);

          if (frozenSprites) ctx.drawImage(frozenSprites.fg, dx, dy, dw, dh);
          if (paralyzedSprites) ctx.drawImage(paralyzedSprites.fg, dx, dy, dw, dh);
          if (stunnedSprites) ctx.drawImage(stunnedSprites.fg, dx, dy, dw, dh);
          continue;
        }

        // Standard unit or allied Archer
        const suiteDef = getSpriteSuiteUnitDef(u.team, u.classId);
        const isFrenzied = u.classId === 'barbarian' && u.frenzyTicks > 0;
        const isStealthed = u.classId === 'assassin' && u.vanishTicks > 0;
        const sprite = getArenaCombatSprite(
          suiteDef,
          facing,
          animState,
          animFrame,
          suiteDef.id === 'e403' && u.shield > 0 && animState !== 'super',
          false,
          suiteDef.id === 'strider' ? u.atkSpeedStacks : 0,
          suiteDef.id === 'rzr' && isFrenzied
        );
        const dw = Math.round(sprite.width * layout.mapper.spriteScale);
        const dh = Math.round(sprite.height * layout.mapper.spriteScale);
        const dx = Math.round(visualX - dw / 2);
        const dy = Math.round(visualY - dh * layout.mapper.anchorY);

        // Ground shadow
        ctx.save();
        ctx.fillStyle = 'rgba(10, 14, 18, 0.42)';
        ctx.beginPath();
        ctx.ellipse(visualX, visualY + 4, layout.mapper.hexRadius * 0.42, layout.mapper.hexRadius * 0.17, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const pendingFlowerUnit = isPendingFlowerAoeImpact(u, snap.effects);
        const unitFreezeFromAi = u.freezeSourceTeam ? u.freezeSourceTeam === 'ai' : team === 'ai';
        const unitFrozenSprites =
          u.alive && u.freezeTicks > 0 && !unitFreezeFromAi && !pendingFlowerUnit
            ? drawFrozenStatusSprites(Math.floor(now / 120) % 8)
            : null;
        const unitParalyzedSprites =
          u.alive && u.freezeTicks > 0 && unitFreezeFromAi && !pendingFlowerUnit
            ? drawParalyzedStatusSprites(Math.floor(now / 75) % 8)
            : null;
        const unitStunnedSprites =
          u.alive && u.stunTicks > 0
            ? drawStunnedStatusSprites(Math.floor(now / 100) % 8)
            : null;
        const unitJitterX =
          unitParalyzedSprites && Math.floor(now / 55) % 2 === 0
            ? 1
            : unitParalyzedSprites
              ? -1
              : 0;

        const rageFlames =
          u.alive && suiteDef.id === 'barbarian' && isFrenzied && animState !== 'passive'
            ? drawBarbarianRageFlameSprites(Math.floor(now / 95) % 8)
            : null;
        const archerWisps =
          u.alive && suiteDef.id === 'archer' && u.atkSpeedStacks > 0 && animState !== 'passive'
            ? drawArcherRapidWispSprites(u.atkSpeedStacks, Math.floor(now / 85) % 8)
            : null;

        ctx.imageSmoothingEnabled = false;
        if (rageFlames) ctx.drawImage(rageFlames.bg, dx, dy, dw, dh);
        if (archerWisps) ctx.drawImage(archerWisps.bg, dx, dy, dw, dh);
        if (unitFrozenSprites) ctx.drawImage(unitFrozenSprites.bg, dx, dy, dw, dh);
        if (unitParalyzedSprites) ctx.drawImage(unitParalyzedSprites.bg, dx, dy, dw, dh);
        if (unitStunnedSprites) ctx.drawImage(unitStunnedSprites.bg, dx, dy, dw, dh);

        const isStealth =
          u.alive &&
          (suiteDef.id === 'assassin' || suiteDef.id === 'exe') &&
          isStealthed &&
          animState !== 'attack' &&
          animState !== 'passive' &&
          animState !== 'super';
        const baseUnitSprite = isStealth
          ? suiteDef.id === 'exe'
            ? getExeVanishGhostSprite(
                sprite,
                `demo_${suiteDef.id}_${facing}_${animState}_${animFrame}`,
                Math.floor(now / 95) % 8
              )
            : getAssassinStealthAuraSprite(
                sprite,
                `demo_${suiteDef.id}_${facing}_${animState}_${animFrame}`,
                Math.floor(now / 95) % 8
              )
          : sprite;
        const finalUnitSprite =
          u.alive && u.hitFlashTicks > 0 && !pendingFlowerUnit
            ? getWhiteHitFlashSprite(baseUnitSprite, u.hitFlashTicks)
            : baseUnitSprite;
        ctx.drawImage(finalUnitSprite, dx + unitJitterX, dy, dw, dh);

        if (rageFlames) ctx.drawImage(rageFlames.fg, dx, dy, dw, dh);
        if (archerWisps) ctx.drawImage(archerWisps.fg, dx, dy, dw, dh);
        if (unitFrozenSprites) ctx.drawImage(unitFrozenSprites.fg, dx, dy, dw, dh);
        if (unitParalyzedSprites) ctx.drawImage(unitParalyzedSprites.fg, dx, dy, dw, dh);
        if (unitStunnedSprites) ctx.drawImage(unitStunnedSprites.fg, dx, dy, dw, dh);

        if (
          u.alive &&
          u.shield > 0 &&
          !(animState === 'super' && animFrame >= (suiteDef.id === 'e403' ? 6 : 7))
        ) {
          const frames =
            u.team === 'ai' ? barrierAssets.redBubbleFrames : barrierAssets.blueBubbleFrames;
          const bubble = frames[Math.floor(now / 200) % frames.length];
          ctx.drawImage(bubble, dx, dy, dw, dh);
        }

        const brkAt = barrierBreakTickRef.current.get(u.id);
        if (brkAt && now - brkAt < 260) {
          ctx.drawImage(
            u.team === 'ai' ? barrierAssets.redBreakSprite : barrierAssets.blueBreakSprite,
            dx,
            dy,
            dw,
            dh
          );
        }
      }

      drawKnightPulses('icon');

      // 8. Combat VFX & Floating Damage / Heal Numbers
      for (const eff of activeRenderEffects) {
        if (eff.type === 'taunt_ring' || eff.type === 'aoe_ring') continue;
        drawArenaVisualEffect(
          ctx,
          eff,
          true,
          false,
          reduced,
          unitPixelPos,
          snap.units,
          activeRenderEffects,
          layout.mapper,
          superStepByEffectId.get(eff.id)
        );
      }

      // 8a. Traveling simulation-driven retaliation shard projectiles
      for (const proj of snap.retaliationProjectiles ?? []) {
        if (proj.status !== 'traveling') continue;
        drawRetaliationProjectile(
          ctx,
          proj,
          unitPixelPos,
          layout.mapper,
          reduced
        );
      }

      // 8b. Transient .exe vanish/strike teal spark wisps
      if (exeWispsRef.current.length > 0) {
        const aliveWisps: typeof exeWispsRef.current = [];
        for (const w of exeWispsRef.current) {
          const ageSec = (now - w.bornMs) / 1000;
          const maxSec = w.lifeMs / 1000;
          if (ageSec < 0 || ageSec >= maxSec) continue;
          aliveWisps.push(w);
          const t = 1 - ageSec / maxSec;
          const sz = Math.max(1, Math.round(w.size * t));
          const wx = w.x + w.vx * ageSec;
          const wy = w.y + w.vy * ageSec;
          ctx.save();
          ctx.globalAlpha = t * 0.9;
          ctx.fillStyle = w.color;
          ctx.fillRect(Math.round(wx - sz / 2), Math.round(wy - sz / 2), sz, sz);
          ctx.restore();
        }
        exeWispsRef.current = aliveWisps;
      }

      // 9. Knight Passive Taunt Redirection Indicator (shows Flank Dummy target switching onto Knight)
      if (classId === 'knight' && abilityId === 'passive') {
        const redir = snap.units.find(
          (u) => u.alive && scenario.entityMeta[u.id]?.dummyBehavior === 'redirect_attacker'
        );
        if (redir && redir.targetId) {
          const tgt = snap.units.find((u) => u.alive && u.id === redir.targetId);
          if (tgt) {
            drawArenaTargetIndicator(
              ctx,
              { q: redir.q, r: redir.r },
              { q: tgt.q, r: tgt.r },
              redir.team,
              'TARGET',
              false,
              undefined,
              unitPixelPos.get(redir.id),
              unitPixelPos.get(tgt.id),
              layout.mapper
            );
          }
        }
      }

      // 10. Crisp Unit HUD Bars, Rank Badges, Status Callouts & Slow/Stun Tags
      for (const entry of entries) {
        const { unit: u, visualX, visualY, isDummy, isAlly } = entry;
        if (!u.alive) continue;

        const dh = Math.round(SPRITE_SIZE * (isDummy ? layout.tileScale * 0.92 : layout.mapper.spriteScale));
        const anchorRatio = isDummy ? 0.6 : layout.mapper.anchorY;
        const topY = Math.round(visualY - dh * anchorRatio);

        const barW = isDummy ? 36 : 42;
        const hpH = 5;
        const manaH = isDummy ? 0 : 3.5;
        const barGap = 1.5;
        const totalBarH = isDummy ? hpH : hpH + barGap + manaH;
        const iconSize = isDummy ? 0 : 15;
        const iconGap = isDummy ? 0 : 2;
        const clusterW = iconSize + iconGap + barW;
        const clusterLeft = Math.round(visualX - clusterW / 2);
        const bx = clusterLeft + iconSize + iconGap;
        const by = Math.round(topY - 6);

        if (!isDummy) {
          const clampedTier = (u.tier >= 3 ? 3 : u.tier <= 1 ? 1 : 2) as 1 | 2 | 3;
          const rankIcon = TIER_RANK_ICON_BY_TEAM[u.team][clampedTier];
          if (rankIcon) {
            const iconY = Math.round(by + (totalBarH - iconSize) / 2);
            const rankAnimFrame =
              !reduced && clampedTier === 3
                ? Math.floor(now / RANK_BADGE_ANIM_FRAME_MS) % RANK_BADGE_ANIM_FRAMES
                : 0;
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(
              getRankBadgeCanvas(rankIcon.id, rankAnimFrame),
              clusterLeft,
              iconY,
              iconSize,
              iconSize
            );
          }
        }

        // HP bar track + fill + shield segment
        traceRoundedRect(ctx, bx - 1, by - 1, barW + 2, hpH + 2, 2.5);
        ctx.fillStyle = '#101216';
        ctx.fill();
        ctx.strokeStyle = '#080A0C';
        ctx.lineWidth = 1;
        ctx.stroke();

        const hpPct = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
        ctx.save();
        traceRoundedRect(ctx, bx, by, barW, hpH, 2);
        ctx.clip();
        if (hpPct > 0) {
          ctx.fillStyle = isDummy
            ? '#E5A96C'
            : u.team === 'player'
              ? '#10b981'
              : '#ef4444';
          traceRoundedRect(ctx, bx, by, Math.round(barW * hpPct), hpH, 2);
          ctx.fill();
        }
        if (u.shield > 0) {
          const maxShieldEst = Math.max(20, u.maxHp * 0.45);
          const shW = Math.round(barW * Math.min(1, u.shield / maxShieldEst));
          if (shW > 0) {
            ctx.fillStyle = u.team === 'ai' ? '#fca5a5' : '#7dd3fc';
            ctx.fillRect(bx, by, shW, 2);
          }
        }
        ctx.restore();
        if (!isDummy && u.classId === 'barbarian') {
          drawBarbarianThresholdSlit(ctx, bx, by, barW, hpH);
        }

        // Mana / Energy bar
        if (!isDummy) {
          const manaY = by + hpH + barGap;
          traceRoundedRect(ctx, bx - 1, manaY - 0.75, barW + 2, manaH + 1.5, 2);
          ctx.fillStyle = '#101216';
          ctx.fill();
          ctx.strokeStyle = '#080A0C';
          ctx.lineWidth = 1;
          ctx.stroke();

          const manaPct = Math.max(0, Math.min(1, u.energy / Math.max(1, u.maxEnergy)));
          if (manaPct > 0) {
            ctx.save();
            traceRoundedRect(ctx, bx, manaY, barW, manaH, 1.5);
            ctx.clip();
            ctx.fillStyle = u.energy >= u.maxEnergy && u.maxEnergy > 0 ? '#F5C542' : '#38bdf8';
            traceRoundedRect(ctx, bx, manaY, Math.round(barW * manaPct), manaH, 1.5);
            ctx.fill();
            ctx.restore();
          }
        }

        // Role / Status Badges
        const taunted = u.tauntTicks > 0;
        const showCloak = !isDummy && u.classId === 'assassin' && u.vanishTicks > 0;
        if (!taunted && isAlly) {
          ctx.save();
          ctx.font = '700 8px "DotGothic16", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#080A0C';
          ctx.fillText('ALLY', visualX + 1, by - 5);
          ctx.fillStyle = '#34D399';
          ctx.fillText('ALLY', visualX, by - 6);
          ctx.restore();
        } else if (!taunted && showCloak) {
          ctx.save();
          ctx.font = '700 8px "DotGothic16", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#080A0C';
          ctx.fillText('CLOAK', visualX + 1, by - 5);
          ctx.fillStyle = u.team === 'ai' ? '#2EE6D0' : '#C084FC';
          ctx.fillText('CLOAK', visualX, by - 6);
          ctx.restore();
        }

        if (!isDummy) {
          drawFloatingUnitPassiveCounter(ctx, {
            visualX,
            topY: by + totalBarH + 1,
            classId: u.classId,
            team: u.team,
            incomingAttackCount: u.incomingAttackCount,
            atkSpeedStacks: u.atkSpeedStacks,
            now,
            reduced,
          });
        }

        if (taunted) {
          drawTauntedStatus(ctx, bx, by, barW, u, now, reduced);
        } else if (u.classId === 'barbarian' && u.frenzyTicks > 0) {
          const callout = drawAngryCalloutEffect(Math.floor(now / 100) % 8);
          const tipX = Math.round(visualX + 10);
          const tipY = Math.round(visualY - 27);
          ctx.drawImage(callout, tipX - CALLOUT_TIP_ANCHOR.x, tipY - CALLOUT_TIP_ANCHOR.y);
        } else if (u.stunTicks > 0) {
          ctx.save();
          ctx.font = '700 8px "DotGothic16", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#080A0C';
          ctx.fillText('STUN', visualX + 1, by - 4);
          ctx.fillStyle = '#F5C542';
          ctx.fillText('STUN', visualX, by - 5);
          ctx.restore();
        } else if (u.freezeTicks > 0 && !isPendingFlowerAoeImpact(u, snap.effects)) {
          const freezeFromAi = u.freezeSourceTeam ? u.freezeSourceTeam === 'ai' : team === 'ai';
          ctx.save();
          ctx.font = '700 8px "DotGothic16", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#080A0C';
          ctx.fillText(freezeFromAi ? 'PARA' : 'FROZEN', visualX + 1, by - 4);
          ctx.fillStyle = '#BAE6FD';
          ctx.fillText(freezeFromAi ? 'PARA' : 'FROZEN', visualX, by - 5);
          ctx.restore();
        } else if (u.atkSlowTicks > 0 || u.moveSlowTicks > 0) {
          ctx.save();
          ctx.font = '700 8px "DotGothic16", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#080A0C';
          ctx.fillText('SLOW', visualX + 1, by - 4);
          ctx.fillStyle = '#7DD3FC';
          ctx.fillText('SLOW', visualX, by - 5);
          ctx.restore();
        }
      }
    };

    lastStepTimeRef.current = performance.now();
    tweenStartRef.current = performance.now();
    rafId = window.requestAnimationFrame(tickLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [active, playing, speed, totalFrames, playbackSnapshots, layout, scenario, team, classId, tier, abilityId]);

  const currentSnap = playbackSnapshots[snapIndex] ?? playbackSnapshots[0];
  const faction = team === 'player' ? 'humanity' : 'machines';

  return (
    <div className={`codex-training-stage codex-panel p-2.5 flex flex-col gap-2 min-w-0 min-h-0 flex-1 is-${faction}`}>
      {/* Compact Header Strip */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="codex-section-kicker shrink-0">Training Grounds</span>
          {!hideTransportControls && (
            <span className="text-[11px] font-semibold text-[#EDE3CE] truncate">
              {scenario.abilityName}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums mr-1" data-training-clock>
            {((currentSnap?.tick ?? 0) * SIM_TICK_MS / 1000).toFixed(1)}s
          </span>
          {!hideTransportControls && (
            <>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className={`codex-ctrl-btn is-${faction} ${playing ? 'is-active' : ''}`}
                aria-label={playing ? 'Pause demonstration' : 'Play demonstration'}
                title={playing ? 'Pause' : 'Play'}
              >
                <PixelTransportSprite kind={playing ? 'pause' : 'play'} isMachines={faction === 'machines'} size={13} />
                <span className="hidden sm:inline">{playing ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={handleStep}
                className={`codex-ctrl-btn is-${faction}`}
                aria-label="Step one tick"
                title="Step Tick"
              >
                <PixelTransportSprite kind="step" isMachines={faction === 'machines'} size={13} />
                <span className="hidden sm:inline">Step</span>
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className={`codex-ctrl-btn is-${faction}`}
                aria-label="Replay demonstration"
                title="Replay"
              >
                <PixelTransportSprite kind="restart" isMachines={faction === 'machines'} size={13} />
                <span className="hidden sm:inline">Replay</span>
              </button>
              <button
                type="button"
                onClick={() => setSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
                className={`codex-ctrl-btn is-${faction} font-mono tabular-nums ${speed > 1 ? 'is-active' : ''}`}
                aria-label="Toggle playback speed"
                title="Playback Speed"
              >
                <span>{speed}x</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Primary Visual Stage */}
      <div className={`codex-training-viewport is-${faction}`}>
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          aria-label={`Training Grounds live demonstration of ${scenario.title}`}
          className="codex-training-canvas"
        />
      </div>

      {!hideTransportControls && (
        <div className={`codex-subpanel is-${faction} px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] min-w-0`}>
          <span className="text-[#EDE3CE] truncate min-w-0">
            {scenario.setupNote ?? scenario.summary}
          </span>
          <span className="font-mono font-bold shrink-0" style={{ color: faction === 'humanity' ? '#F5C26B' : '#38F2FF' }}>
            {summaryMetric}
          </span>
        </div>
      )}
    </div>
  );
};
