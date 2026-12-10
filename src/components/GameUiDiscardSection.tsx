import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  Grid3X3,
  Hand,
  Layers,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { BATTLER_UNITS } from '../engine/directionalSprites';
import { ENV_CASTLE_TILES } from '../engine/environmentTiles';
import { BenchFaction, getBenchSlots, makeGameUiBenchStrip } from '../engine/gameUiBench';
import { GAME_UI_CURSORS } from '../engine/gameUiCursors';
import {
  DiscardLidPose,
  DiscardSheetFilter,
  DiscardState,
  GameUiDiscardStateDef,
  UI_DISCARD_H,
  UI_DISCARD_SHEET_GAP_X,
  UI_DISCARD_SHEET_H,
  UI_DISCARD_SHEET_MARGIN,
  UI_DISCARD_SHEET_W,
  UI_DISCARD_W,
  buildGameUiDiscardMetadata,
  getDiscardStates,
  getDiscardSwatches,
  makeGameUiDiscardFrame,
  makeGameUiDiscardOverlay,
  makeGameUiDiscardSheet,
} from '../engine/gameUiDiscard';
import { UiSheetBgMode } from '../engine/gameUiSprites';
import { extractPaletteColors } from '../engine/pixel';
import { downloadBlob } from '../engine/svgExport';
import { DirectCanvas, downloadCanvasPng, downloadCanvasSvg } from './SpriteCanvas';

interface DiscardSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  faction: BenchFaction;
  filter: DiscardSheetFilter;
  selectedState: DiscardState;
  onSelectState: (state: DiscardState) => void;
}

const DiscardSheetCanvas: React.FC<DiscardSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  faction,
  filter,
  selectedState,
  onSelectState,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = sheet.width * scale;
  const h = sheet.height * scale;

  const targets = useMemo(() => {
    const all = getDiscardStates(faction);
    if (filter === 'row') {
      return all.map((st, idx) => ({
        def: st,
        ox: UI_DISCARD_SHEET_MARGIN + idx * (UI_DISCARD_W + UI_DISCARD_SHEET_GAP_X),
        oy: UI_DISCARD_SHEET_MARGIN,
      }));
    }
    const single = all.find((st) => st.state === filter) ?? all[0];
    return [{ def: single, ox: 0, oy: 0 }];
  }, [faction, filter]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, 0, 0, w, h);

    if (showGuides) {
      for (const target of targets) {
        const active = target.def.state === selectedState;
        const sx = target.ox * scale;
        const sy = target.oy * scale;
        const sw = UI_DISCARD_W * scale;
        const sh = UI_DISCARD_H * scale;
        ctx.save();
        ctx.strokeStyle = active
          ? faction === 'machines'
            ? 'rgba(195, 207, 214, 0.95)'
            : 'rgba(212, 202, 192, 0.95)'
          : faction === 'machines'
            ? 'rgba(134, 151, 164, 0.45)'
            : 'rgba(163, 148, 139, 0.45)';
        ctx.lineWidth = active ? 2 : 1;
        ctx.strokeRect(sx - 0.5, sy - 0.5, sw + 1, sh + 1);
        ctx.restore();
      }
    }
  }, [sheet, scale, showGuides, faction, targets, selectedState, w, h]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * sheet.width;
    const py = ((e.clientY - rect.top) / rect.height) * sheet.height;
    for (const target of targets) {
      if (
        px >= target.ox - 2 &&
        px <= target.ox + UI_DISCARD_W + 2 &&
        py >= target.oy - 2 &&
        py <= target.oy + UI_DISCARD_H + 2
      ) {
        onSelectState(target.def.state);
        return;
      }
    }
  };

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      onClick={handleClick}
      className="pixelated block max-w-full h-auto cursor-pointer"
    />
  );
};

interface DiscardCompositePreviewProps {
  faction: BenchFaction;
  overlayTrans: HTMLCanvasElement;
  overlaySolid: HTMLCanvasElement;
  compositeOverBench: boolean;
  scale?: number;
}

const DiscardCompositePreview: React.FC<DiscardCompositePreviewProps> = ({
  faction,
  overlayTrans,
  overlaySolid,
  compositeOverBench,
  scale = 2,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = UI_DISCARD_W * scale;
  const h = UI_DISCARD_H * scale;
  const benchCanvas = useMemo(
    () => makeGameUiBenchStrip('active', 'black', faction),
    [faction]
  );

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    if (compositeOverBench) {
      ctx.drawImage(benchCanvas, 0, 0, w, h);
      ctx.drawImage(overlayTrans, 0, 0, w, h);
    } else {
      ctx.drawImage(overlaySolid, 0, 0, w, h);
    }
  }, [benchCanvas, overlayTrans, overlaySolid, compositeOverBench, w, h]);

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      className="pixelated block max-w-full h-auto"
    />
  );
};

/* ============================================================================
 *  INTERACTIVE + AUTO-PLAYING DRAG-TO-DISCARD ANIMATION STAGE
 * ============================================================================ */

type DiscardAnimStepId =
  | 'board_idle'
  | 'overlay_appear'
  | 'hover_open'
  | 'absorb'
  | 'lid_close'
  | 'disappear';

interface AnimStepMeta {
  id: DiscardAnimStepId;
  label: string;
  startSec: number;
  endSec: number;
}

const ANIM_STEPS: AnimStepMeta[] = [
  { id: 'board_idle', label: '1. On Board', startSec: 0.0, endSec: 0.65 },
  { id: 'overlay_appear', label: '2. Drag -> Overlay + Open', startSec: 0.65, endSec: 1.5 },
  { id: 'hover_open', label: '3. Hover Bin', startSec: 1.5, endSec: 2.0 },
  { id: 'absorb', label: '4. Drop + Absorb', startSec: 2.0, endSec: 2.6 },
  { id: 'lid_close', label: '5. Lid Closes', startSec: 2.6, endSec: 3.15 },
  { id: 'disappear', label: '6. Disappears', startSec: 3.15, endSec: 3.85 },
];
const ANIM_TOTAL_SEC = 3.85;

const STAGE_W = UI_DISCARD_W; // 216
const STAGE_H = 148;
const BENCH_Y = 86;
const BOARD_HEX_CX = 108;
const BOARD_HEX_CY = 42;
const BIN_MOUTH_X = 108;
const BIN_MOUTH_Y = BENCH_Y + 25;

const FACTION_UNIT_OPTIONS: Record<BenchFaction, Array<{ id: string; label: string }>> = {
  humanity: [
    { id: 'knight', label: 'Knight' },
    { id: 'archer', label: 'Archer' },
    { id: 'mage', label: 'Mage' },
    { id: 'assassin', label: 'Assassin' },
    { id: 'barbarian', label: 'Barbarian' },
  ],
  machines: [
    { id: 'e403', label: 'E-403' },
    { id: 'strider', label: '==>' },
    { id: 'z4p', label: 'Z4P' },
    { id: 'exe', label: '.exe' },
    { id: 'rzr', label: 'rzr' },
  ],
};

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

const DiscardDragAnimationDemo: React.FC<{ faction: BenchFaction }> = ({ faction }) => {
  const unitOptions = FACTION_UNIT_OPTIONS[faction];
  const [unitId, setUnitId] = useState<string>(unitOptions[0].id);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [animTime, setAnimTime] = useState<number>(0);

  // Manual interactive drag & drop overrides auto-play cleanly
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [dragPos, setDragPos] = useState<{ x: number; y: number }>({
    x: BOARD_HEX_CX,
    y: BOARD_HEX_CY,
  });
  // Post-manual-drop completion timer (runs absorb -> lid_close -> disappear, then returns to idle)
  const [manualResolveTime, setManualResolveTime] = useState<number | null>(null);
  const [manualDropStart, setManualDropStart] = useState<{ x: number; y: number }>({
    x: BIN_MOUTH_X,
    y: BIN_MOUTH_Y - 12,
  });
  const [dragApproachElapsed, setDragApproachElapsed] = useState<number>(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scale = 2;
  const w = STAGE_W * scale;
  const h = STAGE_H * scale;

  // Reset selected unit when faction switches
  useEffect(() => {
    setUnitId(FACTION_UNIT_OPTIONS[faction][0].id);
    setDragActive(false);
    setManualResolveTime(null);
    setAnimTime(0);
    setIsPlaying(true);
  }, [faction]);

  // Auto-play clock & post-manual-drop resolution clock
  useEffect(() => {
    if (!isPlaying && manualResolveTime === null && !dragActive) return;

    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (dragActive) {
        setDragApproachElapsed((prev) => prev + dt);
      } else if (manualResolveTime !== null) {
        setManualResolveTime((prev) => {
          if (prev === null) return null;
          const next = prev + dt;
          // Duration covers absorb (0.60) + lid_close (0.55) + disappear (0.70) = 1.85s
          if (next >= 1.85) {
            setAnimTime(0);
            return null;
          }
          return next;
        });
      } else if (isPlaying) {
        setAnimTime((prev) => (prev + dt) % ANIM_TOTAL_SEC);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, manualResolveTime, dragActive]);

  // Cached pixel art canvases for the stage
  const hexTilePlain = useMemo(() => ENV_CASTLE_TILES[0].drawFn(), []);
  const hexTileDetail = useMemo(() => ENV_CASTLE_TILES[4].drawFn(), []);
  const benchStrip = useMemo(
    () => makeGameUiBenchStrip('active', 'transparent', faction),
    [faction]
  );
  const benchSlots = useMemo(() => getBenchSlots(faction, 'active'), [faction]);

  const discardFrames = useMemo(() => {
    return {
      normalClosed: makeGameUiDiscardFrame(faction, 'normal', 'closed', 'transparent'),
      normalAjar: makeGameUiDiscardFrame(faction, 'normal', 'ajar', 'transparent'),
      hoverAjar: makeGameUiDiscardFrame(faction, 'hover', 'ajar', 'transparent'),
      hoverOpen: makeGameUiDiscardFrame(faction, 'hover', 'open', 'transparent'),
      refundOpen: makeGameUiDiscardFrame(faction, 'refund', 'open', 'transparent'),
    };
  }, [faction]);

  const pointerCursor = useMemo(
    () => GAME_UI_CURSORS.find((c) => c.id === 'pointer')?.drawFn() ?? null,
    []
  );
  const grabCursor = useMemo(
    () => GAME_UI_CURSORS.find((c) => c.id === 'grab')?.drawFn() ?? null,
    []
  );
  const handCursor = useMemo(
    () => GAME_UI_CURSORS.find((c) => c.id === 'hand')?.drawFn() ?? null,
    []
  );

  // Determine current visual parameters from either Manual Drag, Manual Drop Resolve, or Auto-Play Timeline
  const sim = useMemo(() => {
    const idleFrameIdx = Math.floor(animTime * 6) % 8;

    // 1. Live user pointer drag
    if (dragActive) {
      const overApproach = dragPos.y >= 62;
      const overBench = dragPos.y >= 78;
      let overlayOpacity = 0;
      let frameCanvas = discardFrames.normalClosed;
      let lidLabel: DiscardLidPose = 'closed';

      if (overApproach) {
        overlayOpacity = 1;
        if (overBench) {
          if (dragApproachElapsed < 0.14) {
            frameCanvas = discardFrames.hoverAjar;
            lidLabel = 'ajar';
          } else {
            frameCanvas = discardFrames.hoverOpen;
            lidLabel = 'open';
          }
        } else {
          frameCanvas = discardFrames.normalAjar;
          lidLabel = 'ajar';
        }
      }

      return {
        stepId: (overBench ? 'hover_open' : 'overlay_appear') as DiscardAnimStepId,
        unitVisible: true,
        unitX: dragPos.x,
        unitY: dragPos.y,
        unitScale: 1.06,
        unitAlpha: 1,
        unitRotation: 0,
        liftedFromBoard: true,
        overlayOpacity,
        overlayCanvas: frameCanvas,
        overlayBounceY: 0,
        lidPose: lidLabel,
        cursorType: 'grab' as const,
        cursorX: dragPos.x + 8,
        cursorY: dragPos.y - 18,
        idleFrameIdx,
        absorbBurst: 0,
      };
    }

    // 2. Post-manual-drop absorb -> lid_close -> disappear sequence
    if (manualResolveTime !== null) {
      const t = manualResolveTime;
      if (t < 0.6) {
        const p = easeInOutQuad(t / 0.6);
        const unitScale = Math.max(0.1, 1.05 - p * 0.95);
        const unitAlpha = p < 0.72 ? 1 : Math.max(0, 1 - (p - 0.72) / 0.28);
        return {
          stepId: 'absorb' as DiscardAnimStepId,
          unitVisible: unitAlpha > 0.02,
          unitX: manualDropStart.x + (BIN_MOUTH_X - manualDropStart.x) * p,
          unitY: manualDropStart.y + (BIN_MOUTH_Y - manualDropStart.y) * p,
          unitScale,
          unitAlpha,
          unitRotation: p * 0.42,
          liftedFromBoard: true,
          overlayOpacity: 1,
          overlayCanvas: p > 0.35 ? discardFrames.refundOpen : discardFrames.hoverOpen,
          overlayBounceY: 0,
          lidPose: 'open' as DiscardLidPose,
          cursorType: 'pointer' as const,
          cursorX: BIN_MOUTH_X + 18,
          cursorY: BIN_MOUTH_Y - 14,
          idleFrameIdx,
          absorbBurst: p > 0.25 ? Math.sin(((p - 0.25) / 0.75) * Math.PI) : 0,
        };
      }
      if (t < 1.15) {
        const p = (t - 0.6) / 0.55;
        let frameCanvas = discardFrames.hoverOpen;
        let lidPose: DiscardLidPose = 'open';
        let bounceY = 0;
        if (p < 0.22) {
          frameCanvas = discardFrames.hoverOpen;
          lidPose = 'open';
        } else if (p < 0.52) {
          frameCanvas = discardFrames.normalAjar;
          lidPose = 'ajar';
        } else {
          frameCanvas = discardFrames.normalClosed;
          lidPose = 'closed';
          bounceY = p < 0.68 ? 1 : 0;
        }
        return {
          stepId: 'lid_close' as DiscardAnimStepId,
          unitVisible: false,
          unitX: BIN_MOUTH_X,
          unitY: BIN_MOUTH_Y,
          unitScale: 0,
          unitAlpha: 0,
          unitRotation: 0,
          liftedFromBoard: true,
          overlayOpacity: 1,
          overlayCanvas: frameCanvas,
          overlayBounceY: bounceY,
          lidPose,
          cursorType: 'pointer' as const,
          cursorX: BIN_MOUTH_X + 20,
          cursorY: BIN_MOUTH_Y - 10,
          idleFrameIdx,
          absorbBurst: 0,
        };
      }
      const p = (t - 1.15) / 0.7;
      const overlayOpacity = p < 0.25 ? 1 : Math.max(0, 1 - (p - 0.25) / 0.65);
      return {
        stepId: 'disappear' as DiscardAnimStepId,
        unitVisible: false,
        unitX: BOARD_HEX_CX,
        unitY: BOARD_HEX_CY,
        unitScale: 1,
        unitAlpha: 0,
        unitRotation: 0,
        liftedFromBoard: true,
        overlayOpacity,
        overlayCanvas: discardFrames.normalClosed,
        overlayBounceY: 0,
        lidPose: 'closed' as DiscardLidPose,
        cursorType: 'none' as const,
        cursorX: 0,
        cursorY: 0,
        idleFrameIdx,
        absorbBurst: 0,
      };
    }

    // 3. Standard Auto-Play Loop Timeline (0 .. 3.85s)
    const t = animTime;
    if (t < 0.65) {
      // Phase 1: Unit on board hex, hand hovers just before grab
      const showHand = t > 0.35;
      return {
        stepId: 'board_idle' as DiscardAnimStepId,
        unitVisible: true,
        unitX: BOARD_HEX_CX,
        unitY: BOARD_HEX_CY + 2,
        unitScale: 1,
        unitAlpha: 1,
        unitRotation: 0,
        liftedFromBoard: false,
        overlayOpacity: 0,
        overlayCanvas: discardFrames.normalClosed,
        overlayBounceY: 0,
        lidPose: 'closed' as DiscardLidPose,
        cursorType: (showHand ? 'hand' : 'pointer') as 'hand' | 'pointer',
        cursorX: BOARD_HEX_CX + (showHand ? 6 : 22 - t * 32),
        cursorY: BOARD_HEX_CY - 12,
        idleFrameIdx,
        absorbBurst: 0,
      };
    }

    if (t < 1.5) {
      // Phase 2: Unit dragged downward from board toward bench; overlay appears & trash can opens!
      const p = easeInOutQuad((t - 0.65) / 0.85);
      const unitX = BOARD_HEX_CX + Math.sin(p * Math.PI) * 8;
      const unitY = BOARD_HEX_CY + 2 + p * (BIN_MOUTH_Y - 14 - (BOARD_HEX_CY + 2));

      let overlayOpacity = 0;
      if (p >= 0.18) {
        overlayOpacity = Math.min(1, (p - 0.18) / 0.25);
      }

      let frameCanvas = discardFrames.normalClosed;
      let lidPose: DiscardLidPose = 'closed';
      if (p >= 0.72) {
        frameCanvas = discardFrames.hoverOpen;
        lidPose = 'open';
      } else if (p >= 0.48) {
        frameCanvas = discardFrames.normalAjar;
        lidPose = 'ajar';
      }

      return {
        stepId: 'overlay_appear' as DiscardAnimStepId,
        unitVisible: true,
        unitX,
        unitY,
        unitScale: 1.06,
        unitAlpha: 1,
        unitRotation: 0,
        liftedFromBoard: true,
        overlayOpacity,
        overlayCanvas: frameCanvas,
        overlayBounceY: 0,
        lidPose,
        cursorType: 'grab' as const,
        cursorX: unitX + 8,
        cursorY: unitY - 18,
        idleFrameIdx,
        absorbBurst: 0,
      };
    }

    if (t < 2.0) {
      // Phase 3: Hovered directly over open trash bin mouth
      const p = (t - 1.5) / 0.5;
      const bob = Math.round(Math.sin(p * Math.PI * 2) * 1.5);
      const ux = BIN_MOUTH_X;
      const uy = BIN_MOUTH_Y - 14 + bob;
      return {
        stepId: 'hover_open' as DiscardAnimStepId,
        unitVisible: true,
        unitX: ux,
        unitY: uy,
        unitScale: 1.06,
        unitAlpha: 1,
        unitRotation: 0,
        liftedFromBoard: true,
        overlayOpacity: 1,
        overlayCanvas: discardFrames.hoverOpen,
        overlayBounceY: 0,
        lidPose: 'open' as DiscardLidPose,
        cursorType: 'grab' as const,
        cursorX: ux + 8,
        cursorY: uy - 18,
        idleFrameIdx,
        absorbBurst: 0,
      };
    }

    if (t < 2.6) {
      // Phase 4: Unit dropped -> shrinks & absorbs cleanly into open bin mouth
      const p = easeOutCubic((t - 2.0) / 0.6);
      const unitScale = Math.max(0.1, 1.06 - p * 0.96);
      const unitAlpha = p < 0.72 ? 1 : Math.max(0, 1 - (p - 0.72) / 0.28);
      const uy = BIN_MOUTH_Y - 14 + p * 14;
      return {
        stepId: 'absorb' as DiscardAnimStepId,
        unitVisible: unitAlpha > 0.02,
        unitX: BIN_MOUTH_X,
        unitY: uy,
        unitScale,
        unitAlpha,
        unitRotation: p * 0.42,
        liftedFromBoard: true,
        overlayOpacity: 1,
        overlayCanvas: p > 0.3 ? discardFrames.refundOpen : discardFrames.hoverOpen,
        overlayBounceY: 0,
        lidPose: 'open' as DiscardLidPose,
        cursorType: 'pointer' as const,
        cursorX: BIN_MOUTH_X + 16,
        cursorY: BIN_MOUTH_Y - 16,
        idleFrameIdx,
        absorbBurst: p > 0.22 ? Math.sin(((p - 0.22) / 0.78) * Math.PI) : 0,
      };
    }

    if (t < 3.15) {
      // Phase 5: Trash can lid swings shut (open -> ajar -> closed)
      const p = (t - 2.6) / 0.55;
      let frameCanvas = discardFrames.hoverOpen;
      let lidPose: DiscardLidPose = 'open';
      let bounceY = 0;
      if (p < 0.2) {
        frameCanvas = discardFrames.hoverOpen;
        lidPose = 'open';
      } else if (p < 0.52) {
        frameCanvas = discardFrames.normalAjar;
        lidPose = 'ajar';
      } else {
        frameCanvas = discardFrames.normalClosed;
        lidPose = 'closed';
        bounceY = p < 0.68 ? 1 : 0;
      }
      return {
        stepId: 'lid_close' as DiscardAnimStepId,
        unitVisible: false,
        unitX: BIN_MOUTH_X,
        unitY: BIN_MOUTH_Y,
        unitScale: 0,
        unitAlpha: 0,
        unitRotation: 0,
        liftedFromBoard: true,
        overlayOpacity: 1,
        overlayCanvas: frameCanvas,
        overlayBounceY: bounceY,
        lidPose,
        cursorType: 'pointer' as const,
        cursorX: BIN_MOUTH_X + 20,
        cursorY: BIN_MOUTH_Y - 12,
        idleFrameIdx,
        absorbBurst: 0,
      };
    }

    // Phase 6: Discard overlay fades out completely -> clean bench visible again
    const p = (t - 3.15) / 0.7;
    const overlayOpacity = p < 0.22 ? 1 : Math.max(0, 1 - (p - 0.22) / 0.55);
    return {
      stepId: 'disappear' as DiscardAnimStepId,
      unitVisible: false,
      unitX: BOARD_HEX_CX,
      unitY: BOARD_HEX_CY,
      unitScale: 1,
      unitAlpha: 0,
      unitRotation: 0,
      liftedFromBoard: true,
      overlayOpacity,
      overlayCanvas: discardFrames.normalClosed,
      overlayBounceY: 0,
      lidPose: 'closed' as DiscardLidPose,
      cursorType: 'none' as const,
      cursorX: 0,
      cursorY: 0,
      idleFrameIdx,
      absorbBurst: 0,
    };
  }, [animTime, dragActive, dragPos, dragApproachElapsed, manualResolveTime, manualDropStart, discardFrames]);

  // Draw the composite animation frame cleanly with nearest-neighbor pixel precision
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;

    // 1. Dark board arena backdrop
    ctx.fillStyle = '#14102A';
    ctx.fillRect(0, 0, w, h);

    // Subtle ground separator strip between board & bench
    ctx.fillStyle = '#1B1830';
    ctx.fillRect(0, (BENCH_Y - 6) * scale, w, 2 * scale);

    // 2. Mini 3-hex Castle Grounds board cluster (center + 2 flank tiles)
    ctx.drawImage(hexTileDetail, (BOARD_HEX_CX - 62) * scale, (BOARD_HEX_CY - 24) * scale, 48 * scale, 48 * scale);
    ctx.drawImage(hexTileDetail, (BOARD_HEX_CX + 14) * scale, (BOARD_HEX_CY - 24) * scale, 48 * scale, 48 * scale);
    ctx.drawImage(hexTilePlain, (BOARD_HEX_CX - 24) * scale, (BOARD_HEX_CY - 24) * scale, 48 * scale, 48 * scale);

    // Drop target hex highlight ring when unit is lifted
    if (sim.liftedFromBoard) {
      ctx.save();
      ctx.fillStyle = 'rgba(138, 132, 168, 0.25)';
      ctx.beginPath();
      ctx.ellipse(BOARD_HEX_CX * scale, (BOARD_HEX_CY + 5) * scale, 9 * scale, 4 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Active 216x56 bench strip at bottom + 2 resting teammates so covering/revealing reads clearly
    ctx.drawImage(benchStrip, 0, BENCH_Y * scale, UI_DISCARD_W * scale, UI_DISCARD_H * scale);

    const benchMates = FACTION_UNIT_OPTIONS[faction].filter((u) => u.id !== unitId).slice(0, 2);
    const slotIndices = [0, 4];
    slotIndices.forEach((slotIdx, i) => {
      const slot = benchSlots[slotIdx];
      const mate = benchMates[i];
      if (!slot || !mate) return;
      const uDef = BATTLER_UNITS.find((u) => u.id === mate.id);
      if (!uDef) return;
      const spr = uDef.drawFn('S', 'idle', sim.idleFrameIdx);
      const uDraw = 42 * scale;
      const cx = (slot.stripX + slot.width / 2) * scale;
      const footY = (BENCH_Y + 30) * scale;
      ctx.drawImage(spr, Math.round(cx - uDraw / 2), Math.round(footY - uDraw * 0.77), uDraw, uDraw);
    });

    // 4. All-Muted-Gray Discard Overlay covering the bench (fades in/out)
    if (sim.overlayOpacity > 0.01) {
      ctx.save();
      ctx.globalAlpha = sim.overlayOpacity;
      ctx.drawImage(
        sim.overlayCanvas,
        0,
        (BENCH_Y + sim.overlayBounceY) * scale,
        UI_DISCARD_W * scale,
        UI_DISCARD_H * scale
      );
      ctx.restore();
    }

    // Subtle dull bench-matched absorb ring burst inside mouth when absorbing
    if (sim.absorbBurst > 0.05) {
      ctx.save();
      ctx.globalAlpha = sim.absorbBurst * 0.75;
      ctx.strokeStyle = faction === 'machines' ? '#C3CFD6' : '#D4CAC0';
      ctx.lineWidth = Math.max(1, scale);
      const rx = (6 + (1 - sim.absorbBurst) * 14) * scale;
      const ry = (3 + (1 - sim.absorbBurst) * 6) * scale;
      ctx.beginPath();
      ctx.ellipse(BIN_MOUTH_X * scale, BIN_MOUTH_Y * scale, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Dragged / Board Unit Sprite (drawn cleanly on top; shrinks into bin mouth on drop)
    if (sim.unitVisible) {
      const uDef = BATTLER_UNITS.find((u) => u.id === unitId) ?? BATTLER_UNITS[0];
      const spr = uDef.drawFn('S', 'idle', sim.idleFrameIdx);
      const drawSize = 50 * scale * sim.unitScale;
      const ux = sim.unitX * scale;
      const uy = sim.unitY * scale;

      ctx.save();
      ctx.globalAlpha = sim.unitAlpha;
      ctx.translate(ux, uy - drawSize * 0.25);
      if (sim.unitRotation !== 0) {
        ctx.rotate(sim.unitRotation);
      }
      // Subtle lift drop shadow while hovering/dragging over bench
      if (sim.liftedFromBoard && sim.stepId !== 'absorb') {
        ctx.fillStyle = 'rgba(20, 16, 42, 0.55)';
        ctx.beginPath();
        ctx.ellipse(0, drawSize * 0.34, 9 * scale, 3 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.drawImage(spr, -drawSize / 2, -drawSize * 0.52, drawSize, drawSize);
      ctx.restore();
    }

    // 6. Pixel cursor sprite (auto-play only, or grab indicator during drag)
    if (!dragActive && sim.cursorType !== 'none') {
      const curCanvas =
        sim.cursorType === 'grab'
          ? grabCursor
          : sim.cursorType === 'hand'
          ? handCursor
          : pointerCursor;
      if (curCanvas) {
        ctx.drawImage(
          curCanvas,
          Math.round(sim.cursorX * scale),
          Math.round(sim.cursorY * scale),
          18 * scale,
          18 * scale
        );
      }
    }
  }, [
    sim,
    w,
    h,
    hexTilePlain,
    hexTileDetail,
    benchStrip,
    benchSlots,
    faction,
    unitId,
    dragActive,
    pointerCursor,
    grabCursor,
    handCursor,
  ]);

  // Pointer drag handlers so users can also manually drag the unit from the board to the bench
  const stageCoordsFromPointer = useCallback((clientX: number, clientY: number) => {
    const c = canvasRef.current;
    if (!c) return { x: BOARD_HEX_CX, y: BOARD_HEX_CY };
    const rect = c.getBoundingClientRect();
    return {
      x: Math.max(16, Math.min(STAGE_W - 16, ((clientX - rect.left) / rect.width) * STAGE_W)),
      y: Math.max(20, Math.min(STAGE_H - 12, ((clientY - rect.top) / rect.height) * STAGE_H)),
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = stageCoordsFromPointer(e.clientX, e.clientY);
    // Allow grabbing if user clicks the board hex area or currently visible unit
    const dx = pt.x - (sim.unitVisible ? sim.unitX : BOARD_HEX_CX);
    const dy = pt.y - (sim.unitVisible ? sim.unitY : BOARD_HEX_CY);
    if (Math.hypot(dx, dy) < 34 || pt.y < 72) {
      (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
      setIsPlaying(false);
      setManualResolveTime(null);
      setDragActive(true);
      setDragApproachElapsed(0);
      setDragPos({ x: pt.x, y: pt.y });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragActive) return;
    const pt = stageCoordsFromPointer(e.clientX, e.clientY);
    setDragPos(pt);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragActive) return;
    if ((e.currentTarget as HTMLCanvasElement).hasPointerCapture(e.pointerId)) {
      (e.currentTarget as HTMLCanvasElement).releasePointerCapture(e.pointerId);
    }
    const pt = stageCoordsFromPointer(e.clientX, e.clientY);
    setDragActive(false);

    if (pt.y >= 74) {
      // Dropped onto bench discard overlay -> absorb unit -> close lid -> disappear!
      setManualDropStart({ x: pt.x, y: pt.y });
      setManualResolveTime(0);
    } else {
      // Dropped back on board -> return cleanly to idle
      setAnimTime(0);
    }
  };

  return (
    <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-[#B4B9C8] uppercase tracking-wider mb-0.5">
            <Hand className="w-3.5 h-3.5 text-[#969BAC]" />
            <span>
              Interactive &amp; Auto-Play Sequence · Board →{' '}
              {faction === 'machines' ? 'Dull Steel' : 'Dull Wood'} Discard Overlay
            </span>
          </div>
          <h3 className="text-base font-bold text-white">
            Drag-to-Discard Animation ({faction === 'machines' ? 'Scrap Bin' : 'Barrel Bin'})
          </h3>
          <p className="text-xs text-[#94a3b8] mt-0.5">
            Watch the loop or{' '}
            <span className="text-[#CFD3DF] font-medium">grab &amp; drag the unit</span> off the hex
            board onto the bench: overlay appears, lid opens, absorbs unit, closes lid, then vanishes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center bg-[#12161f] border border-[#262e40] rounded-lg p-0.5 text-[11px]">
            {unitOptions.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  setUnitId(u.id);
                  setDragActive(false);
                  setManualResolveTime(null);
                  setAnimTime(0);
                }}
                className={`px-2 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                  unitId === u.id
                    ? 'bg-[#2E3038] text-[#CFD3DF] border border-[#545866]'
                    : 'text-[#94a3b8] hover:text-white border border-transparent'
                }`}
              >
                {u.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setDragActive(false);
              setManualResolveTime(null);
              setIsPlaying((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#2E3038] hover:bg-[#3A3D47] border border-[#545866] text-[11px] font-semibold text-white cursor-pointer transition-colors"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDragActive(false);
              setManualResolveTime(null);
              setAnimTime(0);
              setIsPlaying(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#12161f] hover:bg-[#1d2434] border border-[#262e40] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
            title="Restart sequence"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Replay</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        {/* Stage Canvas */}
        <div className="lg:col-span-7 bg-[#0d1018] border border-[#262e40] rounded-xl p-4 flex flex-col items-center justify-center relative select-none">
          <canvas
            ref={canvasRef}
            width={w}
            height={h}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`pixelated block max-w-full h-auto rounded-lg border border-[#262e40] touch-none ${
              dragActive ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          />
          <div className="mt-2.5 w-full flex flex-wrap items-center justify-between text-[10px] font-mono text-[#969BAC] gap-2">
            <span>
              {dragActive
                ? dragPos.y >= 78
                  ? 'DRAGGING OVER BENCH -> RELEASE TO DISCARD'
                  : 'DRAG UNIT DOWN OVER THE BENCH...'
                : 'TIP: CLICK & DRAG UNIT FROM HEX TILE ONTO BENCH'}
            </span>
            <span>
              LID: <strong className="text-[#CFD3DF] uppercase">{sim.lidPose}</strong> · OVERLAY:{' '}
              <strong className="text-[#CFD3DF]">
                {Math.round(sim.overlayOpacity * 100)}%
              </strong>
            </span>
          </div>
        </div>

        {/* Clickable 6-Step Sequence Timeline */}
        <div className="lg:col-span-5 space-y-2">
          <div className="text-[11px] font-mono text-[#94a3b8] uppercase tracking-wider">
            Animation Choreography (click step to scrub)
          </div>
          <div className="space-y-1.5">
            {ANIM_STEPS.map((step) => {
              const active = sim.stepId === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => {
                    setDragActive(false);
                    setManualResolveTime(null);
                    setIsPlaying(false);
                    setAnimTime((step.startSec + step.endSec) / 2);
                  }}
                  className={`w-full px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 text-xs ${
                    active
                      ? 'bg-[#2E3038] border-[#969BAC] text-white font-semibold'
                      : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:border-[#545866] hover:text-[#e2e8f0]'
                  }`}
                >
                  <span>{step.label}</span>
                  <span className="text-[10px] font-mono text-[#969BAC]">
                    {step.startSec.toFixed(1)}s
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

interface GameUiDiscardSectionProps {
  faction: BenchFaction;
  bgMode: UiSheetBgMode;
  showGuides: boolean;
  onToggleGuides: () => void;
}

export const GameUiDiscardSection: React.FC<GameUiDiscardSectionProps> = ({
  faction,
  bgMode,
  showGuides,
  onToggleGuides,
}) => {
  const [filter, setFilter] = useState<DiscardSheetFilter>('row');
  const [selectedState, setSelectedState] = useState<DiscardState>('normal');
  const [previewOverBench, setPreviewOverBench] = useState<boolean>(true);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const isMachine = faction === 'machines';
  const states = useMemo(() => getDiscardStates(faction), [faction]);
  const selectedDef: GameUiDiscardStateDef = useMemo(
    () => states.find((s) => s.state === selectedState) ?? states[0],
    [states, selectedState]
  );

  const sheetCanvas = useMemo(
    () => makeGameUiDiscardSheet(bgMode, filter, faction),
    [bgMode, filter, faction]
  );
  const transSheetCanvas = useMemo(
    () => makeGameUiDiscardSheet('transparent', filter, faction),
    [filter, faction]
  );
  const selectedSolid = useMemo(
    () => makeGameUiDiscardOverlay(faction, selectedState, bgMode),
    [faction, selectedState, bgMode]
  );
  const selectedTrans = useMemo(
    () => makeGameUiDiscardOverlay(faction, selectedState, 'transparent'),
    [faction, selectedState]
  );

  const swatches = useMemo(() => getDiscardSwatches(faction), [faction]);
  const sheetColorCount = useMemo(
    () => extractPaletteColors(sheetCanvas).length,
    [sheetCanvas]
  );
  const assetColorCount = useMemo(
    () => extractPaletteColors(transSheetCanvas).length,
    [transSheetCanvas]
  );

  const w = filter === 'row' ? UI_DISCARD_SHEET_W : UI_DISCARD_W;
  const h = filter === 'row' ? UI_DISCARD_SHEET_H : UI_DISCARD_H;
  const tag = `${faction}_discard_${filter === 'row' ? '3inrow' : filter}`;

  const bgContainerClass =
    bgMode === 'black' ? 'bg-black' : bgMode === 'night' ? 'bg-[#14102A]' : 'checker-bg';
  const accentText = isMachine ? 'text-[#C3CFD6]' : 'text-[#D4CAC0]';
  const activeTabClass = isMachine
    ? 'bg-[#242D35] text-[#C3CFD6] border border-[#6D808E]'
    : 'bg-[#332928] text-[#D4CAC0] border border-[#8B7870]';

  const handleCopyHex = (hexVal: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(hexVal).catch(() => {});
    }
    setCopiedHex(hexVal);
    window.setTimeout(() => {
      setCopiedHex((prev) => (prev === hexVal ? null : prev));
    }, 1400);
  };

  return (
    <div className="space-y-5 pt-2 border-t border-[#262e40]">
      {/* Section Heading */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div
            className={`flex items-center gap-2 text-xs font-medium uppercase tracking-wider mb-1 ${
              isMachine ? 'text-[#8697A4]' : 'text-[#A3948B]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>
              {isMachine ? 'Machines' : 'Humanity'} Bench Overlay · 216×56 × 3 States
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-white">
            {isMachine
              ? 'Machines Discard Overlay (Dull Steel-Slate Scrap Bin)'
              : 'Humanity Discard Overlay (Dull Taupe-Wood Barrel Bin)'}
          </h2>
          <p className="text-xs text-[#94a3b8] mt-1">
            Covers full <span className="text-[#E8E0D0]">216×56</span> bench · muted dull{' '}
            {isMachine ? 'steel-teal dock tones' : 'wooden camp bench tones'} (
            <span className="font-mono text-[#E8E0D0]">
              {isMachine ? '#242D35' : '#332928'}
            </span>{' '}
            –{' '}
            <span className="font-mono text-[#E8E0D0]">
              {isMachine ? '#C3CFD6' : '#D4CAC0'}
            </span>
            ) · Closed, Open &amp; Absorb in one row · zero text
          </p>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span className="px-2.5 py-1 rounded-md bg-[#14102A] border border-[#3B3360] text-[#E8E0D0]">
            {assetColorCount} overlay colors
          </span>
          <span
            className={`px-2.5 py-1 rounded-md border ${
              sheetColorCount <= 16
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
            }`}
          >
            {sheetColorCount} / 16 sheet colors
          </span>
        </div>
      </div>

      {/* Live Drag-to-Discard Choreography & Interactive Drag-and-Drop Stage */}
      <DiscardDragAnimationDemo faction={faction} />

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: 3-in-a-Row Sheet Showcase + 3 State Cards */}
        <div className="lg:col-span-7 space-y-4">
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#262e40] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-white">
                  {filter === 'row'
                    ? '3 States in a Row (Closed · Open · Absorb)'
                    : `${selectedDef.name}`}
                </span>
                <span className="text-[11px] font-mono text-[#8A84A8]">
                  {w}×{h}px native
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Discard Overlay View"
                  className="flex items-center bg-[#12161f] border border-[#262e40] rounded-lg p-0.5 text-[11px]"
                >
                  {(
                    [
                      { id: 'row', label: '3 in Row' },
                      { id: 'normal', label: 'Normal' },
                      { id: 'hover', label: 'Hover' },
                      { id: 'refund', label: 'Absorb' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setFilter(opt.id);
                        if (opt.id !== 'row') setSelectedState(opt.id);
                      }}
                      className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                        filter === opt.id
                          ? activeTabClass
                          : 'text-[#94a3b8] hover:text-white border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={onToggleGuides}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                    showGuides
                      ? 'bg-[#2E3038] border-[#969BAC] text-[#CFD3DF]'
                      : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span>Frame Boxes</span>
                </button>
              </div>
            </div>

            {/* Canvas Stage */}
            <div className={`${bgContainerClass} p-6 flex items-center justify-center overflow-x-auto min-h-[210px]`}>
              <DiscardSheetCanvas
                sheet={sheetCanvas}
                scale={filter === 'row' ? 2 : 3}
                showGuides={showGuides}
                faction={faction}
                filter={filter}
                selectedState={selectedState}
                onSelectState={(st) => setSelectedState(st)}
              />
            </div>

            {/* Sheet Export Bar */}
            <div className="px-4 py-3 border-t border-[#262e40] bg-[#141925] flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[#94a3b8]">
                Click Normal, Hover, or Absorb to inspect · exports never include guide boxes
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    downloadCanvasPng(
                      sheetCanvas,
                      `ui_discard_${tag}_${bgMode}_${w}x${h}_1x.png`,
                      1
                    )
                  }
                  className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                >
                  PNG 1×
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCanvasPng(
                      sheetCanvas,
                      `ui_discard_${tag}_${bgMode}_${w * 4}x${h * 4}_4x.png`,
                      4
                    )
                  }
                  className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                >
                  PNG 4×
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCanvasPng(
                      sheetCanvas,
                      `ui_discard_${tag}_${bgMode}_${w * 8}x${h * 8}_8x.png`,
                      8
                    )
                  }
                  className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                >
                  PNG 8×
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCanvasSvg(sheetCanvas, `ui_discard_${tag}_${bgMode}.svg`, 1)
                  }
                  className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
                >
                  SVG
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      new Blob(
                        [JSON.stringify(buildGameUiDiscardMetadata(filter, faction), null, 2)],
                        { type: 'application/json;charset=utf-8' }
                      ),
                      `magic_and_machines_discard_${tag}.json`
                    )
                  }
                  className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
                >
                  JSON
                </button>
              </div>
            </div>
          </section>

          {/* 3-State Selector Grid */}
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] px-0.5">
              <span className="font-semibold text-[#E8E0D0]">
                Discard States ({isMachine ? 'Muted Gray Scrap Bin' : 'Muted Gray Barrel Bin'})
              </span>
              <span className="font-mono text-[#64748b]">216×56px each · zero text</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {states.map((st) => {
                const active = st.state === selectedState;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setSelectedState(st.state)}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer space-y-2 ${
                      active
                        ? 'bg-[#2E3038] border-[#B4B9C8] ring-1 ring-[#B4B9C8]/40'
                        : 'bg-[#12161f] border-[#262e40] hover:border-[#545866]'
                    }`}
                  >
                    <div className="w-full py-2 px-1.5 rounded bg-black flex items-center justify-center overflow-hidden">
                      <DirectCanvas source={st.drawFn('black')} scale={1} />
                    </div>
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`text-[11px] font-semibold ${
                          active ? accentText : 'text-white'
                        }`}
                      >
                        0{st.index}. {st.shortLabel}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-xs border border-white/20 shrink-0"
                        style={{ backgroundColor: st.accentHex }}
                      />
                    </div>
                    <p className="text-[10px] text-[#94a3b8] leading-snug">{st.summary}</p>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right 5 cols: Zoomed State Inspector + Live Over-Bench Composite Preview */}
        <div className="lg:col-span-5 space-y-4">
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className={`text-[11px] font-mono ${accentText} mb-0.5`}>
                  {faction.toUpperCase()} DISCARD · STATE 0{selectedDef.index} / 03 · 216×56px
                </div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>{selectedDef.name}</span>
                  <span
                    className="w-2.5 h-2.5 rounded-xs inline-block border border-white/20"
                    style={{ backgroundColor: selectedDef.accentHex }}
                  />
                </h3>
                <p className="text-xs text-[#94a3b8] mt-0.5">{selectedDef.summary}</p>
              </div>

              <button
                type="button"
                onClick={() => setPreviewOverBench((v) => !v)}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors shrink-0 ${
                  previewOverBench
                    ? 'bg-[#2E3038] border-[#969BAC] text-[#CFD3DF]'
                    : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                }`}
              >
                {previewOverBench ? 'Over Bench: ON' : 'Over Bench: OFF'}
              </button>
            </div>

            {/* 2× Zoom / Live Over-Bench Composite */}
            <div className="rounded-lg bg-black border border-[#262e40] p-4 flex items-center justify-center overflow-x-auto">
              <DiscardCompositePreview
                faction={faction}
                overlayTrans={selectedTrans}
                overlaySolid={selectedSolid}
                compositeOverBench={previewOverBench}
                scale={2}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#94a3b8]">
              <span>
                {previewOverBench
                  ? 'Showing ~91% mostly-opaque muted gray overlay directly covering the active bench.'
                  : 'Showing standalone 216×56 muted gray overlay on current studio background.'}
              </span>
            </div>

            <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedDef.details}</p>

            {/* Native 1× Strip Readability */}
            <div className="rounded-lg bg-black border border-[#262e40] p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#8A84A8]">
                <Eye className="w-3.5 h-3.5" />
                <span>1× NATIVE SIZE CHECK · 216×56</span>
              </div>
              <div className="flex justify-center py-1 overflow-x-auto">
                <DirectCanvas source={selectedSolid} scale={1} />
              </div>
            </div>

            {/* Single State Export Buttons */}
            <div className="grid grid-cols-4 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  downloadCanvasPng(
                    selectedSolid,
                    `discard_${selectedDef.key}_${bgMode}_216x56_1x.png`,
                    1
                  )
                }
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>1×</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCanvasPng(
                    selectedSolid,
                    `discard_${selectedDef.key}_${bgMode}_864x224_4x.png`,
                    4
                  )
                }
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>4×</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCanvasPng(
                    selectedSolid,
                    `discard_${selectedDef.key}_${bgMode}_1728x448_8x.png`,
                    8
                  )
                }
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>8×</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCanvasSvg(
                    selectedTrans,
                    `discard_${selectedDef.key}_transparent_216x56.svg`,
                    1
                  )
                }
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>SVG</span>
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Discard Overlay Palette Bar */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">
              Flat Dull Bench-Matched Discard Palette (
              {isMachine ? 'Machines Steel-Slate' : 'Humanity Wood-Taupe'} · 11 Asset + Black = 12
              Colors)
            </h3>
            <p className="text-xs text-[#94a3b8]">
              Muted, desaturated bench tones across Closed, Open &amp; Absorb states · click any
              swatch to copy
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#8A84A8]">
            Transparent PNG / SVG preserves ~91% tint alpha
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          {swatches.map((swatch) => {
            const copied = copiedHex === swatch.hex;
            return (
              <button
                key={`${swatch.name}-${swatch.hex}`}
                type="button"
                onClick={() => handleCopyHex(swatch.hex)}
                className="flex items-center gap-2.5 p-2 rounded-lg bg-[#12161f] hover:bg-[#1a2030] border border-[#262e40] text-left transition-colors cursor-pointer group"
              >
                <span
                  className="w-7 h-7 rounded-sm shrink-0 border border-white/15"
                  style={{ backgroundColor: swatch.hex }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-white truncate flex items-center justify-between gap-1">
                    <span className="truncate">{swatch.name}</span>
                    {copied ? (
                      <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                    ) : (
                      <Copy className="w-3 h-3 text-[#64748b] opacity-0 group-hover:opacity-100 shrink-0" />
                    )}
                  </div>
                  <div className="text-[10px] font-mono text-[#8A84A8]">
                    {copied ? 'Copied' : swatch.hex}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
