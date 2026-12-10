/**
 * Bakes Target Dummy 8-directional sprite sheets + separate shadow layer + metadata JSONs
 * into src/assets/units/neutral/target_dummy/.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { Direction8 } from '../src/engine/directions';
import { PixelGrid, rgbaToHex } from '../src/engine/pixel';
import {
  TARGET_DUMMY_ACTIONS,
  TARGET_DUMMY_SIZE,
  auditTargetDummyFrameGrid,
  buildTargetDummyFrameGrid,
  buildTargetDummyShadowGrid,
} from '../src/engine/targetDummySprites';

const DIRECTIONS: Direction8[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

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
  out.writeUInt32BE(crc32(out.subarray(4, 8 + len)), 8 + len);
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

function blitGrid(dst: PixelGrid, src: PixelGrid, ox: number, oy: number): void {
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const i = (y * src.w + x) * 4;
      const a = src.data[i + 3];
      if (a === 0) continue;
      dst.set(ox + x, oy + y, [src.data[i], src.data[i + 1], src.data[i + 2], a]);
    }
  }
}

function main() {
  const unitRoot = path.resolve(process.cwd(), 'src/assets/units/neutral/target_dummy');
  const spritesDir = path.join(unitRoot, 'sprites');
  fs.mkdirSync(spritesDir, { recursive: true });

  const sheetBuffers = new Map<string, Buffer>();
  const actionEntries: Record<string, unknown> = {};

  for (const meta of TARGET_DUMMY_ACTIONS) {
    const sheetW = meta.frames * TARGET_DUMMY_SIZE;
    const sheetH = DIRECTIONS.length * TARGET_DUMMY_SIZE;
    const sheet = new PixelGrid(sheetW, sheetH);

    for (let row = 0; row < DIRECTIONS.length; row++) {
      const dir = DIRECTIONS[row];
      let deathHoldData: Uint8ClampedArray | null = null;

      for (let col = 0; col < meta.frames; col++) {
        const frameGrid = buildTargetDummyFrameGrid(dir, meta.action, col);
        const audit = auditTargetDummyFrameGrid(frameGrid);
        if (audit.semiTransparentPixels > 0 || audit.disallowedColors.length > 0) {
          throw new Error(
            `TargetDummy ${meta.action} dir=${dir} f=${col} failed audit: semi=${audit.semiTransparentPixels}, badColors=${audit.disallowedColors.join(',')}`
          );
        }

        if (meta.action === 'idle' && dir === 'S' && col === 0) {
          const wSpan = audit.maxX - audit.minX + 1;
          const hSpan = audit.maxY - audit.minY + 1;
          console.log(
            `Idle S frame 0 bounds: x=${audit.minX}..${audit.maxX} (${wSpan}px wide), y=${audit.minY}..${audit.maxY} (${hSpan}px tall)`
          );
        }

        if (meta.action === 'death') {
          if (col === 4) {
            deathHoldData = new Uint8ClampedArray(frameGrid.data);
          } else if (col > 4 && deathHoldData) {
            if (Buffer.compare(Buffer.from(frameGrid.data), Buffer.from(deathHoldData)) !== 0) {
              throw new Error(`Death frame ${col + 1} (dir=${dir}) did not match frame 5 held pile!`);
            }
          }
        }

        blitGrid(sheet, frameGrid, col * TARGET_DUMMY_SIZE, row * TARGET_DUMMY_SIZE);
      }
    }

    const pngBuf = encodePixelGridPng(sheet);
    sheetBuffers.set(meta.action, pngBuf);
    fs.writeFileSync(path.join(spritesDir, `${meta.action}.png`), pngBuf);

    const sheetJson = {
      action: meta.action,
      frames: meta.frames,
      fps: meta.fps,
      loop: meta.loop,
      width: sheetW,
      height: sheetH,
      frameWidth: TARGET_DUMMY_SIZE,
      frameHeight: TARGET_DUMMY_SIZE,
      rows: DIRECTIONS.length,
      columns: meta.frames,
      directions: DIRECTIONS,
    };
    fs.writeFileSync(
      path.join(spritesDir, `${meta.action}.json`),
      JSON.stringify(sheetJson, null, 2) + '\n',
      'utf8'
    );

    actionEntries[meta.action] = {
      file: `sprites/${meta.action}.png`,
      metadataFile: `sprites/${meta.action}.json`,
      ...sheetJson,
    };
    console.log(
      `Baked ${meta.action}.png (${sheetW}x${sheetH}): ${JSON.stringify({
        action: meta.action,
        frames: meta.frames,
        fps: meta.fps,
        loop: meta.loop,
      })}`
    );
  }

  // Verify reused animations are byte-identical to idle
  const idleBuf = sheetBuffers.get('idle')!;
  for (const reused of ['passive', 'super', 'lift', 'float', 'drop'] as const) {
    if (Buffer.compare(sheetBuffers.get(reused)!, idleBuf) !== 0) {
      throw new Error(`Expected ${reused}.png to reuse idle frames unchanged!`);
    }
  }

  // Bake standalone shadow layer (14x5 ellipse, #302c2e @ 75% opacity)
  const shadowGrid = buildTargetDummyShadowGrid();
  let sMinX = 100,
    sMaxX = -1,
    sMinY = 100,
    sMaxY = -1;
  for (let y = 0; y < shadowGrid.h; y++) {
    for (let x = 0; x < shadowGrid.w; x++) {
      const i = (y * shadowGrid.w + x) * 4;
      const a = shadowGrid.data[i + 3];
      if (a === 0) continue;
      if (a !== 191 || rgbaToHex([shadowGrid.data[i], shadowGrid.data[i + 1], shadowGrid.data[i + 2], 255]) !== '#302C2E') {
        throw new Error(`Shadow pixel (${x},${y}) unexpected rgba: ${shadowGrid.data[i]},${shadowGrid.data[i+1]},${shadowGrid.data[i+2]},${a}`);
      }
      if (x < sMinX) sMinX = x;
      if (x > sMaxX) sMaxX = x;
      if (y < sMinY) sMinY = y;
      if (y > sMaxY) sMaxY = y;
    }
  }
  const shadowPng = encodePixelGridPng(shadowGrid);
  fs.writeFileSync(path.join(spritesDir, 'shadow.png'), shadowPng);
  console.log(
    `Baked shadow.png (100x100): ellipse x=${sMinX}..${sMaxX} (${sMaxX - sMinX + 1}px), y=${sMinY}..${sMaxY} (${sMaxY - sMinY + 1}px)`
  );

  const manifest = {
    schemaVersion: 1,
    id: 'target_dummy',
    name: 'Target Dummy',
    role: 'Training Unit',
    frameSize: { width: TARGET_DUMMY_SIZE, height: TARGET_DUMMY_SIZE },
    directions: DIRECTIONS,
    shadow: {
      file: 'sprites/shadow.png',
      width: TARGET_DUMMY_SIZE,
      height: TARGET_DUMMY_SIZE,
      color: '#302c2e',
      opacity: 0.75,
      bounds: { x: sMinX, y: sMinY, width: sMaxX - sMinX + 1, height: sMaxY - sMinY + 1 },
    },
    animations: actionEntries,
  };
  fs.writeFileSync(path.join(unitRoot, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
}

main();
