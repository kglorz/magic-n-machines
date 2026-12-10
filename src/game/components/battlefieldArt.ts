import { makeBattlefieldOuterTerrainCanvas } from '../../engine/battlefieldOuterTerrain';
import { assetManager, type BattlefieldAssetName, type SpriteFrameRect, type StaticImageMetadata } from '../../shared/assets';
import { BATTLEFIELD_CONFIG, GRID_COLS, GRID_ROWS, axialToOffset, axialToPixel, getAllHexes, getZoneForHex } from '../engine/hex';
import type { AxialCoord, GamePhase } from '../engine/types';
import type { computeBoardLayout } from './battlefieldLayout';

type BoardLayout = ReturnType<typeof computeBoardLayout>;

const SQRT3 = Math.sqrt(3);

const OVERLAY_CELLS = {
  deployment: 0,
  hover: 1,
  selected: 2,
  valid: 3,
  target: 4,
  range: 5,
  ghost: 6,
  blocked: 7,
} as const;

export type BattlefieldOverlay = keyof typeof OVERLAY_CELLS;

interface LoadedBattlefieldArt {
  image: HTMLImageElement;
  metadata?: StaticImageMetadata;
}

const requestedLoads = new Set<string>();

function getArt(name: BattlefieldAssetName): LoadedBattlefieldArt | null {
  const asset = assetManager.resolver.resolveBattlefield(name);
  if (!asset) return null;
  const image = assetManager.getImageSync(asset);
  if (image) {
    requestedLoads.delete(name);
    return { image, metadata: asset.staticMetadata };
  }
  if (!requestedLoads.has(name)) {
    requestedLoads.add(name);
    void assetManager.loadImage(asset);
  }
  return null;
}

export function getBoardPixelBounds(layout: BoardLayout) {
  const spanWidth = (GRID_COLS + 0.5) * SQRT3;
  const spanHeight = 1.5 * (GRID_ROWS - 1) + 2;
  const boardLeft = layout.originX - (SQRT3 / 2) * layout.radius;
  const boardRight = boardLeft + spanWidth * layout.radius;
  const boardTop = layout.originY - (1.5 * (GRID_ROWS - 1) + 1) * layout.radius;
  const boardBottom = boardTop + spanHeight * layout.radius;
  return { boardLeft, boardRight, boardTop, boardBottom, spanWidth, spanHeight };
}

export function battlefieldAtlasFrame(metadata: StaticImageMetadata | undefined, cell: number): SpriteFrameRect | null {
  const atlas = metadata?.atlas;
  if (!atlas || !Number.isInteger(cell) || cell < 0 || cell >= atlas.columns * atlas.rows) return null;
  const { cellWidth, cellHeight, padding, spacing, columns } = atlas;
  const content = atlas.content ?? { x: 0, y: 0, width: cellWidth, height: cellHeight };
  return {
    ...content,
    x: padding + (cell % columns) * (cellWidth + spacing) + content.x,
    y: padding + Math.floor(cell / columns) * (cellHeight + spacing) + content.y,
  };
}

function drawAtlasCell(
  ctx: CanvasRenderingContext2D,
  art: LoadedBattlefieldArt | null,
  cell: number,
  x: number,
  y: number,
  height: number,
): boolean {
  const rect = battlefieldAtlasFrame(art?.metadata, cell);
  if (!art || !rect || rect.x + rect.width > art.image.naturalWidth || rect.y + rect.height > art.image.naturalHeight) {
    return false;
  }
  const width = height * rect.width / rect.height;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art.image, rect.x, rect.y, rect.width, rect.height, x - width / 2, y - height / 2, width, height);
  return true;
}

export function getBattlefieldTerrain(hex: AxialCoord): {
  atlas: 'ashen_clearing' | 'castle_grounds' | 'robot_crash_site';
  cell: number;
} {
  const zone = getZoneForHex(hex.q, hex.r);
  const { col, row } = axialToOffset(hex.q, hex.r);
  const variation = (col * 11 + row * 7 + col * row * 3) % 8;
  if (!zone) return { atlas: 'ashen_clearing', cell: variation };

  const atlas = zone === 'player' ? 'castle_grounds' : 'robot_crash_site';
  const side = BATTLEFIELD_CONFIG.zones[zone];
  const inner = zone === 'player' ? side.maxColumn : side.minColumn;
  const outer = zone === 'player' ? side.minColumn : side.maxColumn;
  if (col === inner) return { atlas, cell: 12 + variation % 4 };
  if (row === BATTLEFIELD_CONFIG.rows - 1) return { atlas, cell: 10 };
  if (row === 0) return { atlas, cell: 11 };
  if (col === outer) return { atlas, cell: row === 3 ? 8 : 9 };
  return { atlas, cell: variation };
}

const TERRAIN_TILES = getAllHexes().map((hex) => ({ ...hex, ...getBattlefieldTerrain(hex) }));

let outerTerrain: HTMLCanvasElement | null = null;

export function drawBattlefieldBackdrop(ctx: CanvasRenderingContext2D, layout: BoardLayout) {
  const { width, height } = layout;
  ctx.fillStyle = '#100c19';
  ctx.fillRect(0, 0, width, height);
  if (!outerTerrain) outerTerrain = makeBattlefieldOuterTerrainCanvas();
  const { boardLeft, boardRight } = getBoardPixelBounds(layout);
  const boardW = Math.max(1, boardRight - boardLeft);
  // Align outer terrain's 3 biome bands (0..200 castle, 200..398 ashen, 398..616 crash site)
  // to Humanity (cols 0-2), Neutral (cols 3-6), and Machines (cols 7-9).
  const splitLeftX = Math.max(0, Math.min(width, Math.round(boardLeft + (3 / (GRID_COLS + 0.5)) * boardW)));
  const splitRightX = Math.max(splitLeftX, Math.min(width, Math.round(boardLeft + (7 / (GRID_COLS + 0.5)) * boardW)));
  ctx.imageSmoothingEnabled = false;
  if (splitLeftX > 0) {
    ctx.drawImage(outerTerrain, 0, 0, 200, outerTerrain.height, 0, 0, splitLeftX, height);
  }
  if (splitRightX > splitLeftX) {
    ctx.drawImage(outerTerrain, 200, 0, 198, outerTerrain.height, splitLeftX, 0, splitRightX - splitLeftX, height);
  }
  if (width > splitRightX) {
    ctx.drawImage(outerTerrain, 398, 0, outerTerrain.width - 398, outerTerrain.height, splitRightX, 0, width - splitRightX, height);
  }
}

export function drawBattlefieldDecorations(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  phase: GamePhase,
  frame: number,
): { portalAnimated: boolean } {
  const { width, height, radius } = layout;
  const { boardLeft, boardRight } = getBoardPixelBounds(layout);
  const safeTop = phase === 'PLAN' ? 6 : 30;
  const safeBottom = height - (phase === 'PLAN' ? 6 : 30);
  const leftGutter = boardLeft - 6;
  const rightGutter = width - boardRight - 6;
  const availableGutter = Math.min(leftGutter, rightGutter);
  const maxBandHeight = safeBottom - safeTop;
  if (availableGutter < 22 || maxBandHeight < 48) {
    return { portalAnimated: false };
  }

  const size = Math.min(radius * 1.4, availableGutter - 4, maxBandHeight * 0.28);
  if (size < 18) {
    return { portalAnimated: false };
  }

  const keep = getArt('castle_keep_pieces');
  const wreck = getArt('robot_crash_pieces');
  const portalName = phase === 'PLAN' ? 'time_portal_dormant'
    : phase === 'AI_PREPARING' || phase === 'PSO_TUNING' ? 'time_portal_activating' : 'time_portal_active';
  const portal = getArt(portalName) ?? getArt('time_portal_dormant');
  const portalHeight = Math.min(size * 1.25, availableGutter - 2, maxBandHeight * 0.34);
  const portalCols = portal?.metadata?.atlas?.columns ?? 1;

  // Center pieces inside the left and right perimeter gutters strictly outside the playable hex grid.
  const leftX = Math.max(4 + size / 2, Math.min(boardLeft - 4 - size / 2, boardLeft / 2));
  const rightX = Math.min(width - 4 - size / 2, Math.max(boardRight + 4 + size / 2, (boardRight + width) / 2));
  const topY = safeTop + Math.max(size / 2 + 2, maxBandHeight * 0.26);
  const midY = (safeTop + safeBottom) / 2;
  const bottomY = safeBottom - Math.max(size / 2 + 2, maxBandHeight * 0.26);

  ctx.save();
  ctx.globalAlpha = 0.84;
  drawAtlasCell(ctx, keep, 7, leftX, topY, size); // Blue Banners
  if (maxBandHeight >= size * 3.4) {
    drawAtlasCell(ctx, keep, 1, leftX, midY, size * 0.92); // Castle Keep Wall
  }
  drawAtlasCell(ctx, keep, 5, leftX, bottomY, size); // Round Turret
  drawAtlasCell(ctx, portal, Math.floor(frame) % portalCols, rightX, topY, portalHeight);
  drawAtlasCell(ctx, wreck, 1, rightX, bottomY, size); // Smashed Gear
  ctx.restore();

  return { portalAnimated: Boolean(portal && portalCols > 1) };
}

export function drawBattlefieldGround(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  tileRadius: number,
  hoveredHex: AxialCoord | null = null,
  isPlan = false,
): boolean[] {
  const atlases = {
    castle_grounds: getArt('castle_grounds'),
    ashen_clearing: getArt('ashen_clearing'),
    robot_crash_site: getArt('robot_crash_site'),
  };
  return TERRAIN_TILES.map(({ q, r, atlas, cell }) => {
    const basePos = axialToPixel(q, r, layout.radius, layout.originX, layout.originY);
    const lifted = isPlan && hoveredHex && hoveredHex.q === q && hoveredHex.r === r;
    const y = lifted ? basePos.y - 1.5 : basePos.y;
    return drawAtlasCell(ctx, atlases[atlas], cell, basePos.x, y, tileRadius * 2);
  });
}

export function getBattlefieldOverlayPainter(ctx: CanvasRenderingContext2D, radius: number) {
  const art = getArt('hex_overlays');
  return (overlay: BattlefieldOverlay, x: number, y: number, opacity = 1) => {
    ctx.save();
    ctx.globalAlpha *= opacity;
    const rendered = drawAtlasCell(ctx, art, OVERLAY_CELLS[overlay], x, y, radius * 2);
    ctx.restore();
    return rendered;
  };
}

export function drawUnitShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hexR: number,
  sizeScale: number,
  opts?: { floating?: boolean; ghost?: boolean },
) {
  const scale = (0.78 + sizeScale * 0.24) * (opts?.floating ? 0.86 : 1);
  const rx = Math.max(8, hexR * 0.35 * scale);
  const ry = Math.max(3.5, hexR * 0.14 * scale);
  const sy = cy + hexR * (opts?.floating ? 0.45 : 0.39);
  ctx.save();
  ctx.globalAlpha = opts?.ghost ? 0.22 : opts?.floating ? 0.28 : 0.44;
  ctx.fillStyle = '#060810';
  ctx.beginPath();
  ctx.ellipse(cx, sy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha *= 0.65;
  ctx.beginPath();
  ctx.ellipse(cx, sy, rx * 0.65, ry * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
