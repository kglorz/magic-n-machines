/**
 * Live Battlefield Ambience & Easter-Egg Critter/Drone Engine
 *
 * Renders subtle 60fps atmospheric motion on the playable Hex Arena canvas:
 * 1) Outer-terrain robot wreck optic/spark flickers matching battlefieldOuterTerrain.ts
 * 2) Random moving easter-egg life:
 *    - Castle Garden side: wandering colorful butterflies (gold, sky, lilac) & buzzing bees
 *    - Robot Crash Site side: tiny scavenger micro-drones with scan pings & mechanical spark-flies
 * 3) Ambient Particle Effects:
 *    - Sweeping pixel-art Arena Wind Gust ribbons & carried leaves/ash specks
 *    - Subtle floating golden pollen (Castle), slow-rising embers (Ashen), and teal static motes (Crash)
 */
import { ColorRGBA, PixelGrid, hex } from './pixel';
import { BATTLEFIELD_H, BATTLEFIELD_MIRROR_SUM, BATTLEFIELD_W, MapSideLayout } from './battlefieldOuterTerrain';
import { Direction8, vectorToDirection8 } from './directions';
import type { AnimState } from './directionalSprites';

const ARENA_W_NATIVE = BATTLEFIELD_W;
const ARENA_H_NATIVE = BATTLEFIELD_H;

function mapAmbienceX(x: number, layout: MapSideLayout): number {
  return layout === 'machines_west' ? BATTLEFIELD_MIRROR_SUM - 1 - x : x;
}

// Pre-rendered 2-frame pixel sprites for garden & crash easter eggs
type CritterSprites = [HTMLCanvasElement, HTMLCanvasElement];

let cachedCritterSprites: {
  butterflyGold: CritterSprites;
  butterflyBlue: CritterSprites;
  butterflyLilac: CritterSprites;
  bee: CritterSprites;
  drone: CritterSprites;
  sparkFly: CritterSprites;
} | null = null;

function buildButterflyPair(wingMain: ColorRGBA, wingHi: ColorRGBA): CritterSprites {
  const body = hex('#332419');
  const build = (open: boolean) => {
    const g = new PixelGrid(7, 5);
    if (open) {
      g.rect(0, 0, 2, 2, wingMain);
      g.set(0, 0, wingHi);
      g.rect(5, 0, 2, 2, wingMain);
      g.set(6, 0, wingHi);
      g.rect(1, 2, 2, 2, wingMain);
      g.rect(4, 2, 2, 2, wingMain);
      g.rect(3, 1, 1, 3, body);
    } else {
      g.rect(2, 0, 1, 2, wingHi);
      g.rect(4, 0, 1, 2, wingHi);
      g.rect(2, 2, 1, 2, wingMain);
      g.rect(4, 2, 1, 2, wingMain);
      g.rect(3, 1, 1, 3, body);
    }
    return g.toCanvas();
  };
  return [build(true), build(false)];
}

function buildBeePair(): CritterSprites {
  const gold = hex('#FFD95A');
  const stripe = hex('#4A321F');
  const wing = hex('#E2E8F0');
  const build = (up: boolean) => {
    const g = new PixelGrid(5, 4);
    g.rect(1, 2, 3, 2, gold);
    g.set(2, 2, stripe);
    g.set(2, 3, stripe);
    g.set(4, 2, stripe);
    if (up) {
      g.set(1, 0, wing);
      g.set(2, 1, wing);
    } else {
      g.set(2, 1, wing);
      g.set(3, 1, wing);
    }
    return g.toCanvas();
  };
  return [build(true), build(false)];
}

function buildMiniDronePair(): CritterSprites {
  const shellHi = hex('#73B7C4');
  const shellMid = hex('#32677C');
  const shellDark = hex('#16313E');
  const eyeGlow = hex('#2EE6D0');
  const copper = hex('#D97706');
  const build = (blink: boolean) => {
    const g = new PixelGrid(7, 5);
    g.rect(2, 0, 3, 1, shellHi);
    g.rect(1, 1, 5, 2, shellMid);
    g.set(1, 1, shellHi);
    g.set(5, 2, shellDark);
    g.rect(2, 3, 3, 1, shellDark);
    g.set(3, 0, copper); // tiny antenna nub
    g.set(blink ? 2 : 3, 2, eyeGlow);
    if (blink) g.set(3, 4, eyeGlow);
    return g.toCanvas();
  };
  return [build(false), build(true)];
}

function buildSparkFlyPair(): CritterSprites {
  const steel = hex('#94A3B8');
  const copper = hex('#D97706');
  const spark = hex('#2EE6D0');
  const build = (flash: boolean) => {
    const g = new PixelGrid(5, 4);
    g.rect(1, 1, 3, 2, steel);
    g.set(2, 1, copper);
    g.set(1, 0, flash ? spark : steel);
    g.set(3, 0, flash ? spark : steel);
    if (flash) g.set(0, 2, spark);
    return g.toCanvas();
  };
  return [build(false), build(true)];
}

export function buildGoblinSprites(): {
  walk: CritterSprites;
  panic: CritterSprites;
  alert: HTMLCanvasElement;
} {
  const skinDark = hex('#365314');
  const skinMid = hex('#4D7C0F');
  const skinHi = hex('#84CC16');
  const ragDark = hex('#452719');
  const ragMid = hex('#6B4423');
  const eyeYellow = hex('#FEF08A');
  const eyeRed = hex('#EF4444');
  const darkEye = hex('#14102A');

  const drawGoblinFrame = (stride: boolean, panicked: boolean): HTMLCanvasElement => {
    const g = new PixelGrid(11, 11);
    // Pointy goblin ears
    g.rect(1, 2, 2, 2, skinMid);
    g.set(1, 2, skinHi);
    g.rect(8, 2, 2, 2, skinMid);
    g.set(9, 2, skinHi);
    // Head
    g.rect(3, 1, 5, 4, skinMid);
    g.rect(4, 1, 3, 1, skinHi);
    g.set(5, 3, skinDark); // nose nub
    if (panicked) {
      g.set(4, 2, eyeYellow);
      g.set(6, 2, eyeYellow);
      g.rect(4, 4, 3, 1, darkEye); // wide open scared mouth!
    } else {
      g.set(4, 2, eyeRed);
      g.set(6, 2, eyeRed);
    }
    // Tunic / torso
    g.rect(3, 5, 5, 3, ragMid);
    g.rect(4, 5, 3, 1, ragDark);
    g.set(3, 7, ragDark);
    // Arms (raised in terror when panicked, hunched sneaking when creeping)
    if (panicked) {
      g.rect(1, stride ? 2 : 3, 2, 2, skinMid);
      g.set(1, stride ? 2 : 3, skinHi);
      g.rect(8, stride ? 3 : 2, 2, 2, skinMid);
      g.set(9, stride ? 3 : 2, skinHi);
    } else {
      g.rect(2, 5 + (stride ? 1 : 0), 1, 2, skinDark);
      g.rect(8, 5 + (stride ? 0 : 1), 1, 2, skinDark);
    }
    // Legs
    g.rect(stride ? 3 : 4, 8, 2, 2, skinDark);
    g.rect(stride ? 6 : 5, 8 + (stride ? 1 : 0), 2, 2, skinMid);
    return g.toCanvas();
  };

  const drawAlertBadge = (): HTMLCanvasElement => {
    const g = new PixelGrid(7, 9);
    const bg = hex('#14102A');
    const border = hex('#FACC15');
    const excl = hex('#EF4444');
    g.rect(1, 0, 5, 7, bg);
    g.rect(0, 1, 7, 5, bg);
    g.rect(1, 0, 5, 1, border);
    g.rect(1, 6, 5, 1, border);
    g.set(0, 1, border);
    g.set(6, 1, border);
    g.set(0, 5, border);
    g.set(6, 5, border);
    g.rect(3, 1, 1, 3, excl);
    g.set(3, 5, excl);
    g.rect(2, 7, 2, 1, border);
    g.set(3, 8, bg);
    return g.toCanvas();
  };

  return {
    walk: [drawGoblinFrame(false, false), drawGoblinFrame(true, false)],
    panic: [drawGoblinFrame(false, true), drawGoblinFrame(true, true)],
    alert: drawAlertBadge(),
  };
}

let cachedGoblinSprites: ReturnType<typeof buildGoblinSprites> | null = null;
export function getGoblinSprites() {
  if (!cachedGoblinSprites) {
    cachedGoblinSprites = buildGoblinSprites();
  }
  return cachedGoblinSprites;
}

function getCritterSprites() {
  if (!cachedCritterSprites) {
    cachedCritterSprites = {
      butterflyGold: buildButterflyPair(hex('#E0B050'), hex('#FFD95A')),
      butterflyBlue: buildButterflyPair(hex('#3A5BA0'), hex('#7DD3FC')),
      butterflyLilac: buildButterflyPair(hex('#A855F7'), hex('#E9D5FF')),
      bee: buildBeePair(),
      drone: buildMiniDronePair(),
      sparkFly: buildSparkFlyPair(),
    };
  }
  return cachedCritterSprites;
}

export interface AmbientCritter {
  kind: 'butterfly_gold' | 'butterfly_blue' | 'butterfly_lilac' | 'bee' | 'drone' | 'spark_fly';
  side: 'castle' | 'crash';
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  age: number;
  life: number;
  pauseTimer: number;
  scanPingTimer: number;
  seed: number;
}

export interface AmbientWindGust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  age: number;
  maxAge: number;
  phase: number;
  curl: boolean;
}

export interface AmbientMote {
  zone: 'castle' | 'ash' | 'crash';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  maxAge: number;
  phase: number;
  tint: string;
}

export type GoblinAngleRoute =
  | 'north_to_south'
  | 'south_to_north'
  | 'nw_to_se'
  | 'ne_to_sw'
  | 'sw_to_ne'
  | 'se_to_nw';

export interface GoblinVisitor {
  name: 'Lex';
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  escapeX: number;
  escapeY: number;
  phase: 'sneak' | 'scared' | 'flee';
  dir: Direction8;
  facingLeft?: boolean;
  animState: AnimState;
  pauseTimer: number;
  timer: number;
  age: number;
  route: GoblinAngleRoute;
  wasCombatActive: boolean;
}

export interface ArenaAmbienceState {
  critters: AmbientCritter[];
  gusts: AmbientWindGust[];
  motes: AmbientMote[];
  goblin: GoblinVisitor | null;
  nextCastleSpawn: number;
  nextCrashSpawn: number;
  nextGustSpawn: number;
  nextGoblinSpawn: number;
}

const CASTLE_GARDEN_SPOTS: Array<[number, number]> = [
  [76, 62],
  [91, 59],
  [82, 95],
  [92, 108],
  [87, 134],
  [77, 152],
  [136, 56],
  [174, 57],
  [79, 208],
  [92, 206],
  [75, 238],
  [90, 248],
  [86, 268],
  [90, 284],
  [164, 306],
  [180, 312],
];

const CRASH_WRECK_SPOTS: Array<[number, number]> = [
  [476, 68],
  [484, 36],
  [510, 56],
  [556, 82],
  [574, 204],
  [498, 250],
  [554, 258],
  [504, 294],
  [556, 298],
  [468, 298],
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getCastleSpots(layout: MapSideLayout): Array<[number, number]> {
  return layout === 'castle_west'
    ? CASTLE_GARDEN_SPOTS
    : CASTLE_GARDEN_SPOTS.map(([x, y]) => [mapAmbienceX(x, layout), y]);
}

function getCrashSpots(layout: MapSideLayout): Array<[number, number]> {
  return layout === 'castle_west'
    ? CRASH_WRECK_SPOTS
    : CRASH_WRECK_SPOTS.map(([x, y]) => [mapAmbienceX(x, layout), y]);
}

export function createArenaAmbienceState(
  layout: MapSideLayout = 'castle_west'
): ArenaAmbienceState {
  const motes: AmbientMote[] = [];
  // Seed initial subtle ambient biome motes across the board
  for (let i = 0; i < 10; i++) {
    motes.push(spawnMote('castle', Math.random() * 6, layout));
  }
  for (let i = 0; i < 12; i++) {
    motes.push(spawnMote('ash', Math.random() * 5, layout));
  }
  for (let i = 0; i < 10; i++) {
    motes.push(spawnMote('crash', Math.random() * 5, layout));
  }

  return {
    critters: [
      spawnCastleCritter(true, layout),
      spawnCrashCritter(true, layout),
    ],
    gusts: [spawnWindGust(true)],
    motes,
    goblin: null,
    nextCastleSpawn: 2.2,
    nextCrashSpawn: 2.8,
    nextGustSpawn: 1.8,
    nextGoblinSpawn: 4.5 + Math.random() * 4.5,
  };
}

function spawnCastleCritter(
  startInside = false,
  layout: MapSideLayout = 'castle_west'
): AmbientCritter {
  const kinds: Array<AmbientCritter['kind']> = [
    'butterfly_gold',
    'butterfly_blue',
    'butterfly_lilac',
    'bee',
  ];
  const kind = pick(kinds);
  const spots = getCastleSpots(layout);
  const target = pick(spots);
  const start = startInside
    ? pick(spots)
    : Math.random() < 0.5
      ? [mapAmbienceX(64 + Math.random() * 110, layout), Math.random() < 0.5 ? 28 : 328]
      : [mapAmbienceX(42, layout), 60 + Math.random() * 220];

  return {
    kind,
    side: 'castle',
    x: start[0],
    y: start[1],
    startX: start[0],
    startY: start[1],
    targetX: target[0] + (Math.random() - 0.5) * 18,
    targetY: target[1] + (Math.random() - 0.5) * 14,
    age: 0,
    life: kind === 'bee' ? 5.5 + Math.random() * 3.5 : 7.5 + Math.random() * 4.5,
    pauseTimer: 0,
    scanPingTimer: 0,
    seed: Math.random() * 100,
  };
}

function spawnCrashCritter(
  startInside = false,
  layout: MapSideLayout = 'castle_west'
): AmbientCritter {
  const kind: AmbientCritter['kind'] = Math.random() < 0.56 ? 'drone' : 'spark_fly';
  const spots = getCrashSpots(layout);
  const target = pick(spots);
  const start = startInside
    ? pick(spots)
    : [mapAmbienceX(475 + Math.random() * 105, layout), Math.random() < 0.5 ? 36 : 318];

  return {
    kind,
    side: 'crash',
    x: start[0],
    y: start[1],
    startX: start[0],
    startY: start[1],
    targetX: target[0] + (Math.random() - 0.5) * 16,
    targetY: target[1] + (Math.random() - 0.5) * 14,
    age: 0,
    life: kind === 'drone' ? 7.0 + Math.random() * 4.0 : 5.0 + Math.random() * 3.0,
    pauseTimer: 0,
    scanPingTimer: 0,
    seed: Math.random() * 100,
  };
}

function spawnWindGust(midway = false): AmbientWindGust {
  const y = 46 + Math.random() * 255;
  const x = midway ? 130 + Math.random() * 260 : 40 + Math.random() * 60;
  return {
    x,
    y,
    vx: 62 + Math.random() * 34,
    vy: (Math.random() - 0.45) * 7,
    length: 48 + Math.random() * 32,
    age: midway ? 1.2 : 0,
    maxAge: 5.5 + Math.random() * 2.5,
    phase: Math.random() * Math.PI * 2,
    curl: Math.random() < 0.65,
  };
}

function spawnMote(
  zone: 'castle' | 'ash' | 'crash',
  initialAge = 0,
  layout: MapSideLayout = 'castle_west'
): AmbientMote {
  if (zone === 'castle') {
    const isLeaf = Math.random() < 0.28;
    return {
      zone,
      x: mapAmbienceX(52 + Math.random() * 155, layout),
      y: 42 + Math.random() * 270,
      vx: (layout === 'machines_west' ? -1 : 1) * (4.5 + Math.random() * 6.5),
      vy: (Math.random() - 0.5) * 3.5,
      size: isLeaf ? 2 : 1,
      age: initialAge,
      maxAge: 5.5 + Math.random() * 4.5,
      phase: Math.random() * Math.PI * 2,
      tint: isLeaf ? '#A3A87C' : Math.random() < 0.6 ? '#FEF08A' : '#93C5FD',
    };
  }
  if (zone === 'ash') {
    const isEmber = Math.random() < 0.55;
    return {
      zone,
      x: mapAmbienceX(205 + Math.random() * 215, layout),
      y: 48 + Math.random() * 268,
      vx: 3.5 + Math.random() * 5.0,
      vy: -(5.5 + Math.random() * 6.5),
      size: isEmber ? 1.4 : 1.2,
      age: initialAge,
      maxAge: 4.2 + Math.random() * 3.5,
      phase: Math.random() * Math.PI * 2,
      tint: isEmber ? (Math.random() < 0.45 ? '#FDE047' : '#F59E0B') : '#9CA3AF',
    };
  }
  return {
    zone: 'crash',
    x: mapAmbienceX(440 + Math.random() * 150, layout),
    y: 42 + Math.random() * 274,
    vx: (layout === 'machines_west' ? 1 : -1) * (2.0 + Math.random() * 4.5),
    vy: -(3.0 + Math.random() * 4.5),
    size: 1.3,
    age: initialAge,
    maxAge: 4.0 + Math.random() * 3.5,
    phase: Math.random() * Math.PI * 2,
    tint: Math.random() < 0.5 ? '#2EE6D0' : '#14B8A6',
  };
}

function spawnLexGoblin(
  layout: MapSideLayout = 'castle_west',
  isCombatActive = false
): GoblinVisitor {
  const routes: GoblinAngleRoute[] = [
    'north_to_south',
    'south_to_north',
    'nw_to_se',
    'ne_to_sw',
    'sw_to_ne',
    'se_to_nw',
  ];
  const route = pick(routes);

  let startX = 298;
  let startY = 18;
  let targetX = 308;
  let targetY = 336;
  let escapeX = 298;
  let escapeY = 8;

  switch (route) {
    case 'north_to_south':
      startX = mapAmbienceX(248 + Math.random() * 108, layout);
      startY = 18;
      targetX = mapAmbienceX(255 + Math.random() * 108, layout);
      targetY = 336;
      escapeX = startX + (Math.random() - 0.5) * 28;
      escapeY = 8;
      break;
    case 'south_to_north':
      startX = mapAmbienceX(255 + Math.random() * 108, layout);
      startY = 334;
      targetX = mapAmbienceX(248 + Math.random() * 108, layout);
      targetY = 16;
      escapeX = startX + (Math.random() - 0.5) * 28;
      escapeY = 342;
      break;
    case 'nw_to_se':
      startX = mapAmbienceX(222 + Math.random() * 24, layout);
      startY = 24;
      targetX = mapAmbienceX(370 + Math.random() * 24, layout);
      targetY = 332;
      escapeX = mapAmbienceX(210, layout);
      escapeY = 12;
      break;
    case 'ne_to_sw':
      startX = mapAmbienceX(370 + Math.random() * 24, layout);
      startY = 24;
      targetX = mapAmbienceX(222 + Math.random() * 24, layout);
      targetY = 332;
      escapeX = mapAmbienceX(384, layout);
      escapeY = 12;
      break;
    case 'sw_to_ne':
      startX = mapAmbienceX(222 + Math.random() * 24, layout);
      startY = 330;
      targetX = mapAmbienceX(370 + Math.random() * 24, layout);
      targetY = 22;
      escapeX = mapAmbienceX(210, layout);
      escapeY = 342;
      break;
    case 'se_to_nw':
      startX = mapAmbienceX(370 + Math.random() * 24, layout);
      startY = 330;
      targetX = mapAmbienceX(222 + Math.random() * 24, layout);
      targetY = 22;
      escapeX = mapAmbienceX(384, layout);
      escapeY = 342;
      break;
  }

  const dx = targetX - startX;
  const dy = targetY - startY;
  const initialDir = vectorToDirection8(dx, dy);

  return {
    name: 'Lex',
    x: startX,
    y: startY,
    startX,
    startY,
    targetX,
    targetY,
    escapeX,
    escapeY,
    phase: 'sneak',
    dir: initialDir,
    animState: 'passive',
    pauseTimer: 0,
    timer: 0,
    age: 0,
    route,
    wasCombatActive: isCombatActive,
  };
}

export function stepArenaAmbience(
  state: ArenaAmbienceState,
  dt: number,
  layout: MapSideLayout = 'castle_west',
  isCombatActive = false
): void {
  // 1. Random Castle & Crash Easter-Egg Critters/Drones
  state.nextCastleSpawn -= dt;
  if (state.nextCastleSpawn <= 0) {
    const castleCount = state.critters.filter((c) => c.side === 'castle').length;
    if (castleCount < 2) {
      state.critters.push(spawnCastleCritter(false, layout));
    }
    state.nextCastleSpawn = 4.5 + Math.random() * 5.5;
  }

  state.nextCrashSpawn -= dt;
  if (state.nextCrashSpawn <= 0) {
    const crashCount = state.critters.filter((c) => c.side === 'crash').length;
    if (crashCount < 2) {
      state.critters.push(spawnCrashCritter(false, layout));
    }
    state.nextCrashSpawn = 5.0 + Math.random() * 6.0;
  }

  for (let i = state.critters.length - 1; i >= 0; i--) {
    const c = state.critters[i];
    c.age += dt;
    if (c.age >= c.life) {
      state.critters.splice(i, 1);
      continue;
    }

    if (c.scanPingTimer > 0) {
      c.scanPingTimer = Math.max(0, c.scanPingTimer - dt);
    }

    if (c.pauseTimer > 0) {
      c.pauseTimer -= dt;
      if (c.pauseTimer <= 0) {
        // Pick a new garden spot or crash wreck to wander toward
        const spots = c.side === 'castle' ? getCastleSpots(layout) : getCrashSpots(layout);
        const nextSpot = pick(spots);
        c.targetX = nextSpot[0] + (Math.random() - 0.5) * 14;
        c.targetY = nextSpot[1] + (Math.random() - 0.5) * 12;
      }
      continue;
    }

    const dx = c.targetX - c.x;
    const dy = c.targetY - c.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) {
      if (c.kind === 'drone') {
        c.pauseTimer = 0.9 + Math.random() * 0.7;
        c.scanPingTimer = 0.9;
      } else if (c.kind.startsWith('butterfly')) {
        c.pauseTimer = 0.65 + Math.random() * 0.8;
      } else {
        // Bee & spark-fly dart right onto a new spot with shorter hops
        const spots = c.side === 'castle' ? getCastleSpots(layout) : getCrashSpots(layout);
        const nextSpot = pick(spots);
        c.targetX = nextSpot[0] + (Math.random() - 0.5) * 20;
        c.targetY = nextSpot[1] + (Math.random() - 0.5) * 18;
      }
    } else {
      const speed =
        c.kind === 'bee'
          ? 34
          : c.kind === 'spark_fly'
            ? 38
            : c.kind === 'drone'
              ? 24
              : 16;
      c.x += (dx / dist) * speed * dt;
      c.y += (dy / dist) * speed * dt;
      if (c.kind === 'bee' || c.kind === 'spark_fly') {
        c.x += Math.cos(c.age * 9 + c.seed) * 12 * dt;
        c.y += Math.sin(c.age * 11 + c.seed) * 12 * dt;
      } else if (c.kind.startsWith('butterfly')) {
        c.y += Math.sin(c.age * 6 + c.seed) * 7 * dt;
      }
    }
  }

  // 1b. Lex the NPC Ashen Scavenger Goblin (very small model)
  // - When there is no match (!isCombatActive), Lex continues crossing across the Ashen Grounds in different angles.
  // - When battle starts while Lex is crossing, he immediately gets scared and flees.
  // - During battle (isCombatActive), Lex gets scared near the battlefield (y >= 48 from N, y <= 294 from S) and never steps onto the hexes.
  // - Flees along 8-directional escape trajectories with full 8-directional sprint animation.
  if (!state.goblin) {
    state.nextGoblinSpawn -= dt * (isCombatActive ? 1.4 : 0.85);
    if (state.nextGoblinSpawn <= 0) {
      state.goblin = spawnLexGoblin(layout, isCombatActive);
      state.nextGoblinSpawn = 7.0 + Math.random() * 7.0;
    }
  } else {
    const gob = state.goblin;
    gob.age += dt;

    if (gob.phase === 'sneak') {
      // 1. Check if combat just started while Lex was peacefully crossing
      const combatJustStarted = !gob.wasCombatActive && isCombatActive;

      // 2. Check if near the hex battlefield during combat (hex rows span y = 52..292)
      // Lex gets scared when approaching near the battlefield; he never steps on the hexes!
      const nearHexBoardDuringBattle =
        isCombatActive &&
        ((gob.startY < 60 && gob.y >= 48) ||
          (gob.startY > 280 && gob.y <= 294) ||
          (gob.y >= 48 && gob.y <= 294 && gob.age > 0.8));

      if (combatJustStarted || nearHexBoardDuringBattle) {
        gob.phase = 'scared';
        gob.animState = 'hit';
        gob.timer = 0.55;
        // Determine optimal escape trajectory off the nearest ashen edge
        if (gob.y < 175) {
          gob.escapeY = 8;
          gob.escapeX = gob.startX + (Math.random() - 0.5) * 36;
        } else {
          gob.escapeY = 342;
          gob.escapeX = gob.startX + (Math.random() - 0.5) * 36;
        }
        const escDx = gob.escapeX - gob.x;
        const escDy = gob.escapeY - gob.y;
        gob.dir = vectorToDirection8(escDx, escDy);
      } else {
        // Peaceful crossing or cautious advance outside hex perimeter
        if (gob.pauseTimer > 0) {
          gob.pauseTimer -= dt;
          gob.animState = 'passive';
        } else {
          // Occasional pause to sniff/scavenge dropped coins or bolts when peaceful
          if (!isCombatActive && Math.random() < 0.008 && gob.age > 1.2) {
            gob.pauseTimer = 0.55 + Math.random() * 0.45;
          }

          const dx = gob.targetX - gob.x;
          const dy = gob.targetY - gob.y;
          const dist = Math.hypot(dx, dy);

          if (dist > 1.5) {
            gob.dir = vectorToDirection8(dx, dy);
            // Alternate between sneak ('passive') and scurry ('move')
            gob.animState = Math.floor(gob.age / 1.8) % 2 === 0 ? 'passive' : 'move';
            const sneakSpeed = isCombatActive ? 20 : 26;
            gob.x += (dx / dist) * sneakSpeed * dt;
            gob.y += (dy / dist) * sneakSpeed * dt;
          }

          // Successfully crossed the Ashen Grounds to the destination edge
          if (
            dist <= 4 ||
            (gob.startY < 60 && gob.y >= 334) ||
            (gob.startY > 280 && gob.y <= 16)
          ) {
            state.goblin = null;
          }
        }
      }
    } else if (gob.phase === 'scared') {
      gob.timer -= dt;
      gob.animState = 'hit';
      if (gob.timer <= 0) {
        gob.phase = 'flee';
        gob.animState = 'super'; // 8-direction full panic sprint with arms up & saucer eyes
        const escDx = gob.escapeX - gob.x;
        const escDy = gob.escapeY - gob.y;
        gob.dir = vectorToDirection8(escDx, escDy);
      }
    } else {
      // 'flee' phase: sprint away along 8-directional escape trajectory
      const dx = gob.escapeX - gob.x;
      const dy = gob.escapeY - gob.y;
      const dist = Math.hypot(dx, dy);
      gob.dir = vectorToDirection8(dx, dy);
      gob.animState = 'super';
      const fleeSpeed = 88;

      if (dist <= 4 || gob.y <= 12 || gob.y >= 338 || gob.x < 192 || gob.x > 416) {
        state.goblin = null; // safely fled off the map!
      } else {
        gob.x += (dx / dist) * fleeSpeed * dt;
        gob.y += (dy / dist) * fleeSpeed * dt;
      }
    }

    if (state.goblin) {
      state.goblin.wasCombatActive = isCombatActive;
    }
  }

  // 2. Ambient Wind Gusts
  state.nextGustSpawn -= dt;
  if (state.nextGustSpawn <= 0) {
    if (state.gusts.length < 3) {
      state.gusts.push(spawnWindGust(false));
    }
    state.nextGustSpawn = 2.6 + Math.random() * 2.8;
  }

  for (let i = state.gusts.length - 1; i >= 0; i--) {
    const g = state.gusts[i];
    g.age += dt;
    g.x += g.vx * dt;
    g.y += g.vy * dt + Math.sin(g.age * 2.4 + g.phase) * 3.5 * dt;
    if (g.age >= g.maxAge || g.x > ARENA_W_NATIVE + 30) {
      state.gusts.splice(i, 1);
    }
  }

  // 3. Ambient Biome Motes
  for (let i = 0; i < state.motes.length; i++) {
    const m = state.motes[i];
    m.age += dt;
    m.x += (m.vx + Math.sin(m.age * 1.8 + m.phase) * 2.5) * dt;
    m.y += (m.vy + Math.cos(m.age * 2.1 + m.phase) * 2.0) * dt;
    if (
      m.age >= m.maxAge ||
      m.x < 24 ||
      m.x > ARENA_W_NATIVE - 12 ||
      m.y < 24 ||
      m.y > ARENA_H_NATIVE - 16
    ) {
      state.motes[i] = spawnMote(m.zone, 0, layout);
    }
  }
}

/** Draws subtle flickering lights over the 3 baked-in outer terrain robot wrecks */
export function drawOuterWreckFlickerLights(
  ctx: CanvasRenderingContext2D,
  nowMs: number,
  scale: number,
  layout: MapSideLayout = 'castle_west'
): void {
  const fx = (x: number, w = 1) =>
    (layout === 'machines_west' ? BATTLEFIELD_MIRROR_SUM - x - w : x) * scale;
  const tick = Math.floor(nowMs / 170);
  // Broken E-403 wreck — faint optic
  if (tick % 5 !== 0) {
    ctx.fillStyle = tick % 7 === 0 ? '#2EE6D0' : '#14B8A6';
    ctx.fillRect(fx(479, 1), 70 * scale, scale, scale);
  }
  // Broken RZR wreck — faint red siren glint & spark
  if (tick % 6 === 1 || tick % 6 === 2) {
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(fx(581, 2), 205 * scale, 2 * scale, scale);
  }
  if ((tick + 2) % 4 === 0) {
    ctx.fillStyle = '#2EE6D0';
    ctx.fillRect(fx(589, 1), 209 * scale, scale, scale);
  }
  // Broken Strider wreck — faint plasma droplet spark
  if ((tick + 1) % 3 !== 0) {
    ctx.fillStyle = tick % 4 === 0 ? '#2EE6D0' : '#14B8A6';
    ctx.fillRect(fx(477, 1), 304 * scale, scale, scale);
  }
  // North Tech Building Pinnacle Warning Beacon
  if (Math.floor(nowMs / 600) % 2 === 0) {
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(fx(573, 3), 2 * scale, 3 * scale, 3 * scale);
    ctx.fillStyle = '#FECACA';
    ctx.fillRect(fx(574, 1), 3 * scale, scale, scale);
  }
  // North Tech Building Server Telemetry Activity
  if (tick % 3 === 0) {
    ctx.fillStyle = tick % 6 === 0 ? '#2EE6D0' : '#14B8A6';
    ctx.fillRect(fx(518, 1), 36 * scale, scale, scale);
    ctx.fillRect(fx(540, 1), 38 * scale, scale, scale);
    ctx.fillRect(fx(566, 1), 37 * scale, scale, scale);
  }
  // South Reactor Core Breach Cyan Plasma Pulse
  const pulsePhase = Math.sin(nowMs * 0.005);
  if (pulsePhase > 0) {
    ctx.fillStyle = pulsePhase > 0.65 ? '#2EE6D0' : '#14B8A6';
    ctx.fillRect(fx(536, 4), 308 * scale, 4 * scale, 2 * scale);
  }
  // East Flank Pipeline Conduit Spark
  if (tick % 7 === 2) {
    ctx.fillStyle = '#2EE6D0';
    ctx.fillRect(fx(570, 1), 172 * scale, scale, scale);
  }
}

/** Renders the random moving butterflies/bees (Castle), micro-drones/spark-flies (Crash), and Ashen Goblin */
export function drawArenaEasterEggCritters(
  ctx: CanvasRenderingContext2D,
  state: ArenaAmbienceState,
  nowMs: number,
  scale: number
): void {
  const sprites = getCritterSprites();
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  for (const c of state.critters) {
    const fadeIn = Math.min(1, c.age / 0.55);
    const fadeOut = Math.min(1, (c.life - c.age) / 0.65);
    const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
    if (alpha <= 0.03) continue;

    let pair: CritterSprites;
    let flapMs = 150;
    if (c.kind === 'butterfly_gold') {
      pair = sprites.butterflyGold;
      flapMs = c.pauseTimer > 0 ? 420 : 140;
    } else if (c.kind === 'butterfly_blue') {
      pair = sprites.butterflyBlue;
      flapMs = c.pauseTimer > 0 ? 440 : 150;
    } else if (c.kind === 'butterfly_lilac') {
      pair = sprites.butterflyLilac;
      flapMs = c.pauseTimer > 0 ? 400 : 145;
    } else if (c.kind === 'bee') {
      pair = sprites.bee;
      flapMs = 65;
    } else if (c.kind === 'drone') {
      pair = sprites.drone;
      flapMs = 240;
    } else {
      pair = sprites.sparkFly;
      flapMs = 95;
    }

    const frame = pair[Math.floor((nowMs + c.seed * 40) / flapMs) % 2];
    const bobY =
      c.kind === 'drone'
        ? Math.sin(c.age * 4.5 + c.seed) * 1.4
        : c.pauseTimer > 0
          ? 0
          : Math.sin(c.age * 8 + c.seed) * 1.2;

    const drawX = Math.round((c.x - frame.width / 2) * scale);
    const drawY = Math.round((c.y - frame.height / 2 + bobY) * scale);

    ctx.globalAlpha = alpha * 0.22;
    ctx.fillStyle = '#090b10';
    ctx.beginPath();
    ctx.ellipse(
      Math.round(c.x * scale),
      Math.round((c.y + 4.5) * scale),
      Math.round(2.4 * scale),
      Math.round(1.1 * scale),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Optional faint teal scan ping when micro-drone pauses over a wreck
    if (c.kind === 'drone' && c.scanPingTimer > 0) {
      const p = 1 - c.scanPingTimer / 0.9;
      ctx.globalAlpha = alpha * (1 - p) * 0.55;
      ctx.strokeStyle = '#2EE6D0';
      ctx.lineWidth = Math.max(1, scale * 0.6);
      ctx.beginPath();
      ctx.ellipse(
        Math.round(c.x * scale),
        Math.round((c.y + 4) * scale),
        (2 + p * 6) * scale,
        (1 + p * 2.8) * scale,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    ctx.globalAlpha = alpha * 0.94;
    ctx.drawImage(frame, drawX, drawY, frame.width * scale, frame.height * scale);
  }

  // Render Ashen Clearing Goblin Easter-Egg Visitor
  if (state.goblin) {
    const gob = state.goblin;
    const gobSprites = getGoblinSprites();
    const isPanic = gob.phase !== 'sneak';
    const pair = isPanic ? gobSprites.panic : gobSprites.walk;
    const stepMs = gob.phase === 'flee' ? 80 : gob.phase === 'scared' ? 70 : 180;
    const frame = pair[Math.floor(nowMs / stepMs) % 2];
    const hopY =
      gob.phase === 'scared'
        ? -Math.abs(Math.sin((0.55 - gob.timer) * Math.PI * 3)) * 3.5
        : gob.phase === 'flee'
          ? -Math.abs(Math.sin(gob.age * 24)) * 2.0
          : -Math.abs(Math.sin(gob.age * 9)) * 0.8;
    const shiverX = gob.phase === 'scared' ? (Math.floor(nowMs / 45) % 2 === 0 ? -0.8 : 0.8) : 0;

    // Ground contact shadow
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#090b10';
    ctx.beginPath();
    ctx.ellipse(
      Math.round(gob.x * scale),
      Math.round((gob.y + 4) * scale),
      Math.round(4.0 * scale),
      Math.round(1.6 * scale),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Sprite (exact previous 11x11 model, mirrored horizontally based on heading)
    ctx.globalAlpha = 0.96;
    const gw = frame.width * scale;
    const gh = frame.height * scale;
    const gx = Math.round((gob.x + shiverX) * scale);
    const gy = Math.round((gob.y + hopY) * scale - gh * 0.72);
    ctx.save();
    ctx.translate(gx, gy);
    const isFacingLeft = gob.facingLeft ?? (gob.dir === 'W' || gob.dir === 'NW' || gob.dir === 'SW');
    if (isFacingLeft) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(frame, -gw / 2, 0, gw, gh);
    ctx.restore();

    // Startled "!" popup above goblin when scared or fleeing
    if (gob.phase === 'scared' || (gob.phase === 'flee' && gob.age < 3.5)) {
      const aw = gobSprites.alert.width * scale;
      const ah = gobSprites.alert.height * scale;
      ctx.drawImage(
        gobSprites.alert,
        Math.round(gob.x * scale - aw / 2),
        Math.round(gy - ah - 2 * scale),
        aw,
        ah
      );
    }
  }

  ctx.restore();
}

/** Renders live Ambient Wind Gusts & Biome Motes gently drifting over the arena */
export function drawArenaAmbientParticles(
  ctx: CanvasRenderingContext2D,
  state: ArenaAmbienceState,
  scale: number
): void {
  ctx.save();

  // 1. Subtle Biome Motes (golden garden pollen, ashen embers, crash teal static)
  for (const m of state.motes) {
    const fade = Math.sin((m.age / m.maxAge) * Math.PI);
    const alpha = Math.max(0, Math.min(0.7, fade * 0.68));
    if (alpha <= 0.04) continue;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = m.tint;
    const sz = Math.max(1, Math.round(m.size * scale));
    ctx.fillRect(Math.round(m.x * scale), Math.round(m.y * scale), sz, sz);
  }

  // 2. Sweeping Pixel-Art Arena Wind Gust Ribbons
  for (const g of state.gusts) {
    const lifeT = g.age / g.maxAge;
    const gustAlpha = Math.sin(lifeT * Math.PI) * 0.34;
    if (gustAlpha <= 0.02) continue;

    const steps = Math.max(12, Math.floor(g.length / 2.2));
    for (let s = 0; s < steps; s++) {
      const u = s / (steps - 1);
      const px = g.x + u * g.length;
      if (px < 26 || px > ARENA_W_NATIVE - 18) continue;
      const py = g.y + Math.sin(u * Math.PI * 2.1 + g.phase + g.age * 2.5) * 2.6;
      const segFade = Math.sin(u * Math.PI);
      ctx.globalAlpha = gustAlpha * segFade;
      ctx.fillStyle = u > 0.55 ? '#F1F5F9' : '#CBD5E1';
      ctx.fillRect(Math.round(px * scale), Math.round(py * scale), scale, scale);

      if (g.curl && u > 0.72) {
        const ct = (u - 0.72) / 0.28;
        const cx = px - ct * 4.5;
        const cy = py - Math.sin(ct * Math.PI) * 4.2;
        ctx.globalAlpha = gustAlpha * (1 - ct * 0.5);
        ctx.fillStyle = '#CBD5E1';
        ctx.fillRect(Math.round(cx * scale), Math.round(cy * scale), scale, scale);
      }
    }
  }

  ctx.restore();
}
