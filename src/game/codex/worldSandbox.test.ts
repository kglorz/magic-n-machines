import assert from 'node:assert/strict';
import test from 'node:test';
import { WORLD_REGIONS } from './codexData';
import {
  ATLAS_H,
  ATLAS_W,
  DEFAULT_SANDBOX_SEED,
  SANDBOX_COLUMNS,
  SANDBOX_ROWS,
  SANDBOX_TERRAIN,
  generateWorldSandbox,
  sandboxCellAt,
  sandboxTileAt,
} from './worldSandbox';

test('a sandbox seed reproduces the same terrain and a different seed changes it', () => {
  const world = generateWorldSandbox(DEFAULT_SANDBOX_SEED);
  assert.equal(world.length, SANDBOX_COLUMNS * SANDBOX_ROWS);
  assert.deepEqual(world, generateWorldSandbox(DEFAULT_SANDBOX_SEED));

  const other = generateWorldSandbox('winter-marches');
  const differences = world.filter((tile, index) => tile.terrain !== other[index].terrain).length;
  assert.ok(differences > 100, `Expected visibly different terrain, got ${differences} cells`);
  for (const terrain of Object.keys(SANDBOX_TERRAIN)) {
    assert.ok(world.some((tile) => tile.terrain === terrain), `No ${terrain} on the default map`);
  }
});

test('regional landmarks keep their canon positions and oceans stay outside the continent', () => {
  for (const seed of [DEFAULT_SANDBOX_SEED, 'rift', 'winter-marches', 'dawn', '7vzr']) {
    const tiles = generateWorldSandbox(seed);
    for (const region of WORLD_REGIONS) {
      const cell = sandboxCellAt(region.x, region.y);
      assert.ok(cell);
      const tile = sandboxTileAt(tiles, cell);
      assert.equal(tile.regionId, region.id, `${seed} at ${region.name}`);
    }
    const ocean = sandboxTileAt(tiles, { col: 0, row: 0 });
    assert.equal(ocean.terrain, 'deep_water');
    assert.equal(ocean.regionId, null);
    assert.equal(SANDBOX_TERRAIN[ocean.terrain].camp, false);
  }
});

test('atlas coordinates convert to map cells and reject points outside the viewport', () => {
  assert.deepEqual(sandboxCellAt(0, 0), { col: 0, row: 0 });
  assert.deepEqual(sandboxCellAt(ATLAS_W - 1, ATLAS_H - 1), { col: SANDBOX_COLUMNS - 1, row: SANDBOX_ROWS - 1 });
  assert.equal(sandboxCellAt(ATLAS_W, 20), null);
  assert.equal(sandboxCellAt(200, ATLAS_H), null);
  assert.equal(sandboxCellAt(-1, 15), null);
  assert.equal(sandboxCellAt(NaN, 15), null);
});
