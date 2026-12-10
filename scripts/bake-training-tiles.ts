/**
 * Bakes the plain grass variants (3x 100x100 PNGs), training tile (100x100 PNG),
 * and side-by-side comparison sheet (400x100 PNG) into src/assets/battlefield/training_tiles/.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  TRAINING_HEX_CX,
  TRAINING_HEX_CY,
  TRAINING_HEX_RADIUS,
  TRAINING_TILES,
  TRAINING_TILE_SIZE,
  auditTrainingTileGrid,
  buildTrainingTileById,
  buildTrainingTilesComparisonSheetGrid,
} from '../src/engine/trainingGroundsTiles';
import type { PixelGrid } from '../src/engine/pixel';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const len = data.length;
  const out = Buffer.allocUnsafe(12 + len);
  out.writeUInt32BE(len, 0);
  out.write(type, 4, 4, 'ascii');
  Buffer.from(data).copy(out, 8);
  const crc = crc32(out.subarray(4, 8 + len));
  out.writeUInt32BE(crc, 8 + len);
  return out;
}

function encodePixelGridPng(grid: PixelGrid): Buffer {
  const w = grid.w;
  const h = grid.h;
  const stride = w * 4;
  const raw = Buffer.allocUnsafe(h * (1 + stride));
  for (let y = 0; y < h; y++) {
    const rowStart = y * (1 + stride);
    raw[rowStart] = 0;
    const srcOffset = y * stride;
    raw.set(grid.data.subarray(srcOffset, srcOffset + stride), rowStart + 1);
  }

  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function main() {
  const outDir = path.resolve(process.cwd(), 'src/assets/battlefield/training_tiles');
  fs.mkdirSync(outDir, { recursive: true });

  const entries: Record<string, unknown> = {};

  for (const tile of TRAINING_TILES) {
    const grid = buildTrainingTileById(tile.id);
    const audit = auditTrainingTileGrid(grid);
    if (audit.semiTransparentPixels > 0 || audit.disallowedColors.length > 0) {
      throw new Error(
        `Tile ${tile.id} failed strict pixel audit: semi=${audit.semiTransparentPixels}, disallowed=${audit.disallowedColors.join(',')}`
      );
    }
    const pngPath = path.join(outDir, tile.file);
    fs.writeFileSync(pngPath, encodePixelGridPng(grid));
    const widthSpan = audit.maxX - audit.minX + 1;
    const heightSpan = audit.maxY - audit.minY + 1;
    console.log(
      `Baked ${tile.file}: ${grid.w}x${grid.h}, bounds x=${audit.minX}..${audit.maxX} (${widthSpan}px), y=${audit.minY}..${audit.maxY} (${heightSpan}px)`
    );
    entries[tile.id] = {
      file: tile.file,
      kind: tile.kind,
      ...(tile.variant ? { variant: tile.variant } : {}),
      width: grid.w,
      height: grid.h,
      bounds: {
        x: audit.minX,
        y: audit.minY,
        width: widthSpan,
        height: heightSpan,
      },
    };
  }

  const sheetGrid = buildTrainingTilesComparisonSheetGrid();
  const sheetAudit = auditTrainingTileGrid(sheetGrid);
  if (sheetAudit.semiTransparentPixels > 0 || sheetAudit.disallowedColors.length > 0) {
    throw new Error(
      `Sheet failed strict pixel audit: semi=${sheetAudit.semiTransparentPixels}, disallowed=${sheetAudit.disallowedColors.join(',')}`
    );
  }
  const sheetFile = 'training_tiles_sheet.png';
  fs.writeFileSync(path.join(outDir, sheetFile), encodePixelGridPng(sheetGrid));
  console.log(`Baked ${sheetFile}: ${sheetGrid.w}x${sheetGrid.h}`);

  const manifest = {
    schemaVersion: 1,
    tileSize: TRAINING_TILE_SIZE,
    hex: {
      orientation: 'pointy-top',
      centerX: TRAINING_HEX_CX,
      centerY: TRAINING_HEX_CY,
      circumradius: TRAINING_HEX_RADIUS,
      soilEdgePx: 6,
    },
    sheet: {
      file: sheetFile,
      width: sheetGrid.w,
      height: sheetGrid.h,
      columns: TRAINING_TILES.length,
      rows: 1,
      cellWidth: TRAINING_TILE_SIZE,
      cellHeight: TRAINING_TILE_SIZE,
      order: TRAINING_TILES.map((t) => t.id),
    },
    tiles: entries,
  };

  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
}

main();
