import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  UI_BENCH_H,
  UI_BENCH_STANDING_Y,
  UI_BENCH_W,
  getBenchSlots,
  makeGameUiBenchStrip,
} from '../../engine/gameUiBench';
import { makeGameUiDiscardFrame } from '../../engine/gameUiDiscard';
import { ARENA_CANVAS_W, getSpriteSuiteUnitDef } from '../../engine/hexArenaBoard';
import { CLASS_DEFS } from '../engine/classes';
import { getClassNameForSide, resolveTeamAssetFaction } from '../engine/factions';
import type { PlayerFaction, UnitClassId } from '../engine/types';
import type { HoverUnitInfo } from './HexBoardCanvas';

export const SPRITE_BENCH_ORDER: readonly UnitClassId[] = [
  'knight',
  'archer',
  'mage',
  'assassin',
  'barbarian',
];

const BENCH_SCALE = 3;
const BENCH_HEADROOM = 20;
const BENCH_NATIVE_W = UI_BENCH_W;
const BENCH_NATIVE_H = UI_BENCH_H + BENCH_HEADROOM;
const BENCH_CANVAS_W = BENCH_NATIVE_W * BENCH_SCALE;
const BENCH_CANVAS_H = BENCH_NATIVE_H * BENCH_SCALE;
const BENCH_UNIT_DRAW_PX = 52 * BENCH_SCALE;
const BOARD_CANVAS_W = ARENA_CANVAS_W;
const BOARD_UNIT_DRAW_PX = 72; // 100px sprite * ARENA_UNIT_SPRITE_SCALE (0.72)
const BIN_MOUTH_X = UI_BENCH_W / 2;
const BIN_MOUTH_Y = BENCH_HEADROOM + 25;
const DISCARD_ABSORB_SEC = 0.24;
const DISCARD_CLOSE_SEC = 0.2;
const DISCARD_FADE_SEC = 0.31;
const DISCARD_FADE_START_SEC = DISCARD_ABSORB_SEC + DISCARD_CLOSE_SEC;
const DISCARD_TOTAL_SEC = DISCARD_FADE_START_SEC + DISCARD_FADE_SEC;

function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function computeTargetDragSize(cursorY: number, metrics: DragSizeMetrics): number {
  const span = Math.max(1, metrics.benchZoneY - metrics.boardZoneY);
  const t = Math.max(0, Math.min(1, (metrics.benchZoneY - cursorY) / span));
  return metrics.benchSize + (metrics.boardSize - metrics.benchSize) * t;
}

export interface BenchDiscardEvent {
  key: number;
  classId: UnitClassId;
  clientX: number;
  clientY: number;
}

interface BenchDragCursorState {
  cls: UnitClassId;
  x: number;
  y: number;
}

interface BenchPointerStart extends BenchDragCursorState {
  pointerId: number;
}

interface DragSizeMetrics {
  benchSize: number;
  boardSize: number;
  benchZoneY: number;
  boardZoneY: number;
}

interface DiscardAnimState {
  key: number;
  classId: UnitClassId;
  startX: number;
  startY: number;
  t: number;
}

interface SpriteBenchProps {
  playerFaction?: PlayerFaction;
  spaceLeft: number;
  armedBenchClass: UnitClassId | null;
  isDraggingBoardUnit: boolean;
  boardDragOverBench: boolean;
  discardEvent?: BenchDiscardEvent | null;
  onDiscardComplete?: (key: number) => void;
  onArmBenchClass: (cls: UnitClassId | null) => void;
  onDragPointerChange: (pointerId: number | null) => void;
  onDropUnit: (classId: UnitClassId, clientX: number, clientY: number) => void;
  onHoverBench: (info: HoverUnitInfo | null) => void;
}

export const SpriteBench: React.FC<SpriteBenchProps> = ({
  playerFaction = 'magic',
  spaceLeft,
  armedBenchClass,
  isDraggingBoardUnit,
  boardDragOverBench,
  discardEvent = null,
  onDiscardComplete,
  onArmBenchClass,
  onDragPointerChange,
  onDropUnit,
  onHoverBench,
}) => {
  const assetFaction = resolveTeamAssetFaction('player', playerFaction);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoveredClass, setHoveredClass] = useState<UnitClassId | null>(null);
  const [animFrame, setAnimFrame] = useState(0);
  const [floatFrame, setFloatFrame] = useState(0);
  const [dragCursor, setDragCursor] = useState<BenchDragCursorState | null>(null);
  const dragCursorRef = useRef<BenchDragCursorState | null>(null);
  const pointerStartRef = useRef<BenchPointerStart | null>(null);
  const suppressDragClickRef = useRef(false);
  const dragMetricsRef = useRef<DragSizeMetrics | null>(null);
  const currentDragSizeRef = useRef<number>(68);
  const [hoverLidOpen, setHoverLidOpen] = useState(false);
  const [discardAnim, setDiscardAnim] = useState<DiscardAnimState | null>(null);
  const lastDiscardKeyRef = useRef<number>(0);
  const onDiscardCompleteRef = useRef(onDiscardComplete);
  onDiscardCompleteRef.current = onDiscardComplete;

  const measureDragMetrics = useCallback((): DragSizeMetrics => {
    const benchRect = canvasRef.current?.getBoundingClientRect();
    const boardCanvas = document.querySelector<HTMLCanvasElement>(
      '[data-tutorial-target="board-canvas"] canvas'
    );
    const boardRect = boardCanvas?.getBoundingClientRect();

    const benchSize = benchRect
      ? (BENCH_UNIT_DRAW_PX / BENCH_CANVAS_W) * benchRect.width
      : 68;
    const boardSize = boardRect
      ? (BOARD_UNIT_DRAW_PX / BOARD_CANVAS_W) * boardRect.width
      : Math.max(40, benchSize * 0.7);
    const benchZoneY = benchRect
      ? benchRect.top + benchRect.height * 0.42
      : typeof window !== 'undefined'
        ? window.innerHeight - 110
        : 600;
    const boardZoneY = boardRect
      ? Math.min(benchZoneY - 80, boardRect.top + boardRect.height * 0.72)
      : benchZoneY - 140;

    return {
      benchSize,
      boardSize,
      benchZoneY,
      boardZoneY: Math.min(benchZoneY - 40, boardZoneY),
    };
  }, []);

  const finishBenchPointer = useCallback(() => {
    pointerStartRef.current = null;
    if (!dragCursorRef.current) return;
    dragCursorRef.current = null;
    dragMetricsRef.current = null;
    setDragCursor(null);
    onDragPointerChange(null);
    onHoverBench(null);
  }, [onDragPointerChange, onHoverBench]);

  const handleBenchPointerDown = (event: React.PointerEvent<HTMLButtonElement>, cls: UnitClassId) => {
    if (!event.isPrimary || event.button !== 0 || isDraggingBoardUnit || pointerStartRef.current) return;
    suppressDragClickRef.current = false;
    pointerStartRef.current = { cls, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  };

  useEffect(() => {
    const handleBenchPointerMove = (event: PointerEvent) => {
      const start = pointerStartRef.current;
      if (!start || event.pointerId !== start.pointerId) return;
      if (event.pointerType === 'mouse' && !(event.buttons & 1)) {
        finishBenchPointer();
        return;
      }
      if (!dragCursorRef.current) {
        if (Math.hypot(event.clientX - start.x, event.clientY - start.y) <= 5) return;
        suppressDragClickRef.current = true;
        setHoveredClass(null);
        onHoverBench(null);
        setFloatFrame(0);
        const metrics = measureDragMetrics();
        dragMetricsRef.current = metrics;
        currentDragSizeRef.current = computeTargetDragSize(event.clientY, metrics);
        onDragPointerChange(event.pointerId);
      }
      const cursor = { cls: start.cls, x: event.clientX, y: event.clientY };
      dragCursorRef.current = cursor;
      setDragCursor(cursor);
    };
    const handleBenchPointerUp = (event: PointerEvent) => {
      if (pointerStartRef.current?.pointerId !== event.pointerId) return;
      const cursor = dragCursorRef.current;
      finishBenchPointer();
      if (cursor) onDropUnit(cursor.cls, event.clientX, event.clientY);
    };
    const handleBenchPointerCancel = (event: PointerEvent) => {
      if (pointerStartRef.current?.pointerId === event.pointerId) finishBenchPointer();
    };

    window.addEventListener('pointermove', handleBenchPointerMove);
    window.addEventListener('pointerup', handleBenchPointerUp);
    window.addEventListener('pointercancel', handleBenchPointerCancel);
    window.addEventListener('blur', finishBenchPointer);
    return () => {
      window.removeEventListener('pointermove', handleBenchPointerMove);
      window.removeEventListener('pointerup', handleBenchPointerUp);
      window.removeEventListener('pointercancel', handleBenchPointerCancel);
      window.removeEventListener('blur', finishBenchPointer);
    };
  }, [finishBenchPointer, measureDragMetrics, onDragPointerChange, onDropUnit, onHoverBench]);

  useEffect(() => () => {
    if (dragCursorRef.current) onDragPointerChange(null);
  }, [onDragPointerChange]);

  const activeStrip = useMemo(
    () => makeGameUiBenchStrip('active', 'transparent', assetFaction),
    [assetFaction]
  );
  const activeSlots = useMemo(() => getBenchSlots(assetFaction, 'active'), [assetFaction]);
  const dimSlots = useMemo(() => getBenchSlots(assetFaction, 'dim'), [assetFaction]);

  const discardFrames = useMemo(
    () => ({
      normalAjar: makeGameUiDiscardFrame(assetFaction, 'normal', 'ajar', 'transparent'),
      hoverAjar: makeGameUiDiscardFrame(assetFaction, 'hover', 'ajar', 'transparent'),
      hoverOpen: makeGameUiDiscardFrame(assetFaction, 'hover', 'open', 'transparent'),
      refundOpen: makeGameUiDiscardFrame(assetFaction, 'refund', 'open', 'transparent'),
      normalClosed: makeGameUiDiscardFrame(assetFaction, 'normal', 'closed', 'transparent'),
    }),
    [assetFaction]
  );

  // Swing barrel lid cleanly from ajar -> open when dragged board unit hovers onto bench
  useEffect(() => {
    if (!isDraggingBoardUnit || !boardDragOverBench) {
      setHoverLidOpen(false);
      return;
    }
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setHoverLidOpen(true);
      return;
    }
    setHoverLidOpen(false);
    const t = window.setTimeout(() => setHoverLidOpen(true), 100);
    return () => window.clearTimeout(t);
  }, [isDraggingBoardUnit, boardDragOverBench]);

  // Cancel lingering fade-out if user grabs another unit
  useEffect(() => {
    if (isDraggingBoardUnit) {
      setDiscardAnim(null);
    }
  }, [isDraggingBoardUnit]);

  // Pull the unit into the bin, close the lid, and fade the discard overlay.
  useEffect(() => {
    if (!discardEvent || discardEvent.key === lastDiscardKeyRef.current) return;
    lastDiscardKeyRef.current = discardEvent.key;

    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDiscardAnim(null);
      onDiscardCompleteRef.current?.(discardEvent.key);
      return;
    }

    const rect = canvasRef.current?.getBoundingClientRect();
    let startX = BIN_MOUTH_X;
    let startY = BIN_MOUTH_Y - 10;
    if (rect && rect.width > 0 && rect.height > 0) {
      startX = Math.max(
        18,
        Math.min(
          BENCH_NATIVE_W - 18,
          ((discardEvent.clientX - rect.left) / rect.width) * BENCH_NATIVE_W
        )
      );
      startY = Math.max(
        6,
        Math.min(
          BENCH_NATIVE_H - 6,
          ((discardEvent.clientY - rect.top) / rect.height) * BENCH_NATIVE_H
        )
      );
    }

    setDiscardAnim({
      key: discardEvent.key,
      classId: discardEvent.classId,
      startX,
      startY,
      t: 0,
    });

    let rafId = 0;
    const startTs = performance.now();
    const activeKey = discardEvent.key;
    const tickDiscard = (now: number) => {
      const elapsed = (now - startTs) / 1000;
      if (elapsed >= DISCARD_TOTAL_SEC) {
        setDiscardAnim((prev) => (prev?.key === activeKey ? null : prev));
        onDiscardCompleteRef.current?.(activeKey);
        return;
      }
      setDiscardAnim((prev) =>
        prev && prev.key === activeKey ? { ...prev, t: elapsed } : prev
      );
      rafId = window.requestAnimationFrame(tickDiscard);
    };
    rafId = window.requestAnimationFrame(tickDiscard);
    return () => window.cancelAnimationFrame(rafId);
  }, [discardEvent]);

  // Gentle idle animation (respecting prefers-reduced-motion)
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const timer = window.setInterval(() => {
      setAnimFrame((f) => (f + 1) % 8);
    }, 160);
    return () => window.clearInterval(timer);
  }, []);

  // Track cursor coordinates & animate 8-frame South float pose while dragging from bench
  useEffect(() => {
    if (!dragCursor) return;

    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let frameTimer: number | null = null;
    if (!reduced) {
      frameTimer = window.setInterval(() => {
        setFloatFrame((f) => (f + 1) % 8);
      }, 95);
    } else {
      setFloatFrame(0);
    }

    let rafId = 0;
    let lastTs = performance.now();
    const tickSize = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      const cur = dragCursorRef.current;
      const canvas = dragCanvasRef.current;
      if (cur && canvas) {
        const metrics = dragMetricsRef.current ?? measureDragMetrics();
        dragMetricsRef.current = metrics;
        const target = computeTargetDragSize(cur.y, metrics);
        if (reduced) {
          currentDragSizeRef.current = target;
        } else {
          const alpha = 1 - Math.exp(-16 * dt);
          currentDragSizeRef.current += (target - currentDragSizeRef.current) * alpha;
        }
        const px = `${currentDragSizeRef.current.toFixed(1)}px`;
        canvas.style.width = px;
        canvas.style.height = px;
      }
      rafId = window.requestAnimationFrame(tickSize);
    };
    rafId = window.requestAnimationFrame(tickSize);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (frameTimer !== null) window.clearInterval(frameTimer);
    };
  }, [dragCursor !== null, measureDragMetrics]);

  // Render current South float frame into floating drag canvas
  useEffect(() => {
    if (!dragCursor) return;
    const canvas = dragCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const unitDef = getSpriteSuiteUnitDef(assetFaction, dragCursor.cls);
    if (!unitDef) return;
    const sprite = unitDef.drawFn('S', 'float', floatFrame);
    if (canvas.width !== sprite.width || canvas.height !== sprite.height) {
      canvas.width = sprite.width;
      canvas.height = sprite.height;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, 0, 0);
  }, [assetFaction, dragCursor, floatFrame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, BENCH_CANVAS_W, BENCH_CANVAS_H);
    ctx.imageSmoothingEnabled = false;

    const stripTopPx = BENCH_HEADROOM * BENCH_SCALE;
    const standingLineY = (BENCH_HEADROOM + UI_BENCH_STANDING_Y) * BENCH_SCALE;
    const unitDrawSize = 52 * BENCH_SCALE;

    // 1. Base 216x56 Humanity wooden camp bench strip
    ctx.drawImage(activeStrip, 0, stripTopPx, UI_BENCH_W * BENCH_SCALE, UI_BENCH_H * BENCH_SCALE);

    // 2. Per-slot Dim overlay + Selection highlight + Grounded Sprite Suite unit
    SPRITE_BENCH_ORDER.forEach((cls, idx) => {
      const slot = activeSlots[idx];
      const dimSlot = dimSlots[idx];
      const def = CLASS_DEFS[cls];
      if (!slot) return;

      const fits = spaceLeft >= def.space;
      const isArmed = armedBenchClass === cls;
      const isHovered = hoveredClass === cls && !isDraggingBoardUnit && !dragCursor;

      if (!fits && dimSlot) {
        ctx.drawImage(
          dimSlot.drawFn(),
          slot.stripX * BENCH_SCALE,
          (BENCH_HEADROOM + slot.stripY) * BENCH_SCALE,
          slot.width * BENCH_SCALE,
          slot.height * BENCH_SCALE
        );
      }

      if (isArmed || isHovered) {
        const bx = slot.stripX * BENCH_SCALE;
        const by = (BENCH_HEADROOM + slot.stripY) * BENCH_SCALE;
        const bw = slot.width * BENCH_SCALE;
        const bh = slot.height * BENCH_SCALE;
        ctx.save();
        ctx.fillStyle = isArmed
          ? assetFaction === 'machines'
            ? 'rgba(100, 191, 197, 0.16)'
            : 'rgba(228, 188, 120, 0.16)'
          : assetFaction === 'machines'
            ? 'rgba(48, 100, 108, 0.16)'
            : 'rgba(177, 138, 80, 0.14)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = isArmed
          ? assetFaction === 'machines'
            ? '#64BFC5'
            : '#E4BC78'
          : assetFaction === 'machines'
            ? '#30646C'
            : '#B18A50';
        ctx.lineWidth = BENCH_SCALE;
        ctx.strokeRect(
          bx + BENCH_SCALE * 0.5,
          by + BENCH_SCALE * 0.5,
          bw - BENCH_SCALE,
          bh - BENCH_SCALE
        );
        ctx.restore();
      }

      // Remove unit silhouette from the bench while this troop is being dragged
      if (dragCursor?.cls === cls) {
        return;
      }

      const unitDef = getSpriteSuiteUnitDef(assetFaction, cls);
      if (!unitDef) return;
      const facing: 'SE' | 'S' = isArmed || isHovered ? 'SE' : 'S';
      const sprite = unitDef.drawFn(facing, 'idle', animFrame);
      const cx = (slot.stripX + slot.width / 2) * BENCH_SCALE;
      const liftPx = isArmed ? 2 * BENCH_SCALE : isHovered ? BENCH_SCALE : 0;
      const drawX = Math.round(cx - unitDrawSize / 2);
      const drawY = Math.round(standingLineY - unitDrawSize * 0.77 - liftPx);

      ctx.save();
      if (!fits) {
        ctx.globalAlpha = 0.55;
      }
      ctx.drawImage(sprite, drawX, drawY, unitDrawSize, unitDrawSize);
      ctx.restore();
    });

    // 3. Sprite Studio Humanity Discard Overlay & Full Absorb Choreography
    if (isDraggingBoardUnit) {
      const overlay = boardDragOverBench
        ? hoverLidOpen
          ? discardFrames.hoverOpen
          : discardFrames.hoverAjar
        : discardFrames.normalAjar;
      const alpha = boardDragOverBench ? 1 : 0.9;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(overlay, 0, stripTopPx, UI_BENCH_W * BENCH_SCALE, UI_BENCH_H * BENCH_SCALE);
      ctx.restore();
    } else if (discardAnim) {
      const t = discardAnim.t;
      let overlay = discardFrames.normalClosed;
      let overlayOpacity = 1;
      let overlayBounceY = 0;
      let absorbBurst = 0;
      let unitVisible = false;
      let unitX = BIN_MOUTH_X;
      let unitY = BIN_MOUTH_Y;
      let unitScale = 1;
      let unitAlpha = 0;
      let unitRotation = 0;
      let unitAnchorLerp = 0;

      if (t < DISCARD_ABSORB_SEC) {
        const progress = t / DISCARD_ABSORB_SEC;
        const p = easeOutCubic(progress);
        unitScale = Math.max(0.1, 1.06 - p * 0.96);
        unitAlpha = p < 0.72 ? 1 : Math.max(0, 1 - (p - 0.72) / 0.28);
        unitVisible = unitAlpha > 0.02;
        const travel = easeInOutQuad(progress);
        unitX = discardAnim.startX + (BIN_MOUTH_X - discardAnim.startX) * travel;
        unitY = discardAnim.startY + (BIN_MOUTH_Y - discardAnim.startY) * travel;
        unitRotation = p * 0.42;
        unitAnchorLerp = p;
        overlay = p > 0.3 ? discardFrames.refundOpen : discardFrames.hoverOpen;
        absorbBurst = p > 0.22 ? Math.sin(((p - 0.22) / 0.78) * Math.PI) : 0;
      } else if (t < DISCARD_FADE_START_SEC) {
        const p = (t - DISCARD_ABSORB_SEC) / DISCARD_CLOSE_SEC;
        if (p < 0.22) {
          overlay = discardFrames.hoverOpen;
        } else if (p < 0.52) {
          overlay = discardFrames.normalAjar;
        } else {
          overlay = discardFrames.normalClosed;
          overlayBounceY = p < 0.68 ? 1 : 0;
        }
      } else {
        const p = (t - DISCARD_FADE_START_SEC) / DISCARD_FADE_SEC;
        overlayOpacity = 1 - easeInOutQuad(p);
        overlay = discardFrames.normalClosed;
      }

      if (overlayOpacity > 0.01) {
        ctx.save();
        ctx.globalAlpha = overlayOpacity;
        ctx.drawImage(
          overlay,
          0,
          (BENCH_HEADROOM + overlayBounceY) * BENCH_SCALE,
          UI_BENCH_W * BENCH_SCALE,
          UI_BENCH_H * BENCH_SCALE
        );
        ctx.restore();
      }

      if (absorbBurst > 0.05) {
        ctx.save();
        ctx.globalAlpha = absorbBurst * 0.78;
        ctx.strokeStyle = '#D4CAC0';
        ctx.lineWidth = BENCH_SCALE;
        const rx = (6 + (1 - absorbBurst) * 14) * BENCH_SCALE;
        const ry = (3 + (1 - absorbBurst) * 6) * BENCH_SCALE;
        ctx.beginPath();
        ctx.ellipse(
          BIN_MOUTH_X * BENCH_SCALE,
          BIN_MOUTH_Y * BENCH_SCALE,
          rx,
          ry,
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
      }

      if (unitVisible) {
        const uDef = getSpriteSuiteUnitDef(assetFaction, discardAnim.classId);
        const floatIdx = Math.floor((t / DISCARD_ABSORB_SEC) * 6);
        const spr = uDef.drawFn('S', 'float', floatIdx);
        const drawSize = 50 * BENCH_SCALE * unitScale;
        const ux = unitX * BENCH_SCALE;
        // Blend cleanly from pointer drop center (-0.14 * drawSize) directly into bin mouth center
        const uy = unitY * BENCH_SCALE - drawSize * (0.14 * (1 - unitAnchorLerp));
        ctx.save();
        ctx.globalAlpha = unitAlpha;
        ctx.translate(ux, uy);
        if (unitRotation !== 0) {
          ctx.rotate(unitRotation);
        }
        ctx.drawImage(spr, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
        ctx.restore();
      }
    }
  }, [
    assetFaction,
    activeStrip,
    activeSlots,
    dimSlots,
    discardFrames,
    spaceLeft,
    armedBenchClass,
    hoveredClass,
    animFrame,
    isDraggingBoardUnit,
    boardDragOverBench,
    hoverLidOpen,
    discardAnim,
    dragCursor,
  ]);

  return (
    <div className="sprite-bench-wrap">
      <div
        className="sprite-bench-stage"
        style={{ aspectRatio: `${BENCH_NATIVE_W} / ${BENCH_NATIVE_H}` }}
      >
        <canvas
          ref={canvasRef}
          width={BENCH_CANVAS_W}
          height={BENCH_CANVAS_H}
          className="sprite-bench-canvas"
          aria-hidden="true"
        />

        {SPRITE_BENCH_ORDER.map((cls, idx) => {
          const slot = activeSlots[idx];
          const def = CLASS_DEFS[cls];
          if (!slot) return null;
          const armed = armedBenchClass === cls;
          const fits = spaceLeft >= def.space;
          const leftPct = (slot.stripX / UI_BENCH_W) * 100;
          const widthPct = (slot.width / UI_BENCH_W) * 100;

          return (
            <button
              key={cls}
              type="button"
              aria-label={`${getClassNameForSide(cls, 'player', playerFaction)}, ${def.space} Space`}
              aria-pressed={armed}
              data-fits={fits}
              className="sprite-bench-slot"
              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
              onPointerDown={(event) => handleBenchPointerDown(event, cls)}
              onClick={(event) => {
                if (suppressDragClickRef.current && event.detail > 0) return;
                onArmBenchClass(armed ? null : cls);
              }}
              onMouseEnter={(event) => {
                if (dragCursorRef.current || isDraggingBoardUnit) {
                  onHoverBench(null);
                  return;
                }
                const rect = event.currentTarget.getBoundingClientRect();
                setHoveredClass(cls);
                onHoverBench({
                  unitId: `bench:${cls}`,
                  team: 'player',
                  classId: cls,
                  tier: 1,
                  q: 0,
                  r: 0,
                  source: 'bench',
                  screenX: rect.left + rect.width / 2,
                  screenY: rect.top,
                  anchorRect: {
                    left: rect.left,
                    top: rect.top,
                    right: rect.right,
                    bottom: rect.bottom,
                  },
                });
              }}
              onMouseMove={(event) => {
                if (dragCursorRef.current || isDraggingBoardUnit) {
                  onHoverBench(null);
                  return;
                }
                const rect = event.currentTarget.getBoundingClientRect();
                onHoverBench({
                  unitId: `bench:${cls}`,
                  team: 'player',
                  classId: cls,
                  tier: 1,
                  q: 0,
                  r: 0,
                  source: 'bench',
                  screenX: rect.left + rect.width / 2,
                  screenY: rect.top,
                  anchorRect: {
                    left: rect.left,
                    top: rect.top,
                    right: rect.right,
                    bottom: rect.bottom,
                  },
                });
              }}
              onMouseLeave={() => {
                setHoveredClass((prev) => (prev === cls ? null : prev));
                onHoverBench(null);
              }}
              onFocus={() => {
                if (!dragCursor && !isDraggingBoardUnit) setHoveredClass(cls);
              }}
              onBlur={() => setHoveredClass((prev) => (prev === cls ? null : prev))}
            />
          );
        })}
      </div>

      {dragCursor &&
        typeof document !== 'undefined' &&
        createPortal(
          <canvas
            ref={dragCanvasRef}
            width={100}
            height={100}
            aria-hidden="true"
            className="fixed pointer-events-none select-none"
            style={{
              left: dragCursor.x,
              top: dragCursor.y,
              width: currentDragSizeRef.current,
              height: currentDragSizeRef.current,
              transform: 'translate(-50%, -64%)',
              imageRendering: 'pixelated',
              zIndex: 9999,
              filter: 'drop-shadow(0 8px 10px rgba(4, 3, 12, 0.72))',
            }}
          />,
          document.body
        )}
    </div>
  );
};
