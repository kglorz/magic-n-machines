import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import type { ForgeRequest, SpriteLayout } from '../request';

interface Raster {
  width: number;
  height: number;
  data: Buffer;
}

const MAX_PIXELS = 24_000_000;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function image(width: number, height: number): Raster {
  if (width < 1 || height < 1 || width * height > MAX_PIXELS) throw new Error('Image dimensions are outside the supported range.');
  return { width, height, data: Buffer.alloc(width * height * 4) };
}

export function imageFormat(bytes: Buffer): 'png' | 'jpg' {
  if (bytes.length >= 24 && bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) return 'png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  throw new Error('Expected a PNG or JPEG image.');
}

export function decodeImage(bytes: Buffer): Raster {
  if (imageFormat(bytes) === 'png') {
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    if (!width || !height || width * height > MAX_PIXELS) throw new Error('Source PNG exceeds the supported dimensions.');
    return PNG.sync.read(bytes);
  }
  return jpeg.decode(bytes, { maxResolutionInMP: 24, maxMemoryUsageInMB: 256 });
}

export function encodeImage(raster: Raster): Buffer {
  const png = new PNG({ width: raster.width, height: raster.height });
  png.data = raster.data;
  return PNG.sync.write(png);
}

function blit(source: Raster, destination: Raster, sx: number, sy: number, dx: number, dy: number, width: number, height: number): void {
  for (let y = 0; y < height; y++) {
    const start = ((sy + y) * source.width + sx) * 4;
    source.data.copy(destination.data, ((dy + y) * destination.width + dx) * 4, start, start + width * 4);
  }
}

function clearBackground(frame: Raster, color: string, tolerance: number): void {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const { width, height, data } = frame;
  const visited = new Uint8Array(width * height);
  const queue: number[] = [];
  const visit = (index: number) => {
    if (visited[index]) return;
    visited[index] = 1;
    const i = index * 4;
    if (data[i + 3] === 0 || Math.max(Math.abs(data[i] - r), Math.abs(data[i + 1] - g), Math.abs(data[i + 2] - b)) <= tolerance) {
      data.fill(0, i, i + 4);
      queue.push(index);
    }
  };
  for (let x = 0; x < width; x++) { visit(x); visit((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1); }
  for (let i = 0; i < queue.length; i++) {
    const index = queue[i];
    const x = index % width;
    if (x > 0) visit(index - 1);
    if (x < width - 1) visit(index + 1);
    if (index >= width) visit(index - width);
    if (index < width * (height - 1)) visit(index + width);
  }
}

function applyAlpha(frame: Raster, threshold: number | null): void {
  const { data } = frame;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha === 0 || (threshold !== null && alpha < threshold)) data.fill(0, i, i + 4);
    else if (threshold !== null) data[i + 3] = 255;
  }
}

function majorityPixel(frame: Raster, x: number, y: number, dx: number, dy: number): number {
  const counts = new Map<number, number>();
  let selected = 0;
  let largest = 0;
  for (let sy = Math.floor(y); sy < Math.min(frame.height, Math.ceil(y + dy)); sy++) {
    for (let sx = Math.floor(x); sx < Math.min(frame.width, Math.ceil(x + dx)); sx++) {
      const pixel = frame.data.readUInt32BE((sy * frame.width + sx) * 4);
      const coverage = (Math.min(sx + 1, x + dx) - Math.max(sx, x)) * (Math.min(sy + 1, y + dy) - Math.max(sy, y));
      const count = (counts.get(pixel) ?? 0) + coverage;
      counts.set(pixel, count);
      if (count > largest) { selected = pixel; largest = count; }
    }
  }
  return selected;
}

function resizeFrame(frame: Raster, width: number, height: number, method: ForgeRequest['processing']['resize']): Raster {
  if (width === frame.width && height === frame.height) return frame;
  const out = image(width, height);
  const dx = frame.width / width;
  const dy = frame.height / height;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sourceX = Math.min(frame.width - 1, Math.floor((x + 0.5) * dx));
      const sourceY = Math.min(frame.height - 1, Math.floor((y + 0.5) * dy));
      const pixel = method === 'majority' && (dx > 1 || dy > 1)
        ? majorityPixel(frame, x * dx, y * dy, dx, dy)
        : frame.data.readUInt32BE((sourceY * frame.width + sourceX) * 4);
      out.data.writeUInt32BE(pixel, (y * width + x) * 4);
    }
  }
  return out;
}

function alignFrame(frame: Raster, anchor: SpriteLayout['anchor'], frameIndex: number): Raster {
  const { width, height, data } = frame;
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[(y * width + x) * 4 + 3]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return frame;
  const dx = Math.round((width - 1) * anchor.x - (left + right) / 2);
  const dy = Math.round((height - 1) * anchor.y - bottom);
  if (left + dx < 0 || right + dx >= width || top + dy < 0 || bottom + dy >= height) {
    throw new Error(`Frame ${frameIndex + 1} would clip after anchor alignment. Increase cell size or revise the anchor.`);
  }
  const out = image(width, height);
  blit(frame, out, left, top, left + dx, top + dy, right - left + 1, bottom - top + 1);
  return out;
}

export function processImage(source: Raster, { layout, processing }: ForgeRequest): Raster {
  const { columns, rows, frameWidth, frameHeight, directionOrder, anchor } = layout;
  const { sourcePadding, sourceSpacing, sourceDirectionOrder, alphaThreshold, resize, background, alignFeet } = processing;
  const sourceW = (source.width - 2 * sourcePadding - (columns - 1) * sourceSpacing) / columns;
  const sourceH = (source.height - 2 * sourcePadding - (rows - 1) * sourceSpacing) / rows;
  if (!Number.isInteger(sourceW) || !Number.isInteger(sourceH) || sourceW <= 0 || sourceH <= 0) {
    throw new Error(`Source ${source.width}×${source.height} cannot be partitioned into ${columns}×${rows} equal cells with the given padding and spacing.`);
  }
  const out = image(columns * frameWidth, rows * frameHeight);
  for (let row = 0; row < rows; row++) {
    const sourceRow = sourceDirectionOrder ? sourceDirectionOrder.indexOf(directionOrder[row]) : row;
    for (let col = 0; col < columns; col++) {
      const frame = image(sourceW, sourceH);
      const x = sourcePadding + col * (sourceW + sourceSpacing);
      const y = sourcePadding + sourceRow * (sourceH + sourceSpacing);
      blit(source, frame, x, y, 0, 0, sourceW, sourceH);
      if (background) clearBackground(frame, background.color, background.tolerance);
      applyAlpha(frame, alphaThreshold);
      let processed = resizeFrame(frame, frameWidth, frameHeight, resize);
      if (alignFeet) processed = alignFrame(processed, anchor, row * columns + col);
      blit(processed, out, 0, 0, col * frameWidth, row * frameHeight, frameWidth, frameHeight);
    }
  }
  return out;
}

export function extractFrame(sheet: Raster, layout: SpriteLayout, row: number, column: number): Raster {
  if (row < 0 || row >= layout.rows || column < 0 || column >= layout.columns || !Number.isInteger(row) || !Number.isInteger(column)) {
    throw new Error('Frame row and column must be zero-based indices inside the sheet.');
  }
  const { frameWidth, frameHeight } = layout;
  const out = image(frameWidth, frameHeight);
  blit(sheet, out, column * frameWidth, row * frameHeight, 0, 0, frameWidth, frameHeight);
  return out;
}

export function validateImage(image: Raster, { layout, processing }: ForgeRequest) {
  const { frameWidth, frameHeight, rows, columns } = layout;
  if (image.width !== frameWidth * columns || image.height !== frameHeight * rows) {
    throw new Error('Image dimensions disagree with the declared frame grid.');
  }
  const occupied = new Set<number>();
  let hasTransparency = false;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const alpha = image.data[(y * image.width + x) * 4 + 3];
      if (processing.alphaThreshold !== null && alpha !== 0 && alpha !== 255) throw new Error('Expected binary alpha.');
      if (alpha) occupied.add(Math.floor(y / frameHeight) * columns + Math.floor(x / frameWidth));
      else hasTransparency = true;
    }
  }
  if (!occupied.size) throw new Error('The output is entirely transparent.');
  if (processing.requireTransparency && !hasTransparency) throw new Error('The output has no transparent pixels.');
  return {
    width: image.width,
    height: image.height,
    columns,
    rows,
    framesPerDirection: columns,
    frameWidth,
    frameHeight,
    directions: layout.directionOrder,
    directionOrder: layout.directionOrder,
    anchor: layout.anchor,
    fps: layout.fps,
    loop: layout.loop,
    padding: 0,
    spacing: 0,
    blankFrames: Array.from({ length: rows * columns }, (_, i) => i).filter((i) => !occupied.has(i)),
  };
}
