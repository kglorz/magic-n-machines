import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Check,
  Download,
  Eye,
  Flame,
  Grid3X3,
  Hexagon,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Swords,
  Users,
  Wind,
} from 'lucide-react';
import { DIRECTIONS_8, DIRECTION_MAP, Direction8 } from '../engine/directions';
import { BATTLER_UNITS, UnitDef } from '../engine/directionalSprites';
import { getArcherSuperBowTipOffset } from '../engine/archerSprites';
import { getZ4pSuperTipOffset } from '../engine/z4pSprites';
import { drawRzrBodyMask } from '../engine/rzrSprites';
import {
  BOARD_EFFECTS,
  BOARD_EFFECT_BLUEPRINT,
  BoardEffectDef,
  drawFallingGlacierSprite,
  drawFrozenZoneBoardEffect,
  drawGlacierImpactBoardEffect,
  drawThunderZoneBoardEffect,
  drawZ4pCasterSignalBeam,
  drawZ4pSkyPillarExtension,
  makeBoardEffectSheet,
  maskBoardEffectBehindBody,
} from '../engine/boardEffects';
import {
  CALLOUT_EFFECTS,
  CalloutEffectDef,
  drawAngryCalloutEffect,
  drawTauntedCalloutEffect,
  getCalloutAnchor,
  makeCalloutEffectSheet,
} from '../engine/calloutEffects';
import {
  STATUS_EFFECTS,
  StatusEffectDef,
  StatusEffectKind,
  getStatusEffectLayeredSprites,
  makeStatusEffectSheet,
} from '../engine/statusEffects';
import {
  PARTICLE_EFFECTS,
  ParticleEffectDef,
  makeParticleEffectSheet,
} from '../engine/particleEffects';
import { drawBarbarianRageFlameSprites } from '../engine/spriteVfx';
import {
  HEX_DIRECTIONS,
  HexCoord,
  getHexFacingDirection,
  getHexPolygonPoints,
  hexDistance,
  hexKey,
  hexToPixel,
  pixelToHex,
} from '../engine/hexMath';
import { extractPaletteColors } from '../engine/pixel';
import { ExportFormat, canvasToPngBlob, canvasToSvgBlob } from '../engine/svgExport';
import {
  DirectCanvas,
  SheetCanvas,
  downloadCanvasPng,
  downloadCanvasSvg,
} from './SpriteCanvas';

const SHOWCASE_HEX_RADIUS = 44;
const BOARD_W = 540;
const BOARD_H = 420;
const BOARD_ORIGIN = { x: BOARD_W / 2, y: BOARD_H / 2 + 8 };

const RING_1_HEXES: HexCoord[] = HEX_DIRECTIONS.map((d) => ({ q: d.q, r: d.r }));

const ALL_SHOWCASE_HEXES: HexCoord[] = (() => {
  const list: HexCoord[] = [];
  for (let q = -2; q <= 2; q++) {
    for (let r = -2; r <= 2; r++) {
      const h = { q, r };
      if (hexDistance({ q: 0, r: 0 }, h) <= 2) {
        list.push(h);
      }
    }
  }
  return list;
})();

const TARGET_UNIT_POOL: Array<UnitDef['id']> = [
  'knight',
  'archer',
  'assassin',
  'mage',
  'knight',
  'archer',
];

const SPIN_DIR_ORDER: Direction8[] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];

function normalizeAngleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function getSweepLeadAngle(frame: number, startDir: Direction8): number | null {
  if (frame < 2 || frame > 9) return null;
  const spinIdx0 = SPIN_DIR_ORDER.indexOf(startDir);
  const stepMap = [0, -1, 1, 2, 3, 4, 5, 6, 7, 0, 0, 0];
  const effDir = SPIN_DIR_ORDER[(spinIdx0 + stepMap[frame] + 8) % 8];
  const effRad = (DIRECTION_MAP[effDir].degrees * Math.PI) / 180;
  return frame === 9 ? effRad - 0.95 : effRad - 0.72;
}

const RING_2_HEXES: HexCoord[] = ALL_SHOWCASE_HEXES.filter(
  (h) => hexDistance({ q: 0, r: 0 }, h) === 2
);

function getCasterHexForDirection(travelDir: Direction8): HexCoord {
  const travelRad = (DIRECTION_MAP[travelDir].degrees * Math.PI) / 180;
  let best = RING_2_HEXES[0];
  let bestDiff = Infinity;
  for (const h of RING_2_HEXES) {
    const pt = hexToPixel(h, 1);
    const angleToCenter = Math.atan2(-pt.y, -pt.x);
    const diff = Math.abs(normalizeAngleDiff(angleToCenter, travelRad));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = h;
    }
  }
  return best;
}

function getShadowSlashPairForDirection(approachDir: Direction8): {
  entryHex: HexCoord;
  behindHex: HexCoord;
} {
  const rad = (DIRECTION_MAP[approachDir].degrees * Math.PI) / 180;
  let entryHex = RING_1_HEXES[0];
  let behindHex = RING_1_HEXES[0];
  let bestEntry = Infinity;
  let bestBehind = Infinity;
  for (const h of RING_1_HEXES) {
    const pt = hexToPixel(h, 1);
    const dToCenter = Math.abs(normalizeAngleDiff(Math.atan2(-pt.y, -pt.x), rad));
    const dFromCenter = Math.abs(normalizeAngleDiff(Math.atan2(pt.y, pt.x), rad));
    if (dToCenter < bestEntry) {
      bestEntry = dToCenter;
      entryHex = h;
    }
    if (dFromCenter < bestBehind) {
      bestBehind = dFromCenter;
      behindHex = h;
    }
  }
  return { entryHex, behindHex };
}

function getWhirlwindHexHitFrame(hex: HexCoord, startDir: Direction8): number {
  const pt = hexToPixel(hex, SHOWCASE_HEX_RADIUS);
  const hexAngle = Math.atan2(pt.y, pt.x);
  for (let f = 2; f <= 9; f++) {
    const lead = getSweepLeadAngle(f, startDir);
    if (lead === null) continue;
    if (Math.abs(normalizeAngleDiff(lead, hexAngle)) <= 0.65) {
      return f;
    }
  }
  return 5;
}

export const EffectsStudio: React.FC = () => {
  const [effectCategory, setEffectCategory] = useState<'board' | 'status' | 'callout' | 'particle'>('board');
  const [selectedEffectId, setSelectedEffectId] = useState<string>(BOARD_EFFECTS[0].id);
  const [selectedStatusId, setSelectedStatusId] = useState<string>(STATUS_EFFECTS[0].id);
  const [selectedCalloutId, setSelectedCalloutId] = useState<string>(CALLOUT_EFFECTS[0].id);
  const [selectedParticleId, setSelectedParticleId] = useState<string>(PARTICLE_EFFECTS[0].id);
  const [direction, setDirection] = useState<Direction8>('SE');
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [fps, setFps] = useState(10);
  const [showGrid, setShowGrid] = useState(true);
  const [showCaster, setShowCaster] = useState(true);
  const [showTargets, setShowTargets] = useState(true);
  const [showHexOverlay, setShowHexOverlay] = useState(true);
  const [activeTargets, setActiveTargets] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    RING_1_HEXES.forEach((h) => {
      init[hexKey(h)] = true;
    });
    return init;
  });
  const [copiedColor, setCopiedColor] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('svg');
  const [packingZip, setPackingZip] = useState(false);
  const [zoneElapsedMs, setZoneElapsedMs] = useState(0);

  const boardCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const boardEffect = useMemo<BoardEffectDef>(
    () => BOARD_EFFECTS.find((e) => e.id === selectedEffectId) ?? BOARD_EFFECTS[0],
    [selectedEffectId]
  );

  const statusEffect = useMemo<StatusEffectDef>(
    () => STATUS_EFFECTS.find((e) => e.id === selectedStatusId) ?? STATUS_EFFECTS[0],
    [selectedStatusId]
  );

  const calloutEffect = useMemo<CalloutEffectDef>(
    () => CALLOUT_EFFECTS.find((e) => e.id === selectedCalloutId) ?? CALLOUT_EFFECTS[0],
    [selectedCalloutId]
  );

  const particleEffect = useMemo<ParticleEffectDef>(
    () => PARTICLE_EFFECTS.find((e) => e.id === selectedParticleId) ?? PARTICLE_EFFECTS[0],
    [selectedParticleId]
  );

  const isCalloutMode = effectCategory === 'callout';
  const isStatusMode = effectCategory === 'status';
  const isParticleMode = effectCategory === 'particle';
  const isBoardMode = effectCategory === 'board';
  const activeFramesCount = isCalloutMode
    ? calloutEffect.framesPerAnim
    : isStatusMode
    ? statusEffect.framesPerAnim
    : isParticleMode
    ? particleEffect.framesPerAnim
    : boardEffect.framesPerAnim;
  const activeCellW = isCalloutMode
    ? calloutEffect.cellW
    : isStatusMode
    ? statusEffect.cellW
    : isParticleMode
    ? particleEffect.cellW
    : boardEffect.cellW;
  const activeCellH = isCalloutMode
    ? calloutEffect.cellH
    : isStatusMode
    ? statusEffect.cellH
    : isParticleMode
    ? particleEffect.cellH
    : boardEffect.cellH;
  const activeFrameLabels = isCalloutMode
    ? calloutEffect.frameLabels
    : isStatusMode
    ? statusEffect.frameLabels
    : isParticleMode
    ? particleEffect.frameLabels
    : boardEffect.frameLabels;
  const activeName = isCalloutMode
    ? calloutEffect.name
    : isStatusMode
    ? statusEffect.name
    : isParticleMode
    ? particleEffect.name
    : boardEffect.name;
  const activeId = isCalloutMode
    ? calloutEffect.id
    : isStatusMode
    ? statusEffect.id
    : isParticleMode
    ? particleEffect.id
    : boardEffect.id;
  const activeSourceUnitId = isCalloutMode
    ? calloutEffect.sourceUnitId
    : isStatusMode
    ? statusEffect.sourceUnitId
    : isParticleMode
    ? 'knight'
    : boardEffect.sourceUnitId;

  const casterUnit = useMemo<UnitDef>(
    () => BATTLER_UNITS.find((u) => u.id === activeSourceUnitId) ?? BATTLER_UNITS[0],
    [activeSourceUnitId]
  );

  const safeFrame = frame % activeFramesCount;
  const zoneDurationMs = !isBoardMode ? 0 : (boardEffect.zoneDurationSec ?? 0) * 1000;
  const holdingFrozenZone =
    isBoardMode &&
    playing &&
    zoneDurationMs > 0 &&
    safeFrame === activeFramesCount - 1;
  const inFrozenZonePhase =
    isBoardMode &&
    zoneDurationMs > 0 &&
    safeFrame === activeFramesCount - 1 &&
    zoneElapsedMs > 0;

  useEffect(() => {
    if (!playing) return;
    if (holdingFrozenZone) {
      const tickMs = 80;
      const timer = window.setInterval(() => {
        setZoneElapsedMs((prev) => Math.min(zoneDurationMs, prev + tickMs));
      }, tickMs);
      return () => window.clearInterval(timer);
    }

    const ms = Math.max(55, Math.round(1000 / fps));
    const timer = window.setInterval(() => {
      setFrame((f) => (f + 1) % activeFramesCount);
    }, ms);
    return () => window.clearInterval(timer);
  }, [playing, fps, activeFramesCount, holdingFrozenZone, zoneDurationMs]);

  useEffect(() => {
    if (holdingFrozenZone && zoneElapsedMs >= zoneDurationMs) {
      setZoneElapsedMs(0);
      setFrame(0);
    }
  }, [holdingFrozenZone, zoneElapsedMs, zoneDurationMs]);

  const animFrames = useMemo(
    () =>
      isCalloutMode
        ? Array.from({ length: calloutEffect.framesPerAnim }, (_, f) =>
            calloutEffect.drawFn(f)
          )
        : isStatusMode
        ? Array.from({ length: statusEffect.framesPerAnim }, (_, f) =>
            statusEffect.drawFn(f)
          )
        : isParticleMode
        ? Array.from({ length: particleEffect.framesPerAnim }, (_, f) =>
            particleEffect.drawFn(f)
          )
        : Array.from({ length: boardEffect.framesPerAnim }, (_, f) =>
            boardEffect.drawFn(f, direction)
          ),
    [
      isCalloutMode,
      isStatusMode,
      isParticleMode,
      calloutEffect,
      statusEffect,
      particleEffect,
      boardEffect,
      direction,
    ]
  );

  const fullSheet = useMemo(
    () =>
      isCalloutMode
        ? makeCalloutEffectSheet(calloutEffect)
        : isStatusMode
        ? makeStatusEffectSheet(statusEffect)
        : isParticleMode
        ? makeParticleEffectSheet(particleEffect)
        : makeBoardEffectSheet(boardEffect, direction),
    [
      isCalloutMode,
      isStatusMode,
      isParticleMode,
      calloutEffect,
      statusEffect,
      particleEffect,
      boardEffect,
      direction,
    ]
  );

  const palette = useMemo(() => extractPaletteColors(fullSheet), [fullSheet]);

  const unitMap = useMemo(() => {
    const m: Record<string, UnitDef> = {};
    BATTLER_UNITS.forEach((u) => {
      m[u.id] = u;
    });
    return m;
  }, []);

  const affectedHexes = useMemo(
    () =>
      isBoardMode ? boardEffect.getAffectedHexes(direction) : RING_1_HEXES,
    [isBoardMode, boardEffect, direction]
  );

  const affectedKeySet = useMemo(
    () => new Set(affectedHexes.map((h) => hexKey(h))),
    [affectedHexes]
  );

  const enabledAffectedCount = useMemo(
    () =>
      affectedHexes.filter((h) =>
        h.q === 0 && h.r === 0 ? showTargets : (activeTargets[hexKey(h)] ?? true)
      ).length,
    [affectedHexes, activeTargets, showTargets]
  );

  // Render the interactive tactical hex board showcase
  useEffect(() => {
    const canvas = boardCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, BOARD_W, BOARD_H);

    // Subtle board backdrop
    const bgGrad = ctx.createRadialGradient(
      BOARD_ORIGIN.x,
      BOARD_ORIGIN.y,
      30,
      BOARD_ORIGIN.x,
      BOARD_ORIGIN.y,
      290
    );
    bgGrad.addColorStop(0, '#182030');
    bgGrad.addColorStop(1, '#0f131c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);

    // Ambient Particle Effects Interactive 3-Biome Showcase
    if (isParticleMode) {
      for (const h of ALL_SHOWCASE_HEXES) {
        const center = hexToPixel(h, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
        const pts = getHexPolygonPoints(center, SHOWCASE_HEX_RADIUS - 1.8);
        const isCastle = center.x < BOARD_ORIGIN.x - 42;
        const isCrash = center.x > BOARD_ORIGIN.x + 42;

        ctx.beginPath();
        pts.forEach((pt, idx) =>
          idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
        );
        ctx.closePath();

        if (isCastle) {
          ctx.fillStyle = '#333827';
          ctx.strokeStyle = showHexOverlay
            ? 'rgba(163, 230, 53, 0.24)'
            : 'rgba(148, 163, 184, 0.14)';
        } else if (isCrash) {
          ctx.fillStyle = '#182d32';
          ctx.strokeStyle = showHexOverlay
            ? 'rgba(46, 230, 208, 0.24)'
            : 'rgba(148, 163, 184, 0.14)';
        } else {
          ctx.fillStyle = '#2d2e35';
          ctx.strokeStyle = showHexOverlay
            ? 'rgba(156, 163, 175, 0.24)'
            : 'rgba(148, 163, 184, 0.14)';
        }
        ctx.lineWidth = 1.2;
        ctx.fill();
        ctx.stroke();
      }

      const ambientActors: Array<{
        x: number;
        y: number;
        unit: UnitDef;
        facing: Direction8;
        isPlayer: boolean;
      }> = [];
      if (showCaster) {
        const p1 = hexToPixel({ q: -1, r: 0 }, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
        const p2 = hexToPixel({ q: -1, r: 1 }, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
        ambientActors.push({
          x: p1.x,
          y: p1.y,
          unit: unitMap['knight'] ?? BATTLER_UNITS[0],
          facing: 'SE',
          isPlayer: true,
        });
        if (unitMap['archer']) {
          ambientActors.push({
            x: p2.x,
            y: p2.y,
            unit: unitMap['archer'],
            facing: 'SE',
            isPlayer: true,
          });
        }
      }
      if (showTargets && unitMap['e403']) {
        const e1 = hexToPixel({ q: 1, r: 0 }, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
        ambientActors.push({
          x: e1.x,
          y: e1.y,
          unit: unitMap['e403'],
          facing: 'SW',
          isPlayer: false,
        });
      }

      ambientActors.sort((a, b) => a.y - b.y);
      ctx.imageSmoothingEnabled = false;
      const unitScale = 0.72;
      for (const actor of ambientActors) {
        ctx.beginPath();
        ctx.ellipse(actor.x, actor.y + 13, 18, 7, 0, 0, Math.PI * 2);
        ctx.fillStyle = actor.isPlayer
          ? 'rgba(52, 211, 153, 0.25)'
          : 'rgba(244, 63, 94, 0.22)';
        ctx.fill();
        const sprite = actor.unit.drawFn(actor.facing, 'idle', safeFrame % 8);
        const dw = Math.round(sprite.width * unitScale);
        const dh = Math.round(sprite.height * unitScale);
        ctx.drawImage(
          sprite,
          Math.round(actor.x - dw / 2),
          Math.round(actor.y - dh * 0.64),
          dw,
          dh
        );
      }

      // Composite looping particle effect sprites cleanly across the 3-biome board
      const particleScale = 2;
      const pw = particleEffect.cellW * particleScale;
      const ph = particleEffect.cellH * particleScale;
      if (particleEffect.effectKind === 'arena_wind') {
        const placements: Array<{ x: number; y: number; offset: number }> = [
          { x: 64, y: 72, offset: 0 },
          { x: 248, y: 158, offset: 3 },
          { x: 112, y: 248, offset: 5 },
        ];
        for (const p of placements) {
          const spr = particleEffect.drawFn((safeFrame + p.offset) % activeFramesCount);
          ctx.drawImage(spr, p.x, p.y, pw, ph);
        }
      } else if (particleEffect.effectKind === 'ashen_embers') {
        const placements: Array<{ x: number; y: number; offset: number }> = [
          { x: BOARD_ORIGIN.x - pw / 2 - 20, y: BOARD_ORIGIN.y - ph / 2 - 48, offset: 0 },
          { x: BOARD_ORIGIN.x - pw / 2 + 24, y: BOARD_ORIGIN.y - ph / 2 + 32, offset: 4 },
        ];
        for (const p of placements) {
          const spr = particleEffect.drawFn((safeFrame + p.offset) % activeFramesCount);
          ctx.drawImage(spr, p.x, p.y, pw, ph);
        }
      } else {
        const placements: Array<{ x: number; y: number; offset: number }> = [
          { x: BOARD_ORIGIN.x - pw / 2 - 58, y: BOARD_ORIGIN.y - ph / 2 - 44, offset: 0 },
          { x: BOARD_ORIGIN.x - pw / 2 + 54, y: BOARD_ORIGIN.y - ph / 2 + 26, offset: 3 },
        ];
        for (const p of placements) {
          const spr = particleEffect.drawFn((safeFrame + p.offset) % activeFramesCount);
          ctx.drawImage(spr, p.x, p.y, pw, ph);
        }
      }

      ctx.save();
      ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      const label =
        particleEffect.effectKind === 'arena_wind'
          ? 'ARENA WIND GUSTS — AMBIENT BREEZE ACROSS 3 BIOMES'
          : particleEffect.effectKind === 'ashen_embers'
          ? 'ASHEN CLEARING EMBERS — RISING SPARKS & ASH FLAKES'
          : 'BIOME MOTES — CASTLE POLLEN & CRASH STATIC';
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillText(label, BOARD_ORIGIN.x + 1, 25);
      ctx.fillStyle =
        particleEffect.effectKind === 'ashen_embers'
          ? '#fcd34d'
          : particleEffect.effectKind === 'biome_motes'
          ? '#5eead4'
          : '#e2e8f0';
      ctx.fillText(label, BOARD_ORIGIN.x, 24);
      ctx.restore();
      return;
    }

    // Callout Effects Interactive Hex Board Showcase
    if (isCalloutMode) {
      const isTauntedCallout = calloutEffect.effectKind === 'taunted';
      const isAngryCallout = calloutEffect.effectKind === 'angry';
      const calloutSprite = isTauntedCallout
        ? drawTauntedCalloutEffect(safeFrame)
        : drawAngryCalloutEffect(safeFrame);
      const anchor = getCalloutAnchor(calloutEffect.effectKind);

      // 1. Draw 19-hex tactical showcase grid
      for (const h of ALL_SHOWCASE_HEXES) {
        const center = hexToPixel(h, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
        const pts = getHexPolygonPoints(center, SHOWCASE_HEX_RADIUS - 1.8);
        const dist = hexDistance({ q: 0, r: 0 }, h);
        const key = hexKey(h);
        const targetOn = showTargets && activeTargets[key];

        ctx.beginPath();
        pts.forEach((pt, idx) =>
          idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
        );
        ctx.closePath();

        if (dist === 0) {
          ctx.fillStyle = isTauntedCallout ? '#1a2735' : '#2a181c';
          ctx.strokeStyle = isTauntedCallout
            ? 'rgba(56, 189, 248, 0.72)'
            : 'rgba(248, 113, 113, 0.78)';
          ctx.lineWidth = 2;
        } else if (dist === 1 && showHexOverlay && isTauntedCallout && targetOn) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
          ctx.strokeStyle = 'rgba(125, 211, 252, 0.62)';
          ctx.lineWidth = 1.6;
        } else {
          ctx.fillStyle = '#151b26';
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
          ctx.lineWidth = 1.2;
        }
        ctx.fill();
        ctx.stroke();
      }

      // 2. Collect actors
      interface CalloutActor {
        key: string;
        x: number;
        y: number;
        unit: UnitDef;
        facing: Direction8;
        animState: 'idle' | 'passive' | 'hit';
        animFrame: number;
        isCaster: boolean;
        showCallout: boolean;
        showRageAura: boolean;
      }

      const actors: CalloutActor[] = [];
      if (showCaster) {
        actors.push({
          key: 'caster',
          x: BOARD_ORIGIN.x,
          y: BOARD_ORIGIN.y,
          unit: casterUnit,
          facing: direction,
          animState: 'passive',
          animFrame: isTauntedCallout ? 5 : (safeFrame % 5) + 1,
          isCaster: true,
          showCallout: isAngryCallout,
          showRageAura: isAngryCallout && ((safeFrame % 5) + 1) >= 5,
        });
      }

      // For Angry Callout, also showcase RZR activating Frenzy passive right beside Wolf Barbarian
      if (isAngryCallout && showCaster) {
        const rzrUnit = unitMap['rzr'];
        const rzrHex: HexCoord = { q: 1, r: 0 };
        if (rzrUnit) {
          const pt = hexToPixel(rzrHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
          actors.push({
            key: 'rzr_passive',
            x: pt.x,
            y: pt.y,
            unit: rzrUnit,
            facing: direction,
            animState: 'passive',
            animFrame: (safeFrame % 6) + 1,
            isCaster: true,
            showCallout: true,
            showRageAura: false,
          });
        }
      }

      if (showTargets && isTauntedCallout) {
        RING_1_HEXES.forEach((h, idx) => {
          const k = hexKey(h);
          if (!activeTargets[k]) return;
          const pt = hexToPixel(h, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
          const targetUnit =
            unitMap[TARGET_UNIT_POOL[idx % TARGET_UNIT_POOL.length]] ?? BATTLER_UNITS[0];
          const facing = getHexFacingDirection(h, { q: 0, r: 0 }, SHOWCASE_HEX_RADIUS);
          actors.push({
            key: k,
            x: pt.x,
            y: pt.y,
            unit: targetUnit,
            facing,
            animState: 'idle',
            animFrame: safeFrame % 8,
            isCaster: false,
            showCallout: true,
            showRageAura: false,
          });
        });
      }

      actors.sort((a, b) => a.y - b.y);
      ctx.imageSmoothingEnabled = false;
      const unitScale = 0.72;

      for (const actor of actors) {
        ctx.beginPath();
        ctx.ellipse(actor.x, actor.y + 13, 18, 7, 0, 0, Math.PI * 2);
        ctx.fillStyle = actor.isCaster
          ? 'rgba(52, 211, 153, 0.30)'
          : 'rgba(244, 63, 94, 0.25)';
        ctx.fill();

        const sprite = actor.unit.drawFn(actor.facing, actor.animState, actor.animFrame);
        const dw = Math.round(sprite.width * unitScale);
        const dh = Math.round(sprite.height * unitScale);
        const drawX = Math.round(actor.x - dw / 2);
        const drawY = Math.round(actor.y - dh * 0.64);

        const rageSprites = actor.showRageAura
          ? drawBarbarianRageFlameSprites(safeFrame % 8)
          : null;
        if (rageSprites) ctx.drawImage(rageSprites.bg, drawX, drawY, dw, dh);
        ctx.drawImage(sprite, drawX, drawY, dw, dh);
        if (rageSprites) ctx.drawImage(rageSprites.fg, drawX, drawY, dw, dh);

        if (!actor.isCaster) {
          const barW = 34;
          const bx = Math.round(actor.x - barW / 2);
          const by = Math.round(drawY - 5);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(bx - 1, by - 1, barW + 2, 5);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(bx, by, barW, 3);
        }

        if (actor.showCallout) {
          const tipX = Math.round(actor.x + 10);
          const tipY = Math.round(actor.y - 31);
          ctx.drawImage(calloutSprite, tipX - anchor.x, tipY - anchor.y);
        }
      }

      // Header label on canvas
      ctx.save();
      ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      const label = isTauntedCallout
        ? 'TAUNTED CALLOUT (!)'
        : 'ANGRY PASSIVE CALLOUT (BARBARIAN & RZR)';
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillText(label, BOARD_ORIGIN.x + 1, 25);
      ctx.fillStyle = isTauntedCallout ? '#f8fafc' : '#fca5a5';
      ctx.fillText(label, BOARD_ORIGIN.x, 24);
      ctx.restore();
      return;
    }

    // Status Effects Interactive Hex Board Showcase
    if (isStatusMode) {
      const isFrozenStatus = statusEffect.effectKind === 'frozen';
      const isStunnedStatus = statusEffect.effectKind === 'stunned';
      const statusCasterHex = getCasterHexForDirection(direction);
      const statusCasterKey = hexKey(statusCasterHex);

      // 1. Draw 19-hex grid
      for (const h of ALL_SHOWCASE_HEXES) {
        const center = hexToPixel(h, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
        const pts = getHexPolygonPoints(center, SHOWCASE_HEX_RADIUS - 1.8);
        const dist = hexDistance({ q: 0, r: 0 }, h);
        const key = hexKey(h);
        const isCasterHex = showCaster && key === statusCasterKey;
        const targetOn = showTargets && (dist === 0 || (dist === 1 && (activeTargets[key] ?? true)));

        ctx.beginPath();
        pts.forEach((pt, idx) =>
          idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
        );
        ctx.closePath();

        if (isCasterHex) {
          ctx.fillStyle = '#1b2936';
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
          ctx.lineWidth = 2;
        } else if (showHexOverlay && targetOn) {
          ctx.fillStyle = isFrozenStatus
            ? 'rgba(56, 189, 248, 0.22)'
            : isStunnedStatus
            ? 'rgba(250, 204, 21, 0.16)'
            : 'rgba(59, 130, 246, 0.24)';
          ctx.strokeStyle = isFrozenStatus
            ? 'rgba(186, 230, 253, 0.85)'
            : isStunnedStatus
            ? 'rgba(253, 224, 71, 0.78)'
            : 'rgba(147, 197, 253, 0.88)';
          ctx.lineWidth = dist === 0 ? 2 : 1.7;
        } else {
          ctx.fillStyle = '#151b26';
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
          ctx.lineWidth = 1.2;
        }
        ctx.fill();
        ctx.stroke();
      }

      // 2. Collect caster + encased/paralyzed/stunned target actors
      interface StatusActor {
        key: string;
        x: number;
        y: number;
        unit: UnitDef;
        facing: Direction8;
        animState: 'idle' | 'super' | 'hit' | 'attack';
        animFrame: number;
        isCaster: boolean;
        applyStatus: boolean;
      }

      const actors: StatusActor[] = [];
      if (showCaster) {
        const cPt = hexToPixel(statusCasterHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
        actors.push({
          key: 'status_caster',
          x: cPt.x,
          y: cPt.y,
          unit: casterUnit,
          facing: getHexFacingDirection(statusCasterHex, { q: 0, r: 0 }, SHOWCASE_HEX_RADIUS),
          animState: isStunnedStatus ? 'attack' : 'super',
          animFrame: isStunnedStatus ? 5 : isFrozenStatus ? 7 : 6,
          isCaster: true,
          applyStatus: false,
        });
      }

      if (showTargets) {
        actors.push({
          key: 'status_center_target',
          x: BOARD_ORIGIN.x,
          y: BOARD_ORIGIN.y,
          unit: unitMap['knight'] ?? BATTLER_UNITS[0],
          facing: getHexFacingDirection({ q: 0, r: 0 }, statusCasterHex, SHOWCASE_HEX_RADIUS),
          animState: isStunnedStatus ? 'hit' : 'idle',
          animFrame: isStunnedStatus ? (safeFrame % 2 === 0 ? 2 : 3) : 0,
          isCaster: false,
          applyStatus: true,
        });

        RING_1_HEXES.forEach((h, idx) => {
          const k = hexKey(h);
          if (!(activeTargets[k] ?? true) || k === statusCasterKey) return;
          const pt = hexToPixel(h, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
          const targetUnit =
            unitMap[TARGET_UNIT_POOL[idx % TARGET_UNIT_POOL.length]] ?? BATTLER_UNITS[0];
          const facing = getHexFacingDirection(h, { q: 0, r: 0 }, SHOWCASE_HEX_RADIUS);
          actors.push({
            key: k,
            x: pt.x,
            y: pt.y,
            unit: targetUnit,
            facing,
            animState: isStunnedStatus ? 'hit' : 'idle',
            animFrame: isStunnedStatus ? (safeFrame % 2 === 0 ? 2 : 3) : 0,
            isCaster: false,
            applyStatus: true,
          });
        });
      }

      actors.sort((a, b) => a.y - b.y);
      ctx.imageSmoothingEnabled = false;
      const unitScale = 0.72;
      const statusLayers = statusEffect.drawLayeredFn(safeFrame);

      for (const actor of actors) {
        const shockJitterX =
          actor.applyStatus && !isFrozenStatus && !isStunnedStatus && safeFrame % 2 === 1
            ? safeFrame % 4 === 1
              ? -1
              : 1
            : 0;

        ctx.beginPath();
        ctx.ellipse(actor.x, actor.y + 13, 18, 7, 0, 0, Math.PI * 2);
        ctx.fillStyle = actor.isCaster
          ? 'rgba(52, 211, 153, 0.30)'
          : isFrozenStatus
          ? 'rgba(56, 189, 248, 0.28)'
          : isStunnedStatus
          ? 'rgba(250, 204, 21, 0.25)'
          : 'rgba(59, 130, 246, 0.28)';
        ctx.fill();

        const sprite = actor.unit.drawFn(actor.facing, actor.animState, actor.animFrame);
        const dw = Math.round(sprite.width * unitScale);
        const dh = Math.round(sprite.height * unitScale);
        const drawX = Math.round(actor.x + shockJitterX - dw / 2);
        const drawY = Math.round(actor.y - dh * 0.64);

        if (actor.applyStatus) {
          ctx.drawImage(statusLayers.bg, drawX, drawY, dw, dh);
        }
        ctx.drawImage(sprite, drawX, drawY, dw, dh);
        if (actor.applyStatus) {
          ctx.drawImage(statusLayers.fg, drawX, drawY, dw, dh);
        }

        if (!actor.isCaster) {
          const barW = 34;
          const bx = Math.round(actor.x - barW / 2);
          const by = Math.round(drawY - 5);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(bx - 1, by - 1, barW + 2, 5);
          ctx.fillStyle = isFrozenStatus
            ? '#7dd3fc'
            : isStunnedStatus
            ? '#fde047'
            : '#67e8f9';
          ctx.fillRect(bx, by, barW, 3);
        }
      }

      // Header label on canvas
      ctx.save();
      ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      const label = isFrozenStatus
        ? 'FROZEN STATUS — TRANSLUCENT ICE ENCASEMENT'
        : isStunnedStatus
        ? 'STUNNED STATUS — SPINNING DIZZY STARS'
        : 'PARALYZED STATUS — LIGHTNING RING';
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillText(label, BOARD_ORIGIN.x + 1, 25);
      ctx.fillStyle = isFrozenStatus
        ? '#bae6fd'
        : isStunnedStatus
        ? '#fde047'
        : '#93c5fd';
      ctx.fillText(label, BOARD_ORIGIN.x, 24);
      ctx.restore();
      return;
    }

    const effect = boardEffect;
    const isTargetAnchor = effect.anchorMode === 'target';
    const isGlacier = effect.effectKind === 'glacier';
    const isShadowSlash = effect.effectKind === 'shadow_x_slash';
    const isExeCyberSlash = effect.effectKind === 'cyber_glitch_slash';
    const isPortalSlash = isShadowSlash || isExeCyberSlash;
    const isLightningArrows = effect.effectKind === 'lightning_arrows';
    const isPlasmaBeams = effect.effectKind === 'plasma_beams';
    const isChainLightning = effect.effectKind === 'chain_lightning';
    const isThunderSignal = effect.effectKind === 'thunder_signal';
    const isBeamOrArrowVolley = isLightningArrows || isPlasmaBeams;
    const mageHex = isTargetAnchor && !isPortalSlash ? getCasterHexForDirection(direction) : null;
    const mageKey = mageHex ? hexKey(mageHex) : '';
    const shadowPair = isPortalSlash ? getShadowSlashPairForDirection(direction) : null;
    const shadowEntryKey = shadowPair ? hexKey(shadowPair.entryHex) : '';
    const shadowBehindKey = shadowPair ? hexKey(shadowPair.behindHex) : '';
    const leadAngle = !isTargetAnchor ? getSweepLeadAngle(safeFrame, direction) : null;

    // Precompute per-hex hit timing
    const hexStatuses = new Map<
      string,
      { isAffected: boolean; hitFrame: number; isSweptNow: boolean; hitAge: number }
    >();
    const statusPool = isBeamOrArrowVolley ? ALL_SHOWCASE_HEXES : RING_1_HEXES;
    for (const h of statusPool) {
      const k = hexKey(h);
      const isAffected =
        !isPortalSlash &&
        (!isBeamOrArrowVolley || k !== mageKey) &&
        affectedKeySet.has(k);
      if (!isAffected) {
        hexStatuses.set(k, { isAffected: false, hitFrame: 99, isSweptNow: false, hitAge: -1 });
        continue;
      }

      if (!isTargetAnchor) {
        if (effect.effectKind === 'sawstorm') {
          const pt = hexToPixel(h, SHOWCASE_HEX_RADIUS);
          const hexAngle = Math.atan2(pt.y, pt.x);
          let hitFrame = 3;
          let isSweptNow = safeFrame === 9;
          for (let f = 2; f <= 8; f++) {
            const baseLead = getSweepLeadAngle(f, direction);
            if (baseLead === null) continue;
            const rotLead = baseLead - (f - 2) * 0.24;
            for (let b = 0; b < 4; b++) {
              const bAng = rotLead + (b * Math.PI) / 2;
              if (Math.abs(normalizeAngleDiff(hexAngle, bAng)) <= 0.55) {
                hitFrame = Math.min(hitFrame, f);
                if (f === safeFrame) isSweptNow = true;
              }
            }
          }
          const hitAge = safeFrame >= hitFrame ? safeFrame - hitFrame : -1;
          hexStatuses.set(k, { isAffected: true, hitFrame, isSweptNow, hitAge });
        } else {
          const hitFrame = getWhirlwindHexHitFrame(h, direction);
          const pt = hexToPixel(h, SHOWCASE_HEX_RADIUS);
          const hexAngle = Math.atan2(pt.y, pt.x);
          let isSweptNow = false;
          if (leadAngle !== null && safeFrame >= 2 && safeFrame <= 9) {
            const diff = normalizeAngleDiff(hexAngle, leadAngle);
            isSweptNow = diff >= -0.35 && diff <= 1.15;
          }
          if (safeFrame === 9) isSweptNow = true;
          const hitAge = safeFrame >= hitFrame ? safeFrame - hitFrame : -1;
          hexStatuses.set(k, { isAffected: true, hitFrame, isSweptNow, hitAge });
        }
      } else if (isBeamOrArrowVolley) {
        const dFromCaster = mageHex ? hexDistance(mageHex, h) : 2;
        const releaseBase = isThunderSignal ? 5 : isLightningArrows ? 7 : 6;
        const hitFrame = releaseBase + Math.min(2, Math.max(0, dFromCaster - 2));
        const isSweptNow = safeFrame >= hitFrame && safeFrame <= (isLightningArrows ? 10 : 9);
        const hitAge = safeFrame >= hitFrame ? safeFrame - hitFrame : -1;
        hexStatuses.set(k, { isAffected: true, hitFrame, isSweptNow, hitAge });
      } else if (isGlacier) {
        const hitFrame = 7;
        const isSweptNow = (safeFrame >= 7 && safeFrame <= 10) || inFrozenZonePhase;
        const hitAge = safeFrame >= hitFrame ? safeFrame - hitFrame : -1;
        hexStatuses.set(k, { isAffected: true, hitFrame, isSweptNow, hitAge });
      } else if (isThunderSignal) {
        const hitFrame = 7;
        const isSweptNow = (safeFrame >= 7 && safeFrame <= 10) || inFrozenZonePhase;
        const hitAge = safeFrame >= hitFrame ? safeFrame - hitFrame : -1;
        hexStatuses.set(k, { isAffected: true, hitFrame, isSweptNow, hitAge });
      } else {
        const hitFrame = 3;
        const isSweptNow = safeFrame >= 3 && safeFrame <= 8;
        const hitAge = safeFrame >= hitFrame ? safeFrame - hitFrame : -1;
        hexStatuses.set(k, { isAffected: true, hitFrame, isSweptNow, hitAge });
      }
    }

    // 1. Draw 19-hex tactical showcase grid
    for (const h of ALL_SHOWCASE_HEXES) {
      const center = hexToPixel(h, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
      const pts = getHexPolygonPoints(center, SHOWCASE_HEX_RADIUS - 1.8);
      const dist = hexDistance({ q: 0, r: 0 }, h);
      const key = hexKey(h);
      const status = hexStatuses.get(key);
      const isAffected = Boolean(status?.isAffected);
      const isMageOrigin = isTargetAnchor && !isPortalSlash && key === mageKey && showCaster;
      const isShadowEntry = isPortalSlash && key === shadowEntryKey && showCaster;
      const isShadowBehind = isPortalSlash && key === shadowBehindKey && showCaster;

      ctx.beginPath();
      pts.forEach((pt, idx) =>
        idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
      );
      ctx.closePath();

      const hideInteriorZoneGrid =
        (isGlacier || (isThunderSignal && effect.spreadTier === 3)) &&
        (inFrozenZonePhase || safeFrame >= 7);

      if (dist === 0) {
        if (hideInteriorZoneGrid) {
          ctx.fillStyle = '#151b26';
        } else if (isTargetAnchor && showHexOverlay) {
          if (isExeCyberSlash) {
            ctx.fillStyle =
              safeFrame >= 5 && safeFrame <= 7
                ? 'rgba(20, 184, 166, 0.28)'
                : 'rgba(45, 212, 191, 0.12)';
          } else if (isShadowSlash) {
            ctx.fillStyle =
              safeFrame >= 6 && safeFrame <= 9
                ? 'rgba(239, 68, 68, 0.28)'
                : 'rgba(168, 85, 247, 0.14)';
          } else if (isPlasmaBeams) {
            ctx.fillStyle =
              safeFrame >= 6 && safeFrame <= 9
                ? 'rgba(20, 184, 166, 0.28)'
                : 'rgba(45, 212, 191, 0.12)';
          } else if (isLightningArrows) {
            ctx.fillStyle =
              safeFrame >= 7 && safeFrame <= 10
                ? 'rgba(250, 204, 21, 0.28)'
                : 'rgba(253, 224, 71, 0.10)';
          } else if (isThunderSignal) {
            ctx.fillStyle =
              safeFrame >= 5 || inFrozenZonePhase
                ? 'rgba(59, 130, 246, 0.30)'
                : safeFrame >= 2
                ? 'rgba(37, 99, 235, 0.14)'
                : 'rgba(15, 23, 42, 0.0)';
          } else if (isChainLightning) {
            ctx.fillStyle =
              safeFrame <= 3
                ? 'rgba(59, 130, 246, 0.28)'
                : 'rgba(96, 165, 250, 0.14)';
          } else if (isGlacier) {
            ctx.fillStyle =
              safeFrame >= 6 || inFrozenZonePhase
                ? 'rgba(56, 189, 248, 0.28)'
                : safeFrame >= 2
                ? 'rgba(14, 165, 233, 0.14)'
                : 'rgba(15, 23, 42, 0.0)';
          } else {
            ctx.fillStyle = safeFrame <= 3 ? 'rgba(249, 115, 22, 0.30)' : 'rgba(239, 68, 68, 0.16)';
          }
        } else {
          ctx.fillStyle = '#1f2c33';
        }
      } else if (isMageOrigin || isShadowEntry) {
        ctx.fillStyle = '#1b2936';
      } else if (isShadowBehind) {
        ctx.fillStyle = showHexOverlay
          ? isExeCyberSlash
            ? 'rgba(20, 184, 166, 0.16)'
            : 'rgba(168, 85, 247, 0.14)'
          : '#151b26';
      } else if ((dist === 1 || isBeamOrArrowVolley) && showHexOverlay && isAffected && !hideInteriorZoneGrid) {
        if (isPlasmaBeams) {
          ctx.fillStyle = status?.isSweptNow
            ? 'rgba(20, 184, 166, 0.28)'
            : 'rgba(45, 212, 191, 0.10)';
        } else if (isThunderSignal || isChainLightning) {
          ctx.fillStyle = status?.isSweptNow
            ? 'rgba(59, 130, 246, 0.28)'
            : 'rgba(96, 165, 250, 0.12)';
        } else if (isLightningArrows) {
          ctx.fillStyle = status?.isSweptNow
            ? 'rgba(250, 204, 21, 0.25)'
            : 'rgba(253, 224, 71, 0.09)';
        } else if (isGlacier) {
          ctx.fillStyle = status?.isSweptNow
            ? 'rgba(56, 189, 248, 0.24)'
            : 'rgba(14, 165, 233, 0.11)';
        } else if (status?.isSweptNow) {
          ctx.fillStyle = 'rgba(249, 115, 22, 0.28)';
        } else if (status && status.hitAge >= 0 && safeFrame <= 10) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
        } else {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.10)';
        }
      } else {
        ctx.fillStyle = '#151b26';
      }
      ctx.fill();

      ctx.lineWidth =
        hideInteriorZoneGrid && (dist === 0 || (dist === 1 && isAffected))
          ? 1.2
          : dist === 0 || isMageOrigin || isShadowEntry || isShadowBehind
          ? 2
          : (dist === 1 || isBeamOrArrowVolley) && showHexOverlay && isAffected
          ? 1.8
          : 1.2;
      if (hideInteriorZoneGrid && (dist === 0 || (dist === 1 && isAffected))) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      } else if (dist === 0) {
        ctx.strokeStyle = isExeCyberSlash
          ? safeFrame >= 5 && safeFrame <= 7
            ? 'rgba(94, 234, 212, 0.94)'
            : 'rgba(45, 212, 191, 0.72)'
          : isPlasmaBeams
          ? safeFrame >= 6 && safeFrame <= 9
            ? 'rgba(94, 234, 212, 0.96)'
            : 'rgba(45, 212, 191, 0.48)'
          : isShadowSlash
          ? safeFrame >= 6 && safeFrame <= 9
            ? 'rgba(248, 113, 113, 0.92)'
            : 'rgba(192, 132, 252, 0.72)'
          : isChainLightning
          ? safeFrame <= 3
            ? 'rgba(147, 197, 253, 0.96)'
            : 'rgba(59, 130, 246, 0.56)'
          : isThunderSignal
          ? safeFrame >= 5 || inFrozenZonePhase
            ? 'rgba(191, 219, 254, 0.96)'
            : safeFrame >= 2
            ? 'rgba(59, 130, 246, 0.65)'
            : 'rgba(148, 163, 184, 0.28)'
          : isLightningArrows
          ? safeFrame >= 6 && safeFrame <= 10
            ? 'rgba(253, 224, 71, 0.95)'
            : 'rgba(94, 234, 212, 0.48)'
          : isGlacier
          ? safeFrame >= 6 || inFrozenZonePhase
            ? 'rgba(186, 230, 253, 0.92)'
            : safeFrame >= 2
            ? 'rgba(56, 189, 248, 0.65)'
            : 'rgba(148, 163, 184, 0.28)'
          : isTargetAnchor
          ? safeFrame <= 3
            ? 'rgba(251, 191, 36, 0.92)'
            : 'rgba(244, 63, 94, 0.72)'
          : 'rgba(52, 211, 153, 0.65)';
      } else if (isMageOrigin || isShadowEntry) {
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
      } else if (isShadowBehind) {
        ctx.strokeStyle = isExeCyberSlash
          ? 'rgba(45, 212, 191, 0.76)'
          : 'rgba(192, 132, 252, 0.68)';
      } else if ((dist === 1 || isBeamOrArrowVolley) && showHexOverlay && isAffected) {
        ctx.strokeStyle = isPlasmaBeams
          ? status?.isSweptNow
            ? 'rgba(94, 234, 212, 0.94)'
            : 'rgba(45, 212, 191, 0.45)'
          : isThunderSignal || isChainLightning
          ? status?.isSweptNow
            ? 'rgba(147, 197, 253, 0.95)'
            : 'rgba(59, 130, 246, 0.5)'
          : isLightningArrows
          ? status?.isSweptNow
            ? 'rgba(253, 224, 71, 0.92)'
            : 'rgba(94, 234, 212, 0.44)'
          : isGlacier
          ? status?.isSweptNow
            ? 'rgba(125, 211, 252, 0.88)'
            : 'rgba(56, 189, 248, 0.45)'
          : status?.isSweptNow
          ? 'rgba(251, 191, 36, 0.92)'
          : 'rgba(249, 115, 22, 0.50)';
      } else {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
      }
      ctx.stroke();

      // Subtle inner tactical AoE label on empty affected hexes
      if (
        (dist === 1 || isBeamOrArrowVolley) &&
        showHexOverlay &&
        isAffected &&
        (!showTargets || !(activeTargets[key] ?? true))
      ) {
        ctx.fillStyle = isPlasmaBeams
          ? status?.isSweptNow
            ? 'rgba(204, 251, 241, 0.94)'
            : 'rgba(45, 212, 191, 0.58)'
          : isThunderSignal || isChainLightning
          ? status?.isSweptNow
            ? 'rgba(219, 234, 254, 0.95)'
            : 'rgba(96, 165, 250, 0.6)'
          : isLightningArrows
          ? status?.isSweptNow
            ? 'rgba(254, 249, 195, 0.92)'
            : 'rgba(94, 234, 212, 0.55)'
          : isGlacier
          ? status?.isSweptNow
            ? 'rgba(224, 242, 254, 0.88)'
            : 'rgba(125, 211, 252, 0.52)'
          : status?.isSweptNow
          ? 'rgba(254, 240, 138, 0.82)'
          : 'rgba(251, 146, 60, 0.48)';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          isPlasmaBeams
            ? 'LASER'
            : isThunderSignal
            ? inFrozenZonePhase
              ? 'THUNDER'
              : 'SIZZLE'
            : isChainLightning
            ? 'CHAIN'
            : isLightningArrows
            ? 'VOLLEY'
            : isGlacier
            ? inFrozenZonePhase
              ? 'FROZEN'
              : 'SPIKES'
            : isTargetAnchor
            ? 'SPREAD'
            : 'AOE',
          center.x,
          center.y + 4
        );
      }
    }

    // 2. Collect renderable units (caster + primary/ring-1 targets), sorted back-to-front by Y
    interface ShowcaseActor {
      key: string;
      x: number;
      y: number;
      unit: UnitDef;
      facing: Direction8;
      animState: 'idle' | 'attack' | 'super' | 'hit';
      animFrame: number;
      isCaster: boolean;
      hitAge: number;
      dmgText: string;
      isSweptNow: boolean;
    }

    const actors: ShowcaseActor[] = [];

    if (showCaster) {
      if (!isTargetAnchor) {
        actors.push({
          key: 'caster',
          x: BOARD_ORIGIN.x,
          y: BOARD_ORIGIN.y,
          unit: casterUnit,
          facing: direction,
          animState: 'super',
          animFrame: safeFrame,
          isCaster: true,
          hitAge: -1,
          dmgText: '',
          isSweptNow: false,
        });
      } else if (isPortalSlash && shadowPair) {
        const tpCutoff = isExeCyberSlash ? 2 : 4;
        const activeHex = safeFrame <= tpCutoff ? shadowPair.entryHex : shadowPair.behindHex;
        const activePt = hexToPixel(activeHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
        const facingTarget = getHexFacingDirection(activeHex, { q: 0, r: 0 }, SHOWCASE_HEX_RADIUS);
        const finishedSuper = isExeCyberSlash && safeFrame >= 8;
        actors.push({
          key: 'caster',
          x: activePt.x,
          y: activePt.y,
          unit: casterUnit,
          facing: facingTarget,
          animState: finishedSuper ? 'idle' : 'super',
          animFrame: finishedSuper ? (safeFrame - 8) % 8 : safeFrame,
          isCaster: true,
          hitAge: -1,
          dmgText: '',
          isSweptNow: false,
        });
      } else if (mageHex) {
        const magePt = hexToPixel(mageHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
        const mageFacing = isBeamOrArrowVolley
          ? direction
          : getHexFacingDirection(mageHex, { q: 0, r: 0 }, SHOWCASE_HEX_RADIUS);
        const isCasterSuper = isGlacier || isThunderSignal || isBeamOrArrowVolley;
        actors.push({
          key: 'caster',
          x: magePt.x,
          y: magePt.y,
          unit: casterUnit,
          facing: mageFacing,
          animState: isCasterSuper
            ? inFrozenZonePhase
              ? 'idle'
              : 'super'
            : safeFrame <= 5
            ? 'attack'
            : 'idle',
          animFrame: isCasterSuper
            ? inFrozenZonePhase
              ? Math.floor(zoneElapsedMs / 120) % 8
              : safeFrame
            : safeFrame <= 5
            ? Math.min(7, safeFrame + 2)
            : safeFrame % 8,
          isCaster: true,
          hitAge: -1,
          dmgText: '',
          isSweptNow: false,
        });
      }
    }

    if (showTargets) {
      // Primary target at (0, 0) for target-anchored skills
      if (isTargetAnchor && (!isBeamOrArrowVolley || (activeTargets['0,0'] ?? true))) {
        const primaryHitStart = isThunderSignal
          ? 5
          : isBeamOrArrowVolley || isExeCyberSlash
          ? 7
          : isGlacier || isShadowSlash
          ? 6
          : 0;
        const primaryHitAge = safeFrame >= primaryHitStart ? safeFrame - primaryHitStart : -1;
        const primaryHitAnim = primaryHitAge >= 0 && primaryHitAge <= 5 && !inFrozenZonePhase;
        const primaryUnit = unitMap['knight'] ?? BATTLER_UNITS[0];
        const joltX =
          !isGlacier && !isThunderSignal && !isPortalSlash && !isBeamOrArrowVolley && safeFrame <= 2
            ? Math.cos((DIRECTION_MAP[direction].degrees * Math.PI) / 180) * (3 - safeFrame) * 1.4
            : 0;
        const joltY =
          !isGlacier && !isThunderSignal && !isPortalSlash && !isBeamOrArrowVolley && safeFrame <= 2
            ? Math.sin((DIRECTION_MAP[direction].degrees * Math.PI) / 180) * (3 - safeFrame) * 1.4
            : (isGlacier || isThunderSignal || isPortalSlash || isBeamOrArrowVolley) &&
              primaryHitAge >= 0 &&
              primaryHitAge <= 2
            ? (3 - primaryHitAge) * 1.1
            : 0;
        actors.push({
          key: 'primary_target',
          x: BOARD_ORIGIN.x + joltX,
          y: BOARD_ORIGIN.y + joltY,
          unit: primaryUnit,
          facing: getHexFacingDirection(
            { q: 0, r: 0 },
            (isPortalSlash ? shadowPair?.entryHex : mageHex) ?? { q: -1, r: 0 },
            SHOWCASE_HEX_RADIUS
          ),
          animState: primaryHitAnim ? 'hit' : 'idle',
          animFrame: primaryHitAnim ? Math.min(7, primaryHitAge + 1) : safeFrame % 8,
          isCaster: false,
          hitAge: inFrozenZonePhase ? -1 : primaryHitAge,
          dmgText: isThunderSignal
            ? effect.spreadTier === 3
              ? '-175'
              : '-135'
            : isChainLightning
            ? '-38'
            : isBeamOrArrowVolley
            ? effect.spreadTier === 3
              ? '-145'
              : '-105'
            : isPortalSlash
            ? '-195'
            : isGlacier
            ? '-145'
            : '-58',
          isSweptNow: isThunderSignal
            ? safeFrame >= 5 && safeFrame <= 8
            : isChainLightning
            ? safeFrame <= 3
            : isPlasmaBeams
            ? safeFrame >= 7 && safeFrame <= 9
            : isLightningArrows
            ? safeFrame >= 8 && safeFrame <= 10
            : isExeCyberSlash
            ? safeFrame >= 7 && safeFrame <= 9
            : isShadowSlash
            ? safeFrame >= 6 && safeFrame <= 8
            : isGlacier
            ? safeFrame === 6
            : safeFrame <= 3,
        });
      }

      const targetPool = isBeamOrArrowVolley
        ? ALL_SHOWCASE_HEXES.filter(
            (h) => !(h.q === 0 && h.r === 0) && hexKey(h) !== mageKey && affectedKeySet.has(hexKey(h))
          )
        : RING_1_HEXES;

      targetPool.forEach((h, idx) => {
        const k = hexKey(h);
        if (!(activeTargets[k] ?? true)) return;
        if (isPortalSlash && (k === shadowEntryKey || k === shadowBehindKey)) return;
        const pt = hexToPixel(h, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
        const status = hexStatuses.get(k);
        const hitAge = inFrozenZonePhase ? -1 : status?.hitAge ?? -1;
        const hitAnim = hitAge >= 0 && hitAge <= 6;
        const targetUnit =
          unitMap[TARGET_UNIT_POOL[idx % TARGET_UNIT_POOL.length]] ?? BATTLER_UNITS[0];
        const facing = isBeamOrArrowVolley && mageHex
          ? getHexFacingDirection(h, mageHex, SHOWCASE_HEX_RADIUS)
          : getHexFacingDirection(h, { q: 0, r: 0 }, SHOWCASE_HEX_RADIUS);

        // Micro knockback jolt away from caster / center on hit frames 0..3
        let joltX = 0;
        let joltY = 0;
        if (hitAge >= 0 && hitAge <= 3) {
          const refOrigin =
            isBeamOrArrowVolley && mageHex
              ? hexToPixel(mageHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN)
              : BOARD_ORIGIN;
          const dx = pt.x - refOrigin.x;
          const dy = pt.y - refOrigin.y;
          const mag = Math.hypot(dx, dy) || 1;
          const push = (4 - hitAge) * 1.4;
          joltX = (dx / mag) * push;
          joltY = (dy / mag) * push;
        }

        actors.push({
          key: k,
          x: pt.x + joltX,
          y: pt.y + joltY,
          unit: targetUnit,
          facing,
          animState: hitAnim ? 'hit' : 'idle',
          animFrame: hitAnim ? Math.min(7, hitAge + 1) : safeFrame % 8,
          isCaster: false,
          hitAge,
          dmgText: isThunderSignal
            ? effect.spreadTier === 3
              ? '-110'
              : '-80'
            : isChainLightning
            ? effect.spreadTier === 2
              ? '-34'
              : '-26'
            : isBeamOrArrowVolley
            ? effect.spreadTier === 3
              ? '-145'
              : '-105'
            : !isTargetAnchor
            ? '-165'
            : isGlacier
            ? '-85'
            : effect.spreadTier === 2
            ? '-35'
            : '-26',
          isSweptNow: Boolean(status?.isSweptNow),
        });
      });
    }

    actors.sort((a, b) => a.y - b.y);

    ctx.imageSmoothingEnabled = false;
    const unitScale = 0.72;

    for (const actor of actors) {
      const actorStatusKind: StatusEffectKind | null =
        !actor.isCaster && (actor.hitAge >= 0 || inFrozenZonePhase)
          ? isGlacier
            ? 'frozen'
            : isThunderSignal
            ? 'paralyzed'
            : null
          : null;
      const statusLayers = actorStatusKind
        ? getStatusEffectLayeredSprites(
            actorStatusKind,
            inFrozenZonePhase ? Math.floor(zoneElapsedMs / 120) % 8 : safeFrame % 8
          )
        : null;

      // Team ring
      ctx.beginPath();
      ctx.ellipse(actor.x, actor.y + 13, 18, 7, 0, 0, Math.PI * 2);
      ctx.fillStyle = actor.isCaster
        ? 'rgba(52, 211, 153, 0.30)'
        : 'rgba(244, 63, 94, 0.25)';
      ctx.fill();

      const sprite = actor.unit.drawFn(
        actor.facing,
        actorStatusKind === 'frozen' ? 'idle' : actor.animState,
        actorStatusKind === 'frozen' ? 0 : actor.animFrame
      );
      const dw = Math.round(sprite.width * unitScale);
      const dh = Math.round(sprite.height * unitScale);
      const drawX = Math.round(actor.x - dw / 2);
      const drawY = Math.round(actor.y - dh * 0.64);
      if (statusLayers) {
        ctx.drawImage(statusLayers.bg, drawX, drawY, dw, dh);
      }
      ctx.drawImage(sprite, drawX, drawY, dw, dh);
      if (statusLayers) {
        ctx.drawImage(statusLayers.fg, drawX, drawY, dw, dh);
      }

      // Mini HP bar on enemy targets reacting to impact
      if (!actor.isCaster) {
        const barW = 34;
        const bx = Math.round(actor.x - barW / 2);
        const by = Math.round(drawY - 5);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx - 1, by - 1, barW + 2, 5);
        const hpRatio = actor.hitAge >= 0 ? (actor.key === 'primary_target' ? 0.52 : 0.72) : 1.0;
        ctx.fillStyle = actor.hitAge >= 0 && actor.hitAge <= 1 ? '#ffffff' : '#ef4444';
        ctx.fillRect(bx, by, Math.round(barW * hpRatio), 3);
      }
    }

    // 3. Firebolt / Drone lightning bolt incoming streak on frame 0
    if ((effect.effectKind === 'fireball' || isChainLightning) && showCaster && mageHex && safeFrame === 0) {
      const magePt = hexToPixel(mageHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
      const sx = magePt.x + (BOARD_ORIGIN.x - magePt.x) * 0.35;
      const sy = magePt.y - 10 + (BOARD_ORIGIN.y - 4 - (magePt.y - 10)) * 0.35;
      ctx.save();
      ctx.strokeStyle = isChainLightning ? 'rgba(59, 130, 246, 0.78)' : 'rgba(249, 115, 22, 0.65)';
      ctx.lineWidth = isChainLightning ? 5 : 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(BOARD_ORIGIN.x, BOARD_ORIGIN.y - 2);
      ctx.stroke();
      ctx.strokeStyle = isChainLightning ? '#ffffff' : '#fef08a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(sx + (BOARD_ORIGIN.x - sx) * 0.4, sy + (BOARD_ORIGIN.y - 2 - sy) * 0.4);
      ctx.lineTo(BOARD_ORIGIN.x, BOARD_ORIGIN.y - 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Draw the 200x200 Board Effect Sprite (or persistent Tier 3 Zone loop) centered on (0, 0)
    const isGlacierFallingOnBoard =
      !inFrozenZonePhase &&
      effect.effectKind === 'glacier' &&
      (safeFrame === 4 || safeFrame === 5);
    const effectSprite = inFrozenZonePhase
      ? effect.effectKind === 'thunder_signal'
        ? drawThunderZoneBoardEffect(Math.floor(zoneElapsedMs / 140) % 24)
        : drawFrozenZoneBoardEffect(Math.floor(zoneElapsedMs / 140) % 8)
      : effect.effectKind === 'glacier'
      ? drawGlacierImpactBoardEffect(
          safeFrame,
          effect.spreadTier === 3 ? 3 : 1,
          direction,
          !isGlacierFallingOnBoard
        )
      : effect.drawFn(safeFrame, direction);
    const effectDrawSize = isBeamOrArrowVolley
      ? Math.round(SHOWCASE_HEX_RADIUS * 6.4)
      : Math.round(SHOWCASE_HEX_RADIUS * 5.3); // ~233px spanning full Ring-1 AoE
    let effectDrawCx = BOARD_ORIGIN.x;
    let effectDrawCy = BOARD_ORIGIN.y;
    if (isBeamOrArrowVolley && mageHex) {
      const casterPt = hexToPixel(mageHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
      const dirRad = (DIRECTION_MAP[direction].degrees * Math.PI) / 180;
      if (isLightningArrows) {
        const bowOff = getArcherSuperBowTipOffset(direction, safeFrame, unitScale, 0.64);
        const bpShift = 23.5 * (effectDrawSize / BOARD_EFFECT_BLUEPRINT);
        effectDrawCx = casterPt.x + bowOff.dxPx + Math.cos(dirRad) * bpShift;
        effectDrawCy = casterPt.y + bowOff.dyPx + Math.sin(dirRad) * bpShift;
      } else {
        effectDrawCx = casterPt.x + Math.cos(dirRad) * SHOWCASE_HEX_RADIUS * 2.8;
        effectDrawCy = casterPt.y + Math.sin(dirRad) * SHOWCASE_HEX_RADIUS * 2.8;
      }
    }
    const rawEffDrawX = Math.round(effectDrawCx - effectDrawSize / 2);
    const rawEffDrawY = Math.round(effectDrawCy - effectDrawSize / 2);
    let finalEffectSprite = effectSprite;
    if (effect.effectKind === 'sawstorm' && showCaster) {
      const bodyMask = drawRzrBodyMask(direction, 'super', safeFrame);
      const maskDw = Math.round(bodyMask.width * unitScale);
      const maskDh = Math.round(bodyMask.height * unitScale);
      const maskDrawX = Math.round(BOARD_ORIGIN.x - maskDw / 2);
      const maskDrawY = Math.round(BOARD_ORIGIN.y - maskDh * 0.64);
      finalEffectSprite = maskBoardEffectBehindBody(
        effectSprite,
        bodyMask,
        rawEffDrawX,
        rawEffDrawY,
        effectDrawSize,
        effectDrawSize,
        maskDrawX,
        maskDrawY,
        maskDw,
        maskDh
      );
    }
    ctx.drawImage(
      finalEffectSprite,
      rawEffDrawX,
      rawEffDrawY,
      effectDrawSize,
      effectDrawSize
    );

    // Z4P straight-upward signal beam at caster tower tip + sky-high pillar extension raining straight down onto target hex
    if (isThunderSignal && !inFrozenZonePhase) {
      if (showCaster && mageHex && safeFrame >= 3 && safeFrame <= 9) {
        const casterPt = hexToPixel(mageHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
        const tipOff = getZ4pSuperTipOffset(direction, safeFrame, unitScale, 0.64);
        const beamSprite = drawZ4pCasterSignalBeam(safeFrame);
        const bw = Math.round(effectDrawSize * (24 / BOARD_EFFECT_BLUEPRINT));
        const bh = Math.round(effectDrawSize * (48 / BOARD_EFFECT_BLUEPRINT));
        ctx.drawImage(
          beamSprite,
          Math.round(casterPt.x + tipOff.dxPx - bw / 2),
          Math.round(casterPt.y + tipOff.dyPx - bh + 4),
          bw,
          bh
        );
      }
      if (safeFrame >= 4 && safeFrame <= 8) {
        const skySprite = drawZ4pSkyPillarExtension(
          safeFrame,
          effect.spreadTier === 3 ? 3 : 1
        );
        const sw = Math.round(effectDrawSize * (32 / BOARD_EFFECT_BLUEPRINT));
        const sh = Math.round(effectDrawSize * (56 / BOARD_EFFECT_BLUEPRINT));
        ctx.drawImage(
          skySprite,
          Math.round(BOARD_ORIGIN.x - sw / 2),
          Math.round(rawEffDrawY - sh + 3),
          sw,
          sh
        );
      }
    }

    // High-altitude slanted glacier descent from high sky above the board into target hex
    if (isGlacierFallingOnBoard) {
      const fallingSprite = drawFallingGlacierSprite(direction);
      const fallDirRad = (DIRECTION_MAP[direction].degrees * Math.PI) / 180;
      const fallCos = Math.cos(fallDirRad);
      const fallSide = Math.abs(fallCos) > 0.25 ? Math.sign(fallCos) : 1;
      const fw = Math.round(effectDrawSize * (40 / BOARD_EFFECT_BLUEPRINT));
      const fh = Math.round(effectDrawSize * (48 / BOARD_EFFECT_BLUEPRINT));
      const skyLiftY = safeFrame === 4 ? SHOWCASE_HEX_RADIUS * 3.7 : SHOWCASE_HEX_RADIUS * 1.75;
      const skyShiftX =
        -fallSide * (safeFrame === 4 ? SHOWCASE_HEX_RADIUS * 1.05 : SHOWCASE_HEX_RADIUS * 0.45);
      const gx = Math.round(BOARD_ORIGIN.x + skyShiftX - fw / 2);
      const gy = Math.round(BOARD_ORIGIN.y - skyLiftY - fh * 0.85);
      ctx.drawImage(fallingSprite, gx, gy, fw, fh);
    }

    // 5. Floating Damage & Skill Callout
    if (inFrozenZonePhase) {
      const remSec = ((zoneDurationMs - zoneElapsedMs) / 1000).toFixed(1);
      const zoneTitle =
        effect.effectKind === 'thunder_signal'
          ? `ELECTRO ZONE · ${remSec}s`
          : `FROZEN ZONE · ${remSec}s`;
      ctx.save();
      ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillText(zoneTitle, BOARD_ORIGIN.x + 1, BOARD_ORIGIN.y - 51);
      ctx.fillStyle = effect.effectKind === 'thunder_signal' ? '#67e8f9' : '#7dd3fc';
      ctx.fillText(zoneTitle, BOARD_ORIGIN.x, BOARD_ORIGIN.y - 52);
      ctx.restore();
    } else if (effect.effectKind === 'glacier' && safeFrame >= 1 && safeFrame <= 3) {
      ctx.save();
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText('CASTING GLACIAL NOVA...', BOARD_ORIGIN.x + 1, BOARD_ORIGIN.y - 43);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText('CASTING GLACIAL NOVA...', BOARD_ORIGIN.x, BOARD_ORIGIN.y - 44);
      ctx.restore();
    } else if (isThunderSignal && safeFrame >= 1 && safeFrame <= 4) {
      const label = safeFrame <= 2 ? 'ANCHORING & DOCKING...' : 'SENDING THUNDER SIGNAL...';
      ctx.save();
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText(label, BOARD_ORIGIN.x + 1, BOARD_ORIGIN.y - 43);
      ctx.fillStyle = '#67e8f9';
      ctx.fillText(label, BOARD_ORIGIN.x, BOARD_ORIGIN.y - 44);
      ctx.restore();
    } else if (isShadowSlash && safeFrame >= 1 && safeFrame <= 5) {
      ctx.save();
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText('SHADOW TELEPORT...', BOARD_ORIGIN.x + 1, BOARD_ORIGIN.y - 43);
      ctx.fillStyle = '#c084fc';
      ctx.fillText('SHADOW TELEPORT...', BOARD_ORIGIN.x, BOARD_ORIGIN.y - 44);
      ctx.restore();
    } else if (isExeCyberSlash && safeFrame >= 1 && safeFrame <= 3) {
      ctx.save();
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText('PORTAL DIVE...', BOARD_ORIGIN.x + 1, BOARD_ORIGIN.y - 43);
      ctx.fillStyle = '#2dd4bf';
      ctx.fillText('PORTAL DIVE...', BOARD_ORIGIN.x, BOARD_ORIGIN.y - 44);
      ctx.restore();
    } else if (
      isBeamOrArrowVolley &&
      safeFrame >= 3 &&
      safeFrame <= (isLightningArrows ? 6 : 5)
    ) {
      ctx.save();
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      const chText = isPlasmaBeams
        ? 'CHARGING 3 LENS BARRELS...'
        : 'CHARGING LIGHTNING BOW...';
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText(chText, BOARD_ORIGIN.x + 1, BOARD_ORIGIN.y - 43);
      ctx.fillStyle = isPlasmaBeams ? '#5eead4' : '#fde047';
      ctx.fillText(chText, BOARD_ORIGIN.x, BOARD_ORIGIN.y - 44);
      ctx.restore();
    } else if (
      safeFrame >=
        (isThunderSignal
          ? 5
          : isGlacier || isExeCyberSlash
          ? 4
          : isLightningArrows
          ? 7
          : isShadowSlash || isPlasmaBeams
          ? 6
          : 1) &&
      safeFrame <= (isLightningArrows ? 11 : 10)
    ) {
      const baseFrame = isThunderSignal
        ? 5
        : isGlacier || isExeCyberSlash
        ? 4
        : isLightningArrows
        ? 7
        : isShadowSlash || isPlasmaBeams
        ? 6
        : 1;
      const lift = (safeFrame - baseFrame) * 1.3;
      const callout =
        effect.effectKind === 'whirlwind'
          ? 'WHIRLWIND CLEAVE!'
          : effect.effectKind === 'sawstorm'
          ? 'CORE SPLIT SAW!'
          : effect.effectKind === 'plasma_beams'
          ? effect.spreadTier === 3
            ? 'PLASMA OVERLOAD III!'
            : 'TRI-PIERCING VOLLEY!'
          : effect.effectKind === 'thunder_signal'
          ? effect.spreadTier === 3
            ? 'THUNDER SIGNAL III!'
            : 'THUNDER SIGNAL!'
          : effect.effectKind === 'chain_lightning'
          ? effect.spreadTier === 2
            ? 'CHAIN LIGHTNING II!'
            : 'CHAIN LIGHTNING!'
          : effect.effectKind === 'lightning_arrows'
          ? effect.spreadTier === 3
            ? 'LIGHTNING STORM!'
            : 'LIGHTNING VOLLEY!'
          : effect.effectKind === 'cyber_glitch_slash'
          ? safeFrame <= 6
            ? 'BSOD :('
            : 'BSOD BREAK IN HALF!'
          : effect.effectKind === 'shadow_x_slash'
          ? safeFrame === 6
            ? 'SLASH 1!'
            : 'SHADOW X-SLASH!'
          : effect.effectKind === 'glacier'
          ? effect.spreadTier === 3
            ? 'GLACIAL NOVA III!'
            : 'GLACIAL NOVA!'
          : effect.spreadTier === 2
          ? 'FIERY CASCADE II!'
          : 'FIERY CASCADE!';
      ctx.save();
      ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText(callout, BOARD_ORIGIN.x + 1, BOARD_ORIGIN.y - 43 - lift);
      ctx.fillStyle =
        effect.effectKind === 'whirlwind'
          ? '#fbbf24'
          : effect.effectKind === 'sawstorm'
          ? '#f87171'
          : effect.effectKind === 'plasma_beams'
          ? '#5eead4'
          : effect.effectKind === 'thunder_signal' ||
            effect.effectKind === 'chain_lightning'
          ? '#67e8f9'
          : effect.effectKind === 'lightning_arrows'
          ? '#fde047'
          : effect.effectKind === 'cyber_glitch_slash'
          ? safeFrame <= 6
            ? '#60a5fa'
            : '#5eead4'
          : effect.effectKind === 'shadow_x_slash'
          ? '#e879f9'
          : effect.effectKind === 'glacier'
          ? '#bae6fd'
          : '#fb923c';
      ctx.fillText(callout, BOARD_ORIGIN.x, BOARD_ORIGIN.y - 44 - lift);
      ctx.restore();
    }

    for (const actor of actors) {
      if (actor.isCaster || actor.hitAge < 0 || actor.hitAge > 5) continue;
      const lift = actor.hitAge * 2.5;
      const alpha = Math.max(0, 1 - actor.hitAge / 6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.85)';
      ctx.fillText(actor.dmgText, actor.x + 1, actor.y - 31 - lift);
      ctx.fillStyle = isPlasmaBeams || isExeCyberSlash
        ? actor.hitAge <= 1
          ? '#ccfbf1'
          : '#2dd4bf'
        : isThunderSignal || isChainLightning
        ? actor.hitAge <= 1
          ? '#cffafe'
          : '#22d3ee'
        : isLightningArrows
        ? actor.hitAge <= 1
          ? '#fef9c3'
          : '#facc15'
        : isShadowSlash
        ? actor.hitAge <= 1
          ? '#c084fc'
          : '#9333ea'
        : isGlacier
        ? actor.hitAge <= 1
          ? '#e0f2fe'
          : '#7dd3fc'
        : actor.hitAge <= 1
        ? '#fef08a'
        : '#fb923c';
      ctx.fillText(actor.dmgText, actor.x, actor.y - 32 - lift);
      ctx.restore();
    }
  }, [
    isCalloutMode,
    isStatusMode,
    isParticleMode,
    calloutEffect,
    statusEffect,
    particleEffect,
    activeFramesCount,
    safeFrame,
    direction,
    boardEffect,
    casterUnit,
    affectedKeySet,
    showCaster,
    showTargets,
    showHexOverlay,
    activeTargets,
    unitMap,
    inFrozenZonePhase,
    zoneElapsedMs,
    zoneDurationMs,
  ]);

  const handleBoardClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = boardCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * BOARD_W;
    const py = ((e.clientY - rect.top) / rect.height) * BOARD_H;
    const clicked = pixelToHex({ x: px, y: py }, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
    const d = hexDistance({ q: 0, r: 0 }, clicked);
    const allowClick =
      d === 1 ||
      (isBoardMode &&
        (boardEffect.effectKind === 'lightning_arrows' ||
          boardEffect.effectKind === 'plasma_beams') &&
        d === 2);
    if (allowClick) {
      const k = hexKey(clicked);
      setShowTargets(true);
      setActiveTargets((prev) => ({ ...prev, [k]: !(prev[k] ?? true) }));
    }
  };

  const handleCopyColor = (hexCode: string) => {
    navigator.clipboard?.writeText(hexCode);
    setCopiedColor(hexCode);
    window.setTimeout(() => {
      setCopiedColor((curr) => (curr === hexCode ? null : curr));
    }, 1400);
  };

  const handleExportEffectZip = async () => {
    if (packingZip) return;
    setPackingZip(true);
    try {
      const zip = new JSZip();
      const isSvg = exportFormat === 'svg';
      const folderSvg = isSvg ? zip.folder('sheets_svg') : null;
      const framesSvgFolder = isSvg ? zip.folder('frames_svg') : null;
      const folder1x = !isSvg ? zip.folder('sheets_1x') : null;
      const folder4x = !isSvg ? zip.folder('sheets_4x') : null;
      const framesFolder = !isSvg ? zip.folder('frames_1x') : null;

      const suffix = isBoardMode ? `${direction}_${activeFramesCount}f` : `${activeFramesCount}f`;

      if (isSvg && folderSvg) {
        folderSvg.file(`${activeId}_${suffix}.svg`, canvasToSvgBlob(fullSheet, 1));
      } else {
        const blob1x = await canvasToPngBlob(fullSheet, 1);
        const blob4x = await canvasToPngBlob(fullSheet, 4);

        if (blob1x && folder1x) {
          folder1x.file(`${activeId}_${suffix}_1x.png`, blob1x);
        }
        if (blob4x && folder4x) {
          folder4x.file(`${activeId}_${suffix}_4x.png`, blob4x);
        }
      }

      for (let f = 0; f < activeFramesCount; f++) {
        const frameCanvas = isCalloutMode
          ? calloutEffect.drawFn(f)
          : isStatusMode
          ? statusEffect.drawFn(f)
          : isParticleMode
          ? particleEffect.drawFn(f)
          : boardEffect.drawFn(f, direction);
        const framePrefix = `${activeId}_${isBoardMode ? `${direction}_f` : 'f'}${String(f + 1).padStart(2, '0')}`;
        if (isSvg && framesSvgFolder) {
          framesSvgFolder.file(`${framePrefix}.svg`, canvasToSvgBlob(frameCanvas, 1));
        } else {
          const frameBlob = await canvasToPngBlob(frameCanvas, 1);
          if (frameBlob && framesFolder) {
            framesFolder.file(`${framePrefix}.png`, frameBlob);
          }
        }
        if (isStatusMode) {
          const layered = statusEffect.drawLayeredFn(f);
          const fNum = String(f + 1).padStart(2, '0');
          if (isSvg && framesSvgFolder) {
            framesSvgFolder.file(`${activeId}_bg_f${fNum}.svg`, canvasToSvgBlob(layered.bg, 1));
            framesSvgFolder.file(`${activeId}_fg_f${fNum}.svg`, canvasToSvgBlob(layered.fg, 1));
          } else {
            const bgBlob = await canvasToPngBlob(layered.bg, 1);
            const fgBlob = await canvasToPngBlob(layered.fg, 1);
            if (bgBlob && framesFolder) {
              framesFolder.file(`${activeId}_bg_f${fNum}.png`, bgBlob);
            }
            if (fgBlob && framesFolder) {
              framesFolder.file(`${activeId}_fg_f${fNum}.png`, fgBlob);
            }
          }
        }
      }

      zip.file(
        'manifest.json',
        JSON.stringify(
          isCalloutMode
            ? {
                effectType: 'callout',
                format: exportFormat,
                effectId: calloutEffect.id,
                name: calloutEffect.name,
                sourceUnit: calloutEffect.sourceUnitName,
                ability: calloutEffect.abilityName,
                framesPerAnim: calloutEffect.framesPerAnim,
                cellW: calloutEffect.cellW,
                cellH: calloutEffect.cellH,
                anchor: calloutEffect.anchor,
              }
            : isStatusMode
            ? {
                effectType: 'status',
                format: exportFormat,
                effectId: statusEffect.id,
                name: statusEffect.name,
                sourceUnit: statusEffect.sourceUnitName,
                ability: statusEffect.abilityName,
                framesPerAnim: statusEffect.framesPerAnim,
                cellW: statusEffect.cellW,
                cellH: statusEffect.cellH,
                layeredBgFg: true,
              }
            : isParticleMode
            ? {
                effectType: 'particle',
                format: exportFormat,
                effectId: particleEffect.id,
                name: particleEffect.name,
                biome: particleEffect.biomeLabel,
                ability: particleEffect.abilityName,
                framesPerAnim: particleEffect.framesPerAnim,
                cellW: particleEffect.cellW,
                cellH: particleEffect.cellH,
              }
            : {
                effectType: 'board',
                format: exportFormat,
                effectId: boardEffect.id,
                name: boardEffect.name,
                sourceUnit: boardEffect.sourceUnitName,
                ability: boardEffect.abilityName,
                hexCount: boardEffect.hexCount,
                startDirection: direction,
                framesPerAnim: boardEffect.framesPerAnim,
                cellW: boardEffect.cellW,
                cellH: boardEffect.cellH,
              },
          null,
          2
        )
      );

      const archiveBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(archiveBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeId}-${effectCategory}-effect-${exportFormat}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setPackingZip(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#262e40] pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#f1f5f9] text-balance">
            {isCalloutMode
              ? 'Callout Effects Studio'
              : isStatusMode
              ? 'Status Effects Studio'
              : isParticleMode
              ? 'Ambient Particle Effects Studio'
              : 'Board Skill Effects Studio'}
          </h1>
          <p className="text-sm text-[#94a3b8]">
            {isCalloutMode
              ? 'Inspect crisp head-anchored unit callouts triggered by Taunt and Barbarian/RZR Passive activation, showcased live on the hex board.'
              : isStatusMode
              ? 'Inspect unit-layered BG/FG status overlays triggered on targets affected by Frozen Ice Block, Paralyzed Lightning Ring, and Stunned (Dizzy Stars).'
              : isParticleMode
              ? 'Inspect looping ambient pixel-art particle effects—Arena Wind Gusts, Ashen Clearing Embers, and Biome Pollen/Static Motes—that bring the live battlefield to life.'
              : 'Inspect board-scale pixel art effects triggered by unit skills, showcased live on a tactical hex board with multi-hex impact preview and SVG/PNG ZIP export.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[#94a3b8] font-mono tabular-nums">
          <span
            className={
              isCalloutMode
                ? 'text-rose-300 font-semibold'
                : isStatusMode
                ? 'text-sky-300 font-semibold'
                : isParticleMode
                ? 'text-teal-300 font-semibold'
                : 'text-amber-300 font-semibold'
            }
          >
            {isCalloutMode
              ? 'Callout Effect'
              : isStatusMode
              ? 'Status Effect'
              : isParticleMode
              ? 'Particle Effect'
              : 'Board Effect'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{activeCellW}×{activeCellH} px</span>
          <span aria-hidden="true">·</span>
          <span>{activeFramesCount} Frames</span>
          <span aria-hidden="true">·</span>
          <span>
            {isCalloutMode
              ? 'Unit Head Anchor'
              : isStatusMode
              ? 'Unit BG/FG Overlay'
              : isParticleMode
              ? 'Ambient Loop'
              : `${boardEffect.hexCount}-Hex AoE`}
          </span>
        </div>
      </div>

      {/* Main 3-Column Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Board + Status + Callout + Particle Effects Rosters & Controls */}
        <aside className="lg:col-span-3 space-y-4">
          {/* Effect Type Switcher */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-1.5 grid grid-cols-2 sm:grid-cols-4 gap-1 text-[11px]">
            <button
              onClick={() => {
                setEffectCategory('board');
                setFrame(0);
                setZoneElapsedMs(0);
              }}
              className={`px-1.5 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                isBoardMode
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#12161f] text-[#94a3b8] hover:text-white'
              }`}
            >
              Board ({BOARD_EFFECTS.length})
            </button>
            <button
              onClick={() => {
                setEffectCategory('status');
                setFrame(0);
                setZoneElapsedMs(0);
              }}
              className={`px-1.5 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                isStatusMode
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#12161f] text-[#94a3b8] hover:text-white'
              }`}
            >
              Status ({STATUS_EFFECTS.length})
            </button>
            <button
              onClick={() => {
                setEffectCategory('callout');
                setFrame(0);
                setZoneElapsedMs(0);
              }}
              className={`px-1.5 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                isCalloutMode
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#12161f] text-[#94a3b8] hover:text-white'
              }`}
            >
              Callout ({CALLOUT_EFFECTS.length})
            </button>
            <button
              onClick={() => {
                setEffectCategory('particle');
                setFrame(0);
                setZoneElapsedMs(0);
              }}
              className={`px-1.5 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                isParticleMode
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#12161f] text-[#94a3b8] hover:text-white'
              }`}
            >
              Particle ({PARTICLE_EFFECTS.length})
            </button>
          </div>

          {/* Particle Effects Section */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-3 space-y-2">
            <div className="px-2 py-1 flex items-center justify-between text-xs font-semibold text-[#cbd5e1]">
              <span className="flex items-center gap-1.5">
                <Wind className="w-3.5 h-3.5 text-teal-400" />
                <span>Particle Effects</span>
              </span>
              <span className="font-mono text-[#64748b] tabular-nums">
                {PARTICLE_EFFECTS.length} ambient
              </span>
            </div>
            <div className="space-y-1.5">
              {PARTICLE_EFFECTS.map((item) => (
                <ParticleRosterRow
                  key={item.id}
                  effect={item}
                  active={isParticleMode && item.id === particleEffect.id}
                  onSelect={() => {
                    setEffectCategory('particle');
                    setSelectedParticleId(item.id);
                    setFrame(0);
                    setZoneElapsedMs(0);
                  }}
                />
              ))}
            </div>
          </div>

          {/* Board Skill Effects Section */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-3 space-y-2">
            <div className="px-2 py-1 flex items-center justify-between text-xs font-semibold text-[#cbd5e1]">
              <span>Board Effects</span>
              <span className="font-mono text-[#64748b] tabular-nums">
                {BOARD_EFFECTS.length} effects
              </span>
            </div>
            <div className="space-y-1.5">
              {BOARD_EFFECTS.map((item) => (
                <EffectRosterRow
                  key={item.id}
                  effect={item}
                  active={isBoardMode && item.id === boardEffect.id}
                  onSelect={() => {
                    setEffectCategory('board');
                    setSelectedEffectId(item.id);
                    setFrame(0);
                    setZoneElapsedMs(0);
                  }}
                />
              ))}
            </div>
          </div>

          {/* Status Effects Section */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-3 space-y-2">
            <div className="px-2 py-1 flex items-center justify-between text-xs font-semibold text-[#cbd5e1]">
              <span>Status Effects</span>
              <span className="font-mono text-[#64748b] tabular-nums">
                {STATUS_EFFECTS.length} statuses
              </span>
            </div>
            <div className="space-y-1.5">
              {STATUS_EFFECTS.map((item) => (
                <StatusRosterRow
                  key={item.id}
                  effect={item}
                  active={isStatusMode && item.id === statusEffect.id}
                  onSelect={() => {
                    setEffectCategory('status');
                    setSelectedStatusId(item.id);
                    setFrame(0);
                    setZoneElapsedMs(0);
                  }}
                />
              ))}
            </div>
          </div>

          {/* Callout Effects Section */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-3 space-y-2">
            <div className="px-2 py-1 flex items-center justify-between text-xs font-semibold text-[#cbd5e1]">
              <span>Callout Effects</span>
              <span className="font-mono text-[#64748b] tabular-nums">
                {CALLOUT_EFFECTS.length} callouts
              </span>
            </div>
            <div className="space-y-1.5">
              {CALLOUT_EFFECTS.map((item) => (
                <CalloutRosterRow
                  key={item.id}
                  effect={item}
                  active={isCalloutMode && item.id === calloutEffect.id}
                  onSelect={() => {
                    setEffectCategory('callout');
                    setSelectedCalloutId(item.id);
                    setFrame(0);
                    setZoneElapsedMs(0);
                  }}
                />
              ))}
            </div>
          </div>

          {/* Showcase Board Options */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#cbd5e1] flex items-center gap-1.5">
                <Hexagon className="w-3.5 h-3.5 text-amber-400" />
                <span>Board Showcase Layers</span>
              </span>
              <span className="font-mono text-[11px] text-[#64748b]">
                {enabledAffectedCount}/{affectedHexes.length} in AoE
              </span>
            </div>

            <div className="space-y-1.5 text-xs">
              <button
                onClick={() => setShowCaster((v) => !v)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                  showCaster
                    ? 'bg-[#1f293d] border-emerald-500/50 text-white'
                    : 'bg-[#12161f] border-[#232a3b] text-[#94a3b8]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Swords className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Caster Unit ({casterUnit.name})</span>
                </span>
                <span className="font-mono text-[11px]">{showCaster ? 'ON' : 'OFF'}</span>
              </button>

              <button
                onClick={() => setShowTargets((v) => !v)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                  showTargets
                    ? 'bg-[#1f293d] border-rose-500/50 text-white'
                    : 'bg-[#12161f] border-[#232a3b] text-[#94a3b8]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Users className="w-3.5 h-3.5 text-rose-400" />
                  <span>Enemy Targets</span>
                </span>
                <span className="font-mono text-[11px]">{showTargets ? 'ON' : 'OFF'}</span>
              </button>

              <button
                onClick={() => setShowHexOverlay((v) => !v)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                  showHexOverlay
                    ? 'bg-[#1f293d] border-amber-500/50 text-white'
                    : 'bg-[#12161f] border-[#232a3b] text-[#94a3b8]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Eye className="w-3.5 h-3.5 text-amber-400" />
                  <span>AoE Hex Highlights</span>
                </span>
                <span className="font-mono text-[11px]">{showHexOverlay ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                onClick={() => {
                  const next: Record<string, boolean> = {};
                  RING_1_HEXES.forEach((h) => {
                    next[hexKey(h)] = true;
                  });
                  setShowTargets(true);
                  setActiveTargets(next);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] hover:border-[#3b4761] text-[11px] font-medium text-[#cbd5e1] cursor-pointer"
              >
                Fill All 6 Hexes
              </button>
              <button
                onClick={() => {
                  setActiveTargets({});
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] hover:border-[#3b4761] text-[11px] font-medium text-[#94a3b8] hover:text-white cursor-pointer"
              >
                Clear Targets
              </button>
            </div>

            {/* Direction */}
            <div className="space-y-1.5 pt-2 border-t border-[#262e40]">
              <span className="text-[11px] font-medium text-[#94a3b8]">
                {isCalloutMode
                  ? 'Unit Showcase Facing'
                  : isStatusMode
                  ? 'Caster Facing'
                  : boardEffect.effectKind === 'fireball'
                  ? 'Fireball Impact Direction'
                  : boardEffect.effectKind === 'glacier'
                  ? 'Mage Cast Direction'
                  : boardEffect.effectKind === 'thunder_signal'
                  ? 'Z4P Cast Direction'
                  : boardEffect.effectKind === 'shadow_x_slash'
                  ? 'Assassin Approach Direction'
                  : boardEffect.effectKind === 'cyber_glitch_slash'
                  ? '.exe Portal Approach Direction'
                  : 'Caster Starting Facing'}
              </span>
              <div className="grid grid-cols-4 gap-1">
                {DIRECTIONS_8.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => setDirection(d.id)}
                    className={`px-1.5 py-1 rounded border text-[11px] font-mono cursor-pointer transition-colors ${
                      direction === d.id
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950 font-semibold'
                        : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {d.arrow} {d.id}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Effect Palette */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#cbd5e1]">Effect Palette</span>
              <span className="font-mono text-[#64748b]">
                {copiedColor ?? `${palette.length} colors`}
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {palette.slice(0, 18).map((hexCode, idx) => (
                <button
                  key={`${hexCode}-${idx}`}
                  onClick={() => handleCopyColor(hexCode)}
                  title={`Copy ${hexCode}`}
                  className="h-6 rounded border border-black/40 hover:scale-110 transition-transform cursor-pointer flex items-center justify-center"
                  style={{ backgroundColor: hexCode }}
                >
                  {copiedColor === hexCode && (
                    <Check className="w-3 h-3 text-white drop-shadow" />
                  )}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#64748b]">
              Click any swatch to copy hex color code.
            </p>
          </div>
        </aside>

        {/* Center: Live Hex Board Showcase + 12-Frame Strip + Full Sheet */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
            {/* Playback Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] text-xs font-medium text-[#e2e8f0] hover:border-[#3b4761] cursor-pointer"
                >
                  {playing ? (
                    <>
                      <Pause className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Play</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => {
                    setFrame(0);
                    setZoneElapsedMs(0);
                    setPlaying(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/50 hover:bg-amber-500/25 text-xs font-semibold text-amber-300 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {isCalloutMode
                      ? 'Replay Callout'
                      : isStatusMode
                      ? 'Replay Status'
                      : isParticleMode
                      ? 'Replay Loop'
                      : boardEffect.effectKind === 'fireball' ||
                        boardEffect.effectKind === 'chain_lightning'
                      ? 'Replay Skill'
                      : 'Replay Super'}
                  </span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      setPlaying(false);
                      setZoneElapsedMs(0);
                      setFrame((f) => (f - 1 + activeFramesCount) % activeFramesCount);
                    }}
                    title="Previous Frame"
                    className="p-1.5 rounded-lg bg-[#12161f] border border-[#262e40] text-[#94a3b8] hover:text-white cursor-pointer"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setPlaying(false);
                      setZoneElapsedMs(0);
                      setFrame((f) => (f + 1) % activeFramesCount);
                    }}
                    title="Next Frame"
                    className="p-1.5 rounded-lg bg-[#12161f] border border-[#262e40] text-[#94a3b8] hover:text-white cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#94a3b8]">
                <span>FPS</span>
                <input
                  type="range"
                  min={4}
                  max={16}
                  value={fps}
                  onChange={(e) => setFps(Number(e.target.value))}
                  className="w-20 accent-emerald-500 cursor-pointer"
                />
                <span className="font-mono tabular-nums text-[#e2e8f0] w-5">
                  {fps}
                </span>
              </label>
            </div>

            {/* Hex Board Showcase Canvas */}
            <div className="rounded-xl border border-[#252d3f] bg-[#0f131c] overflow-hidden">
              <canvas
                ref={boardCanvasRef}
                width={BOARD_W}
                height={BOARD_H}
                onClick={handleBoardClick}
                className="w-full h-auto block cursor-pointer"
              />
              <div className="px-4 py-2.5 bg-[#12161f] border-t border-[#252d3f] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#94a3b8]">
                  {isParticleMode ? (
                    <>Ambient particles also drift live across the playable <span className="text-teal-300 font-medium">Hex Arena</span>.</>
                  ) : (
                    <>Click any of the <span className="text-amber-300 font-medium">6 surrounding hexes</span> to toggle enemy targets.</>
                  )}
                </span>
                <span className="font-mono tabular-nums text-emerald-400">
                  {inFrozenZonePhase
                    ? `${boardEffect?.effectKind === 'thunder_signal' ? 'Electro Zone' : 'Frozen Zone'} · ${((zoneDurationMs - zoneElapsedMs) / 1000).toFixed(1)}s / 4.0s`
                    : `Frame ${safeFrame + 1}/${activeFramesCount} · ${activeFrameLabels[safeFrame]}`}
                </span>
              </div>
            </div>

            {/* Raw Effect Frame Strip */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#94a3b8]">
                <span>{activeFramesCount}-Frame Effect Sequence ({activeName})</span>
                <span className="font-mono tabular-nums">
                  Click frame to pause &amp; inspect
                </span>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                {animFrames.map((fc, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setPlaying(false);
                      setZoneElapsedMs(0);
                      setFrame(idx);
                    }}
                    className={`checker-bg rounded-lg border p-1.5 flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                      safeFrame === idx
                        ? 'border-emerald-500'
                        : 'border-[#252d3f] hover:border-[#3b4761]'
                    }`}
                  >
                    <DirectCanvas
                      source={fc}
                      scale={
                        isCalloutMode
                          ? 1.8
                          : isStatusMode
                          ? 0.68
                          : isParticleMode
                          ? particleEffect.cellW > 64
                            ? 0.72
                            : 0.96
                          : 0.38
                      }
                    />
                    <span className="text-[10px] font-mono tabular-nums text-[#cbd5e1] truncate max-w-full">
                      {idx + 1}. {activeFrameLabels[idx]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Full Effect Sprite Sheet Card */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#f1f5f9]">
                  1×{activeFramesCount}{' '}
                  {isCalloutMode
                    ? 'Callout'
                    : isStatusMode
                    ? 'Status Overlay'
                    : isParticleMode
                    ? 'Particle Effect'
                    : 'Board Effect'}{' '}
                  Strip — {activeName}
                  {isBoardMode ? ` (${direction})` : ''}
                </h2>
                <p className="text-xs text-[#94a3b8]">
                  {activeFramesCount} frames × {activeCellW}×{activeCellH}px · {fullSheet.width}×{fullSheet.height}px native
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowGrid((g) => !g)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    showGrid
                      ? 'bg-[#1f293d] border-emerald-500/50 text-emerald-300'
                      : 'bg-[#12161f] border-[#262e40] text-[#94a3b8]'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span>Grid</span>
                </button>
                <button
                  onClick={() =>
                    downloadCanvasSvg(
                      fullSheet,
                      `${activeId}_${isBoardMode ? `${direction}_` : ''}${activeFramesCount}f.svg`,
                      1
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-slate-950 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>SVG</span>
                </button>
                <button
                  onClick={() =>
                    downloadCanvasPng(
                      fullSheet,
                      `${activeId}_${isBoardMode ? `${direction}_` : ''}${activeFramesCount}f_1x.png`,
                      1
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] hover:border-[#3b4761] text-xs font-medium text-[#e2e8f0] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>1× PNG</span>
                </button>
                <button
                  onClick={() =>
                    downloadCanvasPng(
                      fullSheet,
                      `${activeId}_${isBoardMode ? `${direction}_` : ''}${activeFramesCount}f_4x.png`,
                      4
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] hover:border-[#3b4761] text-xs font-medium text-[#e2e8f0] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>4× PNG</span>
                </button>
              </div>
            </div>

            <div className="checker-bg rounded-xl border border-[#252d3f] p-4 overflow-x-auto">
              <SheetCanvas
                sheet={fullSheet}
                cellW={activeCellW}
                cellH={activeCellH}
                scale={
                  isCalloutMode
                    ? 2.4
                    : isStatusMode
                    ? 0.84
                    : isParticleMode
                    ? particleEffect.cellW > 64
                      ? 0.68
                      : 0.9
                    : 0.34
                }
                showGrid={showGrid}
                activeRow={0}
                activeCol={safeFrame}
                onSelectCell={(_, col) => {
                  setPlaying(false);
                  setFrame(col);
                }}
              />
            </div>
          </div>
        </div>

        {/* Right: Skill Effect Specs & Pack Export */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-5">
            <div className="space-y-1 border-b border-[#262e40] pb-4">
              <h2 className="text-lg font-bold text-[#f1f5f9]">{activeName}</h2>
              <div className="flex items-center gap-2 text-xs text-[#94a3b8]">
                <span>
                  {isCalloutMode
                    ? calloutEffect.sourceUnitName
                    : isStatusMode
                    ? statusEffect.sourceUnitName
                    : isParticleMode
                    ? particleEffect.biomeLabel
                    : boardEffect.sourceUnitName}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {isCalloutMode
                    ? calloutEffect.abilityName
                    : isStatusMode
                    ? statusEffect.abilityName
                    : isParticleMode
                    ? particleEffect.abilityName
                    : boardEffect.abilityName}
                </span>
              </div>
            </div>

            {/* Stats */}
            <dl className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">
                  {isCalloutMode
                    ? 'Anchor'
                    : isStatusMode
                    ? 'Layering'
                    : isParticleMode
                    ? 'Layer'
                    : 'AoE Footprint'}
                </dt>
                <dd className="text-sm font-mono font-semibold tabular-nums text-amber-400">
                  {isCalloutMode
                    ? 'Unit Head'
                    : isStatusMode
                    ? 'BG + FG'
                    : isParticleMode
                    ? 'Ambient'
                    : `${boardEffect.hexCount} Hexes`}
                </dd>
              </div>
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">
                  {isCalloutMode
                    ? 'Callout Type'
                    : isStatusMode
                    ? 'Status Type'
                    : isParticleMode
                    ? 'Particle Type'
                    : 'Impact Damage'}
                </dt>
                <dd className="text-sm font-mono font-semibold tabular-nums text-rose-400">
                  {isCalloutMode
                    ? calloutEffect.effectKind === 'taunted'
                      ? 'Taunt (!)'
                      : 'Angry (💢)'
                    : isStatusMode
                    ? statusEffect.effectKind === 'frozen'
                      ? 'Frozen Ice'
                      : statusEffect.effectKind === 'stunned'
                      ? 'Stunned (💫)'
                      : 'Paralyzed'
                    : isParticleMode
                    ? particleEffect.effectKind === 'arena_wind'
                      ? 'Wind Gust'
                      : particleEffect.effectKind === 'ashen_embers'
                      ? 'Ember Drift'
                      : 'Biome Motes'
                    : boardEffect.damageText}
                </dd>
              </div>
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">Duration</dt>
                <dd className="text-sm font-mono font-semibold tabular-nums text-emerald-400">
                  {activeFramesCount} Frames
                </dd>
              </div>
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">Native Cell</dt>
                <dd className="text-sm font-mono font-semibold tabular-nums text-[#f1f5f9]">
                  {activeCellW}×{activeCellH}
                </dd>
              </div>
            </dl>

            {/* Trigger & Pattern Card */}
            <div className="bg-[#12161f] border border-[#232a3b] rounded-xl p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                <Flame className="w-3.5 h-3.5" />
                <span>
                  {isCalloutMode
                    ? calloutEffect.targetDescription
                    : isStatusMode
                    ? statusEffect.targetDescription
                    : isParticleMode
                    ? particleEffect.targetDescription
                    : boardEffect.hexRadiusPattern}
                </span>
              </div>
              <p className="text-xs text-[#94a3b8] leading-relaxed">
                {isCalloutMode
                  ? calloutEffect.summary
                  : isStatusMode
                  ? statusEffect.summary
                  : isParticleMode
                  ? particleEffect.summary
                  : boardEffect.summary}
              </p>
              <p className="text-[11px] font-mono text-[#64748b] pt-1">
                Trigger:{' '}
                {isCalloutMode
                  ? calloutEffect.trigger
                  : isStatusMode
                  ? statusEffect.trigger
                  : isParticleMode
                  ? particleEffect.trigger
                  : boardEffect.trigger}
              </p>
            </div>

            {/* Design Specs */}
            <div className="space-y-2 pt-2 border-t border-[#262e40] text-xs">
              <span className="font-semibold text-[#cbd5e1] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {isCalloutMode
                    ? 'Callout VFX Spec'
                    : isStatusMode
                    ? 'Status Overlay Spec'
                    : isParticleMode
                    ? 'Particle VFX Spec'
                    : 'Board VFX Spec'}
                </span>
              </span>
              <ul className="space-y-1 text-[#94a3b8] leading-relaxed">
                {(isCalloutMode
                  ? calloutEffect.designSpecs
                  : isStatusMode
                  ? statusEffect.designSpecs
                  : isParticleMode
                  ? particleEffect.designSpecs
                  : boardEffect.designSpecs
                ).map((spec) => (
                  <li key={spec}>· {spec}</li>
                ))}
              </ul>
            </div>

            {/* Export ZIP */}
            <div className="space-y-2 pt-2 border-t border-[#262e40]">
              <div className="grid grid-cols-2 gap-1 bg-[#12161f] border border-[#262e40] rounded-lg p-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setExportFormat('svg')}
                  className={`py-1 rounded font-semibold transition-colors cursor-pointer ${
                    exportFormat === 'svg'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  SVG (Default)
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat('png')}
                  className={`py-1 rounded font-semibold transition-colors cursor-pointer ${
                    exportFormat === 'png'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  PNG (1× / 4×)
                </button>
              </div>
              <button
                onClick={handleExportEffectZip}
                disabled={packingZip}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {packingZip
                    ? `Packing ${exportFormat.toUpperCase()} ZIP...`
                    : isCalloutMode
                    ? `Export Callout Pack (${exportFormat.toUpperCase()} ZIP)`
                    : isStatusMode
                    ? `Export Status Pack (${exportFormat.toUpperCase()} ZIP)`
                    : isParticleMode
                    ? `Export Particle Pack (${exportFormat.toUpperCase()} ZIP)`
                    : `Export Effect Pack (${exportFormat.toUpperCase()} ZIP)`}
                </span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

const EffectRosterRow: React.FC<{
  effect: BoardEffectDef;
  active: boolean;
  onSelect: () => void;
}> = ({ effect, active, onSelect }) => {
  const thumb = useMemo(
    () =>
      effect.drawFn(
        effect.effectKind === 'shadow_x_slash' ? 7 : 5,
        'SE'
      ),
    [effect]
  );

  return (
    <button
      onClick={onSelect}
      className={`w-full flex items-center gap-3 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
        active
          ? 'bg-[#1f293d] border-emerald-500/60 text-white'
          : 'bg-[#12161f] border-[#232a3b] text-[#cbd5e1] hover:border-[#384561]'
      }`}
    >
      <div className="w-12 h-12 rounded-md checker-bg border border-[#262e40] flex items-center justify-center shrink-0 overflow-hidden">
        <DirectCanvas source={thumb} scale={0.22} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold truncate">{effect.name}</span>
          <span className="text-[11px] font-mono tabular-nums text-amber-400 shrink-0">
            {effect.hexCount}H
          </span>
        </div>
        <div className="text-[11px] text-[#64748b] truncate">
          {effect.sourceUnitName} · {effect.abilityName}
        </div>
      </div>
    </button>
  );
};

const StatusRosterRow: React.FC<{
  effect: StatusEffectDef;
  active: boolean;
  onSelect: () => void;
}> = ({ effect, active, onSelect }) => {
  const thumb = useMemo(() => effect.drawFn(1), [effect]);

  return (
    <button
      onClick={onSelect}
      className={`w-full flex items-center gap-3 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
        active
          ? 'bg-[#1f293d] border-emerald-500/60 text-white'
          : 'bg-[#12161f] border-[#232a3b] text-[#cbd5e1] hover:border-[#384561]'
      }`}
    >
      <div className="w-12 h-12 rounded-md checker-bg border border-[#262e40] flex items-center justify-center shrink-0 overflow-hidden">
        <DirectCanvas source={thumb} scale={0.44} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold truncate">{effect.name}</span>
          <span
            className={`text-[11px] font-mono tabular-nums shrink-0 ${
              effect.effectKind === 'stunned' ? 'text-amber-400' : 'text-sky-400'
            }`}
          >
            {effect.effectKind === 'frozen'
              ? 'ICE'
              : effect.effectKind === 'stunned'
              ? 'STUN'
              : 'ZAP'}
          </span>
        </div>
        <div className="text-[11px] text-[#64748b] truncate">
          {effect.sourceUnitName} · {effect.abilityName}
        </div>
      </div>
    </button>
  );
};

const CalloutRosterRow: React.FC<{
  effect: CalloutEffectDef;
  active: boolean;
  onSelect: () => void;
}> = ({ effect, active, onSelect }) => {
  const thumb = useMemo(() => effect.drawFn(1), [effect]);

  return (
    <button
      onClick={onSelect}
      className={`w-full flex items-center gap-3 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
        active
          ? 'bg-[#1f293d] border-emerald-500/60 text-white'
          : 'bg-[#12161f] border-[#232a3b] text-[#cbd5e1] hover:border-[#384561]'
      }`}
    >
      <div className="w-12 h-12 rounded-md checker-bg border border-[#262e40] flex items-center justify-center shrink-0 overflow-hidden">
        <DirectCanvas source={thumb} scale={1.15} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold truncate">{effect.name}</span>
          <span className="text-[11px] font-mono tabular-nums text-rose-400 shrink-0">
            {effect.effectKind === 'taunted' ? '(!)' : '(💢)'}
          </span>
        </div>
        <div className="text-[11px] text-[#64748b] truncate">
          {effect.sourceUnitName} · {effect.abilityName}
        </div>
      </div>
    </button>
  );
};

const ParticleRosterRow: React.FC<{
  effect: ParticleEffectDef;
  active: boolean;
  onSelect: () => void;
}> = ({ effect, active, onSelect }) => {
  const thumb = useMemo(() => effect.drawFn(2), [effect]);

  return (
    <button
      onClick={onSelect}
      className={`w-full flex items-center gap-3 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
        active
          ? 'bg-[#1f293d] border-emerald-500/60 text-white'
          : 'bg-[#12161f] border-[#232a3b] text-[#cbd5e1] hover:border-[#384561]'
      }`}
    >
      <div className="w-12 h-12 rounded-md checker-bg border border-[#262e40] flex items-center justify-center shrink-0 overflow-hidden">
        <DirectCanvas source={thumb} scale={effect.cellW > 64 ? 0.44 : 0.62} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold truncate">{effect.name}</span>
          <span className="text-[11px] font-mono tabular-nums text-teal-400 shrink-0">
            {effect.effectKind === 'arena_wind'
              ? 'WIND'
              : effect.effectKind === 'ashen_embers'
              ? 'ASH'
              : 'MOTE'}
          </span>
        </div>
        <div className="text-[11px] text-[#64748b] truncate">
          {effect.biomeLabel}
        </div>
      </div>
    </button>
  );
};
