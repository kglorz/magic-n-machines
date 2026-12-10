import { HEX_DIRS, hexDistance, hexKey } from '../engine/hex';
import type { AxialCoord } from '../engine/types';

// Clockwise corners in thirds of an axial coordinate, starting at the top.
// Each corner's direction indexes the neighbor across its outgoing edge.
const CORNERS = [
  { q: -1, r: 2, direction: 1 },
  { q: 1, r: 1, direction: 0 },
  { q: 2, r: -1, direction: 5 },
  { q: 1, r: -2, direction: 4 },
  { q: -1, r: -1, direction: 3 },
  { q: -2, r: 1, direction: 2 },
] as const;

export function getHexRangeOutline(
  origin: AxialCoord,
  radius: number,
  boardHexes: readonly AxialCoord[],
): AxialCoord[][] {
  const cells = boardHexes.filter((cell) => hexDistance(origin, cell) <= radius);
  const included = new Set(cells.map(({ q, r }) => hexKey(q, r)));
  const edges = new Map<string, AxialCoord>();

  for (const { q, r } of cells) {
    for (const [index, corner] of CORNERS.entries()) {
      const neighbor = HEX_DIRS[corner.direction];
      if (included.has(hexKey(q + neighbor.q, r + neighbor.r))) continue;

      const next = CORNERS[(index + 1) % CORNERS.length];
      edges.set(hexKey(3 * q + corner.q, 3 * r + corner.r), {
        q: 3 * q + next.q,
        r: 3 * r + next.r,
      });
    }
  }

  const outlines: AxialCoord[][] = [];
  for (const start of edges.keys()) {
    const outline: AxialCoord[] = [];
    let vertex = start;
    while (edges.has(vertex)) {
      const next = edges.get(vertex)!;
      edges.delete(vertex);
      outline.push({ q: next.q / 3, r: next.r / 3 });
      vertex = hexKey(next.q, next.r);
    }
    outlines.push(outline);
  }
  return outlines;
}
