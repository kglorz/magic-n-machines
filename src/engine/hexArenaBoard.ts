/**
 * Exact Hex Arena Battlefield Constants, Layout, Assets & Coordinate Mapping
 * Shared source of truth so Main Game renders the exact same 7x10 (1232x700)
 * 3-biome Castle Grounds / Ashen Clearing / Robot Crash Site arena as HexAutobattler.
 */
import { ENV_ASHEN_CLEARING_TILES } from './ashenClearingTiles';
import {
  BATTLEFIELD_H,
  BATTLEFIELD_MIRROR_SUM,
  BATTLEFIELD_ORIGIN_X,
  BATTLEFIELD_ORIGIN_Y,
  BATTLEFIELD_W,
  MapSideLayout,
  makeBattlefieldOuterTerrainCanvas,
  mirrorCanvasHorizontal,
} from './battlefieldOuterTerrain';
import {
  GatehouseAnimMode,
  KEEP_PIECE_SIZE,
  KeepJointOpenings,
  drawGatehouseStateCanvas,
  drawKeepPieceForBoard,
} from './castleKeepPieces';
import { Direction8 } from './directions';
import {
  AnimState,
  BATTLER_UNITS,
  UnitDef,
  drawBarrierBreakCanvas,
  drawBlueBarrierBubble,
  drawRedBarrierBreakCanvas,
  drawRedBarrierBubble,
  getUnitAnimFrameCount,
} from './directionalSprites';
import { ENV_CASTLE_TILES, ENV_TILE_SIZE } from './environmentTiles';
import { ENV_HEX_OVERLAY_TILES } from './hexOverlayTiles';
import { HexCoord, hexKey } from './hexMath';
import { SPRITE_SIZE, ScaledPixelGrid } from './pixel';
import {
  CRASH_PIECE_SIZE,
  ENV_CRASH_PIECES,
  drawCrashPieceForBoard,
} from './robotCrashPieces';
import { ENV_CRASH_SITE_TILES } from './robotCrashSiteTiles';
import {
  PORTAL_FRAMES,
  PORTAL_FRAME_SIZE,
  PortalAnimMode,
  drawTimePortalStateFrameCanvas,
} from './timePortalSprite';

export const ARENA_BOARD_COLS = 10;
export const ARENA_BOARD_ROWS = 7;
export const ARENA_SCALE = 2;
export const ARENA_PITCH_X = 36;
export const ARENA_PITCH_Y = 31;
export const ARENA_HEX_RADIUS = (ARENA_PITCH_X * ARENA_SCALE) / Math.sqrt(3); // ~41.57px
export const ARENA_CANVAS_W = BATTLEFIELD_W * ARENA_SCALE; // 1232
export const ARENA_CANVAS_H = BATTLEFIELD_H * ARENA_SCALE; // 700
export const ARENA_UNIT_SPRITE_SCALE = 0.72;
export const ARENA_UNIT_ANCHOR_Y = 0.65;

export const KEEP_WALL_PLACEMENTS: Array<{
  id: string;
  x: number;
  y: number;
  layer: 'back' | 'flank' | 'front';
  joints: KeepJointOpenings;
}> = [
  { id: 'keep_corner_tower_a', x: 16, y: 0, layer: 'back', joints: { bottom: true, right: true } },
  { id: 'keep_straight_wall', x: 74, y: 0, layer: 'back', joints: { left: true, right: true } },
  { id: 'keep_round_turret', x: 130, y: 0, layer: 'back', joints: { left: true, right: true } },
  { id: 'keep_rampart_edge', x: 189, y: 0, layer: 'back', joints: { left: true } },
  { id: 'keep_vertical_wall', x: 16, y: 54, layer: 'flank', joints: { top: true, bottom: true } },
  { id: 'keep_vertical_wall', x: 16, y: 98, layer: 'flank', joints: { top: true, bottom: true } },
  { id: 'keep_gatehouse', x: 16, y: 147, layer: 'flank', joints: { top: true, bottom: true } },
  { id: 'keep_vertical_wall', x: 16, y: 200, layer: 'flank', joints: { top: true, bottom: true } },
  { id: 'keep_vertical_wall', x: 16, y: 242, layer: 'flank', joints: { top: true, bottom: true } },
  { id: 'keep_corner_tower_b', x: 16, y: 284, layer: 'front', joints: { top: true, right: true } },
  { id: 'keep_straight_wall', x: 74, y: 284, layer: 'front', joints: { left: true, right: true } },
  { id: 'keep_rampart_edge', x: 130, y: 284, layer: 'front', joints: { left: true } },
];

export const CRASH_PIECE_PLACEMENTS: Array<{
  id: string;
  x: number;
  y: number;
  layer: 'back' | 'flank' | 'front';
}> = [
  { id: 'crash_crater_rim', x: 412, y: 4, layer: 'back' },
  { id: 'crash_broken_antenna', x: 452, y: 6, layer: 'back' },
  { id: 'crash_hull_plate', x: 490, y: 36, layer: 'back' },
  { id: 'crash_smashed_gear', x: 534, y: 58, layer: 'back' },
  { id: 'crash_wall_panel', x: 540, y: 72, layer: 'flank' },
  { id: 'crash_scrap_pile', x: 544, y: 128, layer: 'flank' },
  { id: 'crash_pipes_cables', x: 542, y: 178, layer: 'flank' },
  { id: 'crash_hull_plate', x: 538, y: 222, layer: 'flank' },
  { id: 'crash_cockpit_fragment', x: 488, y: 224, layer: 'front' },
  { id: 'crash_wall_panel', x: 532, y: 230, layer: 'front' },
  { id: 'crash_pipes_cables', x: 488, y: 268, layer: 'front' },
  { id: 'crash_scrap_pile', x: 534, y: 272, layer: 'front' },
  { id: 'crash_crater_rim', x: 412, y: 276, layer: 'front' },
];

export const PORTAL_PLACEMENT = { x: 475, y: 108 };

const CASTLE_CENTER_POOL = [
  'plain_01',
  'plain_02',
  'detail_flower',
  'plain_03',
  'detail_cobble',
  'detail_pebbles',
  'detail_crack',
];
const ASH_POOL = [
  'ash_clearing_01',
  'ash_clearing_02',
  'ash_clearing_03',
  'ash_clearing_04',
  'ash_clearing_05',
  'ash_clearing_06',
  'ash_clearing_07',
  'ash_clearing_08',
];
const CRASH_CENTER_POOL = [
  'crash_plain_01',
  'crash_detail_plate',
  'crash_plain_02',
  'crash_detail_bolt',
  'crash_detail_scorch',
  'crash_plain_03',
  'crash_detail_cable',
];

export function getArenaBattlefieldTileId(col: number, visualRow: number): string {
  if (col === 0) {
    return visualRow === 0 ? 'edge_north_wall' : visualRow === 6 ? 'edge_south_step' : 'edge_west_flank';
  }
  if (col === 1) {
    return visualRow === 0
      ? 'edge_north_wall'
      : CASTLE_CENTER_POOL[(visualRow * 3 + col) % CASTLE_CENTER_POOL.length];
  }
  if (col === 2) {
    return visualRow % 2 === 0 ? 'fade_ash_25' : 'fade_ash_50';
  }
  if (col >= 3 && col <= 6) {
    return ASH_POOL[(visualRow * 5 + col * 2) % ASH_POOL.length];
  }
  if (col === 7) {
    return visualRow % 2 === 0 ? 'crash_fade_ash_50' : 'crash_fade_ash_25';
  }
  if (col === 8) {
    return visualRow === 0
      ? 'crash_edge_north_wall'
      : CRASH_CENTER_POOL[(visualRow * 3 + col) % CRASH_CENTER_POOL.length];
  }
  return visualRow === 0
    ? 'crash_edge_north_wall'
    : visualRow === 6
      ? 'crash_edge_south_step'
      : 'crash_edge_east_flank';
}

export function buildArenaHexBoard(): HexCoord[] {
  const hexes: HexCoord[] = [];
  for (let r = 0; r < ARENA_BOARD_ROWS; r++) {
    const rOffset = Math.floor(r / 2);
    for (let col = 0; col < ARENA_BOARD_COLS; col++) {
      hexes.push({ q: col - rOffset, r });
    }
  }
  return hexes;
}

export const ALL_ARENA_HEXES = buildArenaHexBoard();
const VALID_ARENA_HEX_SET = new Set(ALL_ARENA_HEXES.map(hexKey));

export function isValidArenaHex(h: HexCoord): boolean {
  return VALID_ARENA_HEX_SET.has(hexKey(h));
}

export function getArenaHexCol(h: HexCoord): number {
  return h.q + Math.floor(h.r / 2);
}

/**
 * Converts main-game axial hex (r=0 at bottom, r=6 at top) to Hex Arena visual hex
 * (r=0 at top, r=6 at bottom). Even row-count-minus-one (6) preserves odd-r parity 1:1.
 */
export function gameAxialToArenaHex(q: number, r: number): HexCoord {
  const col = q + Math.floor(r / 2);
  const visualRow = ARENA_BOARD_ROWS - 1 - r;
  return { q: col - Math.floor(visualRow / 2), r: visualRow };
}

export function arenaHexToGameAxial(h: HexCoord): { q: number; r: number } {
  const col = getArenaHexCol(h);
  const gameRow = ARENA_BOARD_ROWS - 1 - h.r;
  return { q: col - Math.floor(gameRow / 2), r: gameRow };
}

export function arenaHexTileTopLeft(
  h: HexCoord,
  layout: MapSideLayout = 'castle_west'
): { x: number; y: number } {
  const col = getArenaHexCol(h);
  const stdX = BATTLEFIELD_ORIGIN_X + col * ARENA_PITCH_X + (h.r % 2 === 1 ? ARENA_PITCH_X / 2 : 0);
  const x = layout === 'machines_west' ? BATTLEFIELD_MIRROR_SUM - stdX - ENV_TILE_SIZE : stdX;
  return {
    x: x * ARENA_SCALE,
    y: (BATTLEFIELD_ORIGIN_Y + h.r * ARENA_PITCH_Y) * ARENA_SCALE,
  };
}

export function arenaHexToPixel(
  h: HexCoord,
  layout: MapSideLayout = 'castle_west'
): { x: number; y: number } {
  const tl = arenaHexTileTopLeft(h, layout);
  return {
    x: tl.x + (ENV_TILE_SIZE * ARENA_SCALE) / 2,
    y: tl.y + (ENV_TILE_SIZE * ARENA_SCALE) / 2,
  };
}

export function gameAxialToArenaTileTopLeft(
  q: number,
  r: number,
  layout: MapSideLayout = 'castle_west'
): { x: number; y: number } {
  return arenaHexTileTopLeft(gameAxialToArenaHex(q, r), layout);
}

export function gameAxialToArenaPixel(
  q: number,
  r: number,
  layout: MapSideLayout = 'castle_west'
): { x: number; y: number } {
  return arenaHexToPixel(gameAxialToArenaHex(q, r), layout);
}

export function arenaPixelToGameAxial(
  px: number,
  py: number,
  layout: MapSideLayout = 'castle_west'
): { q: number; r: number } | null {
  let best: HexCoord | null = null;
  let bestDist = Infinity;
  for (const h of ALL_ARENA_HEXES) {
    const c = arenaHexToPixel(h, layout);
    const d = Math.hypot(px - c.x, py - c.y);
    if (d < bestDist) {
      bestDist = d;
      best = h;
    }
  }
  if (!best || bestDist > ARENA_HEX_RADIUS * 1.05) return null;
  return arenaHexToGameAxial(best);
}

export function getArenaSpawnOrigins(layout: MapSideLayout = 'castle_west'): {
  gateX: number;
  gateY: number;
  portalX: number;
  portalY: number;
} {
  const gateNativeX = layout === 'castle_west' ? 58 : BATTLEFIELD_MIRROR_SUM - 1 - 58;
  const portalStdCenterX = PORTAL_PLACEMENT.x + 55;
  const portalNativeX =
    layout === 'castle_west' ? portalStdCenterX : BATTLEFIELD_MIRROR_SUM - 1 - portalStdCenterX;
  return {
    gateX: gateNativeX * ARENA_SCALE,
    gateY: 180 * ARENA_SCALE,
    portalX: portalNativeX * ARENA_SCALE,
    portalY: 170 * ARENA_SCALE,
  };
}

export interface ArenaAssetsCache {
  outerTerrainByLayout: Record<MapSideLayout, HTMLCanvasElement>;
  tilesByLayout: Record<MapSideLayout, Record<string, HTMLCanvasElement>>;
  overlays: Record<string, HTMLCanvasElement>;
  keepFramesByLayout: Record<
    MapSideLayout,
    Array<(typeof KEEP_WALL_PLACEMENTS)[number] & { drawX: number; frames: HTMLCanvasElement[] }>
  >;
  gatehouseFramesByLayout: Record<MapSideLayout, Record<GatehouseAnimMode, HTMLCanvasElement[]>>;
  crashPieceFramesByLayout: Record<MapSideLayout, Record<string, HTMLCanvasElement[]>>;
  portalFramesByLayout: Record<MapSideLayout, Record<PortalAnimMode, HTMLCanvasElement[]>>;
}

let cachedArenaAssets: ArenaAssetsCache | null = null;

export function getArenaAssets(): ArenaAssetsCache {
  if (cachedArenaAssets) return cachedArenaAssets;

  const outerTerrainByLayout: Record<MapSideLayout, HTMLCanvasElement> = {
    castle_west: makeBattlefieldOuterTerrainCanvas('castle_west'),
    machines_west: makeBattlefieldOuterTerrainCanvas('machines_west'),
  };
  const tilesByLayout: Record<MapSideLayout, Record<string, HTMLCanvasElement>> = {
    castle_west: {},
    machines_west: {},
  };
  for (const tile of [
    ...ENV_CASTLE_TILES,
    ...ENV_ASHEN_CLEARING_TILES,
    ...ENV_CRASH_SITE_TILES,
  ]) {
    const c = tile.drawFn();
    tilesByLayout.castle_west[tile.id] = c;
    tilesByLayout.machines_west[tile.id] = mirrorCanvasHorizontal(c);
  }
  const overlays: Record<string, HTMLCanvasElement> = {};
  for (const ov of ENV_HEX_OVERLAY_TILES) {
    overlays[ov.id] = ov.drawFn();
  }

  const keepFramesByLayout: ArenaAssetsCache['keepFramesByLayout'] = {
    castle_west: [],
    machines_west: [],
  };
  const gatehouseFramesByLayout: ArenaAssetsCache['gatehouseFramesByLayout'] = {
    castle_west: {
      closed: [0, 1, 2, 3].map((f) =>
        drawKeepPieceForBoard('keep_gatehouse', { top: true, bottom: true }, f, 'closed')
      ),
      opening: Array.from({ length: 8 }, (_, f) =>
        drawGatehouseStateCanvas('opening', f, { top: true, bottom: true })
      ),
      open: Array.from({ length: 8 }, (_, f) =>
        drawGatehouseStateCanvas('open', f, { top: true, bottom: true })
      ),
      closing: Array.from({ length: 8 }, (_, f) =>
        drawGatehouseStateCanvas('closing', f, { top: true, bottom: true })
      ),
    },
    machines_west: {
      closed: [],
      opening: [],
      open: [],
      closing: [],
    },
  };
  for (const mode of ['closed', 'opening', 'open', 'closing'] as GatehouseAnimMode[]) {
    gatehouseFramesByLayout.machines_west[mode] = gatehouseFramesByLayout.castle_west[mode].map((c) =>
      mirrorCanvasHorizontal(c)
    );
  }

  for (const kp of KEEP_WALL_PLACEMENTS) {
    const stdFrames = [0, 1, 2, 3].map((f) => drawKeepPieceForBoard(kp.id, kp.joints, f));
    keepFramesByLayout.castle_west.push({ ...kp, drawX: kp.x, frames: stdFrames });
    keepFramesByLayout.machines_west.push({
      ...kp,
      drawX: BATTLEFIELD_MIRROR_SUM - kp.x - KEEP_PIECE_SIZE,
      frames: stdFrames.map((c) => mirrorCanvasHorizontal(c)),
    });
  }

  const crashPieceFramesByLayout: Record<MapSideLayout, Record<string, HTMLCanvasElement[]>> = {
    castle_west: {},
    machines_west: {},
  };
  for (const piece of ENV_CRASH_PIECES) {
    const stdFrames = Array.from({ length: 8 }, (_, f) => drawCrashPieceForBoard(piece.id, f));
    crashPieceFramesByLayout.castle_west[piece.id] = stdFrames;
    crashPieceFramesByLayout.machines_west[piece.id] = stdFrames.map((c) =>
      mirrorCanvasHorizontal(c)
    );
  }

  const portalModes: PortalAnimMode[] = [
    'dormant',
    'misfire',
    'him_eyes',
    'activating',
    'active',
    'deactivating',
  ];
  const portalFramesByLayout: ArenaAssetsCache['portalFramesByLayout'] = {
    castle_west: {
      dormant: [],
      misfire: [],
      him_eyes: [],
      activating: [],
      active: [],
      deactivating: [],
    },
    machines_west: {
      dormant: [],
      misfire: [],
      him_eyes: [],
      activating: [],
      active: [],
      deactivating: [],
    },
  };
  for (const mode of portalModes) {
    const frames = Array.from({ length: PORTAL_FRAMES }, (_, f) =>
      drawTimePortalStateFrameCanvas(mode, f)
    );
    portalFramesByLayout.castle_west[mode] = frames;
    portalFramesByLayout.machines_west[mode] = frames.map((c) => mirrorCanvasHorizontal(c));
  }

  cachedArenaAssets = {
    outerTerrainByLayout,
    tilesByLayout,
    overlays,
    keepFramesByLayout,
    gatehouseFramesByLayout,
    crashPieceFramesByLayout,
    portalFramesByLayout,
  };
  return cachedArenaAssets;
}

export interface BarrierAssetsCache {
  blueBubbleFrames: HTMLCanvasElement[];
  blueBreakSprite: HTMLCanvasElement;
  redBubbleFrames: HTMLCanvasElement[];
  redBreakSprite: HTMLCanvasElement;
}

let cachedBarrierAssets: BarrierAssetsCache | null = null;

export function getBarrierAssets(): BarrierAssetsCache {
  if (cachedBarrierAssets) return cachedBarrierAssets;
  const blueBubbleFrames = [0, 1].map((tick) => {
    const g = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
    drawBlueBarrierBubble(g, 16, 16, 13, 14, tick);
    return g.toCanvas();
  });
  const blueBreakSprite = drawBarrierBreakCanvas(SPRITE_SIZE, SPRITE_SIZE);
  const redBubbleFrames = [0, 1].map((tick) => {
    const g = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
    drawRedBarrierBubble(g, 16, 16, 13, 14, tick);
    return g.toCanvas();
  });
  const redBreakSprite = drawRedBarrierBreakCanvas(SPRITE_SIZE, SPRITE_SIZE);
  cachedBarrierAssets = {
    blueBubbleFrames,
    blueBreakSprite,
    redBubbleFrames,
    redBreakSprite,
  };
  return cachedBarrierAssets;
}

const TEAM_CLASS_TO_SUITE_ID: Record<'player' | 'ai', Record<'knight' | 'barbarian' | 'assassin' | 'archer' | 'mage', string>> = {
  player: {
    knight: 'knight',
    barbarian: 'barbarian',
    assassin: 'assassin',
    archer: 'archer',
    mage: 'mage',
  },
  ai: {
    knight: 'e403',
    barbarian: 'rzr',
    assassin: 'exe',
    archer: 'strider',
    mage: 'z4p',
  },
};

const FLOATING_SUITE_IDS = new Set(['mage', 'rzr', 'exe', 'z4p']);

export function getSpriteSuiteUnitDef(
  team: 'player' | 'ai' | 'humanity' | 'machines',
  classId: 'knight' | 'barbarian' | 'assassin' | 'archer' | 'mage'
): UnitDef {
  const normalizedTeam: 'player' | 'ai' = team === 'player' || team === 'humanity' ? 'player' : 'ai';
  const targetId = TEAM_CLASS_TO_SUITE_ID[normalizedTeam][classId];
  return BATTLER_UNITS.find((u) => u.id === targetId) ?? BATTLER_UNITS[0];
}

export function isSpriteSuiteFloatingUnit(defId: string): boolean {
  return FLOATING_SUITE_IDS.has(defId);
}

const combatSpriteCache = new Map<string, HTMLCanvasElement>();

export function getArenaCombatSprite(
  def: UnitDef,
  dir: Direction8,
  state: AnimState,
  frame: number,
  hasShield = false,
  hideCarryUfo = false,
  rapidStacks = 0,
  sirenActive = false
): HTMLCanvasElement {
  const f = ((Math.floor(frame) % getUnitAnimFrameCount(def, state)) + getUnitAnimFrameCount(def, state)) % getUnitAnimFrameCount(def, state);
  const key = `${def.id}_${dir}_${state}_${f}${hasShield ? '_sh' : ''}${hideCarryUfo ? '_noufo' : ''}${rapidStacks ? `_r${rapidStacks}` : ''}${sirenActive ? '_siren' : ''}`;
  const cached = combatSpriteCache.get(key);
  if (cached) return cached;
  const opts =
    hasShield || hideCarryUfo || rapidStacks > 0 || sirenActive
      ? {
          ...(hasShield ? { hasShield: true } : {}),
          ...(hideCarryUfo ? { hideCarryUfo: true } : {}),
          ...(rapidStacks > 0 ? { rapidStacks } : {}),
          ...(sirenActive ? { sirenActive: true } : {}),
        }
      : undefined;
  const c = def.drawFn(dir, state, f, opts);
  combatSpriteCache.set(key, c);
  return c;
}

export function drawArenaKeepLayer(
  ctx: CanvasRenderingContext2D,
  assets: ArenaAssetsCache,
  layout: MapSideLayout,
  layer: 'back' | 'flank' | 'front',
  nowMs: number,
  gateMode: GatehouseAnimMode = 'closed',
  gateFrameIdx?: number
): void {
  const keepFrameIdx = Math.floor(nowMs / 210) % 4;
  const gIdx = gateFrameIdx ?? (Math.floor(nowMs / 210) % 4);
  for (const kp of assets.keepFramesByLayout[layout]) {
    if (kp.layer !== layer) continue;
    const canvas =
      kp.id === 'keep_gatehouse'
        ? assets.gatehouseFramesByLayout[layout][gateMode][gIdx] ?? kp.frames[0]
        : kp.frames[keepFrameIdx] ?? kp.frames[0];
    ctx.drawImage(
      canvas,
      kp.drawX * ARENA_SCALE,
      kp.y * ARENA_SCALE,
      KEEP_PIECE_SIZE * ARENA_SCALE,
      KEEP_PIECE_SIZE * ARENA_SCALE
    );
  }
}

export function drawArenaCrashLayer(
  ctx: CanvasRenderingContext2D,
  assets: ArenaAssetsCache,
  layout: MapSideLayout,
  layer: 'back' | 'flank' | 'front',
  nowMs: number
): void {
  CRASH_PIECE_PLACEMENTS.forEach((cp, idx) => {
    if (cp.layer !== layer) return;
    const frames = assets.crashPieceFramesByLayout[layout][cp.id];
    const fIdx = (Math.floor(nowMs / 155) + idx * 3) % 8;
    const pieceCanvas = frames?.[fIdx] ?? frames?.[0];
    if (!pieceCanvas) return;
    const cpDrawX =
      layout === 'machines_west' ? BATTLEFIELD_MIRROR_SUM - cp.x - CRASH_PIECE_SIZE : cp.x;
    ctx.drawImage(
      pieceCanvas,
      cpDrawX * ARENA_SCALE,
      cp.y * ARENA_SCALE,
      CRASH_PIECE_SIZE * ARENA_SCALE,
      CRASH_PIECE_SIZE * ARENA_SCALE
    );
  });
}

export function drawArenaTimePortal(
  ctx: CanvasRenderingContext2D,
  assets: ArenaAssetsCache,
  layout: MapSideLayout,
  portalMode: PortalAnimMode,
  portalFrameIdx: number
): void {
  const frame =
    assets.portalFramesByLayout[layout][portalMode][
      ((portalFrameIdx % PORTAL_FRAMES) + PORTAL_FRAMES) % PORTAL_FRAMES
    ];
  if (!frame) return;
  const portalDrawX =
    (layout === 'machines_west'
      ? BATTLEFIELD_MIRROR_SUM - PORTAL_PLACEMENT.x - PORTAL_FRAME_SIZE
      : PORTAL_PLACEMENT.x) * ARENA_SCALE;
  ctx.drawImage(
    frame,
    portalDrawX,
    PORTAL_PLACEMENT.y * ARENA_SCALE,
    PORTAL_FRAME_SIZE * ARENA_SCALE,
    PORTAL_FRAME_SIZE * ARENA_SCALE
  );
}

export function drawArenaTimePortalCanvas(
  ctx: CanvasRenderingContext2D,
  layout: MapSideLayout,
  frame: HTMLCanvasElement
): void {
  const portalDrawX =
    (layout === 'machines_west'
      ? BATTLEFIELD_MIRROR_SUM - PORTAL_PLACEMENT.x - PORTAL_FRAME_SIZE
      : PORTAL_PLACEMENT.x) * ARENA_SCALE;
  ctx.drawImage(
    frame,
    portalDrawX,
    PORTAL_PLACEMENT.y * ARENA_SCALE,
    PORTAL_FRAME_SIZE * ARENA_SCALE,
    PORTAL_FRAME_SIZE * ARENA_SCALE
  );
}
