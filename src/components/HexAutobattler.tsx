import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  FastForward,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Swords,
  Trash2,
  Trophy,
} from 'lucide-react';
import { DIRECTION_MAP, Direction8, vectorToDirection8 } from '../engine/directions';
import {
  AnimState,
  BATTLER_UNITS,
  UNIT_FACTIONS,
  UnitDef,
  drawBarrierBreakCanvas,
  drawBlueBarrierBubble,
  drawRedBarrierBreakCanvas,
  drawRedBarrierBubble,
  getUnitAnimFrameCount,
} from '../engine/directionalSprites';
import { getAssassinStealthAuraSprite } from '../engine/assassinSprites';
import { getArcherSuperBowTipOffset } from '../engine/archerSprites';
import { getExeVanishGhostSprite } from '../engine/exeSprites';
import { drawStandaloneMachineUfo } from '../engine/machineUfo';
import { drawRzrBodyMask } from '../engine/rzrSprites';
import { getZ4pSuperTipOffset } from '../engine/z4pSprites';
import {
  drawArcherRapidWispSprites,
  drawBarbarianRageFlameSprites,
} from '../engine/spriteVfx';
import {
  BOARD_EFFECT_BLUEPRINT,
  drawArcherLightningArrowsBoardEffect,
  drawAssassinShadowSlashBoardEffect,
  drawBarbarianWhirlwindBoardEffect,
  drawExeCyberSlashBoardEffect,
  drawFallingGlacierSprite,
  drawFireballSpreadBoardEffect,
  drawGlacierImpactBoardEffect,
  drawRzrSawstormBoardEffect,
  drawStriderPlasmaVolleyBoardEffect,
  drawZ4pCasterSignalBeam,
  drawZ4pChainLightningBoardEffect,
  drawZ4pSkyPillarExtension,
  drawZ4pThunderSignalBoardEffect,
  getFireballSpreadHexes,
  maskBoardEffectBehindBody,
} from '../engine/boardEffects';
import {
  CALLOUT_TIP_ANCHOR,
  drawAngryCalloutEffect,
  drawTauntedCalloutEffect,
} from '../engine/calloutEffects';
import {
  drawFrozenStatusSprites,
  drawParalyzedStatusSprites,
} from '../engine/statusEffects';
import {
  HexCoord,
  findEmptyHexBehindTarget,
  findHexPath,
  getHexPolygonPoints,
  hexDistance,
  hexEquals,
  hexKey,
} from '../engine/hexMath';
import {
  BATTLEFIELD_H,
  BATTLEFIELD_MIRROR_SUM,
  BATTLEFIELD_ORIGIN_X,
  BATTLEFIELD_ORIGIN_Y,
  BATTLEFIELD_W,
  MapSideLayout,
  makeBattlefieldOuterTerrainCanvas,
  mirrorCanvasHorizontal,
} from '../engine/battlefieldOuterTerrain';
import { ENV_ASHEN_CLEARING_TILES } from '../engine/ashenClearingTiles';
import {
  GatehouseAnimMode,
  KEEP_PIECE_SIZE,
  KeepJointOpenings,
  drawGatehouseStateCanvas,
  drawKeepPieceForBoard,
} from '../engine/castleKeepPieces';
import { ENV_CASTLE_TILES, ENV_TILE_SIZE } from '../engine/environmentTiles';
import { ENV_HEX_OVERLAY_TILES } from '../engine/hexOverlayTiles';
import {
  CRASH_PIECE_SIZE,
  ENV_CRASH_PIECES,
  drawCrashPieceForBoard,
} from '../engine/robotCrashPieces';
import {
  createArenaAmbienceState,
  drawArenaAmbientParticles,
  drawArenaEasterEggCritters,
  drawOuterWreckFlickerLights,
  stepArenaAmbience,
} from '../engine/battlefieldAmbience';
import { ENV_CRASH_SITE_TILES } from '../engine/robotCrashSiteTiles';
import {
  PORTAL_FRAME_SIZE,
  PORTAL_FRAMES,
  PortalAnimMode,
  drawTimePortalStateFrameCanvas,
} from '../engine/timePortalSprite';
import { SPRITE_SIZE, ScaledPixelGrid } from '../engine/pixel';
import { DirectCanvas } from './SpriteCanvas';

const BOARD_COLS = 10;
const BOARD_ROWS = 7;
const ARENA_SCALE = 2;
const PITCH_X = 36;
const PITCH_Y = 31;
const HEX_RADIUS = (PITCH_X * ARENA_SCALE) / Math.sqrt(3); // ~41.57px matching 48x48 tiles at 2x
const CANVAS_W = BATTLEFIELD_W * ARENA_SCALE; // 1232
const CANVAS_H = BATTLEFIELD_H * ARENA_SCALE; // 700
const UNIT_SPRITE_SCALE = 0.72;
const UNIT_ANCHOR_Y = 0.65;

const KEEP_WALL_PLACEMENTS: Array<{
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

const CRASH_PIECE_PLACEMENTS: Array<{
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

const PORTAL_PLACEMENT = { x: 475, y: 108 };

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

function getBattlefieldTileId(col: number, row: number): string {
  if (col === 0) {
    return row === 0 ? 'edge_north_wall' : row === 6 ? 'edge_south_step' : 'edge_west_flank';
  }
  if (col === 1) {
    return row === 0
      ? 'edge_north_wall'
      : CASTLE_CENTER_POOL[(row * 3 + col) % CASTLE_CENTER_POOL.length];
  }
  if (col === 2) {
    return row % 2 === 0 ? 'fade_ash_25' : 'fade_ash_50';
  }
  if (col >= 3 && col <= 6) {
    return ASH_POOL[(row * 5 + col * 2) % ASH_POOL.length];
  }
  if (col === 7) {
    return row % 2 === 0 ? 'crash_fade_ash_50' : 'crash_fade_ash_25';
  }
  if (col === 8) {
    return row === 0
      ? 'crash_edge_north_wall'
      : CRASH_CENTER_POOL[(row * 3 + col) % CRASH_CENTER_POOL.length];
  }
  return row === 0
    ? 'crash_edge_north_wall'
    : row === 6
      ? 'crash_edge_south_step'
      : 'crash_edge_east_flank';
}

function buildHexBoard(): HexCoord[] {
  const hexes: HexCoord[] = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    const rOffset = Math.floor(r / 2);
    for (let col = 0; col < BOARD_COLS; col++) {
      hexes.push({ q: col - rOffset, r });
    }
  }
  return hexes;
}

const ALL_HEXES = buildHexBoard();
const VALID_HEX_SET = new Set(ALL_HEXES.map(hexKey));

function isValidBoardHex(h: HexCoord): boolean {
  return VALID_HEX_SET.has(hexKey(h));
}

function getHexCol(h: HexCoord): number {
  return h.q + Math.floor(h.r / 2);
}

function mirrorHexCol(h: HexCoord): HexCoord {
  const mirroredCol = BOARD_COLS - 1 - getHexCol(h);
  return { q: mirroredCol - Math.floor(h.r / 2), r: h.r };
}

function arenaHexTileTopLeft(
  h: HexCoord,
  layout: MapSideLayout = 'castle_west'
): { x: number; y: number } {
  const col = getHexCol(h);
  const stdX = BATTLEFIELD_ORIGIN_X + col * PITCH_X + (h.r % 2 === 1 ? PITCH_X / 2 : 0);
  const x =
    layout === 'machines_west' ? BATTLEFIELD_MIRROR_SUM - stdX - ENV_TILE_SIZE : stdX;
  return {
    x: x * ARENA_SCALE,
    y: (BATTLEFIELD_ORIGIN_Y + h.r * PITCH_Y) * ARENA_SCALE,
  };
}

function arenaHexToPixel(
  h: HexCoord,
  layout: MapSideLayout = 'castle_west'
): { x: number; y: number } {
  const tl = arenaHexTileTopLeft(h, layout);
  return {
    x: tl.x + (ENV_TILE_SIZE * ARENA_SCALE) / 2,
    y: tl.y + (ENV_TILE_SIZE * ARENA_SCALE) / 2,
  };
}

function arenaPixelToHex(
  px: number,
  py: number,
  layout: MapSideLayout = 'castle_west'
): HexCoord | null {
  let best: HexCoord | null = null;
  let bestDist = Infinity;
  for (const h of ALL_HEXES) {
    const c = arenaHexToPixel(h, layout);
    const d = Math.hypot(px - c.x, py - c.y);
    if (d < bestDist) {
      bestDist = d;
      best = h;
    }
  }
  return bestDist <= HEX_RADIUS * 1.05 ? best : null;
}

function arenaHexFacing(
  from: HexCoord,
  to: HexCoord,
  layout: MapSideLayout = 'castle_west'
): Direction8 {
  const p1 = arenaHexToPixel(from, layout);
  const p2 = arenaHexToPixel(to, layout);
  return vectorToDirection8(p2.x - p1.x, p2.y - p1.y);
}

function isPlayerZone(h: HexCoord, layout: MapSideLayout = 'castle_west'): boolean {
  const col = getHexCol(h);
  return isValidBoardHex(h) && (layout === 'castle_west' ? col >= 0 && col <= 2 : col >= 7 && col <= 9);
}

function isNeutralZone(h: HexCoord): boolean {
  const col = getHexCol(h);
  return isValidBoardHex(h) && col >= 3 && col <= 6;
}

function isEnemyZone(h: HexCoord, layout: MapSideLayout = 'castle_west'): boolean {
  const col = getHexCol(h);
  return isValidBoardHex(h) && (layout === 'castle_west' ? col >= 7 && col <= 9 : col >= 0 && col <= 2);
}

function isLegalPlacementHex(h: HexCoord, layout: MapSideLayout = 'castle_west'): boolean {
  return isPlayerZone(h, layout) || isEnemyZone(h, layout);
}

function getSpawnOrigins(layout: MapSideLayout): {
  gateX: number;
  gateY: number;
  portalX: number;
  portalY: number;
} {
  const gateNativeX = layout === 'castle_west' ? 58 : BATTLEFIELD_MIRROR_SUM - 1 - 58;
  const portalStdCenterX = PORTAL_PLACEMENT.x + 55;
  const portalNativeX =
    layout === 'castle_west'
      ? portalStdCenterX
      : BATTLEFIELD_MIRROR_SUM - 1 - portalStdCenterX;
  return {
    gateX: gateNativeX * ARENA_SCALE,
    gateY: 180 * ARENA_SCALE,
    portalX: portalNativeX * ARENA_SCALE,
    portalY: 170 * ARENA_SCALE,
  };
}

type Phase = 'PREP' | 'COMBAT' | 'VICTORY' | 'DEFEAT';

interface PlacedUnit {
  uid: string;
  def: UnitDef;
  team: 'player' | 'enemy';
  hex: HexCoord;
}

const FLOATING_UNIT_IDS = new Set(['mage', 'rzr', 'exe', 'z4p']);
function isFloatingUnit(unitId: string): boolean {
  return FLOATING_UNIT_IDS.has(unitId);
}

interface CombatUnit extends PlacedUnit {
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  mana: number;
  maxMana: number;
  visualX: number;
  visualY: number;
  facing: Direction8;
  animState: AnimState;
  animFrame: number;
  animTimer: number;
  atkCooldown: number;
  deathDone: boolean;
  deathRemnantTimer: number;
  barrierBreakTimer: number;
  rageActive: boolean;
  angryCalloutTimer: number;
  wispTimer: number;
  provokeCooldown: number;
  provokedThisCast: boolean;
  aegisSlamPending: boolean;
  vanishCooldown: number;
  vanishActiveTimer: number;
  stealthEmpowered: boolean;
  shadowTeleportPending: boolean;
  shadowSlashPending: boolean;
  shadowSlashTargetUid: string | null;
  rapidStacks: number;
  arrowShotPending: boolean;
  arrowTargetUid: string | null;
  triVolleyPending: boolean;
  triVolleyTargetUid: string | null;
  fireBoltPending: boolean;
  fireBoltTargetUid: string | null;
  glacialNovaPending: boolean;
  glacialNovaTargetUid: string | null;
  tauntedByUid: string | null;
  tauntTimer: number;
  frozenTimer: number;
  paralyzedTimer: number;
  rzrFrenzyTimer: number;
  rzrHealDone: boolean;
  rzrSlamPending: boolean;
  exeOriginHex: HexCoord | null;
  exeAttackTargetUid: string | null;
  exeHitDone: boolean;
  z4pBolt1Pending: boolean;
  z4pBolt2Pending: boolean;
  z4pTargetUid: string | null;
  z4pThunderPending: boolean;
  z4pThunderTargetUid: string | null;
  glideFromX?: number;
  glideFromY?: number;
  glideElapsed?: number;
  glideDuration?: number;
  glideLiftY?: number;
  hoverTrailTimer?: number;
  alive: boolean;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface RangedProjectile {
  x: number;
  y: number;
  startX: number;
  startY: number;
  vx: number;
  vy: number;
  targetUid: string;
  dmg: number;
  life: number;
  color: string;
  isArrow?: boolean;
  isPlasmaLaser?: boolean;
  isFireBolt?: boolean;
  isLightningBolt?: boolean;
  piercing?: boolean;
  team?: 'player' | 'enemy';
  hitUids?: string[];
}

interface SlashSwipeEffect {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FlameWispParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  groundDust?: boolean;
}

interface HexPulseWave {
  originHex: HexCoord;
  age: number;
  duration: number;
  maxRing: number;
  color?: 'blue' | 'red' | 'orange';
}

interface BoardEffectInstance {
  kind: 'fireball' | 'glacier' | 'exe_bsod' | 'chain_lightning' | 'thunder_signal';
  x: number;
  y: number;
  dir: Direction8;
  tier: 1 | 2 | 3;
  frame: number;
  timer: number;
}

interface BattleIntroUnitSchedule {
  uid: string;
  source: 'portal' | 'gate';
  originX: number;
  originY: number;
  targetX: number;
  targetY: number;
  startTime: number;
  travelDur: number;
  landed: boolean;
}

interface BattleIntroState {
  elapsed: number;
  openDur: number;
  closeStart: number;
  closeDur: number;
  totalDur: number;
  sparkTimer: number;
  schedules: Map<string, BattleIntroUnitSchedule>;
}

interface PortalIdleState {
  mode: 'dormant' | 'misfire' | 'him_eyes';
  frame: number;
  timer: number;
  nextEventIn: number;
  himCooldown: number;
  misfireCount: number;
}

interface DeathSoulEffect {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  seed: number;
}

interface DeathScrapPiece {
  kind: 'gear' | 'plate' | 'bolt' | 'coil';
  x: number;
  y: number;
  vx: number;
  vy: number;
  groundY: number;
  bounced: boolean;
  angle: number;
  spin: number;
  age: number;
  maxAge: number;
}

function generateEnemyWave(
  wave: number,
  layout: MapSideLayout = 'castle_west'
): PlacedUnit[] {
  const count = Math.min(4, 1 + Math.floor((wave + 1) / 2));
  const enemyHexes = ALL_HEXES.filter((h) => isEnemyZone(h, layout));
  const shuffledHexes = [...enemyHexes].sort(() => Math.random() - 0.5);

  const enemies: PlacedUnit[] = [];
  const playableDefs = BATTLER_UNITS.filter((u) => u.faction !== 'NPC');
  for (let i = 0; i < count; i++) {
    const def = playableDefs[i % playableDefs.length];
    enemies.push({
      uid: `enemy_${wave}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      def,
      team: 'enemy',
      hex: shuffledHexes[i],
    });
  }
  return enemies;
}

const combatSpriteCache = new Map<string, HTMLCanvasElement>();
function getCombatSprite(
  def: UnitDef,
  dir: Direction8,
  state: AnimState,
  frame: number,
  hasShield = false,
  hideCarryUfo = false,
  rapidStacks = 0
): HTMLCanvasElement {
  const f = frame % getUnitAnimFrameCount(def, state);
  const key = `${def.id}_${dir}_${state}_${f}${hasShield ? '_sh' : ''}${hideCarryUfo ? '_noufo' : ''}${rapidStacks ? `_r${rapidStacks}` : ''}`;
  const cached = combatSpriteCache.get(key);
  if (cached) return cached;
  const opts =
    hasShield || hideCarryUfo || rapidStacks > 0
      ? {
          ...(hasShield ? { hasShield: true } : {}),
          ...(hideCarryUfo ? { hideCarryUfo: true } : {}),
          ...(rapidStacks > 0 ? { rapidStacks } : {}),
        }
      : undefined;
  const c = def.drawFn(dir, state, f, opts);
  combatSpriteCache.set(key, c);
  return c;
}

const barrierBubbleFrames = [0, 1].map((tick) => {
  const g = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  drawBlueBarrierBubble(g, 16, 16, 13, 14, tick);
  return g.toCanvas();
});
const barrierBreakSprite = drawBarrierBreakCanvas(SPRITE_SIZE, SPRITE_SIZE);

const redBarrierBubbleFrames = [0, 1].map((tick) => {
  const g = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  drawRedBarrierBubble(g, 16, 16, 13, 14, tick);
  return g.toCanvas();
});
const redBarrierBreakSprite = drawRedBarrierBreakCanvas(SPRITE_SIZE, SPRITE_SIZE);

export const HexAutobattler: React.FC = () => {
  const [recruitUnitId, setRecruitUnitId] = useState<string>(BATTLER_UNITS[0].id);
  const recruitUnit = useMemo(
    () => BATTLER_UNITS.find((u) => u.id === recruitUnitId) ?? BATTLER_UNITS[0],
    [recruitUnitId]
  );
  const knightUnit = BATTLER_UNITS[0];
  const assassinUnit = BATTLER_UNITS.find((u) => u.id === 'assassin') ?? BATTLER_UNITS[0];

  const [phase, setPhase] = useState<Phase>('PREP');
  const [showResultOverlay, setShowResultOverlay] = useState(false);
  const [wave, setWave] = useState(1);
  const [placeTeam, setPlaceTeam] = useState<'player' | 'enemy'>('player');
  const [speedMult, setSpeedMult] = useState<1 | 2>(1);
  const [mapLayout, setMapLayout] = useState<MapSideLayout>('castle_west');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [battleLog, setBattleLog] = useState<string>(
    'Place units on Green or Red side with no limit (grey zone is illegal), then start battle.'
  );

  const [playerUnits, setPlayerUnits] = useState<PlacedUnit[]>(() => [
    { uid: 'p_init_1', def: knightUnit, team: 'player', hex: { q: 1, r: 2 } },
    { uid: 'p_init_2', def: assassinUnit, team: 'player', hex: { q: -1, r: 4 } },
  ]);
  const [enemyUnits, setEnemyUnits] = useState<PlacedUnit[]>(() =>
    generateEnemyWave(1, 'castle_west')
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const combatUnitsRef = useRef<CombatUnit[]>([]);
  const introRef = useRef<BattleIntroState | null>(null);
  const portalIdleRef = useRef<PortalIdleState>({
    mode: 'dormant',
    frame: 0,
    timer: 0,
    nextEventIn: 2.8,
    himCooldown: 10,
    misfireCount: 0,
  });
  const floatersRef = useRef<FloatingText[]>([]);
  const projectilesRef = useRef<RangedProjectile[]>([]);
  const swipesRef = useRef<SlashSwipeEffect[]>([]);
  const wispsRef = useRef<FlameWispParticle[]>([]);
  const deathSoulsRef = useRef<DeathSoulEffect[]>([]);
  const deathScrapsRef = useRef<DeathScrapPiece[]>([]);
  const hexPulsesRef = useRef<HexPulseWave[]>([]);
  const boardEffectsRef = useRef<BoardEffectInstance[]>([]);
  const ambienceRef = useRef(createArenaAmbienceState('castle_west'));
  const phaseRef = useRef<Phase>(phase);
  const speedRef = useRef<1 | 2>(speedMult);
  const mapLayoutRef = useRef<MapSideLayout>(mapLayout);
  const prepAnimFrameRef = useRef(0);
  const dragRef = useRef<{
    uid: string;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: boolean;
    animState: 'lift' | 'float';
    frame: number;
    timer: number;
    hoverHex: HexCoord | null;
    isMachine: boolean;
    unitX: number;
    unitY: number;
    ufoX: number;
    ufoY: number;
    ufoTilt: number;
    ufoPropFrame: number;
    ufoPropTimer: number;
  } | null>(null);
  const dropAnimsRef = useRef<Map<string, { frame: number; timer: number }>>(new Map());
  const hoverHexRef = useRef<HexCoord | null>(null);

  useEffect(() => {
    if (phase !== 'VICTORY' && phase !== 'DEFEAT') {
      setShowResultOverlay(false);
      return;
    }
    setShowResultOverlay(false);
    const id = window.setTimeout(() => {
      setShowResultOverlay(true);
    }, 1500);
    return () => window.clearTimeout(id);
  }, [phase]);

  const arenaAssets = useMemo(() => {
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

    const keepFramesByLayout: Record<
      MapSideLayout,
      Array<(typeof KEEP_WALL_PLACEMENTS)[number] & { drawX: number; frames: HTMLCanvasElement[] }>
    > = {
      castle_west: [],
      machines_west: [],
    };
    const gatehouseFramesByLayout: Record<
      MapSideLayout,
      Record<GatehouseAnimMode, HTMLCanvasElement[]>
    > = {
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
      gatehouseFramesByLayout.machines_west[mode] = gatehouseFramesByLayout.castle_west[mode].map(
        (c) => mirrorCanvasHorizontal(c)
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
    const portalFramesByLayout: Record<
      MapSideLayout,
      Record<PortalAnimMode, HTMLCanvasElement[]>
    > = {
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

    return {
      outerTerrainByLayout,
      tilesByLayout,
      overlays,
      keepFramesByLayout,
      gatehouseFramesByLayout,
      crashPieceFramesByLayout,
      portalFramesByLayout,
    };
  }, []);

  phaseRef.current = phase;
  speedRef.current = speedMult;
  mapLayoutRef.current = mapLayout;

  const selectedUnit = useMemo(
    () =>
      playerUnits.find((u) => u.uid === selectedUid) ??
      enemyUnits.find((u) => u.uid === selectedUid) ??
      null,
    [playerUnits, enemyUnits, selectedUid]
  );

  useEffect(() => {
    if (phase !== 'PREP') return;
    const t = window.setInterval(() => {
      prepAnimFrameRef.current = (prepAnimFrameRef.current + 1) % 8;
    }, 140);
    return () => window.clearInterval(t);
  }, [phase]);

  const handleToggleMapLayout = () => {
    if (phase !== 'PREP') return;
    const nextLayout: MapSideLayout =
      mapLayout === 'castle_west' ? 'machines_west' : 'castle_west';
    setMapLayout(nextLayout);
    setPlayerUnits((prev) => prev.map((u) => ({ ...u, hex: mirrorHexCol(u.hex) })));
    setEnemyUnits((prev) => prev.map((u) => ({ ...u, hex: mirrorHexCol(u.hex) })));
    dragRef.current = null;
    dropAnimsRef.current.clear();
    ambienceRef.current = createArenaAmbienceState(nextLayout);
    setBattleLog(
      nextLayout === 'machines_west'
        ? 'Flipped battlefield: Machines & Time Portal on West, Castle Keep on East.'
        : 'Standard battlefield: Castle Keep on West, Machines & Time Portal on East.'
    );
  };

  const handlePlaceUnit = () => {
    if (phase !== 'PREP') return;

    const occupied = new Set([
      ...playerUnits.map((u) => hexKey(u.hex)),
      ...enemyUnits.map((u) => hexKey(u.hex)),
    ]);

    const preferredCheck =
      placeTeam === 'player'
        ? (h: HexCoord) => isPlayerZone(h, mapLayout)
        : (h: HexCoord) => isEnemyZone(h, mapLayout);
    const zoneHexes = ALL_HEXES.filter(preferredCheck);
    const freeHex =
      zoneHexes.find((h) => !occupied.has(hexKey(h))) ??
      zoneHexes[(placeTeam === 'player' ? playerUnits.length : enemyUnits.length) % zoneHexes.length];

    const newUnit: PlacedUnit = {
      uid: `${placeTeam === 'player' ? 'p' : 'e'}_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 6)}`,
      def: recruitUnit,
      team: placeTeam,
      hex: freeHex,
    };

    if (placeTeam === 'player') {
      setPlayerUnits((prev) => [...prev, newUnit]);
    } else {
      setEnemyUnits((prev) => [...prev, newUnit]);
    }
    setSelectedUid(newUnit.uid);
    setBattleLog(
      `Placed ${recruitUnit.name} on ${placeTeam === 'player' ? 'Green' : 'Red'} side (${freeHex.q}, ${freeHex.r}).`
    );
  };

  const handleRemoveSelected = () => {
    if (phase !== 'PREP' || !selectedUnit) return;
    if (selectedUnit.team === 'player') {
      setPlayerUnits((prev) => prev.filter((u) => u.uid !== selectedUnit.uid));
    } else {
      setEnemyUnits((prev) => prev.filter((u) => u.uid !== selectedUnit.uid));
    }
    setBattleLog(
      `Removed ${selectedUnit.def.name} from ${selectedUnit.team === 'player' ? 'Green' : 'Red'} side.`
    );
    setSelectedUid(null);
  };

  const resetPortalIdle = () => {
    portalIdleRef.current = {
      mode: 'dormant',
      frame: 0,
      timer: 0,
      nextEventIn: 2.2 + Math.random() * 1.8,
      himCooldown: 11,
      misfireCount: 0,
    };
  };

  const handleClearAll = () => {
    setPlayerUnits([]);
    setEnemyUnits([]);
    setSelectedUid(null);
    dragRef.current = null;
    dropAnimsRef.current.clear();
    introRef.current = null;
    resetPortalIdle();
    combatUnitsRef.current = [];
    floatersRef.current = [];
    projectilesRef.current = [];
    swipesRef.current = [];
    wispsRef.current = [];
    deathSoulsRef.current = [];
    deathScrapsRef.current = [];
    hexPulsesRef.current = [];
    boardEffectsRef.current = [];
    setPhase('PREP');
    setBattleLog('Cleared all units from the arena.');
  };

  const handleStartBattle = () => {
    if (phase !== 'PREP') return;
    if (playerUnits.length === 0 || enemyUnits.length === 0) {
      setBattleLog('Place at least 1 unit on both Green and Red sides before starting battle.');
      return;
    }

    const layout = mapLayout;
    const { gateX, gateY, portalX, portalY } = getSpawnOrigins(layout);

    const toCombatUnit = (u: PlacedUnit): CombatUnit => {
      const pt = arenaHexToPixel(u.hex, layout);
      const waveScale = u.team === 'enemy' ? 0.9 + (wave - 1) * 0.12 : 1;
      const maxHp = Math.round(u.def.maxHp * waveScale);
      const isBarbarian = u.def.id === 'barbarian';
      const isRzr = u.def.id === 'rzr';
      const isKnight = u.def.id === 'knight';
      const isE403 = u.def.id === 'e403';
      const isAssassin = u.def.id === 'assassin';
      return {
        ...u,
        hp: maxHp,
        maxHp,
        shield: 0,
        maxShield: 260,
        mana: 20,
        maxMana: u.def.maxMana,
        visualX: pt.x,
        visualY: pt.y,
        facing: u.team === 'enemy' || isEnemyZone(u.hex, layout) ? 'SW' : 'SE',
        animState: isBarbarian || isRzr || isKnight || isE403 || isAssassin ? 'passive' : 'idle',
        animFrame: 0,
        animTimer: 0,
        atkCooldown:
          isBarbarian || isRzr || isKnight || isE403
            ? 0.95
            : isAssassin
            ? 0.72
            : 0.25 + Math.random() * 0.25,
        deathDone: false,
        deathRemnantTimer: 0.5,
        barrierBreakTimer: 0,
        rageActive: false,
        angryCalloutTimer: 0,
        wispTimer: 0,
        provokeCooldown: 6.5,
        provokedThisCast: false,
        aegisSlamPending: false,
        vanishCooldown: 6.0,
        vanishActiveTimer: isAssassin ? 1.8 : 0,
        stealthEmpowered: isAssassin,
        shadowTeleportPending: false,
        shadowSlashPending: false,
        shadowSlashTargetUid: null,
        rapidStacks: u.def.id === 'archer' ? 1 : 0,
        arrowShotPending: false,
        arrowTargetUid: null,
        triVolleyPending: false,
        triVolleyTargetUid: null,
        fireBoltPending: false,
        fireBoltTargetUid: null,
        glacialNovaPending: false,
        glacialNovaTargetUid: null,
        tauntedByUid: null,
        tauntTimer: 0,
        frozenTimer: 0,
        paralyzedTimer: 0,
        rzrFrenzyTimer: 0,
        rzrHealDone: false,
        rzrSlamPending: false,
        exeOriginHex: null,
        exeAttackTargetUid: null,
        exeHitDone: false,
        z4pBolt1Pending: false,
        z4pBolt2Pending: false,
        z4pTargetUid: null,
        z4pThunderPending: false,
        z4pThunderTargetUid: null,
        alive: true,
      };
    };

    const allCombatUnits = [
      ...playerUnits.map(toCombatUnit),
      ...enemyUnits.map(toCombatUnit),
    ];

    const schedules = new Map<string, BattleIntroUnitSchedule>();
    const castleUnits = allCombatUnits.filter((u) =>
      layout === 'castle_west' ? u.team === 'player' : u.team === 'enemy'
    );
    const portalUnits = allCombatUnits.filter((u) =>
      layout === 'castle_west' ? u.team === 'enemy' : u.team === 'player'
    );

    // Front-most hexes emerge first so squads fan naturally from gate/portal to their tiles
    castleUnits.sort((a, b) =>
      layout === 'castle_west' ? b.visualX - a.visualX : a.visualX - b.visualX
    );
    portalUnits.sort((a, b) =>
      layout === 'castle_west' ? a.visualX - b.visualX : b.visualX - a.visualX
    );

    const openDur = 0.64;
    const stagger = 0.14;
    const travelDur = 0.42;

    castleUnits.forEach((u, idx) => {
      const targetX = u.visualX;
      const targetY = u.visualY;
      u.visualX = gateX;
      u.visualY = gateY;
      schedules.set(u.uid, {
        uid: u.uid,
        source: 'gate',
        originX: gateX,
        originY: gateY,
        targetX,
        targetY,
        startTime: openDur + idx * stagger,
        travelDur,
        landed: false,
      });
    });

    portalUnits.forEach((u, idx) => {
      const targetX = u.visualX;
      const targetY = u.visualY;
      u.visualX = portalX;
      u.visualY = portalY;
      schedules.set(u.uid, {
        uid: u.uid,
        source: 'portal',
        originX: portalX,
        originY: portalY,
        targetX,
        targetY,
        startTime: openDur + idx * stagger,
        travelDur,
        landed: false,
      });
    });

    const maxSideCount = Math.max(castleUnits.length, portalUnits.length, 1);
    const lastLandTime = openDur + (maxSideCount - 1) * stagger + travelDur;
    const closeStart = lastLandTime + 0.16;
    const closeDur = 0.64;

    introRef.current = {
      elapsed: 0,
      openDur,
      closeStart,
      closeDur,
      totalDur: closeStart + closeDur,
      sparkTimer: 0,
      schedules,
    };

    resetPortalIdle();
    combatUnitsRef.current = allCombatUnits;
    floatersRef.current = [];
    projectilesRef.current = [];
    swipesRef.current = [];
    wispsRef.current = [];
    deathSoulsRef.current = [];
    deathScrapsRef.current = [];
    hexPulsesRef.current = [];
    boardEffectsRef.current = [];
    setSelectedUid(null);
    setPhase('COMBAT');
    setBattleLog(`Wave ${wave} — Castle Gate opens & Time Portal deploys squads!`);
  };

  const handleNextWave = () => {
    const nextW = wave + 1;
    setWave(nextW);
    setEnemyUnits(generateEnemyWave(nextW, mapLayout));
    introRef.current = null;
    resetPortalIdle();
    floatersRef.current = [];
    projectilesRef.current = [];
    swipesRef.current = [];
    wispsRef.current = [];
    deathSoulsRef.current = [];
    deathScrapsRef.current = [];
    hexPulsesRef.current = [];
    boardEffectsRef.current = [];
    setPhase('PREP');
    setBattleLog(`Wave ${nextW} Prep — place or arrange Green & Red squads.`);
  };

  const handleRetryWave = () => {
    introRef.current = null;
    resetPortalIdle();
    floatersRef.current = [];
    projectilesRef.current = [];
    swipesRef.current = [];
    wispsRef.current = [];
    deathSoulsRef.current = [];
    deathScrapsRef.current = [];
    hexPulsesRef.current = [];
    boardEffectsRef.current = [];
    setPhase('PREP');
    setBattleLog(`Regrouped for Wave ${wave}.`);
  };

  const handleResetRun = () => {
    setWave(1);
    const h1: HexCoord = { q: 1, r: 2 };
    const h2: HexCoord = { q: -1, r: 4 };
    setPlayerUnits([
      {
        uid: 'p_init_1',
        def: knightUnit,
        team: 'player',
        hex: mapLayout === 'machines_west' ? mirrorHexCol(h1) : h1,
      },
      {
        uid: 'p_init_2',
        def: assassinUnit,
        team: 'player',
        hex: mapLayout === 'machines_west' ? mirrorHexCol(h2) : h2,
      },
    ]);
    setEnemyUnits(generateEnemyWave(1, mapLayout));
    introRef.current = null;
    resetPortalIdle();
    floatersRef.current = [];
    projectilesRef.current = [];
    swipesRef.current = [];
    wispsRef.current = [];
    deathSoulsRef.current = [];
    deathScrapsRef.current = [];
    hexPulsesRef.current = [];
    boardEffectsRef.current = [];
    setSelectedUid(null);
    setPhase('PREP');
    setBattleLog('New arena session ready.');
  };

  const applyDamage = useCallback(
    (
      target: CombatUnit,
      rawDmg: number,
      _attacker?: CombatUnit,
      _opts?: { isRanged?: boolean; originX?: number; originY?: number }
    ) => {
      if (!target.alive) return;
      // Shadow Assassin Vanish stealth gives high evasion while flickering in stealth
      if (target.def.id === 'assassin' && target.vanishActiveTimer > 0 && Math.random() < 0.45) {
        floatersRef.current.push({
          x: target.visualX,
          y: target.visualY - 26,
          text: 'VANISHED',
          color: '#60a5fa',
          life: 0.65,
        });
        return;
      }
      const mitigation = 100 / (100 + target.def.armor);
      let dmg = Math.max(10, Math.round(rawDmg * mitigation));

      if (target.shield > 0) {
        const absorbed = Math.min(target.shield, dmg);
        target.shield -= absorbed;
        dmg -= absorbed;

        const isRedBarrier = target.def.id === 'e403';
        floatersRef.current.push({
          x: target.visualX + (Math.random() - 0.5) * 12,
          y: target.visualY - 26,
          text: `BLOCKED ${absorbed}`,
          color: isRedBarrier ? '#f87171' : '#38bdf8',
          life: 0.65,
        });

        if (target.shield <= 0) {
          target.barrierBreakTimer = 0.45;
          floatersRef.current.push({
            x: target.visualX,
            y: target.visualY - 38,
            text: 'BARRIER BROKEN!',
            color: isRedBarrier ? '#fca5a5' : '#7dd3fc',
            life: 0.9,
          });
        }
      }

      if (dmg > 0) {
        target.hp = Math.max(0, target.hp - dmg);
        target.mana = Math.min(target.maxMana, target.mana + 12);

        // Trigger HIT animation (with frames 2-3 white flash) if not mid-super/passive
        if (target.hp > 0 && target.animState !== 'super' && target.animState !== 'passive') {
          target.animState = 'hit';
          target.animFrame = 0;
          target.animTimer = 0;
        }

        floatersRef.current.push({
          x: target.visualX + (Math.random() - 0.5) * 14,
          y: target.visualY - 22,
          text: `-${dmg}`,
          color: '#f87171',
          life: 0.75,
        });

        if (target.hp <= 0) {
          target.alive = false;
          target.shield = 0;
          target.animState = 'death';
          target.animFrame = 0;
          target.animTimer = 0;

          if (target.def.faction === 'Humanity') {
            deathSoulsRef.current.push({
              x: target.visualX,
              y: target.visualY - 8,
              vx: (Math.random() - 0.5) * 10,
              vy: -36,
              age: 0,
              maxAge: 1.45,
              seed: Math.random() * 10,
            });
            const soulCols = ['#ffffff', '#e0f2fe', '#bae6fd', '#7dd3fc'];
            for (let k = 0; k < 6; k++) {
              wispsRef.current.push({
                x: target.visualX + (Math.random() - 0.5) * 14,
                y: target.visualY - 4 + (Math.random() - 0.5) * 8,
                vx: (Math.random() - 0.5) * 16,
                vy: -28 - Math.random() * 18,
                size: 2.3,
                life: 0.65 + Math.random() * 0.35,
                maxLife: 1.0,
                color: soulCols[k % soulCols.length],
              });
            }
          } else {
            const kinds: DeathScrapPiece['kind'][] = ['gear', 'plate', 'bolt', 'coil'];
            for (let k = 0; k < 10; k++) {
              const ang = (k / 10) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
              const spd = 48 + Math.random() * 58;
              deathScrapsRef.current.push({
                kind: kinds[k % kinds.length],
                x: target.visualX + (Math.random() - 0.5) * 8,
                y: target.visualY - 6 + (Math.random() - 0.5) * 6,
                vx: Math.cos(ang) * spd,
                vy: -65 - Math.random() * 75,
                groundY: target.visualY + 10 + Math.random() * 9,
                bounced: false,
                angle: Math.random() * Math.PI * 2,
                spin: (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 8),
                age: 0,
                maxAge: 1.35 + Math.random() * 0.45,
              });
            }
            for (let k = 0; k < 6; k++) {
              const ang = (k / 6) * Math.PI * 2;
              wispsRef.current.push({
                x: target.visualX + (Math.random() - 0.5) * 8,
                y: target.visualY - 8,
                vx: Math.cos(ang) * 46,
                vy: -24 + Math.sin(ang) * 20,
                size: 2.5,
                life: 0.35,
                maxLife: 0.35,
                color: k % 2 === 0 ? '#2EE6D0' : '#D97706',
              });
            }
          }
        }
      }
    },
    []
  );

  const fireTestRangedBolt = useCallback(
    (targetUnit?: CombatUnit, origin?: { x: number; y: number }) => {
      if (phaseRef.current !== 'COMBAT' || introRef.current) return;
      const alive = combatUnitsRef.current.filter((u) => u.alive);
      if (alive.length === 0) return;

      const target =
        targetUnit && targetUnit.alive
          ? targetUnit
          : alive.find((u) => u.team === 'player') ?? alive[0];
      const rad = (DIRECTION_MAP[target.facing].degrees * Math.PI) / 180;
      const startX =
        origin?.x ??
        Math.max(20, Math.min(CANVAS_W - 20, target.visualX + Math.cos(rad) * 185));
      const startY =
        origin?.y ??
        Math.max(20, Math.min(CANVAS_H - 20, target.visualY + Math.sin(rad) * 145));
      const dx = target.visualX - startX;
      const dy = target.visualY - 4 - startY;
      const dist = Math.hypot(dx, dy) || 1;
      const speed = 380;

      projectilesRef.current.push({
        x: startX,
        y: startY,
        startX,
        startY,
        vx: (dx / dist) * speed,
        vy: (dy / dist) * speed,
        targetUid: target.uid,
        dmg: 70,
        life: 1.5,
        color: '#fbbf24',
      });
    },
    []
  );

  const getBoardCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return { px: 0, py: 0 };
    const rect = c.getBoundingClientRect();
    return {
      px: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
      py: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
    };
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    if (phase === 'COMBAT') {
      if (introRef.current) return;
      const { px, py } = getBoardCoords(e);
      const alive = combatUnitsRef.current.filter((u) => u.alive);
      if (alive.length > 0) {
        let closest = alive[0];
        let bestD = Math.hypot(closest.visualX - px, closest.visualY - py);
        for (const u of alive) {
          const d = Math.hypot(u.visualX - px, u.visualY - py);
          if (d < bestD) {
            bestD = d;
            closest = u;
          }
        }
        fireTestRangedBolt(closest, bestD > 28 ? { x: px, y: py } : undefined);
      }
      return;
    }
    if (phase !== 'PREP') return;
    const layout = mapLayoutRef.current;
    const { px, py } = getBoardCoords(e);
    const clickedHex = arenaPixelToHex(px, py, layout);
    if (!clickedHex || !isLegalPlacementHex(clickedHex, layout)) {
      if (clickedHex && isNeutralZone(clickedHex) && selectedUid) {
        setBattleLog('Illegal placement: cannot place or move units onto the grey zone.');
      }
      setSelectedUid(null);
      return;
    }

    const clickedUnit =
      playerUnits.find((u) => hexEquals(u.hex, clickedHex)) ??
      enemyUnits.find((u) => hexEquals(u.hex, clickedHex));
    if (clickedUnit) {
      const unitPt = arenaHexToPixel(clickedUnit.hex, layout);
      dragRef.current = {
        uid: clickedUnit.uid,
        startX: px,
        startY: py,
        x: px,
        y: py,
        moved: false,
        animState: 'lift',
        frame: 0,
        timer: 0,
        hoverHex: clickedHex,
        isMachine: clickedUnit.def.faction === 'Machines',
        unitX: unitPt.x,
        unitY: unitPt.y,
        ufoX: unitPt.x,
        ufoY: unitPt.y - 42,
        ufoTilt: 0,
        ufoPropFrame: 0,
        ufoPropTimer: 0,
      };
      setSelectedUid(clickedUnit.uid);
    } else if (selectedUid) {
      const targetTeam: 'player' | 'enemy' = isEnemyZone(clickedHex, layout) ? 'enemy' : 'player';
      const moving =
        playerUnits.find((u) => u.uid === selectedUid) ??
        enemyUnits.find((u) => u.uid === selectedUid);
      if (moving) {
        const updated: PlacedUnit = { ...moving, hex: clickedHex, team: targetTeam };
        setPlayerUnits((prev) => {
          const filtered = prev.filter((u) => u.uid !== moving.uid);
          return targetTeam === 'player' ? [...filtered, updated] : filtered;
        });
        setEnemyUnits((prev) => {
          const filtered = prev.filter((u) => u.uid !== moving.uid);
          return targetTeam === 'enemy' ? [...filtered, updated] : filtered;
        });
        dropAnimsRef.current.set(selectedUid, { frame: 0, timer: 0 });
      }
      setSelectedUid(null);
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const layout = mapLayoutRef.current;
    const { px, py } = getBoardCoords(e);
    const h = arenaPixelToHex(px, py, layout);
    hoverHexRef.current = h;
    if (phase !== 'PREP' || !dragRef.current) return;
    const drag = dragRef.current;
    drag.x = px;
    drag.y = py;
    if (Math.hypot(px - drag.startX, py - drag.startY) > 3) {
      drag.moved = true;
    }
    drag.hoverHex = h && isLegalPlacementHex(h, layout) ? h : null;
  };

  const handleCanvasMouseUp = () => {
    if (phase !== 'PREP' || !dragRef.current) return;
    const layout = mapLayoutRef.current;
    const drag = dragRef.current;
    dragRef.current = null;

    if (!drag.moved) {
      return;
    }

    const targetHex = drag.hoverHex;
    if (targetHex && isLegalPlacementHex(targetHex, layout)) {
      const allPlaced = [...playerUnits, ...enemyUnits];
      const dragged = allPlaced.find((u) => u.uid === drag.uid);
      const occupant = allPlaced.find(
        (u) => u.uid !== drag.uid && hexEquals(u.hex, targetHex)
      );
      if (dragged) {
        const oldHex = dragged.hex;
        const draggedNewTeam: 'player' | 'enemy' = isEnemyZone(targetHex, layout)
          ? 'enemy'
          : 'player';
        const updatedDragged: PlacedUnit = {
          ...dragged,
          hex: targetHex,
          team: draggedNewTeam,
        };
        const occupantNewTeam: 'player' | 'enemy' | null = occupant
          ? isEnemyZone(oldHex, layout)
            ? 'enemy'
            : 'player'
          : null;
        const updatedOccupant: PlacedUnit | null =
          occupant && occupantNewTeam
            ? { ...occupant, hex: oldHex, team: occupantNewTeam }
            : null;

        const applyTeamUpdate = (targetTeam: 'player' | 'enemy') => (list: PlacedUnit[]) => {
          const next = list.filter(
            (u) => u.uid !== dragged.uid && (!occupant || u.uid !== occupant.uid)
          );
          if (updatedDragged.team === targetTeam) next.push(updatedDragged);
          if (updatedOccupant && updatedOccupant.team === targetTeam) {
            next.push(updatedOccupant);
          }
          return next;
        };

        setPlayerUnits(applyTeamUpdate('player'));
        setEnemyUnits(applyTeamUpdate('enemy'));
      }
    } else {
      setBattleLog('Illegal placement: units can only be placed on Green or Red hexes, not the grey zone.');
    }
    dropAnimsRef.current.set(drag.uid, { frame: 0, timer: 0 });
  };

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const stepIntro = (dt: number) => {
      const intro = introRef.current;
      if (!intro) return;
      const layout = mapLayoutRef.current;
      const units = combatUnitsRef.current;

      intro.elapsed += dt;
      intro.sparkTimer -= dt;

      // Ambient energy sparks & golden threshold dust while portal/gate are active
      if (intro.elapsed >= intro.openDur && intro.elapsed < intro.closeStart && intro.sparkTimer <= 0) {
        intro.sparkTimer = 0.06;
        const { gateX, gateY, portalX, portalY } = getSpawnOrigins(layout);
        const portalPushDir = layout === 'castle_west' ? -1 : 1;
        const gatePushDir = layout === 'castle_west' ? 1 : -1;
        for (let k = 0; k < 2; k++) {
          const pyOff = (Math.random() - 0.5) * 38;
          wispsRef.current.push({
            x: portalX + portalPushDir * (8 + Math.random() * 14),
            y: portalY + pyOff,
            vx: portalPushDir * (70 + Math.random() * 65),
            vy: (Math.random() - 0.5) * 26 - pyOff * 0.25,
            size: k === 0 ? 3.2 : 2.3,
            life: 0.34,
            maxLife: 0.34,
            color: k === 0 ? '#E2FFFC' : '#2EE6D0',
          });
        }
        wispsRef.current.push({
          x: gateX + gatePushDir * (6 + Math.random() * 10),
          y: gateY + 6 + (Math.random() - 0.5) * 14,
          vx: gatePushDir * (28 + Math.random() * 24),
          vy: -8 - Math.random() * 12,
          size: 2.5,
          life: 0.36,
          maxLife: 0.36,
          color: Math.random() < 0.5 ? '#fde047' : '#d4c8a6',
          groundDust: true,
        });
      }

      for (const u of units) {
        const sched = intro.schedules.get(u.uid);
        if (!sched) continue;

        if (intro.elapsed < sched.startTime) {
          u.visualX = sched.originX;
          u.visualY = sched.originY;
          u.glideLiftY = 0;
        } else if (intro.elapsed < sched.startTime + sched.travelDur) {
          const rawT = (intro.elapsed - sched.startTime) / sched.travelDur;
          const ease = 1 - Math.pow(1 - rawT, 2.2);
          u.visualX = sched.originX + (sched.targetX - sched.originX) * ease;
          u.visualY = sched.originY + (sched.targetY - sched.originY) * ease;
          u.facing = vectorToDirection8(
            sched.targetX - sched.originX,
            sched.targetY - sched.originY
          );
          u.animState = 'move';
          u.animFrame =
            Math.floor(intro.elapsed / 0.065) % getUnitAnimFrameCount(u.def, 'move');

          if (sched.source === 'portal') {
            u.glideLiftY = -Math.sin(rawT * Math.PI) * 26;
            if (Math.random() < 0.65) {
              wispsRef.current.push({
                x: u.visualX + (Math.random() - 0.5) * 10,
                y: u.visualY + (u.glideLiftY ?? 0) + 4,
                vx: -(sched.targetX - sched.originX) * 0.18 + (Math.random() - 0.5) * 20,
                vy: -10 - Math.random() * 14,
                size: 2.6,
                life: 0.28,
                maxLife: 0.28,
                color: Math.random() < 0.45 ? '#E2FFFC' : '#2EE6D0',
              });
            }
          } else {
            u.glideLiftY = isFloatingUnit(u.def.id)
              ? -4
              : -Math.abs(Math.sin(rawT * Math.PI * 3)) * 4.5;
            if (Math.random() < 0.38) {
              wispsRef.current.push({
                x: u.visualX + (Math.random() - 0.5) * 10,
                y: u.visualY + 10,
                vx: (Math.random() - 0.5) * 16,
                vy: -6 - Math.random() * 8,
                size: 2.4,
                life: 0.26,
                maxLife: 0.26,
                color: '#cbd5e1',
                groundDust: true,
              });
            }
          }
        } else {
          u.visualX = sched.targetX;
          u.visualY = sched.targetY;
          u.glideLiftY = 0;
          u.facing = u.team === 'enemy' ? 'SW' : 'SE';
          if (!sched.landed) {
            sched.landed = true;
            u.animState = 'idle';
            u.animFrame = 0;
            u.animTimer = 0;
            const landCols =
              sched.source === 'portal'
                ? ['#2EE6D0', '#5EEAD4', '#E2FFFC', '#32677C']
                : ['#fde047', '#cbd5e1', '#94a3b8', '#e2e8f0'];
            for (let k = 0; k < 8; k++) {
              const ang = (k / 8) * Math.PI * 2;
              wispsRef.current.push({
                x: sched.targetX + Math.cos(ang) * 7,
                y: sched.targetY + 8 + Math.sin(ang) * 4,
                vx: Math.cos(ang) * 34,
                vy: Math.sin(ang) * 18 - 6,
                size: k % 2 === 0 ? 3.0 : 2.2,
                life: 0.35,
                maxLife: 0.35,
                color: landCols[k % landCols.length],
                groundDust: sched.source === 'gate',
              });
            }
          }
        }
      }

      wispsRef.current = wispsRef.current
        .map((w) => ({
          ...w,
          x: w.x + w.vx * dt,
          y: w.y + w.vy * dt,
          vx: w.vx * Math.pow(w.groundDust ? 0.18 : 0.25, dt),
          vy: w.groundDust ? w.vy * Math.pow(0.18, dt) : w.vy - 18 * dt,
          life: w.life - dt,
        }))
        .filter((w) => w.life > 0);

      if (intro.elapsed >= intro.totalDur) {
        for (const u of units) {
          const sched = intro.schedules.get(u.uid);
          if (sched) {
            u.visualX = sched.targetX;
            u.visualY = sched.targetY;
          }
          u.glideLiftY = 0;
          u.facing = u.team === 'enemy' ? 'SW' : 'SE';
          const hasOpeningPassive =
            u.def.id === 'barbarian' ||
            u.def.id === 'rzr' ||
            u.def.id === 'knight' ||
            u.def.id === 'e403' ||
            u.def.id === 'assassin';
          u.animState = hasOpeningPassive ? 'passive' : 'idle';
          u.animFrame = 0;
          u.animTimer = 0;
        }
        introRef.current = null;
        setBattleLog(`Wave ${wave} duel underway!`);
      }
    };

    const stepCombat = (dt: number) => {
      const layout = mapLayoutRef.current;
      const units = combatUnitsRef.current;
      const alivePlayers = units.filter((u) => u.alive && u.team === 'player');
      const aliveEnemies = units.filter((u) => u.alive && u.team === 'enemy');
      const anyDying = units.some((u) => !u.alive && !u.deathDone);

      if (alivePlayers.length === 0 && !anyDying) {
        for (const u of units) {
          if (u.alive) {
            u.vanishActiveTimer = 0;
            u.animState = 'victory';
            u.animFrame = 0;
            u.animTimer = 0;
            u.facing = 'S';
          }
        }
        setPhase('DEFEAT');
        setBattleLog(`Wave ${wave} Red side claimed victory!`);
        return;
      }
      if (aliveEnemies.length === 0 && !anyDying) {
        for (const u of units) {
          if (u.alive) {
            u.vanishActiveTimer = 0;
            u.animState = 'victory';
            u.animFrame = 0;
            u.animTimer = 0;
            u.facing = 'S';
          }
        }
        setPhase('VICTORY');
        setBattleLog(`Victory! Wave ${wave} cleared.`);
        return;
      }

      const isBlocked = (h: HexCoord) =>
        units.some((u) => u.alive && hexEquals(u.hex, h));

      for (const u of units) {
        if (u.barrierBreakTimer > 0) {
          u.barrierBreakTimer = Math.max(0, u.barrierBreakTimer - dt);
        }

        // Handle DEATH 8-frame sequence & 0.5s remnant persistence
        if (!u.alive) {
          if (!u.deathDone) {
            u.animTimer += dt;
            if (u.animTimer >= 0.11) {
              u.animTimer = 0;
              if (u.animFrame < 7) {
                u.animFrame++;
              } else {
                u.deathDone = true;
                u.deathRemnantTimer = 0.5;
              }
            }
          } else {
            u.deathRemnantTimer = Math.max(0, u.deathRemnantTimer - dt);
          }
          continue;
        }

        // Barbarian passive: primal scream/roar (frames 1-4) triggers angry callout, then rage fire ignites right after the shout (frame 5+)
        if (u.def.id === 'barbarian' && u.animState === 'passive') {
          if (u.animFrame >= 1 && u.angryCalloutTimer <= 0 && !u.rageActive) {
            u.angryCalloutTimer = 1.15;
          }
          if (u.animFrame >= 5 && !u.rageActive) {
            u.rageActive = true;
            const roarCols = ['#fef08a', '#f97316', '#ef4444', '#dc2626'];
            for (let k = 0; k < 6; k++) {
              const ang = (k / 6) * Math.PI * 2;
              wispsRef.current.push({
                x: u.visualX + Math.cos(ang) * 10,
                y: u.visualY - 12 + Math.sin(ang) * 6,
                vx: Math.cos(ang) * 32,
                vy: -16 + Math.sin(ang) * 16,
                size: 2.8,
                life: 0.38,
                maxLife: 0.38,
                color: roarCols[k % roarCols.length],
              });
            }
          }
        }

        // RZR Frenzy passive: vents steam (frames 1-4), activates red siren overdrive & speeds up sawblade strikes
        if (u.def.id === 'rzr') {
          if (u.rzrFrenzyTimer > 0) {
            u.rzrFrenzyTimer = Math.max(0, u.rzrFrenzyTimer - dt);
          }
          if (u.animState === 'passive') {
            if (u.animFrame >= 1 && u.angryCalloutTimer <= 0 && !u.rzrHealDone) {
              u.angryCalloutTimer = 1.15;
            }
            if (u.animFrame >= 1 && u.animFrame <= 4 && Math.random() < 0.4) {
              wispsRef.current.push({
                x: u.visualX + (Math.random() > 0.5 ? 10 : -10),
                y: u.visualY - 14,
                vx: (Math.random() - 0.5) * 20,
                vy: -28 - Math.random() * 14,
                size: 3.2,
                life: 0.34,
                maxLife: 0.34,
                color: '#e2e8f0',
              });
            }
            if (u.animFrame >= 5 && !u.rzrHealDone) {
              u.rzrHealDone = true;
              u.rzrFrenzyTimer = 6.0;
              const sirenCols = ['#ef4444', '#fca5a5', '#f87171', '#fee2e2'];
              for (let k = 0; k < 8; k++) {
                const ang = (k / 8) * Math.PI * 2;
                wispsRef.current.push({
                  x: u.visualX + Math.cos(ang) * 10,
                  y: u.visualY - 12 + Math.sin(ang) * 5,
                  vx: Math.cos(ang) * 34,
                  vy: -16 + Math.sin(ang) * 12,
                  size: 2.5,
                  life: 0.36,
                  maxLife: 0.36,
                  color: sirenCols[k % sirenCols.length],
                });
              }
              floatersRef.current.push({
                x: u.visualX,
                y: u.visualY - 30,
                text: 'FRENZY!',
                color: '#f87171',
                life: 0.85,
              });
            }
          }
          if (u.animState === 'super' && u.animFrame >= 4 && u.rzrSlamPending) {
            u.rzrSlamPending = false;
            hexPulsesRef.current.push({
              originHex: u.hex,
              age: 0,
              duration: 0.65,
              maxRing: 1,
              color: 'red',
            });
            const sparkCols = ['#ef4444', '#f87171', '#fecaca', '#cbd5e1'];
            for (let k = 0; k < 14; k++) {
              const ang = (k / 14) * Math.PI * 2 + (k % 2) * 0.14;
              const spd = 72 + (k % 3) * 26;
              wispsRef.current.push({
                x: u.visualX + Math.cos(ang) * 10,
                y: u.visualY + 4 + Math.sin(ang) * 5.5,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd * 0.56 - 4,
                size: k % 3 === 0 ? 3.8 : 2.8,
                life: 0.48,
                maxLife: 0.48,
                color: sparkCols[k % sparkCols.length],
                groundDust: true,
              });
            }
            floatersRef.current.push({
              x: u.visualX,
              y: u.visualY - 34,
              text: 'CORE SPLIT SAW!',
              color: '#f87171',
              life: 0.95,
            });
            const foes = u.team === 'player' ? aliveEnemies : alivePlayers;
            for (const opp of foes) {
              if (hexDistance(u.hex, opp.hex) <= 1) {
                applyDamage(opp, 165, u, { isRanged: false });
              }
            }
          }
        }

        // Knight & E-403 Provocation passive: pulses 1-hex ground & taunts adjacent foes (0 damage)
        if ((u.def.id === 'knight' || u.def.id === 'e403') && u.animState === 'passive') {
          const isRobot = u.def.id === 'e403';
          if (isRobot && u.animFrame === 4 && Math.random() < 0.45) {
            wispsRef.current.push({
              x: u.visualX + (Math.random() > 0.5 ? 10 : -10),
              y: u.visualY - 14,
              vx: (Math.random() - 0.5) * 20,
              vy: -28 - Math.random() * 14,
              size: 3.4,
              life: 0.35,
              maxLife: 0.35,
              color: '#e2e8f0',
            });
          }
          if (u.animFrame >= 5 && !u.provokedThisCast) {
            u.provokedThisCast = true;
            hexPulsesRef.current.push({
              originHex: u.hex,
              age: 0,
              duration: 0.72,
              maxRing: 1,
              color: isRobot ? 'red' : 'blue',
            });
            const dustCols = isRobot
              ? ['#fca5a5', '#ef4444', '#fdba74', '#e2e8f0']
              : ['#cbd5e1', '#94a3b8', '#e2e8f0', '#bae6fd'];
            for (let k = 0; k < 14; k++) {
              const ang = (k / 14) * Math.PI * 2 + (k % 2) * 0.12;
              const spd = 72 + (k % 3) * 26;
              wispsRef.current.push({
                x: u.visualX + Math.cos(ang) * 10,
                y: u.visualY + 8 + Math.sin(ang) * 5.5,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd * 0.56 - 6,
                size: k % 3 === 0 ? 3.8 : 2.8,
                life: 0.52,
                maxLife: 0.52,
                color: dustCols[k % dustCols.length],
                groundDust: true,
              });
            }
            floatersRef.current.push({
              x: u.visualX,
              y: u.visualY - 32,
              text: 'PROVOCATION!',
              color: isRobot ? '#f87171' : '#38bdf8',
              life: 0.9,
            });
            const foes = u.team === 'player' ? aliveEnemies : alivePlayers;
            const provokedFoes = foes.filter((opp) => hexDistance(u.hex, opp.hex) <= 1);
            for (const opp of provokedFoes) {
              opp.tauntedByUid = u.uid;
              opp.tauntTimer = 3.0;
              floatersRef.current.push({
                x: opp.visualX,
                y: opp.visualY - 28,
                text: 'TAUNTED',
                color: '#fbbf24',
                life: 0.75,
              });
            }
          }
        }

        // Knight Aegis Slam & E-403 Aegis Barrier super: activates on frame 7 (0-indexed 6)
        if ((u.def.id === 'knight' || u.def.id === 'e403') && u.animState === 'super') {
          const isRobot = u.def.id === 'e403';
          if (u.animFrame >= 6 && u.aegisSlamPending) {
            u.aegisSlamPending = false;
            u.shield = u.maxShield;
            hexPulsesRef.current.push({
              originHex: u.hex,
              age: 0,
              duration: 0.65,
              maxRing: 1,
              color: isRobot ? 'red' : 'blue',
            });
            const dustCols = isRobot
              ? ['#fca5a5', '#ef4444', '#fdba74', '#e2e8f0']
              : ['#bae6fd', '#cbd5e1', '#94a3b8', '#e2e8f0'];
            for (let k = 0; k < 14; k++) {
              const ang = (k / 14) * Math.PI * 2 + (k % 2) * 0.14;
              const spd = 68 + (k % 3) * 24;
              wispsRef.current.push({
                x: u.visualX + Math.cos(ang) * 10,
                y: u.visualY + 8 + Math.sin(ang) * 5.5,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd * 0.56 - 5,
                size: k % 3 === 0 ? 3.8 : 2.8,
                life: 0.48,
                maxLife: 0.48,
                color: dustCols[k % dustCols.length],
                groundDust: true,
              });
            }
            floatersRef.current.push({
              x: u.visualX,
              y: u.visualY - 32,
              text: 'AEGIS BARRIER!',
              color: isRobot ? '#f87171' : '#38bdf8',
              life: 0.9,
            });
          }
        }

        // Assassin & .exe Vanish timer + Shadow Slash / Portal Ambush Super
        if (u.def.id === 'assassin' || u.def.id === 'exe') {
          const isExe = u.def.id === 'exe';
          if (u.vanishActiveTimer > 0) {
            u.vanishActiveTimer = Math.max(0, u.vanishActiveTimer - dt);
          }
          if (u.animState === 'passive' || u.vanishActiveTimer > 0) {
            u.wispTimer -= dt;
            if (u.wispTimer <= 0) {
              u.wispTimer = 0.06;
              const smokeCols = isExe
                ? ['#0f766e', '#14b8a6', '#5eead4', '#e0fffe']
                : ['#581c87', '#7e22ce', '#a855f7', '#c084fc'];
              wispsRef.current.push({
                x: u.visualX + (Math.random() - 0.5) * 16,
                y: u.visualY + 8 + (Math.random() - 0.5) * 5,
                vx: (Math.random() - 0.5) * 14,
                vy: -16 - Math.random() * 14,
                size: isExe ? 2.2 : 2.5 + Math.random() * 2.2,
                life: 0.36,
                maxLife: 0.36,
                color: smokeCols[Math.floor(Math.random() * smokeCols.length)],
              });
            }
          }

          if (u.animState === 'super' && u.animFrame <= (isExe ? 2 : 5)) {
            u.wispTimer -= dt;
            if (u.wispTimer <= 0) {
              u.wispTimer = 0.05;
              const superCols = isExe
                ? ['#0f766e', '#14b8a6', '#2dd4bf', '#ccfbf1']
                : ['#3b0764', '#581c87', '#7e22ce', '#a855f7'];
              wispsRef.current.push({
                x: u.visualX + (Math.random() - 0.5) * 18,
                y: u.visualY + 7 + (Math.random() - 0.5) * 6,
                vx: (Math.random() - 0.5) * 20,
                vy: -20 - Math.random() * 14,
                size: isExe ? 2.2 : 2.6 + Math.random() * 2.4,
                life: 0.34,
                maxLife: 0.34,
                color: superCols[Math.floor(Math.random() * superCols.length)],
              });
            }
          }
          if (
            u.shadowTeleportPending &&
            u.animState === 'super' &&
            u.animFrame >= (isExe ? 3 : 5)
          ) {
            u.shadowTeleportPending = false;
            const foes = u.team === 'player' ? aliveEnemies : alivePlayers;
            const tgt =
              foes.find((f) => f.uid === u.shadowSlashTargetUid) ??
              (foes.length > 0 ? foes[0] : undefined);
            if (tgt && tgt.alive) {
              u.shadowSlashTargetUid = tgt.uid;
              const tpHex = findEmptyHexBehindTarget(tgt.hex, u.hex, isBlocked, isValidBoardHex);
              if (tpHex) {
                const tpPt = arenaHexToPixel(tpHex, layout);
                u.hex = tpHex;
                u.visualX = tpPt.x;
                u.visualY = tpPt.y;
                u.glideDuration = undefined;
                u.glideLiftY = 0;
                u.facing = arenaHexFacing(tpHex, tgt.hex, layout);
                const tpCols = isExe
                  ? ['#0f766e', '#14b8a6', '#5eead4', '#e0fffe']
                  : ['#581c87', '#7e22ce', '#c084fc', '#f3e8ff'];
                for (let k = 0; k < 6; k++) {
                  wispsRef.current.push({
                    x: tpPt.x + (Math.random() - 0.5) * 16,
                    y: tpPt.y + 6 + (Math.random() - 0.5) * 6,
                    vx: (Math.random() - 0.5) * 26,
                    vy: -18 - Math.random() * 14,
                    size: isExe ? 2.2 : 2.6 + Math.random() * 1.8,
                    life: 0.36,
                    maxLife: 0.36,
                    color: tpCols[k % tpCols.length],
                  });
                }
              }
            }
          }
          if (u.animState === 'super' && u.animFrame >= 6 && u.shadowSlashPending) {
            u.shadowSlashPending = false;
            const foes = u.team === 'player' ? aliveEnemies : alivePlayers;
            const tgt =
              foes.find((f) => f.uid === u.shadowSlashTargetUid) ??
              (foes.length > 0 ? foes[0] : undefined);
            if (tgt && tgt.alive) {
              u.facing = arenaHexFacing(u.hex, tgt.hex, layout);
              const impactCols = isExe
                ? ['#0f766e', '#2dd4bf', '#5eead4', '#e0fffe']
                : ['#0a0810', '#581c87', '#9333ea', '#c084fc'];
              for (let k = 0; k < 10; k++) {
                const ang = (k / 10) * Math.PI * 2;
                wispsRef.current.push({
                  x: tgt.visualX + Math.cos(ang) * 8,
                  y: tgt.visualY - 6 + Math.sin(ang) * 6,
                  vx: Math.cos(ang) * (42 + (k % 3) * 18),
                  vy: Math.sin(ang) * 28 - 10,
                  size: k % 2 === 0 ? 3.2 : 2.4,
                  life: 0.34,
                  maxLife: 0.34,
                  color: impactCols[k % impactCols.length],
                });
              }
              floatersRef.current.push({
                x: tgt.visualX,
                y: tgt.visualY - 34,
                text: isExe ? 'BSOD :(' : 'SHADOW X-SLASH!',
                color: isExe ? '#60a5fa' : '#c084fc',
                life: 0.9,
              });
              // Single-target ambush slash on target hex only
              applyDamage(tgt, 195, u, { isRanged: false });
            }
          }

          // .exe Main Attack: f0-1 vanish wisps, f3 snap strike at enemy hex, f4-7 backflip home
          if (isExe && u.animState === 'attack') {
            if (u.animFrame <= 1) {
              u.wispTimer -= dt;
              if (u.wispTimer <= 0) {
                u.wispTimer = 0.045;
                wispsRef.current.push({
                  x: u.visualX + (Math.random() - 0.5) * 14,
                  y: u.visualY + (Math.random() - 0.5) * 8,
                  vx: (Math.random() - 0.5) * 26,
                  vy: -16 - Math.random() * 14,
                  size: 2.2,
                  life: 0.28,
                  maxLife: 0.28,
                  color: Math.random() < 0.5 ? '#5eead4' : '#e0fffe',
                });
              }
            }
            if (u.animFrame >= 3 && !u.exeHitDone) {
              u.exeHitDone = true;
              const foes = u.team === 'player' ? aliveEnemies : alivePlayers;
              const tgt =
                foes.find((f) => f.uid === u.exeAttackTargetUid) ??
                (foes.length > 0 ? foes[0] : undefined);
              if (tgt && tgt.alive) {
                const atkAngle = Math.atan2(
                  tgt.visualY - u.visualY,
                  tgt.visualX - u.visualX
                );
                const critMult = u.stealthEmpowered ? 1.45 : 1.0;
                if (u.stealthEmpowered) {
                  u.stealthEmpowered = false;
                  u.vanishActiveTimer = 0;
                }
                for (let k = 0; k < 6; k++) {
                  const spread = atkAngle + (k - 2.5) * 0.34;
                  wispsRef.current.push({
                    x: tgt.visualX + (Math.random() - 0.5) * 8,
                    y: tgt.visualY - 6 + (Math.random() - 0.5) * 6,
                    vx: Math.cos(spread) * 52,
                    vy: Math.sin(spread) * 34 - 10,
                    size: 2.5,
                    life: 0.26,
                    maxLife: 0.26,
                    color: k % 2 === 0 ? '#5eead4' : '#e0fffe',
                  });
                }
                applyDamage(tgt, Math.round(u.def.attackDmg * critMult), u, {
                  isRanged: false,
                });
              }
            }
          }
        }

        // Elven Archer & ==> Strider single shot (frame 4 release) + Tri-Piercing Volley (frame 6)
        if (u.def.id === 'archer' || u.def.id === 'strider') {
          const isStrider = u.def.id === 'strider';
          if (u.animState === 'attack' && u.animFrame >= 4 && u.arrowShotPending) {
            u.arrowShotPending = false;
            const foes = u.team === 'player' ? aliveEnemies : alivePlayers;
            const tgt =
              foes.find((f) => f.uid === u.arrowTargetUid) ??
              (foes.length > 0 ? foes[0] : undefined);
            if (tgt && tgt.alive) {
              const ox = u.visualX;
              const oy = u.visualY - (isStrider ? 8 : 6);
              const dxA = tgt.visualX - ox;
              const dyA = tgt.visualY - 4 - oy;
              const distA = Math.hypot(dxA, dyA) || 1;
              const spd = isStrider ? 440 : 380;
              projectilesRef.current.push({
                x: ox + (dxA / distA) * 11,
                y: oy + (dyA / distA) * 11,
                startX: ox,
                startY: oy,
                vx: (dxA / distA) * spd,
                vy: (dyA / distA) * spd,
                targetUid: tgt.uid,
                dmg: u.def.attackDmg,
                life: 1.5,
                color: isStrider ? '#5eead4' : '#fef3c7',
                isArrow: !isStrider,
                isPlasmaLaser: isStrider,
              });
              // Rapid Rhythm stacks up to 4 times (visible 1..4 plasma notches on strider!), then loops
              u.rapidStacks = u.rapidStacks >= 4 ? 1 : u.rapidStacks + 1;
              u.atkCooldown = (1 / u.def.attackSpeed) / (1 + u.rapidStacks * 0.18);
              floatersRef.current.push({
                x: u.visualX,
                y: u.visualY - 30,
                text: isStrider
                  ? `RIG ${u.rapidStacks}/4!`
                  : u.rapidStacks === 4
                  ? 'RAPID x4!'
                  : `RAPID x${u.rapidStacks}`,
                color: isStrider ? '#5eead4' : '#facc15',
                life: 0.65,
              });
            }
          }
          const volleyFireFrame = isStrider ? 6 : 7;
          if (u.animState === 'super' && u.animFrame >= volleyFireFrame && u.triVolleyPending) {
            u.triVolleyPending = false;
            const foes = u.team === 'player' ? aliveEnemies : alivePlayers;
            const tgt =
              foes.find((f) => f.uid === u.triVolleyTargetUid) ??
              (foes.length > 0 ? foes[0] : undefined);
            if (tgt && tgt.alive) {
              u.facing = arenaHexFacing(u.hex, tgt.hex, layout);
              if (isStrider) {
                u.rapidStacks = 1;
              }
              const dirRad = (DIRECTION_MAP[u.facing].degrees * Math.PI) / 180;
              for (const opp of foes) {
                if (!opp.alive) continue;
                const distHex = hexDistance(u.hex, opp.hex);
                if (distHex > 4.5) continue;
                const angToOpp = Math.atan2(opp.visualY - u.visualY, opp.visualX - u.visualX);
                let angDiff = (angToOpp - dirRad) % (Math.PI * 2);
                if (angDiff > Math.PI) angDiff -= Math.PI * 2;
                if (angDiff < -Math.PI) angDiff += Math.PI * 2;
                if (Math.abs(angDiff) <= 0.36 || opp.uid === tgt.uid) {
                  applyDamage(opp, 105, u, { isRanged: true });
                  for (let k = 0; k < 6; k++) {
                    const ang = (k / 6) * Math.PI * 2;
                    wispsRef.current.push({
                      x: opp.visualX + Math.cos(ang) * 7,
                      y: opp.visualY - 4 + Math.sin(ang) * 5,
                      vx: Math.cos(ang) * 38,
                      vy: Math.sin(ang) * 24 - 8,
                      size: k % 2 === 0 ? 2.8 : 2.1,
                      life: 0.32,
                      maxLife: 0.32,
                      color: isStrider
                        ? k % 2 === 0
                          ? '#e0fffe'
                          : '#2dd4bf'
                        : k % 2 === 0
                        ? '#fef9c3'
                        : '#facc15',
                    });
                  }
                }
              }
              floatersRef.current.push({
                x: u.visualX,
                y: u.visualY - 34,
                text: isStrider ? 'TRI-PIERCING VOLLEY!' : 'LIGHTNING VOLLEY!',
                color: isStrider ? '#5eead4' : '#fde047',
                life: 0.95,
              });
            }
          }
        }

        // Arcane Mage Fire Bolt launch (frame 2-3 staff flick) + Glacial Nova slam (frame 4) + Fiery Cascade trailing embers
        if (u.def.id === 'mage') {
          if (u.animState === 'attack' && u.animFrame >= 2 && u.fireBoltPending) {
            u.fireBoltPending = false;
            const foes = u.team === 'player' ? aliveEnemies : alivePlayers;
            const tgt =
              foes.find((f) => f.uid === u.fireBoltTargetUid) ??
              (foes.length > 0 ? foes[0] : undefined);
            if (tgt && tgt.alive) {
              const ox = u.visualX;
              const oy = u.visualY - 12;
              const dxF = tgt.visualX - ox;
              const dyF = tgt.visualY - 4 - oy;
              const distF = Math.hypot(dxF, dyF) || 1;
              const spd = 360;
              projectilesRef.current.push({
                x: ox + (dxF / distF) * 10,
                y: oy + (dyF / distF) * 10,
                startX: ox,
                startY: oy,
                vx: (dxF / distF) * spd,
                vy: (dyF / distF) * spd,
                targetUid: tgt.uid,
                dmg: u.def.attackDmg,
                life: 1.5,
                color: '#f97316',
                isFireBolt: true,
                team: u.team,
              });
              // Fiery Cascade: cascading embers burst backward off orb on cast
              const fireCols = ['#f97316', '#fb923c', '#fde047', '#ea580c'];
              for (let k = 0; k < 5; k++) {
                wispsRef.current.push({
                  x: ox - (dxF / distF) * (4 + k * 2),
                  y: oy - (dyF / distF) * (3 + k * 2) + (Math.random() - 0.5) * 6,
                  vx: -(dxF / distF) * (20 + Math.random() * 14),
                  vy: -14 - Math.random() * 14,
                  size: 2.2 + Math.random() * 1.6,
                  life: 0.38,
                  maxLife: 0.38,
                  color: fireCols[k % fireCols.length],
                });
              }
            }
          }
          if (u.animState === 'super' && u.animFrame >= 5 && u.glacialNovaPending) {
            u.glacialNovaPending = false;
            const foes = u.team === 'player' ? aliveEnemies : alivePlayers;
            const primaryTarget =
              foes.find((opp) => opp.uid === u.glacialNovaTargetUid) ??
              (foes.length > 0
                ? foes.reduce((best, opp) =>
                    hexDistance(u.hex, opp.hex) < hexDistance(u.hex, best.hex) ? opp : best
                  )
                : undefined);
            const impactHex = primaryTarget ? primaryTarget.hex : u.hex;
            const impactPt = arenaHexToPixel(impactHex, layout);

            boardEffectsRef.current.push({
              kind: 'glacier',
              x: impactPt.x,
              y: impactPt.y,
              dir: u.facing,
              tier: 1,
              frame: 4,
              timer: 0,
            });

            floatersRef.current.push({
              x: impactPt.x,
              y: impactPt.y - 38,
              text: 'GLACIAL NOVA!',
              color: '#bae6fd',
              life: 1.0,
            });

            for (const opp of foes) {
              if (hexDistance(impactHex, opp.hex) <= 1) {
                const isDirectHit = hexEquals(impactHex, opp.hex);
                applyDamage(opp, isDirectHit ? 145 : 85, u, { isRanged: true });
                opp.frozenTimer = 2.2;
                opp.atkCooldown += 0.85;
                floatersRef.current.push({
                  x: opp.visualX,
                  y: opp.visualY - 28,
                  text: 'FROZEN!',
                  color: '#bae6fd',
                  life: 0.85,
                });
              }
            }
          }
        }

        // Z4P alternating twin-drone lightning attacks (frames 2 & 4) + Thunder Signal super strike (frame 5)
        if (u.def.id === 'z4p') {
          if (u.animState === 'attack' && (u.z4pBolt1Pending || u.z4pBolt2Pending)) {
            const fireDroneBolt = (sideSign: 1 | -1) => {
              const foes = u.team === 'player' ? aliveEnemies : alivePlayers;
              const tgt =
                foes.find((f) => f.uid === u.z4pTargetUid) ??
                (foes.length > 0 ? foes[0] : undefined);
              if (!tgt || !tgt.alive) return;
              const ox0 = u.visualX;
              const oy0 = u.visualY - 8;
              const dxZ = tgt.visualX - ox0;
              const dyZ = tgt.visualY - 4 - oy0;
              const distZ = Math.hypot(dxZ, dyZ) || 1;
              const uxZ = dxZ / distZ;
              const uyZ = dyZ / distZ;
              const ox = ox0 + (-uyZ * 5.5) * sideSign;
              const oy = oy0 + (uxZ * 5.5) * sideSign;
              const spd = 415;
              projectilesRef.current.push({
                x: ox + uxZ * 9,
                y: oy + uyZ * 9,
                startX: ox,
                startY: oy,
                vx: uxZ * spd,
                vy: uyZ * spd,
                targetUid: tgt.uid,
                dmg: Math.round(u.def.attackDmg * 0.55),
                life: 1.5,
                color: '#93c5fd',
                isLightningBolt: true,
                team: u.team,
              });
              for (let k = 0; k < 4; k++) {
                wispsRef.current.push({
                  x: ox + (Math.random() - 0.5) * 6,
                  y: oy + (Math.random() - 0.5) * 6,
                  vx: uxZ * (26 + Math.random() * 18) + (Math.random() - 0.5) * 20,
                  vy: uyZ * (18 + Math.random() * 14) - 8,
                  size: 2.2,
                  life: 0.25,
                  maxLife: 0.25,
                  color: k % 2 === 0 ? '#ffffff' : '#22d3ee',
                });
              }
            };
            if (u.animFrame >= 2 && u.z4pBolt1Pending) {
              u.z4pBolt1Pending = false;
              fireDroneBolt(-1);
            }
            if (u.animFrame >= 4 && u.z4pBolt2Pending) {
              u.z4pBolt2Pending = false;
              fireDroneBolt(1);
            }
          }
          if (u.animState === 'super' && u.animFrame >= 5 && u.z4pThunderPending) {
            u.z4pThunderPending = false;
            const foes = u.team === 'player' ? aliveEnemies : alivePlayers;
            const primaryTarget =
              foes.find((f) => f.uid === u.z4pThunderTargetUid) ??
              (foes.length > 0
                ? foes.reduce((best, opp) =>
                    hexDistance(u.hex, opp.hex) < hexDistance(u.hex, best.hex) ? opp : best
                  )
                : undefined);
            const impactHex = primaryTarget ? primaryTarget.hex : u.hex;
            const impactPt = arenaHexToPixel(impactHex, layout);
            if (primaryTarget) {
              u.facing = arenaHexFacing(u.hex, primaryTarget.hex, layout);
            }

            boardEffectsRef.current.push({
              kind: 'thunder_signal',
              x: impactPt.x,
              y: impactPt.y,
              dir: u.facing,
              tier: 1,
              frame: 5,
              timer: 0,
            });

            floatersRef.current.push({
              x: impactPt.x,
              y: impactPt.y - 38,
              text: 'THUNDER SIGNAL!',
              color: '#67e8f9',
              life: 1.0,
            });

            for (const opp of foes) {
              if (!opp.alive) continue;
              if (hexDistance(impactHex, opp.hex) <= 1) {
                const isDirectHit = hexEquals(impactHex, opp.hex);
                applyDamage(opp, isDirectHit ? 135 : 80, u, { isRanged: true });
                opp.paralyzedTimer = 1.8;
                floatersRef.current.push({
                  x: opp.visualX,
                  y: opp.visualY - 28,
                  text: 'PARALYZED!',
                  color: '#67e8f9',
                  life: 0.85,
                });
                for (let k = 0; k < (isDirectHit ? 8 : 5); k++) {
                  const ang = (k / (isDirectHit ? 8 : 5)) * Math.PI * 2;
                  wispsRef.current.push({
                    x: opp.visualX + Math.cos(ang) * 7,
                    y: opp.visualY - 6 + Math.sin(ang) * 5,
                    vx: Math.cos(ang) * 40,
                    vy: Math.sin(ang) * 24 - 10,
                    size: k % 2 === 0 ? 2.8 : 2.1,
                    life: 0.34,
                    maxLife: 0.34,
                    color: k % 2 === 0 ? '#ffffff' : '#22d3ee',
                  });
                }
              }
            }
          }
        }

        // Smooth visual movement between hexes + .exe vanish-appear-backflip strike path
        const prevX = u.visualX;
        const prevY = u.visualY;
        const targetPt = arenaHexToPixel(u.hex, layout);
        if (u.def.id === 'exe' && u.animState === 'attack' && u.exeOriginHex) {
          const originPt = arenaHexToPixel(u.exeOriginHex, layout);
          const atkTarget = units.find((opp) => opp.uid === u.exeAttackTargetUid);
          const tgtPt = atkTarget
            ? arenaHexToPixel(atkTarget.hex, layout)
            : originPt;
          const dxAtk = tgtPt.x - originPt.x;
          const dyAtk = tgtPt.y - originPt.y;
          const distAtk = Math.hypot(dxAtk, dyAtk) || 1;
          const standOff = Math.min(15, distAtk * 0.25);
          const strikeX = tgtPt.x - (dxAtk / distAtk) * standOff;
          const strikeY = tgtPt.y - (dyAtk / distAtk) * standOff;
          const sub = Math.min(1, u.animTimer / 0.08);
          if (u.animFrame <= 1) {
            u.visualX = originPt.x;
            u.visualY = originPt.y;
          } else if (u.animFrame <= 3) {
            u.visualX = strikeX;
            u.visualY = strikeY;
          } else {
            const backT = Math.min(1, (u.animFrame - 4 + sub) / 3.2);
            u.visualX = strikeX + (originPt.x - strikeX) * backT;
            u.visualY = strikeY + (originPt.y - strikeY) * backT - Math.sin(backT * Math.PI) * 22;
          }
        } else if (
          isFloatingUnit(u.def.id) &&
          u.glideDuration &&
          u.glideFromX !== undefined &&
          u.glideFromY !== undefined
        ) {
          // Weightless cosine-eased levitation glide between hexes with flat-plateau hover lift
          u.glideElapsed = (u.glideElapsed ?? 0) + dt;
          const rawT = Math.min(1, u.glideElapsed / u.glideDuration);
          const easeT = 0.5 - 0.5 * Math.cos(rawT * Math.PI);
          u.visualX = u.glideFromX + (targetPt.x - u.glideFromX) * easeT;
          u.visualY = u.glideFromY + (targetPt.y - u.glideFromY) * easeT;

          // Smooth rise to steady floating altitude, cruise level across gap, softly settle
          const ramp = Math.min(1, rawT / 0.24, (1 - rawT) / 0.24);
          const smoothRamp = ramp * ramp * (3 - 2 * ramp);
          u.glideLiftY = -3.6 * smoothRamp - Math.sin(rawT * Math.PI * 2) * 0.45 * smoothRamp;

          // Subtle airy wake motes trailing behind levitating character
          u.hoverTrailTimer = (u.hoverTrailTimer ?? 0) - dt;
          if (u.hoverTrailTimer <= 0 && rawT > 0.08 && rawT < 0.9) {
            u.hoverTrailTimer = 0.075;
            const gdx = targetPt.x - u.glideFromX;
            const gdy = targetPt.y - u.glideFromY;
            const gLen = Math.hypot(gdx, gdy) || 1;
            const backX = -gdx / gLen;
            const backY = -gdy / gLen;
            const moteColors =
              u.def.id === 'mage'
                ? ['#c4b5fd', '#a78bfa', '#ede9fe']
                : u.def.id === 'exe'
                ? ['#14b8a6', '#5eead4', '#0f766e']
                : ['#2dd4bf', '#5eead4', '#99f6e4'];
            const maxLife = 0.28 + Math.random() * 0.14;
            wispsRef.current.push({
              x: u.visualX + backX * 7 + (Math.random() - 0.5) * 6,
              y: u.visualY + 5 + backY * 4 + (Math.random() - 0.5) * 3,
              vx: backX * (10 + Math.random() * 8) + (Math.random() - 0.5) * 6,
              vy: backY * 6 - 4 - Math.random() * 5,
              size: u.def.id === 'mage' ? 1.9 + Math.random() * 1.1 : 1.7 + Math.random() * 1.0,
              life: maxLife,
              maxLife,
              color: moteColors[Math.floor(Math.random() * moteColors.length)],
            });
          }

          if (rawT >= 1) {
            u.visualX = targetPt.x;
            u.visualY = targetPt.y;
            u.glideDuration = undefined;
            u.glideLiftY = 0;
          }
        } else {
          u.visualX += (targetPt.x - u.visualX) * Math.min(1, dt * 10);
          u.visualY += (targetPt.y - u.visualY) * Math.min(1, dt * 10);
          if (u.glideLiftY) {
            u.glideLiftY *= Math.max(0, 1 - dt * 10);
            if (Math.abs(u.glideLiftY) < 0.05) u.glideLiftY = 0;
          }
        }

        const moveDist = Math.hypot(u.visualX - prevX, u.visualY - prevY);
        if (u.rageActive && (u.animState === 'move' || moveDist > 0.35)) {
          u.wispTimer -= dt;
          if (u.wispTimer <= 0) {
            u.wispTimer = 0.045;
            const wispColors = ['#dc2626', '#ef4444', '#b91c1c', '#f87171'];
            const trailDx = moveDist > 0.05 ? (prevX - u.visualX) / moveDist : 0;
            const trailDy = moveDist > 0.05 ? (prevY - u.visualY) / moveDist : 0;
            for (let k = 0; k < 2; k++) {
              const maxLife = 0.35 + Math.random() * 0.2;
              wispsRef.current.push({
                x: u.visualX + (Math.random() - 0.5) * 14,
                y: u.visualY + 2 + (Math.random() - 0.5) * 10,
                vx: trailDx * (18 + Math.random() * 20) + (Math.random() - 0.5) * 16,
                vy: trailDy * 12 - 20 - Math.random() * 18,
                size: 2.5 + Math.random() * 2.5,
                life: maxLife,
                maxLife,
                color: wispColors[Math.floor(Math.random() * wispColors.length)],
              });
            }
          }
        }

        // Step animation (paused while encased in Frozen ice)
        if (u.frozenTimer <= 0) {
          u.animTimer += dt;
          const frameDuration =
            u.def.id === 'mage' && u.animState === 'super'
              ? 0.115
              : u.def.id === 'archer' && u.animState === 'super'
              ? 0.092
              : u.animState === 'attack' || u.animState === 'super'
              ? 0.08
              : u.animState === 'move'
              ? isFloatingUnit(u.def.id)
                ? 0.072
                : 0.075
              : u.animState === 'hit'
              ? 0.065
              : 0.115;
          if (u.animTimer >= frameDuration) {
            u.animTimer = 0;
            const nextF = u.animFrame + 1;
            const maxAnimFrames = getUnitAnimFrameCount(u.def, u.animState);
            if (nextF >= maxAnimFrames) {
              u.animFrame = 0;
              if (
                u.animState === 'attack' ||
                u.animState === 'hit' ||
                u.animState === 'super' ||
                u.animState === 'passive' ||
                u.animState === 'move'
              ) {
                if (u.animState === 'attack') {
                  u.exeOriginHex = null;
                  u.exeAttackTargetUid = null;
                  u.exeHitDone = false;
                }
                if (u.def.id === 'exe' && u.animState === 'super') {
                  const tgtUnit = units.find((c) => c.uid === u.shadowSlashTargetUid);
                  boardEffectsRef.current.push({
                    kind: 'exe_bsod',
                    x: tgtUnit ? tgtUnit.visualX : u.visualX,
                    y: tgtUnit ? tgtUnit.visualY : u.visualY,
                    dir: u.facing,
                    tier: 1,
                    frame: 8,
                    timer: 0,
                  });
                }
                u.animState = 'idle';
              }
            } else {
              u.animFrame = nextF;
            }
          }
        }

        const opponents = u.team === 'player' ? aliveEnemies : alivePlayers;
        if (opponents.length === 0) continue;

        if (u.angryCalloutTimer > 0) {
          u.angryCalloutTimer = Math.max(0, u.angryCalloutTimer - dt);
        }

        if (u.tauntTimer > 0) {
          u.tauntTimer = Math.max(0, u.tauntTimer - dt);
          if (u.tauntTimer <= 0) u.tauntedByUid = null;
        }

        if (u.frozenTimer > 0) {
          u.frozenTimer = Math.max(0, u.frozenTimer - dt);
        }
        if (u.paralyzedTimer > 0) {
          u.paralyzedTimer = Math.max(0, u.paralyzedTimer - dt);
        }
        if (u.frozenTimer > 0 || u.paralyzedTimer > 0) {
          continue;
        }

        let nearest = opponents[0];
        let bestDist = hexDistance(u.hex, nearest.hex);
        for (const opp of opponents) {
          const d = hexDistance(u.hex, opp.hex);
          if (d < bestDist) {
            bestDist = d;
            nearest = opp;
          }
        }

        if (u.tauntedByUid) {
          const taunter = opponents.find((opp) => opp.uid === u.tauntedByUid);
          if (taunter) {
            nearest = taunter;
            bestDist = hexDistance(u.hex, taunter.hex);
          } else {
            u.tauntedByUid = null;
            u.tauntTimer = 0;
          }
        }

        u.facing = arenaHexFacing(u.hex, nearest.hex, layout);
        u.atkCooldown -= dt;
        if (u.def.id === 'knight' || u.def.id === 'e403') {
          u.provokeCooldown -= dt;
          if (
            u.provokeCooldown <= 0 &&
            u.animState === 'idle' &&
            u.atkCooldown <= 0.15 &&
            bestDist <= 1
          ) {
            u.animState = 'passive';
            u.animFrame = 0;
            u.animTimer = 0;
            u.atkCooldown = 0.95;
            u.provokeCooldown = 6.5;
            u.provokedThisCast = false;
            continue;
          }
        }

        if (u.def.id === 'assassin' || u.def.id === 'exe') {
          u.vanishCooldown -= dt;
          if (
            u.vanishCooldown <= 0 &&
            u.animState === 'idle' &&
            u.atkCooldown <= 0.15
          ) {
            u.animState = 'passive';
            u.animFrame = 0;
            u.animTimer = 0;
            u.atkCooldown = 0.72;
            u.vanishCooldown = 6.5;
            u.vanishActiveTimer = 2.0;
            u.stealthEmpowered = true;
            floatersRef.current.push({
              x: u.visualX,
              y: u.visualY - 30,
              text: 'VANISH!',
              color: u.def.id === 'exe' ? '#5eead4' : '#c084fc',
              life: 0.85,
            });
            continue;
          }
        }

        if (bestDist <= u.def.attackRange) {
          if (u.atkCooldown <= 0 && u.animState !== 'super' && u.animState !== 'passive') {
            const spdMult = u.def.id === 'rzr' && u.rzrFrenzyTimer > 0 ? 1.4 : 1.0;
            u.atkCooldown = 1 / (u.def.attackSpeed * spdMult);

            if (u.mana >= u.maxMana) {
              u.mana = 0;
              u.animState = 'super';
              u.animFrame = 0;
              u.animTimer = 0;
              if (u.def.id === 'barbarian') {
                floatersRef.current.push({
                  x: u.visualX,
                  y: u.visualY - 32,
                  text: 'WHIRLWIND SPIN!',
                  color: '#f59e0b',
                  life: 0.9,
                });
                for (const opp of opponents) {
                  if (hexDistance(u.hex, opp.hex) <= 1) {
                    applyDamage(opp, 165, u, { isRanged: false });
                  }
                }
              } else if (u.def.id === 'rzr') {
                u.rzrSlamPending = true;
              } else if (u.def.id === 'assassin' || u.def.id === 'exe') {
                // Shadow Slash / Portal Ambush: teleports to empty hex behind target and strikes
                u.shadowTeleportPending = true;
                u.shadowSlashPending = true;
                u.shadowSlashTargetUid = nearest.uid;
                u.vanishActiveTimer = u.def.id === 'exe' ? 0 : 0.7;
              } else if (u.def.id === 'archer' || u.def.id === 'strider') {
                u.triVolleyPending = true;
                u.triVolleyTargetUid = nearest.uid;
              } else if (u.def.id === 'mage') {
                u.glacialNovaPending = true;
                u.glacialNovaTargetUid = nearest.uid;
              } else if (u.def.id === 'z4p') {
                u.z4pThunderPending = true;
                u.z4pThunderTargetUid = nearest.uid;
              } else {
                // SUPER: Hoists & charges buckler (frames 0-5), slams ground at frame 6 -> outward hex pulse & Barrier Bubble
                u.aegisSlamPending = true;
              }
            } else {
              // ATTACK
              u.animState = 'attack';
              u.animFrame = 0;
              u.animTimer = 0;
              u.mana = Math.min(u.maxMana, u.mana + 18);
              if (u.def.id === 'archer' || u.def.id === 'strider') {
                u.arrowShotPending = true;
                u.arrowTargetUid = nearest.uid;
              } else if (u.def.id === 'mage') {
                u.fireBoltPending = true;
                u.fireBoltTargetUid = nearest.uid;
              } else if (u.def.id === 'z4p') {
                u.z4pBolt1Pending = true;
                u.z4pBolt2Pending = true;
                u.z4pTargetUid = nearest.uid;
              } else if (u.def.id === 'exe') {
                u.exeOriginHex = { ...u.hex };
                u.exeAttackTargetUid = nearest.uid;
                u.exeHitDone = false;
              } else {
                const atkAngle = Math.atan2(
                  nearest.visualY - u.visualY,
                  nearest.visualX - u.visualX
                );
                const critMult = u.stealthEmpowered ? 1.45 : 1.0;
                if (u.stealthEmpowered) {
                  u.stealthEmpowered = false;
                  u.vanishActiveTimer = 0;
                }
                if (u.def.id === 'e403') {
                  // Shell body-bump glint sparks
                  for (let k = 0; k < 5; k++) {
                    const spread = atkAngle + (k - 2) * 0.32;
                    wispsRef.current.push({
                      x: u.visualX + Math.cos(atkAngle) * 16,
                      y: u.visualY - 4 + Math.sin(atkAngle) * 12,
                      vx: Math.cos(spread) * 48,
                      vy: Math.sin(spread) * 32 - 12,
                      size: 2.4,
                      life: 0.24,
                      maxLife: 0.24,
                      color: k % 2 === 0 ? '#5eead4' : '#e0fffe',
                    });
                  }
                } else {
                  swipesRef.current.push({
                    x: u.visualX + Math.cos(atkAngle) * 18,
                    y: u.visualY - 4 + Math.sin(atkAngle) * 15,
                    angle: atkAngle,
                    life: 0.2,
                    maxLife: 0.2,
                    color: u.def.id === 'rzr' ? '#ef4444' : '#f1f5f9',
                  });
                }
                applyDamage(nearest, Math.round(u.def.attackDmg * critMult), u, {
                  isRanged: u.def.attackRange > 1,
                });
              }
            }
          }
        } else if (u.atkCooldown <= 0 && u.animState !== 'super' && u.animState !== 'passive') {
          const path = findHexPath(
            u.hex,
            nearest.hex,
            isBlocked,
            isValidBoardHex
          );
          if (path.length > 0 && !isBlocked(path[0])) {
            u.facing = arenaHexFacing(u.hex, path[0], layout);
            if (isFloatingUnit(u.def.id)) {
              u.glideFromX = u.visualX;
              u.glideFromY = u.visualY;
              u.glideElapsed = 0;
              u.glideDuration = 0.56;
              u.hoverTrailTimer = 0.03;
            }
            u.hex = path[0];
            u.animState = 'move';
            u.animFrame = 0;
            u.animTimer = 0;
            u.atkCooldown = 0.58;
          }
        }
      }

      // Advance ranged projectiles and resolve impact on body (supports piercing narrow-fan volley)
      const remainingProj: RangedProjectile[] = [];
      for (const pr of projectilesRef.current) {
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.life -= dt;
        if (pr.life <= 0 || pr.x < -30 || pr.x > CANVAS_W + 30 || pr.y < -30 || pr.y > CANVAS_H + 30) {
          continue;
        }

        if (pr.piercing && pr.team) {
          const hitSet = pr.hitUids ?? (pr.hitUids = []);
          for (const opp of units) {
            if (!opp.alive || opp.team === pr.team || hitSet.includes(opp.uid)) continue;
            if (Math.hypot(opp.visualX - pr.x, opp.visualY - 4 - pr.y) <= 18) {
              hitSet.push(opp.uid);
              applyDamage(opp, pr.dmg, undefined, {
                isRanged: true,
                originX: pr.startX,
                originY: pr.startY,
              });
            }
          }
          remainingProj.push(pr);
        } else {
          const tgt = units.find((u) => u.uid === pr.targetUid);
          if (!tgt || !tgt.alive) continue;

          const hitX = tgt.visualX;
          const hitY = tgt.visualY - 4;

          if (Math.hypot(hitX - pr.x, hitY - pr.y) <= 16) {
            applyDamage(tgt, pr.dmg, undefined, {
              isRanged: true,
              originX: pr.startX,
              originY: pr.startY,
            });
            // Mage passive (Fiery Cascade Tier 1): flames spread to the next 2 hexes behind the target
            if (pr.isFireBolt && pr.team) {
              const travelDir = vectorToDirection8(pr.vx, pr.vy);
              const tgtAnchor = arenaHexToPixel(tgt.hex, layout);
              boardEffectsRef.current.push({
                kind: 'fireball',
                x: tgtAnchor.x,
                y: tgtAnchor.y,
                dir: travelDir,
                tier: 1,
                frame: 0,
                timer: 0,
              });
              const spreadHexes = getFireballSpreadHexes(tgt.hex, travelDir, 1);
              const spreadDmg = Math.round(pr.dmg * 0.45);
              for (const opp of units) {
                if (!opp.alive || opp.team === pr.team || opp.uid === tgt.uid) continue;
                if (spreadHexes.some((sh) => hexEquals(opp.hex, sh))) {
                  applyDamage(opp, spreadDmg, undefined, {
                    isRanged: true,
                    originX: tgt.visualX,
                    originY: tgt.visualY,
                  });
                  floatersRef.current.push({
                    x: opp.visualX,
                    y: opp.visualY - 24,
                    text: 'CASCADE!',
                    color: '#fb923c',
                    life: 0.65,
                  });
                }
              }
            }
            // Z4P passive (Chain Lightning Tier 1): electric arcs jump to nearby enemies
            if (pr.isLightningBolt && pr.team) {
              const travelDir = vectorToDirection8(pr.vx, pr.vy);
              const tgtAnchor = arenaHexToPixel(tgt.hex, layout);
              boardEffectsRef.current.push({
                kind: 'chain_lightning',
                x: tgtAnchor.x,
                y: tgtAnchor.y,
                dir: travelDir,
                tier: 1,
                frame: 0,
                timer: 0,
              });
              const spreadHexes = getFireballSpreadHexes(tgt.hex, travelDir, 1);
              const chainDmg = Math.round(pr.dmg * 0.68);
              for (const opp of units) {
                if (!opp.alive || opp.team === pr.team || opp.uid === tgt.uid) continue;
                if (spreadHexes.some((sh) => hexEquals(opp.hex, sh))) {
                  applyDamage(opp, chainDmg, undefined, {
                    isRanged: true,
                    originX: tgt.visualX,
                    originY: tgt.visualY,
                  });
                  floatersRef.current.push({
                    x: opp.visualX,
                    y: opp.visualY - 24,
                    text: 'CHAIN!',
                    color: '#67e8f9',
                    life: 0.65,
                  });
                }
              }
            }
          } else {
            remainingProj.push(pr);
          }
        }
      }
      projectilesRef.current = remainingProj;

      floatersRef.current = floatersRef.current
        .map((fl) => ({ ...fl, y: fl.y - 24 * dt, life: fl.life - dt }))
        .filter((fl) => fl.life > 0);

      swipesRef.current = swipesRef.current
        .map((sw) => ({ ...sw, life: sw.life - dt }))
        .filter((sw) => sw.life > 0);

      wispsRef.current = wispsRef.current
        .map((w) => ({
          ...w,
          x: w.x + w.vx * dt,
          y: w.y + w.vy * dt,
          vx: w.vx * Math.pow(w.groundDust ? 0.18 : 0.25, dt),
          vy: w.groundDust ? w.vy * Math.pow(0.18, dt) : w.vy - 18 * dt,
          life: w.life - dt,
        }))
        .filter((w) => w.life > 0);

      hexPulsesRef.current = hexPulsesRef.current
        .map((hp) => ({ ...hp, age: hp.age + dt }))
        .filter((hp) => hp.age < hp.duration);

      boardEffectsRef.current = boardEffectsRef.current
        .map((eff) => {
          const stepSec = eff.kind === 'exe_bsod' ? 0.09 : 0.065;
          let nextTimer = eff.timer + dt;
          let nextFrame = eff.frame;
          while (nextTimer >= stepSec) {
            nextTimer -= stepSec;
            nextFrame++;
          }
          return { ...eff, frame: nextFrame, timer: nextTimer };
        })
        .filter((eff) => eff.frame < (eff.kind === 'exe_bsod' ? 10 : 12));

      combatUnitsRef.current = combatUnitsRef.current.filter(
        (u) => u.alive || !u.deathDone || u.deathRemnantTimer > 0
      );
    };

    const stepDeathVfx = (dt: number) => {
      deathSoulsRef.current = deathSoulsRef.current
        .map((s) => ({
          ...s,
          x: s.x + s.vx * dt,
          y: s.y + s.vy * dt,
          age: s.age + dt,
        }))
        .filter((s) => s.age < s.maxAge);

      deathScrapsRef.current = deathScrapsRef.current
        .map((p) => {
          const age = p.age + dt;
          let vy = p.vy + 330 * dt;
          let x = p.x + p.vx * dt;
          let y = p.y + vy * dt;
          let vx = p.vx;
          let bounced = p.bounced;
          let spin = p.spin;
          if (y >= p.groundY) {
            y = p.groundY;
            if (!bounced && Math.abs(vy) > 35) {
              vy = -vy * 0.36;
              vx *= 0.62;
              bounced = true;
            } else {
              vy = 0;
              vx *= Math.pow(0.05, dt);
              spin *= Math.pow(0.05, dt);
            }
          }
          return {
            ...p,
            x,
            y,
            vx,
            vy,
            bounced,
            spin,
            angle: p.angle + spin * dt,
            age,
          };
        })
        .filter((p) => p.age < p.maxAge);
    };

    const renderArena = (now: number) => {
      const layout = mapLayoutRef.current;
      const rawDt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      stepArenaAmbience(
        ambienceRef.current,
        rawDt,
        layout,
        phaseRef.current === 'COMBAT' && !introRef.current
      );

      if (phaseRef.current === 'COMBAT') {
        if (introRef.current) {
          stepIntro(rawDt * speedRef.current);
        } else {
          const dt = rawDt * speedRef.current;
          stepCombat(dt);
          stepDeathVfx(dt);

          // Battle-idle portal behavior: occasional misfire flicker/fail & very rare H.I.M. crimson eyes
          const pIdle = portalIdleRef.current;
          if (pIdle.himCooldown > 0) pIdle.himCooldown = Math.max(0, pIdle.himCooldown - rawDt);
          if (pIdle.mode === 'dormant') {
            pIdle.nextEventIn -= rawDt;
            if (pIdle.nextEventIn <= 0) {
              const triggerHimEyes =
                pIdle.misfireCount >= 1 && pIdle.himCooldown <= 0 && Math.random() < 0.14;
              if (triggerHimEyes) {
                pIdle.mode = 'him_eyes';
                pIdle.himCooldown = 22;
              } else {
                pIdle.mode = 'misfire';
                pIdle.misfireCount++;
              }
              pIdle.frame = 0;
              pIdle.timer = 0;
            }
          } else {
            const stepSec = pIdle.mode === 'him_eyes' ? 0.17 : 0.105;
            pIdle.timer += rawDt;
            if (pIdle.timer >= stepSec) {
              pIdle.timer -= stepSec;
              pIdle.frame++;
              if (pIdle.frame >= PORTAL_FRAMES) {
                pIdle.mode = 'dormant';
                pIdle.frame = 0;
                pIdle.timer = 0;
                pIdle.nextEventIn = 3.2 + Math.random() * 3.4;
              }
            }
          }
        }
      } else if (phaseRef.current === 'VICTORY' || phaseRef.current === 'DEFEAT') {
        stepDeathVfx(rawDt);
        for (const u of combatUnitsRef.current) {
          if (!u.alive) continue;
          u.animTimer += rawDt;
          if (u.animTimer >= 0.13) {
            u.animTimer = 0;
            const totalF = getUnitAnimFrameCount(u.def, 'victory');
            u.animFrame = (u.animFrame + 1) % totalF;
          }
        }
      } else if (phaseRef.current === 'PREP') {
        if (dragRef.current) {
          const d = dragRef.current;
          d.timer += rawDt;
          d.ufoPropTimer += rawDt;
          if (d.ufoPropTimer >= 0.055) {
            d.ufoPropTimer = 0;
            d.ufoPropFrame = (d.ufoPropFrame + 1) % 5;
          }

          const stepTime = d.animState === 'lift' ? 0.055 : 0.09;
          if (d.timer >= stepTime) {
            d.timer = 0;
            if (d.animState === 'lift') {
              if (d.frame < 7) d.frame++;
              else {
                d.animState = 'float';
                d.frame = 0;
              }
            } else {
              d.frame = (d.frame + 1) % 8;
            }
          }

          if (d.isMachine && d.moved) {
            const beamEngaged = d.animState === 'float' || d.frame >= 2;
            const targetUfoX = beamEngaged ? d.x : d.unitX;
            const targetUfoY = beamEngaged ? d.y - 34 : d.unitY - (d.frame === 0 ? 40 : 35);

            // UFO moves first toward the cursor!
            const prevUfoX = d.ufoX;
            const ufoFollow = 1 - Math.exp(-(beamEngaged ? 26 : 18) * rawDt);
            d.ufoX += (targetUfoX - d.ufoX) * ufoFollow;
            d.ufoY += (targetUfoY - d.ufoY) * ufoFollow;

            const ufoVx = rawDt > 0.001 ? (d.ufoX - prevUfoX) / rawDt : 0;
            const desiredTilt = Math.max(-1, Math.min(1, ufoVx / 240));
            d.ufoTilt += (desiredTilt - d.ufoTilt) * (1 - Math.exp(-14 * rawDt));

            // Pulled machine trails behind the UFO's hover-light beam in float/lift
            if (beamEngaged) {
              const targetBotX = d.ufoX;
              const targetBotY = d.ufoY + 34;
              const lagRate = d.animState === 'float' ? 8.5 : 6.5;
              const unitFollow = 1 - Math.exp(-lagRate * rawDt);
              d.unitX += (targetBotX - d.unitX) * unitFollow;
              d.unitY += (targetBotY - d.unitY) * unitFollow;

              // Cap max tether lag so rapid mouse flicks stay connected inside the cone
              const dxLag = d.unitX - targetBotX;
              const dyLag = d.unitY - targetBotY;
              const distLag = Math.hypot(dxLag, dyLag);
              if (distLag > 30) {
                d.unitX = targetBotX + (dxLag / distLag) * 30;
                d.unitY = targetBotY + (dyLag / distLag) * 30;
              }
            }
          }
        }
        for (const [uid, drop] of dropAnimsRef.current.entries()) {
          drop.timer += rawDt;
          if (drop.timer >= 0.065) {
            drop.timer = 0;
            if (drop.frame < 7) {
              drop.frame++;
            } else {
              dropAnimsRef.current.delete(uid);
            }
          }
        }
      }

      const c = canvasRef.current;
      if (c) {
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          ctx.fillStyle = '#0D0E14';
          ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

          const activeIntro = introRef.current;
          let portalMode: PortalAnimMode = 'dormant';
          let portalFrameIdx = Math.floor(now / 180) % PORTAL_FRAMES;
          let gateMode: GatehouseAnimMode = 'closed';
          let gateFrameIdx = Math.floor(now / 210) % 4;
          if (activeIntro) {
            if (activeIntro.elapsed < activeIntro.openDur) {
              const f = Math.min(7, Math.floor((activeIntro.elapsed / activeIntro.openDur) * 8));
              portalMode = 'activating';
              portalFrameIdx = f;
              gateMode = 'opening';
              gateFrameIdx = f;
            } else if (activeIntro.elapsed < activeIntro.closeStart) {
              const f = Math.floor((activeIntro.elapsed - activeIntro.openDur) / 0.08) % 8;
              portalMode = 'active';
              portalFrameIdx = f;
              gateMode = 'open';
              gateFrameIdx = f;
            } else {
              const f = Math.min(
                7,
                Math.floor(
                  ((activeIntro.elapsed - activeIntro.closeStart) / activeIntro.closeDur) * 8
                )
              );
              portalMode = 'deactivating';
              portalFrameIdx = f;
              gateMode = 'closing';
              gateFrameIdx = f;
            }
          } else if (phaseRef.current === 'COMBAT' && portalIdleRef.current.mode !== 'dormant') {
            portalMode = portalIdleRef.current.mode;
            portalFrameIdx = Math.min(PORTAL_FRAMES - 1, portalIdleRef.current.frame);
          }

          const drawKeepLayer = (layer: 'back' | 'flank' | 'front') => {
            const keepFrameIdx = Math.floor(now / 210) % 4;
            for (const kp of arenaAssets.keepFramesByLayout[layout]) {
              if (kp.layer !== layer) continue;
              const canvas =
                kp.id === 'keep_gatehouse'
                  ? arenaAssets.gatehouseFramesByLayout[layout][gateMode][gateFrameIdx] ??
                    kp.frames[0]
                  : kp.frames[keepFrameIdx] ?? kp.frames[0];
              ctx.drawImage(
                canvas,
                kp.drawX * ARENA_SCALE,
                kp.y * ARENA_SCALE,
                KEEP_PIECE_SIZE * ARENA_SCALE,
                KEEP_PIECE_SIZE * ARENA_SCALE
              );
            }
          };

          const drawCrashLayer = (layer: 'back' | 'flank' | 'front') => {
            CRASH_PIECE_PLACEMENTS.forEach((cp, idx) => {
              if (cp.layer !== layer) return;
              const frames = arenaAssets.crashPieceFramesByLayout[layout][cp.id];
              const fIdx = (Math.floor(now / 155) + idx * 3) % 8;
              const pieceCanvas = frames?.[fIdx] ?? frames?.[0];
              if (!pieceCanvas) return;
              const cpDrawX =
                layout === 'machines_west'
                  ? BATTLEFIELD_MIRROR_SUM - cp.x - CRASH_PIECE_SIZE
                  : cp.x;
              ctx.drawImage(
                pieceCanvas,
                cpDrawX * ARENA_SCALE,
                cp.y * ARENA_SCALE,
                CRASH_PIECE_SIZE * ARENA_SCALE,
                CRASH_PIECE_SIZE * ARENA_SCALE
              );
            });
          };

          // 0. Unified Battlefield Outer Terrain + Back Keep & Crash Perimeter
          ctx.drawImage(arenaAssets.outerTerrainByLayout[layout], 0, 0, CANVAS_W, CANVAS_H);
          drawOuterWreckFlickerLights(ctx, now, ARENA_SCALE, layout);
          drawKeepLayer('back');
          drawCrashLayer('back');

          // 1. 7×10 Pixel-Art Hex Tiles + Prep Overlays + Combat Pulse Waves
          const activeDragState = dragRef.current;
          const hoverHex = hoverHexRef.current;
          const selectedUnitHex =
            phaseRef.current === 'PREP' && selectedUid
              ? [...playerUnits, ...enemyUnits].find((u) => u.uid === selectedUid)?.hex ?? null
              : null;

          for (const h of ALL_HEXES) {
            const col = getHexCol(h);
            const tl = arenaHexTileTopLeft(h, layout);
            const tileW = ENV_TILE_SIZE * ARENA_SCALE;
            const tileH = ENV_TILE_SIZE * ARENA_SCALE;
            const tileId = getBattlefieldTileId(col, h.r);
            const tileCanvas = arenaAssets.tilesByLayout[layout][tileId];
            if (tileCanvas) {
              ctx.drawImage(tileCanvas, tl.x, tl.y, tileW, tileH);
            }

            const center = arenaHexToPixel(h, layout);
            const pts = getHexPolygonPoints(center, HEX_RADIUS - 1.5);
            const playerSide = isPlayerZone(h, layout);
            const neutralSide = isNeutralZone(h);
            const enemySide = isEnemyZone(h, layout);

            if (phaseRef.current === 'PREP') {
              const isDragHover =
                Boolean(activeDragState?.hoverHex && hexEquals(activeDragState.hoverHex, h));
              const isRegularHover = Boolean(hoverHex && hexEquals(hoverHex, h));
              const isSelected = Boolean(selectedUnitHex && hexEquals(selectedUnitHex, h));

              if (playerSide) {
                const ov = arenaAssets.overlays.overlay_valid_move;
                if (ov) {
                  ctx.save();
                  ctx.globalAlpha = isDragHover ? 0.9 : 0.34;
                  ctx.drawImage(ov, tl.x, tl.y, tileW, tileH);
                  ctx.restore();
                }
              } else if (enemySide) {
                const ov = isDragHover
                  ? arenaAssets.overlays.overlay_attack_target
                  : arenaAssets.overlays.overlay_attack_range;
                if (ov) {
                  ctx.save();
                  ctx.globalAlpha = isDragHover ? 0.9 : 0.42;
                  ctx.drawImage(ov, tl.x, tl.y, tileW, tileH);
                  ctx.restore();
                }
              } else if (neutralSide && activeDragState?.moved && isRegularHover) {
                const ov = arenaAssets.overlays.overlay_danger_blocked;
                if (ov) {
                  ctx.drawImage(ov, tl.x, tl.y, tileW, tileH);
                }
              }

              if (isSelected) {
                const ov = arenaAssets.overlays.overlay_selected_unit;
                if (ov) ctx.drawImage(ov, tl.x, tl.y, tileW, tileH);
              } else if (isDragHover || (isRegularHover && !neutralSide)) {
                const ov = arenaAssets.overlays.overlay_hover;
                if (ov) {
                  ctx.save();
                  ctx.globalAlpha = isDragHover ? 0.95 : 0.7;
                  ctx.drawImage(ov, tl.x, tl.y, tileW, tileH);
                  ctx.restore();
                }
              }
            }

            // Outward color pulse across ground hexes from Knight / E-403 Provocation taunt & Aegis super
            if (phaseRef.current === 'COMBAT' && hexPulsesRef.current.length > 0) {
              let bestPulse = 0;
              let bestScale = 0.72;
              let bestColor: 'blue' | 'red' | 'orange' = 'blue';
              for (const hp of hexPulsesRef.current) {
                const d = hexDistance(hp.originHex, h);
                if (d > hp.maxRing) continue;
                const waveR = (hp.age / hp.duration) * (hp.maxRing + 0.9);
                const diff = Math.abs(waveR - d);
                if (diff < 1.05) {
                  const fade = 1 - Math.max(0, hp.age / hp.duration - 0.55) / 0.45;
                  const strength = (1 - diff / 1.05) * Math.max(0, fade);
                  if (strength > bestPulse) {
                    bestPulse = strength;
                    bestScale = 0.56 + (1 - diff / 1.05) * 0.34;
                    bestColor = hp.color ?? 'blue';
                  }
                }
              }
              if (bestPulse > 0.04) {
                const fillRgba =
                  bestColor === 'red'
                    ? `rgba(239, 68, 68, ${(bestPulse * 0.36).toFixed(2)})`
                    : bestColor === 'orange'
                    ? `rgba(249, 115, 22, ${(bestPulse * 0.34).toFixed(2)})`
                    : `rgba(56, 189, 248, ${(bestPulse * 0.36).toFixed(2)})`;
                const strokeRgba =
                  bestColor === 'red'
                    ? `rgba(254, 202, 202, ${(bestPulse * 0.85).toFixed(2)})`
                    : bestColor === 'orange'
                    ? `rgba(253, 186, 116, ${(bestPulse * 0.85).toFixed(2)})`
                    : `rgba(186, 230, 253, ${(bestPulse * 0.85).toFixed(2)})`;
                const innerRgba =
                  bestColor === 'red'
                    ? `rgba(248, 113, 113, ${(bestPulse * 0.72).toFixed(2)})`
                    : bestColor === 'orange'
                    ? `rgba(251, 146, 60, ${(bestPulse * 0.7).toFixed(2)})`
                    : `rgba(224, 242, 254, ${(bestPulse * 0.65).toFixed(2)})`;
                ctx.save();
                ctx.beginPath();
                pts.forEach((pt, idx) =>
                  idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
                );
                ctx.closePath();
                ctx.fillStyle = fillRgba;
                ctx.fill();
                ctx.lineWidth = 1.6 + bestPulse * 1.4;
                ctx.strokeStyle = strokeRgba;
                ctx.stroke();

                const innerPts = getHexPolygonPoints(center, (HEX_RADIUS - 1.5) * bestScale);
                ctx.beginPath();
                innerPts.forEach((pt, idx) =>
                  idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
                );
                ctx.closePath();
                ctx.lineWidth = 1.4;
                ctx.strokeStyle = innerRgba;
                ctx.stroke();
                ctx.restore();
              }
            }
          }

          // 1b. Flank Castle Keep Wall & Animated Half-Broken Time Portal
          drawKeepLayer('flank');
          drawCrashLayer('flank');
          const portalFrame = arenaAssets.portalFramesByLayout[layout][portalMode][portalFrameIdx];
          if (portalFrame) {
            const portalDrawX =
              (layout === 'machines_west'
                ? BATTLEFIELD_MIRROR_SUM - PORTAL_PLACEMENT.x - PORTAL_FRAME_SIZE
                : PORTAL_PLACEMENT.x) * ARENA_SCALE;
            ctx.drawImage(
              portalFrame,
              portalDrawX,
              PORTAL_PLACEMENT.y * ARENA_SCALE,
              PORTAL_FRAME_SIZE * ARENA_SCALE,
              PORTAL_FRAME_SIZE * ARENA_SCALE
            );
          }

          // 2. Units (sorted back-to-front by Y, dragged unit drawn on top)
          const activeDrag = dragRef.current;
          const drawUnits: CombatUnit[] =
            phaseRef.current === 'PREP'
              ? [...playerUnits, ...enemyUnits].map((u) => {
                  const pt = arenaHexToPixel(u.hex, layout);
                  const isDragged = activeDrag?.uid === u.uid && activeDrag.moved;
                  const dropAnim = dropAnimsRef.current.get(u.uid);
                  const animState: AnimState = isDragged
                    ? activeDrag.animState
                    : dropAnim
                    ? 'drop'
                    : 'idle';
                  const animFrame = isDragged
                    ? activeDrag.frame
                    : dropAnim
                    ? dropAnim.frame
                    : prepAnimFrameRef.current;

                  const facing: Direction8 =
                    animState === 'lift' || animState === 'float'
                      ? 'S'
                      : animState === 'drop'
                      ? 'N'
                      : u.team === 'enemy' || isEnemyZone(u.hex, layout)
                      ? 'SW'
                      : 'SE';

                  return {
                    ...u,
                    hp: u.def.maxHp,
                    maxHp: u.def.maxHp,
                    shield: 0,
                    maxShield: 260,
                    mana: 0,
                    maxMana: u.def.maxMana,
                    visualX: isDragged
                      ? activeDrag.isMachine
                        ? activeDrag.unitX
                        : activeDrag.x
                      : pt.x,
                    visualY: isDragged
                      ? activeDrag.isMachine
                        ? activeDrag.unitY
                        : activeDrag.y
                      : pt.y,
                    facing,
                    animState,
                    animFrame,
                    animTimer: 0,
                    atkCooldown: 0,
                    deathDone: false,
                    deathRemnantTimer: 0.5,
                    barrierBreakTimer: 0,
                    rageActive: false,
                    angryCalloutTimer: 0,
                    wispTimer: 0,
                    provokeCooldown: 0,
                    provokedThisCast: false,
                    aegisSlamPending: false,
                    vanishCooldown: 0,
                    vanishActiveTimer: 0,
                    stealthEmpowered: false,
                    shadowTeleportPending: false,
                    shadowSlashPending: false,
                    shadowSlashTargetUid: null,
                    rapidStacks: 0,
                    arrowShotPending: false,
                    arrowTargetUid: null,
                    triVolleyPending: false,
                    triVolleyTargetUid: null,
                    fireBoltPending: false,
                    fireBoltTargetUid: null,
                    glacialNovaPending: false,
                    glacialNovaTargetUid: null,
                    tauntedByUid: null,
                    tauntTimer: 0,
                    frozenTimer: 0,
                    paralyzedTimer: 0,
                    rzrFrenzyTimer: 0,
                    rzrHealDone: false,
                    rzrSlamPending: false,
                    exeOriginHex: null,
                    exeAttackTargetUid: null,
                    exeHitDone: false,
                    z4pBolt1Pending: false,
                    z4pBolt2Pending: false,
                    z4pTargetUid: null,
                    z4pThunderPending: false,
                    z4pThunderTargetUid: null,
                    alive: true,
                  };
                })
              : combatUnitsRef.current.filter((u) => {
                  if (!activeIntro) return true;
                  const sched = activeIntro.schedules.get(u.uid);
                  return !sched || activeIntro.elapsed >= sched.startTime;
                });

          drawUnits.sort((a, b) => {
            if (activeDrag?.moved) {
              if (a.uid === activeDrag.uid) return 1;
              if (b.uid === activeDrag.uid) return -1;
            }
            if (a.alive !== b.alive) return a.alive ? 1 : -1;
            return a.visualY - b.visualY;
          });

          for (const u of drawUnits) {
            const deadAlpha = !u.alive && u.deathDone ? Math.max(0, u.deathRemnantTimer / 0.5) : 1;
            if (deadAlpha <= 0) continue;
            const introSched = activeIntro ? activeIntro.schedules.get(u.uid) : undefined;
            const introAlpha =
              activeIntro && introSched && activeIntro.elapsed < introSched.startTime + 0.1
                ? Math.max(0.25, Math.min(1, (activeIntro.elapsed - introSched.startTime) / 0.1))
                : 1;
            const renderAlpha = introAlpha * deadAlpha;
            if (renderAlpha < 1) {
              ctx.save();
              ctx.globalAlpha = renderAlpha;
            }
            if (u.alive) {
              if (phaseRef.current === 'PREP' && u.uid === selectedUid) {
                ctx.beginPath();
                ctx.ellipse(u.visualX, u.visualY + 10, 22, 10, 0, 0, Math.PI * 2);
                ctx.strokeStyle = u.team === 'player' ? '#34d399' : '#fb7185';
                ctx.lineWidth = 2;
                ctx.stroke();
              }

              if (u.tauntTimer > 0) {
                ctx.beginPath();
                ctx.ellipse(u.visualX, u.visualY + 11, 19, 7.5, 0, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
                ctx.lineWidth = 1.6;
                ctx.stroke();
              }

              const liftRatio = Math.min(1, Math.abs(u.glideLiftY ?? 0) / 4);
              ctx.beginPath();
              ctx.ellipse(
                u.visualX,
                u.visualY + 12,
                16 - liftRatio * 1.8,
                6 - liftRatio * 0.7,
                0,
                0,
                Math.PI * 2
              );
              const baseRingAlpha = (0.25 - liftRatio * 0.06).toFixed(2);
              ctx.fillStyle =
                u.team === 'player'
                  ? `rgba(52, 211, 153, ${baseRingAlpha})`
                  : `rgba(244, 63, 94, ${baseRingAlpha})`;
              ctx.fill();
            }

            const isLiveMachineUfoDrag = Boolean(
              activeDrag?.moved && activeDrag.isMachine && activeDrag.uid === u.uid
            );
            const sprite = getCombatSprite(
              u.def,
              u.facing,
              u.animState,
              u.animFrame,
              u.def.id === 'e403' && u.shield > 0 && u.animState !== 'super',
              isLiveMachineUfoDrag,
              u.def.id === 'strider' ? u.rapidStacks : 0
            );
            const scale = UNIT_SPRITE_SCALE;
            const dw = Math.round(sprite.width * scale);
            const dh = Math.round(sprite.height * scale);
            const drawX = Math.round(u.visualX - dw / 2);
            const drawY = Math.round(u.visualY - dh * UNIT_ANCHOR_Y + (u.glideLiftY ?? 0));

            ctx.imageSmoothingEnabled = false;

            const ufoBeamStrength = isLiveMachineUfoDrag && activeDrag
              ? activeDrag.animState === 'float'
                ? 1
                : activeDrag.frame === 0
                ? 0
                : activeDrag.frame === 1
                ? 0.45
                : 1
              : 0;

            // Dynamic angled hover-light cone from the leading UFO down onto the pulled Machine unit
            if (isLiveMachineUfoDrag && activeDrag && ufoBeamStrength > 0.05) {
              const beamTopX = activeDrag.ufoX;
              const beamTopY = activeDrag.ufoY + 3;
              const beamBotX = u.visualX;
              const beamBotY = u.visualY + 8;
              ctx.save();
              const grad = ctx.createLinearGradient(beamTopX, beamTopY, beamBotX, beamBotY);
              grad.addColorStop(0, `rgba(204, 251, 241, ${(0.36 * ufoBeamStrength).toFixed(2)})`);
              grad.addColorStop(0.55, `rgba(94, 234, 212, ${(0.24 * ufoBeamStrength).toFixed(2)})`);
              grad.addColorStop(1, `rgba(45, 212, 191, ${(0.1 * ufoBeamStrength).toFixed(2)})`);

              ctx.beginPath();
              ctx.moveTo(beamTopX - 4, beamTopY);
              ctx.lineTo(beamTopX + 4, beamTopY);
              ctx.lineTo(beamBotX + 20, beamBotY);
              ctx.lineTo(beamBotX - 20, beamBotY);
              ctx.closePath();
              ctx.fillStyle = grad;
              ctx.fill();

              // Inner bright beam core
              ctx.beginPath();
              ctx.moveTo(beamTopX - 2, beamTopY);
              ctx.lineTo(beamTopX + 2, beamTopY);
              ctx.lineTo(beamBotX + 10, beamBotY);
              ctx.lineTo(beamBotX - 10, beamBotY);
              ctx.closePath();
              ctx.fillStyle = `rgba(153, 246, 228, ${(0.16 * ufoBeamStrength).toFixed(2)})`;
              ctx.fill();
              ctx.restore();
            }

            const showRageFlames =
              u.alive &&
              u.def.id === 'barbarian' &&
              u.rageActive &&
              u.animState !== 'passive' &&
              u.animState !== 'lift' &&
              u.animState !== 'float' &&
              u.animState !== 'drop';
            const rageFlameSprites = showRageFlames
              ? drawBarbarianRageFlameSprites(Math.floor(now / 95) % 8)
              : null;

            const showArcherWisps =
              u.alive &&
              u.def.id === 'archer' &&
              u.rapidStacks > 0 &&
              u.animState !== 'passive' &&
              u.animState !== 'lift' &&
              u.animState !== 'float' &&
              u.animState !== 'drop';
            const archerWispSprites = showArcherWisps
              ? drawArcherRapidWispSprites(u.rapidStacks, Math.floor(now / 85) % 8)
              : null;

            const frozenSprites =
              u.alive && u.frozenTimer > 0
                ? drawFrozenStatusSprites(Math.floor(now / 120) % 8)
                : null;
            const paralyzedSprites =
              u.alive && u.paralyzedTimer > 0
                ? drawParalyzedStatusSprites(Math.floor(now / 75) % 8)
                : null;
            const statusJitterX =
              paralyzedSprites && Math.floor(now / 55) % 2 === 0 ? 1 : paralyzedSprites ? -1 : 0;

            if (rageFlameSprites) {
              ctx.drawImage(rageFlameSprites.bg, drawX, drawY, dw, dh);
            }
            if (archerWispSprites) {
              ctx.drawImage(archerWispSprites.bg, drawX, drawY, dw, dh);
            }
            if (frozenSprites) {
              ctx.drawImage(frozenSprites.bg, drawX, drawY, dw, dh);
            }
            if (paralyzedSprites) {
              ctx.drawImage(paralyzedSprites.bg, drawX, drawY, dw, dh);
            }

            const isStealthInvisible =
              u.alive &&
              (u.def.id === 'assassin' || u.def.id === 'exe') &&
              u.vanishActiveTimer > 0 &&
              u.animState !== 'attack' &&
              u.animState !== 'passive' &&
              u.animState !== 'super';
            if (isStealthInvisible) {
              const stealthSprite =
                u.def.id === 'exe'
                  ? getExeVanishGhostSprite(
                      sprite,
                      `${u.def.id}_${u.facing}_${u.animState}_${u.animFrame}`,
                      Math.floor(now / 95) % 8
                    )
                  : getAssassinStealthAuraSprite(
                      sprite,
                      `${u.def.id}_${u.facing}_${u.animState}_${u.animFrame}`,
                      Math.floor(now / 95) % 8
                    );
              ctx.drawImage(stealthSprite, drawX + statusJitterX, drawY, dw, dh);
            } else {
              ctx.drawImage(sprite, drawX + statusJitterX, drawY, dw, dh);
            }

            if (rageFlameSprites) {
              ctx.drawImage(rageFlameSprites.fg, drawX, drawY, dw, dh);
            }
            if (archerWispSprites) {
              ctx.drawImage(archerWispSprites.fg, drawX, drawY, dw, dh);
            }
            if (frozenSprites) {
              ctx.drawImage(frozenSprites.fg, drawX, drawY, dw, dh);
            }
            if (paralyzedSprites) {
              ctx.drawImage(paralyzedSprites.fg, drawX, drawY, dw, dh);
            }

            // Active Barrier Bubble around Knight / E-403 while shield > 0 (and not already drawn inside super frames)
            if (
              u.alive &&
              u.shield > 0 &&
              !(u.animState === 'super' && u.animFrame >= (u.def.id === 'e403' ? 6 : 7))
            ) {
              const frames = u.def.id === 'e403' ? redBarrierBubbleFrames : barrierBubbleFrames;
              const bubble = frames[Math.floor(now / 200) % frames.length];
              ctx.drawImage(bubble, drawX, drawY, dw, dh);
            }

            // Shattering Barrier Shards when destroyed
            if (u.barrierBreakTimer > 0) {
              ctx.drawImage(
                u.def.id === 'e403' ? redBarrierBreakSprite : barrierBreakSprite,
                drawX,
                drawY,
                dw,
                dh
              );
            }

            // Live UFO-disk droid + rising tractor pull rings on top when dragging a Machine unit
            if (isLiveMachineUfoDrag && activeDrag) {
              if (ufoBeamStrength > 0.35) {
                const beamTopX = activeDrag.ufoX;
                const beamTopY = activeDrag.ufoY + 4;
                const beamBotX = u.visualX;
                const beamBotY = u.visualY - 8;
                ctx.save();
                for (let r = 0; r < 2; r++) {
                  const phase = ((now / 520 + r * 0.5) % 1);
                  const t = 1 - phase;
                  const rx = 4 + 10 * t;
                  const ry = 1.6 + 2.6 * t;
                  const ringX = beamTopX + (beamBotX - beamTopX) * t;
                  const ringY = beamTopY + (beamBotY - beamTopY) * t;
                  const rAlpha = Math.sin(phase * Math.PI) * 0.55 * ufoBeamStrength;
                  ctx.beginPath();
                  ctx.ellipse(ringX, ringY, rx, ry, 0, 0, Math.PI * 2);
                  ctx.strokeStyle = `rgba(153, 246, 228, ${rAlpha.toFixed(2)})`;
                  ctx.lineWidth = 1.5;
                  ctx.stroke();
                }
                ctx.restore();
              }

              const tiltQuant = Math.round(activeDrag.ufoTilt * 2);
              const tiltStep = Math.max(-2, Math.min(2, tiltQuant)) as -2 | -1 | 0 | 1 | 2;
              const ufoSprite = drawStandaloneMachineUfo(
                activeDrag.ufoPropFrame,
                tiltStep,
                ufoBeamStrength > 0.05
              );
              const uw = Math.round(ufoSprite.width * scale);
              const uh = Math.round(ufoSprite.height * scale);
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(
                ufoSprite,
                Math.round(activeDrag.ufoX - uw / 2),
                Math.round(activeDrag.ufoY - uh / 2),
                uw,
                uh
              );
            }

            if (renderAlpha < 1) {
              ctx.restore();
            }
          }

          // 2b. Multi-Hex Board Skill Effects (Barbarian Whirlwind, Mage Fireball Cascade & Glacial Nova)
          const effSize = Math.round(HEX_RADIUS * 5.3);
          for (const eff of boardEffectsRef.current) {
            const isGlacierFalling = eff.kind === 'glacier' && (eff.frame === 4 || eff.frame === 5);
            const effCanvas =
              eff.kind === 'exe_bsod'
                ? drawExeCyberSlashBoardEffect(eff.frame, eff.dir)
                : eff.kind === 'chain_lightning'
                ? drawZ4pChainLightningBoardEffect(eff.frame, eff.dir, eff.tier === 2 ? 2 : 1)
                : eff.kind === 'thunder_signal'
                ? drawZ4pThunderSignalBoardEffect(eff.frame, eff.dir, eff.tier === 3 ? 3 : 1)
                : eff.kind === 'glacier'
                ? drawGlacierImpactBoardEffect(
                    eff.frame,
                    eff.tier === 3 ? 3 : 1,
                    eff.dir,
                    !isGlacierFalling
                  )
                : drawFireballSpreadBoardEffect(eff.frame, eff.dir, eff.tier === 2 ? 2 : 1);
            const drawX = Math.round(eff.x - effSize / 2);
            const drawY = Math.round(eff.y - effSize / 2);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(effCanvas, drawX, drawY, effSize, effSize);

            if (eff.kind === 'thunder_signal' && eff.frame >= 4 && eff.frame <= 8) {
              const skySprite = drawZ4pSkyPillarExtension(eff.frame, eff.tier === 3 ? 3 : 1);
              const sw = Math.round(effSize * (32 / BOARD_EFFECT_BLUEPRINT));
              const sh = Math.round(effSize * (56 / BOARD_EFFECT_BLUEPRINT));
              ctx.drawImage(
                skySprite,
                Math.round(eff.x - sw / 2),
                Math.round(drawY - sh + 3),
                sw,
                sh
              );
            }

            if (isGlacierFalling) {
              const fallingSprite = drawFallingGlacierSprite(eff.dir);
              const fallDirRad = (DIRECTION_MAP[eff.dir].degrees * Math.PI) / 180;
              const fallCos = Math.cos(fallDirRad);
              const fallSide = Math.abs(fallCos) > 0.25 ? Math.sign(fallCos) : 1;
              const fw = Math.round(effSize * (40 / BOARD_EFFECT_BLUEPRINT));
              const fh = Math.round(effSize * (48 / BOARD_EFFECT_BLUEPRINT));
              const skyLiftY = eff.frame === 4 ? HEX_RADIUS * 3.7 : HEX_RADIUS * 1.75;
              const skyShiftX = -fallSide * (eff.frame === 4 ? HEX_RADIUS * 1.05 : HEX_RADIUS * 0.45);
              ctx.drawImage(
                fallingSprite,
                Math.round(eff.x + skyShiftX - fw / 2),
                Math.round(eff.y - skyLiftY - fh * 0.85),
                fw,
                fh
              );
            }
          }
          for (const u of drawUnits) {
            if (u.alive && u.def.id === 'barbarian' && u.animState === 'super') {
              const effCanvas = drawBarbarianWhirlwindBoardEffect(u.animFrame, u.facing);
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(
                effCanvas,
                Math.round(u.visualX - effSize / 2),
                Math.round(u.visualY - effSize / 2),
                effSize,
                effSize
              );
            } else if (u.alive && u.def.id === 'rzr' && u.animState === 'super') {
              const rawEffCanvas = drawRzrSawstormBoardEffect(u.animFrame, u.facing);
              const bodyMask = drawRzrBodyMask(u.facing, u.animState, u.animFrame);
              const unitScale = UNIT_SPRITE_SCALE;
              const dw = Math.round(bodyMask.width * unitScale);
              const dh = Math.round(bodyMask.height * unitScale);
              const bodyDrawX = Math.round(u.visualX - dw / 2);
              const bodyDrawY = Math.round(u.visualY - dh * UNIT_ANCHOR_Y);
              const effDrawX = Math.round(u.visualX - effSize / 2);
              const effDrawY = Math.round(u.visualY - effSize / 2);
              const effCanvas = maskBoardEffectBehindBody(
                rawEffCanvas,
                bodyMask,
                effDrawX,
                effDrawY,
                effSize,
                effSize,
                bodyDrawX,
                bodyDrawY,
                dw,
                dh
              );
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(effCanvas, effDrawX, effDrawY, effSize, effSize);
            } else if (
              u.alive &&
              u.def.id === 'assassin' &&
              u.animState === 'super' &&
              u.animFrame >= 4
            ) {
              const tgtUnit = drawUnits.find((c) => c.uid === u.shadowSlashTargetUid);
              const effX = tgtUnit ? tgtUnit.visualX : u.visualX;
              const effY = tgtUnit ? tgtUnit.visualY : u.visualY;
              const effCanvas = drawAssassinShadowSlashBoardEffect(u.animFrame, u.facing);
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(
                effCanvas,
                Math.round(effX - effSize / 2),
                Math.round(effY - effSize / 2),
                effSize,
                effSize
              );
            } else if (
              u.alive &&
              u.def.id === 'exe' &&
              u.animState === 'super' &&
              u.animFrame >= 3
            ) {
              const tgtUnit = drawUnits.find((c) => c.uid === u.shadowSlashTargetUid);
              const effX = tgtUnit ? tgtUnit.visualX : u.visualX;
              const effY = tgtUnit ? tgtUnit.visualY : u.visualY;
              const effCanvas = drawExeCyberSlashBoardEffect(u.animFrame, u.facing);
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(
                effCanvas,
                Math.round(effX - effSize / 2),
                Math.round(effY - effSize / 2),
                effSize,
                effSize
              );
            } else if (
              u.alive &&
              (u.def.id === 'archer' || u.def.id === 'strider') &&
              u.animState === 'super'
            ) {
              const volleyEffSize = Math.round(HEX_RADIUS * 6.4);
              const dirRad = (DIRECTION_MAP[u.facing].degrees * Math.PI) / 180;
              let effX = u.visualX + Math.cos(dirRad) * HEX_RADIUS * 2.8;
              let effY = u.visualY + Math.sin(dirRad) * HEX_RADIUS * 2.8;
              if (u.def.id === 'archer') {
                const bowOff = getArcherSuperBowTipOffset(
                  u.facing,
                  u.animFrame,
                  UNIT_SPRITE_SCALE,
                  UNIT_ANCHOR_Y
                );
                const bpShift = 23.5 * (volleyEffSize / BOARD_EFFECT_BLUEPRINT);
                effX = u.visualX + bowOff.dxPx + Math.cos(dirRad) * bpShift;
                effY = u.visualY + bowOff.dyPx + Math.sin(dirRad) * bpShift;
              }
              const effCanvas =
                u.def.id === 'strider'
                  ? drawStriderPlasmaVolleyBoardEffect(u.animFrame, u.facing, 1)
                  : drawArcherLightningArrowsBoardEffect(u.animFrame, u.facing, 1);
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(
                effCanvas,
                Math.round(effX - volleyEffSize / 2),
                Math.round(effY - volleyEffSize / 2),
                volleyEffSize,
                volleyEffSize
              );
            } else if (
              u.alive &&
              u.def.id === 'z4p' &&
              u.animState === 'super' &&
              u.animFrame >= 3 &&
              u.animFrame <= 9
            ) {
              const tipOff = getZ4pSuperTipOffset(
                u.facing,
                u.animFrame,
                UNIT_SPRITE_SCALE,
                UNIT_ANCHOR_Y
              );
              const beamCanvas = drawZ4pCasterSignalBeam(u.animFrame);
              const bw = Math.round(effSize * (24 / BOARD_EFFECT_BLUEPRINT));
              const bh = Math.round(effSize * (48 / BOARD_EFFECT_BLUEPRINT));
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(
                beamCanvas,
                Math.round(u.visualX + tipOff.dxPx - bw / 2),
                Math.round(u.visualY + tipOff.dyPx - bh + 4),
                bw,
                bh
              );
            }
          }

          // 2c. Foreground South Keep Wall & Front Crash Debris (2.5D occlusion over lower edge)
          drawKeepLayer('front');
          drawCrashLayer('front');

          // 2c-2. Garden/Crash easter-egg critters & live wind/biome particle ambience
          drawArenaEasterEggCritters(ctx, ambienceRef.current, now, ARENA_SCALE);
          drawArenaAmbientParticles(ctx, ambienceRef.current, ARENA_SCALE);

          // 2d. HP, Shield, Mana Bars & Callouts (drawn above foreground walls for full legibility)
          for (const u of drawUnits) {
            if (!u.alive) continue;
            if (activeIntro) {
              const sched = activeIntro.schedules.get(u.uid);
              if (sched && !sched.landed) continue;
            }
            const isLiveMachineUfoDrag = Boolean(
              activeDrag?.moved && activeDrag.isMachine && activeDrag.uid === u.uid
            );
            const dw = Math.round(SPRITE_SIZE * UNIT_SPRITE_SCALE);
            const dh = Math.round(SPRITE_SIZE * UNIT_SPRITE_SCALE);
            const drawY = Math.round(u.visualY - dh * UNIT_ANCHOR_Y + (u.glideLiftY ?? 0));
            const barW = 44;
            const bx = Math.round(u.visualX - barW / 2);
            const topAnchorY =
              isLiveMachineUfoDrag && activeDrag
                ? Math.min(drawY, activeDrag.ufoY - 16)
                : drawY;
            const by = Math.round(topAnchorY - 6);

            ctx.fillStyle = '#0f172a';
            ctx.fillRect(bx - 1, by - 1, barW + 2, 8);

            const hpPct = Math.max(0, Math.min(1, u.hp / u.maxHp));
            ctx.fillStyle = u.team === 'player' ? '#10b981' : '#ef4444';
            ctx.fillRect(bx, by, Math.round(barW * hpPct), 4);

            if (u.shield > 0) {
              const shPct = Math.min(1, u.shield / u.maxShield);
              ctx.fillStyle = u.def.id === 'e403' ? '#fca5a5' : '#7dd3fc';
              ctx.fillRect(bx, by, Math.round(barW * shPct), 2);
            }

            const manaPct = Math.max(0, Math.min(1, u.mana / u.maxMana));
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(bx, by + 5, Math.round(barW * manaPct), 2);

            if (u.tauntTimer > 0) {
              const callout = drawTauntedCalloutEffect(Math.floor(now / 110) % 8);
              const tipX = Math.round(u.visualX + 10);
              const tipY = Math.round(u.visualY - 30);
              ctx.drawImage(
                callout,
                tipX - CALLOUT_TIP_ANCHOR.x,
                tipY - CALLOUT_TIP_ANCHOR.y
              );
            } else if (u.angryCalloutTimer > 0) {
              const callout = drawAngryCalloutEffect(Math.floor(now / 100) % 8);
              const tipX = Math.round(u.visualX + 10);
              const tipY = Math.round(u.visualY - 31);
              ctx.drawImage(
                callout,
                tipX - CALLOUT_TIP_ANCHOR.x,
                tipY - CALLOUT_TIP_ANCHOR.y
              );
            }
          }

          // 3. Melee Slash Swipe Arcs
          for (const sw of swipesRef.current) {
            const progress = 1 - sw.life / sw.maxLife;
            const alpha = Math.max(0, 1 - progress * 0.9);
            const sweepEnd = sw.angle - 1.05 + Math.min(1, progress * 1.45) * 2.1;
            const sweepStart = sw.angle - 1.05 + Math.max(0, progress - 0.3) * 2.1;
            if (sweepEnd > sweepStart) {
              const isRedSlash = sw.color === '#ef4444' || sw.color === '#dc2626';
              ctx.save();
              ctx.globalAlpha = alpha * (isRedSlash ? 0.8 : 0.65);
              ctx.strokeStyle = sw.color;
              ctx.lineWidth = isRedSlash ? 4.2 : 5;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.arc(sw.x, sw.y, 17, sweepStart, sweepEnd);
              ctx.stroke();

              ctx.globalAlpha = alpha;
              ctx.strokeStyle = isRedSlash ? '#fecaca' : '#ffffff';
              ctx.lineWidth = isRedSlash ? 2.0 : 3.5;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.arc(sw.x, sw.y, 18.2, sweepStart + 0.08, sweepEnd);
              ctx.stroke();
              ctx.restore();
            }
          }

          // 4. Ranged Projectiles (crisp wooden arrows with cream fletching or piercing glow)
          for (const pr of projectilesRef.current) {
            const mag = Math.hypot(pr.vx, pr.vy) || 1;
            const ux = pr.vx / mag;
            const uy = pr.vy / mag;
            const px = -uy;
            const py = ux;
            const len = pr.piercing ? 16 : 13;
            const tx = pr.x - ux * len;
            const ty = pr.y - uy * len;
            ctx.save();
            if (pr.isArrow) {
              if (pr.piercing) {
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
                ctx.lineWidth = 4.4;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(tx - ux * 10, ty - uy * 10);
                ctx.lineTo(pr.x, pr.y);
                ctx.stroke();
              }
              ctx.strokeStyle = pr.piercing ? '#ffffff' : '#d97706';
              ctx.lineWidth = pr.piercing ? 3.8 : 3.0;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(tx, ty);
              ctx.lineTo(pr.x, pr.y);
              ctx.stroke();
              if (pr.piercing) {
                // Tapered rotating wind ribbon: thicker near arrowhead base, thinning toward end of streak
                const wSegs = 12;
                const startX = pr.x - ux * 2.5;
                const startY = pr.y - uy * 2.5;
                const endX = tx - ux * 10;
                const endY = ty - uy * 10;
                const phase = (pr.x + pr.y) * 0.08;
                ctx.lineCap = 'round';
                for (let ws = 0; ws < wSegs; ws++) {
                  const u0 = ws / wSegs;
                  const u1 = (ws + 1) / wSegs;
                  const hw = 1 - u0;
                  const a0 = u0 * Math.PI * 2.6 + phase;
                  const a1 = u1 * Math.PI * 2.6 + phase;
                  const r0 = 2.0 + Math.pow(hw, 0.75) * 4.2;
                  const r1 = 2.0 + Math.pow(1 - u1, 0.75) * 4.2;
                  ctx.strokeStyle = `rgba(255, 255, 255, ${(0.35 + hw * 0.55).toFixed(2)})`;
                  ctx.lineWidth = 0.8 + Math.pow(hw, 1.4) * 2.6;
                  ctx.beginPath();
                  ctx.moveTo(startX + (endX - startX) * u0 + px * Math.sin(a0) * r0, startY + (endY - startY) * u0 + py * Math.sin(a0) * r0);
                  ctx.lineTo(startX + (endX - startX) * u1 + px * Math.sin(a1) * r1, startY + (endY - startY) * u1 + py * Math.sin(a1) * r1);
                  ctx.stroke();
                }
              } else {
                // Feathered fletching at tail (standard arrows only)
                ctx.strokeStyle = '#fef3c7';
                ctx.lineWidth = 1.9;
                ctx.beginPath();
                ctx.moveTo(tx, ty);
                ctx.lineTo(tx - ux * 2.5 + px * 3.0, ty - uy * 2.5 + py * 3.0);
                ctx.moveTo(tx, ty);
                ctx.lineTo(tx - ux * 2.5 - px * 3.0, ty - uy * 2.5 - py * 3.0);
                ctx.stroke();
              }
              // Broad sharp arrowhead
              ctx.fillStyle = pr.piercing ? '#ffffff' : '#f8fafc';
              ctx.beginPath();
              ctx.moveTo(pr.x + ux * 4.0, pr.y + uy * 4.0);
              ctx.lineTo(pr.x - ux * 2.4 + px * 3.5, pr.y - uy * 2.4 + py * 3.5);
              ctx.lineTo(pr.x - ux * 2.4 - px * 3.5, pr.y - uy * 2.4 - py * 3.5);
              ctx.closePath();
              ctx.fill();
            } else if (pr.isPlasmaLaser) {
              const laserLen = 17;
              const ltx = pr.x - ux * laserLen;
              const lty = pr.y - uy * laserLen;
              // Glowing teal plasma jacket
              ctx.strokeStyle = 'rgba(20, 184, 166, 0.45)';
              ctx.lineWidth = 6.5;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(ltx - ux * 4, lty - uy * 4);
              ctx.lineTo(pr.x, pr.y);
              ctx.stroke();

              // Bright cyan core laser bolt
              ctx.strokeStyle = '#2dd4bf';
              ctx.lineWidth = 3.2;
              ctx.beginPath();
              ctx.moveTo(ltx, lty);
              ctx.lineTo(pr.x, pr.y);
              ctx.stroke();

              // Razor white-hot spine
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(ltx + ux * 2.5, lty + uy * 2.5);
              ctx.lineTo(pr.x + ux * 1.5, pr.y + uy * 1.5);
              ctx.stroke();

              // Containment ring mid-bolt
              const rx = pr.x - ux * 6.5;
              const ry = pr.y - uy * 6.5;
              ctx.strokeStyle = '#99f6e4';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(rx - px * 2.8, ry - py * 2.8);
              ctx.lineTo(rx + px * 2.8, ry + py * 2.8);
              ctx.stroke();
            } else if (pr.isFireBolt) {
              const fireTx = pr.x - ux * 16;
              const fireTy = pr.y - uy * 16;
              ctx.strokeStyle = 'rgba(249, 115, 22, 0.58)';
              ctx.lineWidth = 6.8;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(fireTx, fireTy);
              ctx.lineTo(pr.x, pr.y);
              ctx.stroke();

              ctx.fillStyle = 'rgba(234, 88, 12, 0.38)';
              ctx.beginPath();
              ctx.arc(pr.x, pr.y, 7.2, 0, Math.PI * 2);
              ctx.fill();

              ctx.fillStyle = '#f97316';
              ctx.beginPath();
              ctx.arc(pr.x, pr.y, 5.6, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#fef08a';
              ctx.beginPath();
              ctx.arc(pr.x, pr.y, 2.9, 0, Math.PI * 2);
              ctx.fill();
            } else if (pr.isLightningBolt) {
              const zapTx = pr.x - ux * 16;
              const zapTy = pr.y - uy * 16;
              const mx1 = zapTx + ux * 5.2 + px * 2.4;
              const my1 = zapTy + uy * 5.2 + py * 2.4;
              const mx2 = zapTx + ux * 10.6 - px * 2.2;
              const my2 = zapTy + uy * 10.6 - py * 2.2;

              ctx.strokeStyle = 'rgba(59, 130, 246, 0.58)';
              ctx.lineWidth = 5.4;
              ctx.lineCap = 'round';
              ctx.lineJoin = 'round';
              ctx.beginPath();
              ctx.moveTo(zapTx, zapTy);
              ctx.lineTo(mx1, my1);
              ctx.lineTo(mx2, my2);
              ctx.lineTo(pr.x, pr.y);
              ctx.stroke();

              ctx.strokeStyle = '#93c5fd';
              ctx.lineWidth = 2.6;
              ctx.beginPath();
              ctx.moveTo(zapTx, zapTy);
              ctx.lineTo(mx1, my1);
              ctx.lineTo(mx2, my2);
              ctx.lineTo(pr.x, pr.y);
              ctx.stroke();

              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(mx1, my1);
              ctx.lineTo(mx2, my2);
              ctx.lineTo(pr.x, pr.y);
              ctx.stroke();

              ctx.fillStyle = '#ffffff';
              ctx.beginPath();
              ctx.arc(pr.x, pr.y, 2.4, 0, Math.PI * 2);
              ctx.fill();
            } else {
              ctx.strokeStyle = pr.color;
              ctx.lineWidth = 3;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(tx, ty);
              ctx.lineTo(pr.x, pr.y);
              ctx.stroke();
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(Math.round(pr.x - 1.5), Math.round(pr.y - 1.5), 3, 3);
            }
            ctx.restore();
          }

          // 5. Shield Aura Ranged Deflection Spark Particles, Ground Dust Puffs & Barbarian Rage Wisps
          for (const w of wispsRef.current) {
            const t = Math.max(0, w.life / w.maxLife);
            const sz = Math.max(1, Math.round(w.size * (w.groundDust ? 0.55 + t * 0.65 : t)));
            ctx.save();
            ctx.globalAlpha = t * (w.groundDust ? 0.78 : 0.88);
            ctx.fillStyle = w.color;
            if (w.groundDust) {
              ctx.beginPath();
              ctx.ellipse(Math.round(w.x), Math.round(w.y), sz * 1.2, sz * 0.75, 0, 0, Math.PI * 2);
              ctx.fill();
            } else {
              ctx.fillRect(Math.round(w.x - sz / 2), Math.round(w.y - sz / 2), sz, sz);
              ctx.fillStyle = '#fecaca';
              ctx.fillRect(Math.round(w.x), Math.round(w.y - sz / 2), 1, 1);
            }
            ctx.restore();
          }

          // 5b. Machine Death Flying Scrap Parts (gears, torn armor plates, bolts, copper coils)
          for (const sc of deathScrapsRef.current) {
            const t = sc.age / sc.maxAge;
            const alpha = t > 0.72 ? Math.max(0, (1 - t) / 0.28) : 1;
            if (alpha <= 0.03) continue;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(Math.round(sc.x), Math.round(sc.y));
            ctx.rotate(sc.angle);
            if (sc.kind === 'gear') {
              ctx.fillStyle = '#64748B';
              ctx.fillRect(-3, -3, 6, 6);
              ctx.fillStyle = '#94A3B8';
              ctx.fillRect(-4, -1, 8, 2);
              ctx.fillRect(-1, -4, 2, 8);
              ctx.fillStyle = '#16142A';
              ctx.fillRect(-1, -1, 2, 2);
            } else if (sc.kind === 'plate') {
              ctx.fillStyle = '#234C5D';
              ctx.fillRect(-4, -3, 8, 5);
              ctx.fillStyle = '#4F8FA3';
              ctx.fillRect(-4, -3, 6, 2);
              ctx.fillStyle = '#2EE6D0';
              ctx.fillRect(1, 0, 2, 1);
            } else if (sc.kind === 'coil') {
              ctx.fillStyle = '#92400E';
              ctx.fillRect(-3, -2, 6, 4);
              ctx.fillStyle = '#D97706';
              ctx.fillRect(-2, -2, 2, 4);
              ctx.fillRect(1, -2, 2, 4);
            } else {
              ctx.fillStyle = '#94A3B8';
              ctx.fillRect(-2, -1, 4, 3);
              ctx.fillStyle = '#73B7C4';
              ctx.fillRect(-2, -1, 2, 1);
            }
            ctx.restore();
          }

          // 5c. Human Hero Death Rising Pixel-Art Soul
          for (const s of deathSoulsRef.current) {
            const t = s.age / s.maxAge;
            const fadeIn = Math.min(1, s.age / 0.18);
            const fadeOut = Math.max(0, 1 - Math.max(0, (t - 0.55) / 0.45));
            const alpha = fadeIn * fadeOut * 0.9;
            if (alpha <= 0.03) continue;
            const swayX = Math.sin(s.age * 6.5 + s.seed) * 4.5;
            const sx = Math.round(s.x + swayX);
            const sy = Math.round(s.y);
            ctx.save();
            ctx.globalAlpha = alpha * 0.32;
            ctx.fillStyle = '#7dd3fc';
            ctx.beginPath();
            ctx.ellipse(sx, sy - 4, 9, 11, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.globalAlpha = alpha;
            // Outer pale sky-blue spirit body
            ctx.fillStyle = '#bae6fd';
            ctx.fillRect(sx - 4, sy - 11, 8, 9);
            ctx.fillRect(sx - 5, sy - 9, 10, 6);
            ctx.fillRect(sx - 3, sy - 13, 6, 2);
            // Bright white inner core
            ctx.fillStyle = '#f0f9ff';
            ctx.fillRect(sx - 3, sy - 10, 6, 7);
            ctx.fillRect(sx - 2, sy - 12, 4, 2);
            // Peaceful glowing eyes
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(sx - 2, sy - 9, 1, 2);
            ctx.fillRect(sx + 1, sy - 9, 1, 2);
            // Tapering wispy tail
            const tailFlip = Math.floor(s.age * 8) % 2 === 0 ? 1 : -1;
            ctx.fillStyle = '#bae6fd';
            ctx.fillRect(sx - 2 + tailFlip, sy - 2, 4, 3);
            ctx.fillStyle = '#7dd3fc';
            ctx.fillRect(sx - 1 - tailFlip, sy + 1, 2, 3);
            ctx.fillRect(sx - tailFlip, sy + 4, 1, 2);
            ctx.restore();
          }

          ctx.globalAlpha = 1;

          // 5. Floating Combat Text
          ctx.font = 'bold 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          for (const fl of floatersRef.current) {
            ctx.globalAlpha = Math.min(1, fl.life * 1.6);
            ctx.fillStyle = '#000000';
            ctx.fillText(fl.text, fl.x + 1, fl.y + 1);
            ctx.fillStyle = fl.color;
            ctx.fillText(fl.text, fl.x, fl.y);
          }
          ctx.globalAlpha = 1;
        }
      }

      rafId = requestAnimationFrame(renderArena);
    };

    rafId = requestAnimationFrame(renderArena);
    return () => cancelAnimationFrame(rafId);
  }, [playerUnits, enemyUnits, selectedUid, wave, mapLayout, applyDamage]);

  const recruitThumb = useMemo(
    () => recruitUnit.drawFn(placeTeam === 'enemy' ? 'SW' : 'SE', 'idle', 0),
    [recruitUnit, placeTeam]
  );

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#262e40] pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#f1f5f9] text-balance">
            Hexagonal Battlefield Arena
          </h1>
          <p className="text-sm text-[#94a3b8]">
            Playable 3-biome 7×10 battlefield across Castle Grounds, Ashen Clearing, and Robot Crash Site with live 8-directional combat, passives, supers, and VFX.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-4 px-4 py-2 rounded-lg bg-[#181d29] border border-[#262e40] text-xs font-mono tabular-nums">
            <span className="text-[#cbd5e1]">Wave {wave}</span>
            <span aria-hidden="true" className="text-[#475569]">·</span>
            <span className="text-emerald-400">Green {playerUnits.length}</span>
            <span aria-hidden="true" className="text-[#475569]">·</span>
            <span className="text-rose-400">Red {enemyUnits.length}</span>
          </div>

          <button
            onClick={handleToggleMapLayout}
            disabled={phase !== 'PREP'}
            title={phase !== 'PREP' ? 'Return to Prep phase to flip map sides' : 'Flip Castle & Machines sides'}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-mono font-semibold cursor-pointer disabled:opacity-45 ${
              mapLayout === 'machines_west'
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                : 'bg-[#181d29] border-[#262e40] text-[#cbd5e1] hover:border-[#3b4761]'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>{mapLayout === 'castle_west' ? 'Castle West' : 'Machines West'}</span>
          </button>

          <button
            onClick={() => setSpeedMult((s) => (s === 1 ? 2 : 1))}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-mono font-semibold cursor-pointer ${
              speedMult === 2
                ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                : 'bg-[#181d29] border-[#262e40] text-[#cbd5e1]'
            }`}
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>{speedMult}× Speed</span>
          </button>

          {phase === 'PREP' && (
            <button
              onClick={handleStartBattle}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-slate-950 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start Battle</span>
            </button>
          )}

          {phase === 'COMBAT' && (
            <button
              onClick={() => fireTestRangedBolt()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Test Ranged Shot</span>
            </button>
          )}

          <button
            onClick={handleClearAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 hover:bg-rose-500/25 text-xs font-medium text-rose-300 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear All</span>
          </button>

          <button
            onClick={handleResetRun}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#181d29] border border-[#262e40] hover:border-[#3b4761] text-xs font-medium text-[#cbd5e1] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Arena</span>
          </button>
        </div>
      </div>

      {/* Arena Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <aside className="xl:col-span-3 space-y-4">
          {/* Place Unit Card */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 space-y-3">
            {/* Team Side Selector */}
            <div className="grid grid-cols-2 gap-1.5 bg-[#12161f] border border-[#232a3b] rounded-lg p-1">
              <button
                onClick={() => setPlaceTeam('player')}
                className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  placeTeam === 'player'
                    ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-300'
                    : 'text-[#94a3b8] hover:text-white border border-transparent'
                }`}
              >
                Green Side
              </button>
              <button
                onClick={() => setPlaceTeam('enemy')}
                className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  placeTeam === 'enemy'
                    ? 'bg-rose-500/20 border border-rose-400/60 text-rose-300'
                    : 'text-[#94a3b8] hover:text-white border border-transparent'
                }`}
              >
                Red Side
              </button>
            </div>

            {BATTLER_UNITS.length > 1 && (
              <div className="space-y-2.5 bg-[#12161f] border border-[#232a3b] rounded-lg p-2">
                {UNIT_FACTIONS.filter((f) => f.id !== 'NPC').map((faction) => {
                  const groupUnits = BATTLER_UNITS.filter((u) => u.faction === faction.id);
                  if (groupUnits.length === 0) return null;
                  return (
                    <div key={faction.id} className="space-y-1">
                      <div className="px-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider">
                        <span
                          className={
                            faction.id === 'Machines' ? 'text-orange-400' : 'text-sky-300'
                          }
                        >
                          {faction.label}
                        </span>
                        <span className="font-mono text-[#64748b] tabular-nums">
                          {groupUnits.length}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {groupUnits.map((u) => (
                          <button
                            key={u.id}
                            onClick={() => setRecruitUnitId(u.id)}
                            className={`py-1 px-1.5 rounded text-[11px] font-semibold truncate cursor-pointer ${
                              u.id === recruitUnit.id
                                ? 'bg-[#1f293d] border border-emerald-500/60 text-white'
                                : 'text-[#94a3b8] hover:text-white border border-transparent'
                            }`}
                          >
                            {u.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-lg checker-bg border border-[#262e40] flex items-center justify-center shrink-0">
                <DirectCanvas source={recruitThumb} scale={0.5} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">{recruitUnit.name}</h2>
                <p className="text-xs text-[#94a3b8]">
                  {recruitUnit.role} · Unlimited
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums text-[#cbd5e1]">
              <div className="bg-[#12161f] border border-[#232a3b] rounded p-2">
                HP {recruitUnit.maxHp}
              </div>
              <div className="bg-[#12161f] border border-[#232a3b] rounded p-2">
                DMG {recruitUnit.attackDmg}
              </div>
            </div>

            <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-2.5 text-xs text-[#94a3b8] leading-relaxed">
              <span className="font-semibold text-cyan-400">
                Passive ({recruitUnit.passiveName}):
              </span>{' '}
              {recruitUnit.passiveDesc}
            </div>

            <button
              onClick={handlePlaceUnit}
              disabled={phase !== 'PREP'}
              className={`w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg disabled:opacity-45 text-xs font-semibold cursor-pointer ${
                placeTeam === 'player'
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  : 'bg-rose-500 hover:bg-rose-400 text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                Place {recruitUnit.name} ({placeTeam === 'player' ? 'Green' : 'Red'})
              </span>
            </button>
          </div>

          {/* Selected Unit or Battle Log */}
          {selectedUnit ? (
            <div
              className={`bg-[#181d29] border rounded-xl p-4 space-y-3 ${
                selectedUnit.team === 'player'
                  ? 'border-emerald-500/40'
                  : 'border-rose-500/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">
                    {selectedUnit.def.name}
                  </span>
                  <span
                    className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded ${
                      selectedUnit.team === 'player'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {selectedUnit.team === 'player' ? 'Green' : 'Red'}
                  </span>
                </div>
                <span className="text-xs font-mono text-[#94a3b8]">
                  Hex ({selectedUnit.hex.q}, {selectedUnit.hex.r})
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono text-[#cbd5e1] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Swords className="w-3.5 h-3.5 text-rose-400" />
                  {selectedUnit.def.attackDmg}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-sky-400" />
                  {selectedUnit.def.armor}
                </span>
              </div>
              {phase === 'PREP' && (
                <button
                  onClick={handleRemoveSelected}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs font-medium text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Unit</span>
                </button>
              )}
            </div>
          ) : (
            <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 text-xs text-[#94a3b8] leading-relaxed">
              {battleLog}
            </div>
          )}
        </aside>

        {/* Hex Board */}
        <div className="xl:col-span-9 space-y-3">
          <div className="relative bg-[#181d29] border border-[#262e40] rounded-xl p-4 flex flex-col items-center justify-center overflow-hidden gap-3">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onMouseDown={handleCanvasMouseDown}
              onMouseMove={handleCanvasMouseMove}
              onMouseUp={handleCanvasMouseUp}
              onMouseLeave={() => {
                hoverHexRef.current = null;
                handleCanvasMouseUp();
              }}
              className="w-full max-w-[1040px] h-auto rounded-lg pixelated block cursor-grab active:cursor-grabbing select-none"
            />
            <div className="flex flex-wrap items-center justify-center gap-5 text-[11px] font-mono text-[#94a3b8]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`w-2.5 h-2.5 rounded-xs border border-emerald-400/70 inline-block ${
                    mapLayout === 'castle_west' ? 'bg-[#464935]' : 'bg-[#1F3A40]'
                  }`}
                />
                {mapLayout === 'castle_west' ? 'Castle Grounds' : 'Robot Crash Site'} · Green Zone (Cols 1–3)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#3A3A42] border border-slate-400/50 inline-block" />
                Ashen Clearing · Neutral Zone (Cols 4–6)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`w-2.5 h-2.5 rounded-xs border border-rose-400/70 inline-block ${
                    mapLayout === 'castle_west' ? 'bg-[#1F3A40]' : 'bg-[#464935]'
                  }`}
                />
                {mapLayout === 'castle_west' ? 'Robot Crash Site' : 'Castle Grounds'} · Red Zone (Cols 7–9)
              </span>
            </div>

            {(phase === 'VICTORY' || phase === 'DEFEAT') && showResultOverlay && (
              <div className="absolute inset-0 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-[#181d29] border border-[#2c354a] rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
                  <div className="flex justify-center">
                    <Trophy
                      className={`w-10 h-10 ${
                        phase === 'VICTORY'
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-xl font-bold text-white">
                      {phase === 'VICTORY'
                        ? `Wave ${wave} Green Victory`
                        : `Wave ${wave} Red Victory`}
                    </h3>
                    <p className="text-xs text-[#94a3b8]">
                      {phase === 'VICTORY'
                        ? 'Green side held the line! Advance to the next wave or return to prep.'
                        : 'Red side overwhelmed the Green formation. Retry or clear the board.'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={phase === 'VICTORY' ? handleNextWave : handleRetryWave}
                      className={`flex-1 py-2.5 px-4 rounded-lg text-xs font-semibold text-slate-950 cursor-pointer ${
                        phase === 'VICTORY'
                          ? 'bg-emerald-500 hover:bg-emerald-400'
                          : 'bg-amber-500 hover:bg-amber-400'
                      }`}
                    >
                      {phase === 'VICTORY'
                        ? `Advance to Wave ${wave + 1}`
                        : `Retry Wave ${wave}`}
                    </button>
                    <button
                      onClick={handleClearAll}
                      className="py-2.5 px-3 rounded-lg bg-rose-500/20 border border-rose-500/40 hover:bg-rose-500/30 text-xs font-semibold text-rose-300 cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
