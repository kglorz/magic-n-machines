import assert from 'node:assert/strict';
import test from 'node:test';
import { getAllHexes, hexDistance, offsetToAxial } from '../engine/hex';
import type { AxialCoord } from '../engine/types';
import { getHexRangeOutline } from './hexRangeOutline';

function contains(point: AxialCoord, outline: readonly AxialCoord[]) {
  let inside = false;
  for (const [index, a] of outline.entries()) {
    const b = outline[(index + 1) % outline.length];
    if ((a.r > point.r) !== (b.r > point.r)
      && point.q < a.q + (b.q - a.q) * (point.r - a.r) / (b.r - a.r)) {
      inside = !inside;
    }
  }
  return inside;
}

test('the pulse outline encloses exactly the affected hexes across the battlefield', () => {
  const board = getAllHexes();
  for (const origin of board) {
    for (const radius of [1, 2]) {
      const outlines = getHexRangeOutline(origin, radius, board);
      assert.equal(outlines.length, 1);
      const [outline] = outlines;
      const expected = board.filter((hex) => hexDistance(hex, origin) <= radius);
      assert.deepEqual(board.filter((hex) => contains(hex, outline)), expected);
      const area = outline.reduce((total, a, index) => {
        const b = outline[(index + 1) % outline.length];
        return total + a.q * b.r - a.r * b.q;
      }, 0) / 2;
      assert.ok(Math.abs(Math.abs(area) - expected.length) < 1e-8);
    }
  }
});

test('the footprint clips to the visible Training Grounds tiles', () => {
  const origin = offsetToAxial(4, 3);
  const visible = getAllHexes().filter(({ r }) => r >= 3 && r < 5);
  const [outline] = getHexRangeOutline(origin, 2, visible);
  const covered = getAllHexes().filter((hex) => contains(hex, outline));
  assert.deepEqual(covered, visible.filter((hex) => hexDistance(hex, origin) <= 2));
});
