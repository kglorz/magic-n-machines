import { SeededRNG } from '../engine/rng';
import { WORLD_REGIONS, type WorldRegionId } from './codexData';

export const ATLAS_W = 960;
export const ATLAS_H = 600;
export const SANDBOX_CELL_SIZE = 4;
export const SANDBOX_COLUMNS = ATLAS_W / SANDBOX_CELL_SIZE;
export const SANDBOX_ROWS = ATLAS_H / SANDBOX_CELL_SIZE;
export const DEFAULT_SANDBOX_SEED = 'shattered-horizon';

export const CONTINENT_COAST = [
  [122, 230], [166, 128], [268, 74], [440, 66], [635, 90], [790, 146], [838, 242],
  [788, 372], [714, 475], [642, 544], [535, 536], [415, 486], [260, 444], [146, 355], [118, 286],
] as const;

export const SANDBOX_TERRAIN = {
  deep_water: { name: 'Deep ocean', palette: ['#111b2b', '#172639', '#203449'], camp: false },
  ocean: { name: 'Open water', palette: ['#162b3e', '#20394d', '#26475b'], camp: false },
  shoal: { name: 'Coastal shallows', palette: ['#244a53', '#35636a', '#487982'], camp: false },
  beach: { name: 'Beach', palette: ['#71634b', '#9c845c', '#c0a575'], camp: true },
  lake: { name: 'Lake', palette: ['#254754', '#376779', '#5692a0'], camp: false },
  river: { name: 'River', palette: ['#275060', '#437b85', '#6fa4aa'], camp: false },
  plains: { name: 'Grassland', palette: ['#3c4d33', '#52683d', '#778653'], camp: true },
  woodland: { name: 'Woodland', palette: ['#233d33', '#2f5240', '#497052'], camp: true },
  snow: { name: 'Snowy highlands', palette: ['#576575', '#8296a4', '#c4d0ce'], camp: true },
  rift: { name: 'Geothermal rift', palette: ['#48404a', '#69545c', '#9e7d6e'], camp: false },
  volcanic: { name: 'Volcanic rock', palette: ['#372a2e', '#53393a', '#785048'], camp: false },
  desert: { name: 'Desert dunes', palette: ['#624730', '#916339', '#b88a4b'], camp: true },
  corrupted: { name: 'Cybernetic coastline', palette: ['#1b333a', '#294b52', '#3f676d'], camp: false },
} as const;

export type SandboxTerrain = keyof typeof SANDBOX_TERRAIN;

export interface SandboxCell {
  col: number;
  row: number;
}

export interface SandboxTile {
  terrain: SandboxTerrain;
  regionId: WorldRegionId | null;
  elevation: number;
  variation: number;
}

const REGIONAL_TERRAIN: Record<WorldRegionId, SandboxTerrain> = {
  northern_mountains: 'snow',
  eastern_volcanoes: 'volcanic',
  ice_and_fire: 'rift',
  central_plains: 'plains',
  western_forest: 'woodland',
  southern_desert: 'desert',
  crash_site: 'corrupted',
};

const MELTWATER_COURSE = [
  [320, 139], [326, 166], [313, 194], [332, 218], [324, 242], [283, 250],
  [264, 279], [239, 287], [219, 311], [177, 317], [139, 338], [123, 350],
] as const;

function seedHash(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  }
  return hash >>> 0;
}

function latticeValue(seed: number, x: number, y: number): number {
  let value = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(seed: number, x: number, y: number, scale: number): number {
  const sampleX = x / scale;
  const sampleY = y / scale;
  const ix = Math.floor(sampleX);
  const iy = Math.floor(sampleY);
  const dx = sampleX - ix;
  const dy = sampleY - iy;
  const u = dx * dx * (3 - 2 * dx);
  const v = dy * dy * (3 - 2 * dy);
  const top = latticeValue(seed, ix, iy) * (1 - u) + latticeValue(seed, ix + 1, iy) * u;
  const bottom = latticeValue(seed, ix, iy + 1) * (1 - u) + latticeValue(seed, ix + 1, iy + 1) * u;
  return top * (1 - v) + bottom * v;
}

function segmentDistanceSquared(x: number, y: number, a: readonly [number, number], b: readonly [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const position = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
  return (x - a[0] - position * dx) ** 2 + (y - a[1] - position * dy) ** 2;
}

function coastDistance(x: number, y: number): number {
  let inside = false;
  let closest = Infinity;
  for (let i = 0; i < CONTINENT_COAST.length; i++) {
    const a = CONTINENT_COAST[i];
    const b = CONTINENT_COAST[(i + 1) % CONTINENT_COAST.length];
    if ((a[1] > y) !== (b[1] > y) && x < a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])) inside = !inside;
    closest = Math.min(closest, segmentDistanceSquared(x, y, a, b));
  }
  return Math.sqrt(closest) * (inside ? 1 : -1);
}

function nearestRegion(x: number, y: number) {
  let nearest = WORLD_REGIONS[0];
  let closest = Infinity;
  for (const region of WORLD_REGIONS) {
    const distance = (x - region.x) ** 2 + (y - region.y) ** 2;
    if (distance < closest) {
      nearest = region;
      closest = distance;
    }
  }
  return nearest.id;
}

function sampleRiver(x: number, y: number): number {
  let closest = Infinity;
  for (let i = 1; i < MELTWATER_COURSE.length; i++) {
    closest = Math.min(closest, segmentDistanceSquared(x, y, MELTWATER_COURSE[i - 1], MELTWATER_COURSE[i]));
  }
  return Math.sqrt(closest);
}

export function sandboxCellAt(x: number, y: number): SandboxCell | null {
  if (!(x >= 0 && x < ATLAS_W && y >= 0 && y < ATLAS_H)) return null;
  return { col: Math.floor(x / SANDBOX_CELL_SIZE), row: Math.floor(y / SANDBOX_CELL_SIZE) };
}

export function sandboxTileAt(tiles: readonly SandboxTile[], cell: SandboxCell): SandboxTile {
  return tiles[cell.row * SANDBOX_COLUMNS + cell.col];
}

export function generateWorldSandbox(seed: string): SandboxTile[] {
  const rng = new SeededRNG(seedHash(seed));
  const coastSeed = rng.int(1, 0x7fffffff);
  const heightSeed = rng.int(1, 0x7fffffff);
  const biomeSeed = rng.int(1, 0x7fffffff);
  const detailSeed = rng.int(1, 0x7fffffff);
  const basins = [
    { x: 325, y: 222, rx: 26, ry: 17 },
    { x: 493, y: 335, rx: 24, ry: 11 },
    { x: 358, y: 422, rx: 15, ry: 9 },
  ].map(({ x, y, rx, ry }) => ({ x: x + rng.int(-9, 10), y: y + rng.int(-7, 8), rx: rx + rng.int(-4, 5), ry }));

  const tiles: SandboxTile[] = [];
  for (let row = 0; row < SANDBOX_ROWS; row++) {
    for (let col = 0; col < SANDBOX_COLUMNS; col++) {
      const x = (col + 0.5) * SANDBOX_CELL_SIZE;
      const y = (row + 0.5) * SANDBOX_CELL_SIZE;
      const variation = latticeValue(detailSeed, col, row);
      const roughness = smoothNoise(coastSeed, x, y, 65) * 20 + smoothNoise(detailSeed, x, y, 16) * 8 - 14;
      const shoreline = coastDistance(x, y) + roughness;
      const elevation = smoothNoise(heightSeed, x, y, 74) * 0.72 + smoothNoise(detailSeed, x, y, 22) * 0.28;

      if (shoreline <= 0) {
        const terrain = shoreline < -70 ? 'deep_water' : shoreline < -22 ? 'ocean' : 'shoal';
        tiles.push({ terrain, regionId: null, elevation, variation });
        continue;
      }

      const warpX = (smoothNoise(biomeSeed, x, y, 56) - 0.5) * 47;
      const warpY = (smoothNoise(detailSeed, x, y, 59) - 0.5) * 41;
      const regionId = nearestRegion(x + warpX, y + warpY);
      let terrain = REGIONAL_TERRAIN[regionId];
      const isRuggedCoast = terrain === 'corrupted' || terrain === 'volcanic' || terrain === 'snow';
      const basin = basins.some((lake) => ((x - lake.x) / lake.rx) ** 2 + ((y - lake.y) / lake.ry) ** 2 < 1 + roughness / 30);
      if (shoreline < 9 && !isRuggedCoast) terrain = 'beach';
      if (sampleRiver(x + warpX / 4, y + warpY / 4) < 4.5) terrain = 'river';
      if (basin) terrain = 'lake';

      tiles.push({ terrain, regionId, elevation, variation });
    }
  }
  return tiles;
}
