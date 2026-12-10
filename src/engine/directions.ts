/**
 * 8-Directional Mathematics & Types for Hexagonal Autobattler
 * Handles 8 facing angles:
 * - N: Facing directly away from you (North / Back view)
 * - NE: Diagonal back-right
 * - E: East (Right profile)
 * - SE: Diagonal front-right
 * - S: Facing directly towards you (South / Front view)
 * - SW: Diagonal front-left
 * - W: West (Left profile)
 * - NW: Diagonal back-left
 */

export type Direction8 = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

export interface DirectionInfo {
  id: Direction8;
  label: string;
  shortLabel: string;
  arrow: string;
  degrees: number; // 0 = East, 90 = South, 180 = West, 270 = North
  isFacingYou: boolean;
  isFacingAway: boolean;
  baseSide: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W'; // canonical rendered angles
  isFlippedX: boolean; // whether mirrored on X
}

export const DIRECTIONS_8: DirectionInfo[] = [
  {
    id: 'N',
    label: 'North (Facing Away)',
    shortLabel: 'Away (N)',
    arrow: '↑',
    degrees: 270,
    isFacingYou: false,
    isFacingAway: true,
    baseSide: 'N',
    isFlippedX: false,
  },
  {
    id: 'NE',
    label: 'North-East (Away Right)',
    shortLabel: 'NE',
    arrow: '↗',
    degrees: 315,
    isFacingYou: false,
    isFacingAway: false,
    baseSide: 'NE',
    isFlippedX: false,
  },
  {
    id: 'E',
    label: 'East (Right Profile)',
    shortLabel: 'East',
    arrow: '→',
    degrees: 0,
    isFacingYou: false,
    isFacingAway: false,
    baseSide: 'E',
    isFlippedX: false,
  },
  {
    id: 'SE',
    label: 'South-East (Towards Right)',
    shortLabel: 'SE',
    arrow: '↘',
    degrees: 45,
    isFacingYou: false,
    isFacingAway: false,
    baseSide: 'SE',
    isFlippedX: false,
  },
  {
    id: 'S',
    label: 'South (Facing You)',
    shortLabel: 'Facing You (S)',
    arrow: '↓',
    degrees: 90,
    isFacingYou: true,
    isFacingAway: false,
    baseSide: 'S',
    isFlippedX: false,
  },
  {
    id: 'SW',
    label: 'South-West (Towards Left)',
    shortLabel: 'SW',
    arrow: '↙',
    degrees: 135,
    isFacingYou: false,
    isFacingAway: false,
    baseSide: 'SE',
    isFlippedX: true,
  },
  {
    id: 'W',
    label: 'West (Left Profile)',
    shortLabel: 'West',
    arrow: '←',
    degrees: 180,
    isFacingYou: false,
    isFacingAway: false,
    baseSide: 'W',
    isFlippedX: false,
  },
  {
    id: 'NW',
    label: 'North-West (Away Left)',
    shortLabel: 'NW',
    arrow: '↖',
    degrees: 225,
    isFacingYou: false,
    isFacingAway: false,
    baseSide: 'NE',
    isFlippedX: true,
  },
];

export const DIRECTION_MAP: Record<Direction8, DirectionInfo> = DIRECTIONS_8.reduce(
  (acc, d) => {
    acc[d.id] = d;
    return acc;
  },
  {} as Record<Direction8, DirectionInfo>
);

/**
 * Calculates the closest 8-direction from vector (dx, dy).
 * Note: dy > 0 is downwards (towards player / South), dy < 0 is upwards (away from player / North).
 */
export function vectorToDirection8(dx: number, dy: number): Direction8 {
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
    return 'S';
  }

  // atan2 returns radians from -PI to +PI
  let angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angleDeg < 0) angleDeg += 360;

  // 8 sectors of 45 deg centered on:
  // 0: E (337.5 to 22.5)
  // 45: SE (22.5 to 67.5)
  // 90: S (67.5 to 112.5)
  // 135: SW (112.5 to 157.5)
  // 180: W (157.5 to 202.5)
  // 225: NW (202.5 to 247.5)
  // 270: N (247.5 to 292.5)
  // 315: NE (292.5 to 337.5)
  if (angleDeg >= 337.5 || angleDeg < 22.5) return 'E';
  if (angleDeg >= 22.5 && angleDeg < 67.5) return 'SE';
  if (angleDeg >= 67.5 && angleDeg < 112.5) return 'S';
  if (angleDeg >= 112.5 && angleDeg < 157.5) return 'SW';
  if (angleDeg >= 157.5 && angleDeg < 202.5) return 'W';
  if (angleDeg >= 202.5 && angleDeg < 247.5) return 'NW';
  if (angleDeg >= 247.5 && angleDeg < 292.5) return 'N';
  return 'NE';
}

/**
 * Opposite direction (180 degree flip)
 */
export function getOppositeDirection(dir: Direction8): Direction8 {
  const map: Record<Direction8, Direction8> = {
    N: 'S',
    NE: 'SW',
    E: 'W',
    SE: 'NW',
    S: 'N',
    SW: 'NE',
    W: 'E',
    NW: 'SE',
  };
  return map[dir];
}
