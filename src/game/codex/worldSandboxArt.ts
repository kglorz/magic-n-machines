import {
  SANDBOX_COLUMNS,
  SANDBOX_ROWS,
  SANDBOX_TERRAIN,
  sandboxTileAt,
  type SandboxTile,
} from './worldSandbox';

const PIXELS_PER_CELL = 2;

function drawTerrainDetail(ctx: CanvasRenderingContext2D, tile: SandboxTile, x: number, y: number) {
  switch (tile.terrain) {
    case 'woodland':
      if (tile.variation < 0.85) break;
      ctx.fillStyle = '#21392f';
      ctx.fillRect(x - 1, y, 4, 2);
      ctx.fillRect(x, y - 2, 2, 5);
      ctx.fillStyle = '#60805b';
      ctx.fillRect(x, y - 2, 1, 2);
      break;
    case 'snow':
    case 'volcanic':
    case 'rift': {
      if (tile.elevation < 0.52 || tile.variation < 0.95) break;
      const snow = tile.terrain === 'snow' || (tile.terrain === 'rift' && tile.elevation > 0.65);
      ctx.fillStyle = snow ? '#546875' : '#30272d';
      ctx.fillRect(x - 2, y + 1, 6, 2);
      ctx.fillRect(x - 1, y - 1, 4, 2);
      ctx.fillRect(x, y - 3, 2, 2);
      ctx.fillStyle = snow ? '#d6ded7' : '#c37348';
      ctx.fillRect(x, y - 3, 1, 4);
      ctx.fillRect(x - 1, y + 1, 1, 1);
      break;
    }
    case 'desert':
      if (tile.variation > 0.9) {
        ctx.fillStyle = '#b2834c';
        ctx.fillRect(x - 1, y, 4, 1);
        ctx.fillStyle = '#755331';
        ctx.fillRect(x, y + 1, 3, 1);
      }
      break;
    case 'corrupted':
      if (tile.variation > 0.8) {
        ctx.fillStyle = '#568986';
        ctx.fillRect(x, y - 1, 1, 3);
        ctx.fillRect(x, y + 1, 3, 1);
      }
      break;
    case 'shoal':
    case 'lake':
    case 'river':
      if (tile.variation > 0.94) {
        ctx.fillStyle = '#89adab';
        ctx.fillRect(x, y, 2, 1);
      }
      break;
    case 'plains':
      if (tile.variation > 0.96) {
        ctx.fillStyle = '#81915c';
        ctx.fillRect(x, y, 1, 2);
      }
      break;
  }
}

export function renderWorldSandbox(tiles: readonly SandboxTile[]): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = SANDBOX_COLUMNS * PIXELS_PER_CELL;
  canvas.height = SANDBOX_ROWS * PIXELS_PER_CELL;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  for (let row = 0; row < SANDBOX_ROWS; row++) {
    for (let col = 0; col < SANDBOX_COLUMNS; col++) {
      const tile = sandboxTileAt(tiles, { col, row });
      const upwind = sandboxTileAt(tiles, { col: Math.max(0, col - 1), row: Math.max(0, row - 1) });
      const slope = tile.elevation - upwind.elevation;
      const light = tile.elevation * 0.6 + tile.variation * 0.25 + slope * 3;
      const shade = light > 0.56 ? 2 : light < 0.34 ? 0 : 1;
      ctx.fillStyle = SANDBOX_TERRAIN[tile.terrain].palette[shade];
      ctx.fillRect(col * PIXELS_PER_CELL, row * PIXELS_PER_CELL, PIXELS_PER_CELL, PIXELS_PER_CELL);
    }
  }

  for (let row = 1; row < SANDBOX_ROWS - 1; row++) {
    for (let col = 1; col < SANDBOX_COLUMNS - 1; col++) {
      const tile = sandboxTileAt(tiles, { col, row });
      drawTerrainDetail(ctx, tile, col * PIXELS_PER_CELL, row * PIXELS_PER_CELL);
    }
  }

  return canvas.toDataURL('image/png');
}
