import zlib from 'node:zlib';

class NodeImageData {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray<ArrayBuffer>;

  constructor(dataOrWidth: Uint8ClampedArray | number, widthOrHeight: number, maybeHeight?: number) {
    if (typeof dataOrWidth === 'number') {
      this.width = dataOrWidth;
      this.height = widthOrHeight;
      this.data = new Uint8ClampedArray(this.width * this.height * 4) as Uint8ClampedArray<ArrayBuffer>;
    } else {
      this.width = widthOrHeight;
      this.height = maybeHeight ?? Math.floor(dataOrWidth.length / (4 * widthOrHeight));
      this.data = new Uint8ClampedArray(dataOrWidth.length) as Uint8ClampedArray<ArrayBuffer>;
      this.data.set(dataOrWidth);
    }
  }
}

interface CtxState {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  globalAlpha: number;
  globalCompositeOperation: string;
  fillStyle: string;
}

function parseColorCss(color: string): [number, number, number, number] {
  const s = color.trim();
  if (s.startsWith('#')) {
    const hexStr = s.slice(1);
    if (hexStr.length === 3) {
      return [
        parseInt(hexStr[0] + hexStr[0], 16),
        parseInt(hexStr[1] + hexStr[1], 16),
        parseInt(hexStr[2] + hexStr[2], 16),
        255,
      ];
    }
    if (hexStr.length >= 6) {
      const r = parseInt(hexStr.slice(0, 2), 16);
      const g = parseInt(hexStr.slice(2, 4), 16);
      const b = parseInt(hexStr.slice(4, 6), 16);
      const a = hexStr.length === 8 ? parseInt(hexStr.slice(6, 8), 16) : 255;
      return [r, g, b, a];
    }
  }
  const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (m) {
    return [
      Number(m[1]) & 255,
      Number(m[2]) & 255,
      Number(m[3]) & 255,
      m[4] !== undefined ? Math.round(Math.max(0, Math.min(1, Number(m[4]))) * 255) : 255,
    ];
  }
  return [0, 0, 0, 255];
}

class NodeCanvas2DContext {
  readonly canvas: NodeCanvas;
  imageSmoothingEnabled = false;
  globalAlpha = 1;
  globalCompositeOperation = 'source-over';
  fillStyle = '#000000';
  // 2D affine matrix: x' = a*x + c*y + e, y' = b*x + d*y + f
  private a = 1;
  private b = 0;
  private c = 0;
  private d = 1;
  private e = 0;
  private f = 0;
  private stack: CtxState[] = [];

  constructor(canvas: NodeCanvas) {
    this.canvas = canvas;
  }

  save(): void {
    this.stack.push({
      a: this.a,
      b: this.b,
      c: this.c,
      d: this.d,
      e: this.e,
      f: this.f,
      globalAlpha: this.globalAlpha,
      globalCompositeOperation: this.globalCompositeOperation,
      fillStyle: this.fillStyle,
    });
  }

  restore(): void {
    const prev = this.stack.pop();
    if (!prev) return;
    this.a = prev.a;
    this.b = prev.b;
    this.c = prev.c;
    this.d = prev.d;
    this.e = prev.e;
    this.f = prev.f;
    this.globalAlpha = prev.globalAlpha;
    this.globalCompositeOperation = prev.globalCompositeOperation;
    this.fillStyle = prev.fillStyle;
  }

  private multiply(ma: number, mb: number, mc: number, md: number, me: number, mf: number): void {
    const na = this.a * ma + this.c * mb;
    const nb = this.b * ma + this.d * mb;
    const nc = this.a * mc + this.c * md;
    const nd = this.b * mc + this.d * md;
    const ne = this.a * me + this.c * mf + this.e;
    const nf = this.b * me + this.d * mf + this.f;
    this.a = na;
    this.b = nb;
    this.c = nc;
    this.d = nd;
    this.e = ne;
    this.f = nf;
  }

  translate(x: number, y: number): void {
    this.multiply(1, 0, 0, 1, x, y);
  }

  scale(x: number, y: number): void {
    this.multiply(x, 0, 0, y, 0, 0);
  }

  rotate(rad: number): void {
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    this.multiply(cos, sin, -sin, cos, 0, 0);
  }

  clearRect(x: number, y: number, w: number, h: number): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.canvas.width, Math.ceil(x + w));
    const y1 = Math.min(this.canvas.height, Math.ceil(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        const idx = (yy * this.canvas.width + xx) * 4;
        this.canvas._buf[idx] = 0;
        this.canvas._buf[idx + 1] = 0;
        this.canvas._buf[idx + 2] = 0;
        this.canvas._buf[idx + 3] = 0;
      }
    }
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    const col = parseColorCss(this.fillStyle);
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.canvas.width, Math.ceil(x + w));
    const y1 = Math.min(this.canvas.height, Math.ceil(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        this.compositePixel(xx, yy, col[0], col[1], col[2], Math.round(col[3] * this.globalAlpha));
      }
    }
  }

  createImageData(w: number, h: number): NodeImageData {
    return new NodeImageData(w, h);
  }

  getImageData(x: number, y: number, w: number, h: number): NodeImageData {
    const out = new NodeImageData(w, h);
    for (let yy = 0; yy < h; yy++) {
      const sy = y + yy;
      if (sy < 0 || sy >= this.canvas.height) continue;
      for (let xx = 0; xx < w; xx++) {
        const sx = x + xx;
        if (sx < 0 || sx >= this.canvas.width) continue;
        const si = (sy * this.canvas.width + sx) * 4;
        const di = (yy * w + xx) * 4;
        out.data[di] = this.canvas._buf[si];
        out.data[di + 1] = this.canvas._buf[si + 1];
        out.data[di + 2] = this.canvas._buf[si + 2];
        out.data[di + 3] = this.canvas._buf[si + 3];
      }
    }
    return out;
  }

  putImageData(img: NodeImageData, dx: number, dy: number): void {
    const ox = Math.round(dx);
    const oy = Math.round(dy);
    for (let yy = 0; yy < img.height; yy++) {
      const ty = oy + yy;
      if (ty < 0 || ty >= this.canvas.height) continue;
      for (let xx = 0; xx < img.width; xx++) {
        const tx = ox + xx;
        if (tx < 0 || tx >= this.canvas.width) continue;
        const si = (yy * img.width + xx) * 4;
        const di = (ty * this.canvas.width + tx) * 4;
        this.canvas._buf[di] = img.data[si];
        this.canvas._buf[di + 1] = img.data[si + 1];
        this.canvas._buf[di + 2] = img.data[si + 2];
        this.canvas._buf[di + 3] = img.data[si + 3];
      }
    }
  }

  drawImage(img: NodeCanvas, ...args: number[]): void {
    let sx = 0;
    let sy = 0;
    let sw = img.width;
    let sh = img.height;
    let dx = 0;
    let dy = 0;
    let dw = img.width;
    let dh = img.height;

    if (args.length === 2) {
      [dx, dy] = args;
    } else if (args.length === 4) {
      [dx, dy, dw, dh] = args;
    } else if (args.length >= 8) {
      [sx, sy, sw, sh, dx, dy, dw, dh] = args;
    }

    if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return;

    // Fast path for identity translate-only 1:1 blit (majority of calls)
    if (
      this.a === 1 &&
      this.b === 0 &&
      this.c === 0 &&
      this.d === 1 &&
      sw === dw &&
      sh === dh &&
      this.globalCompositeOperation === 'source-over'
    ) {
      const ox = Math.round(dx + this.e);
      const oy = Math.round(dy + this.f);
      const startY = Math.max(0, -oy, -sy);
      const endY = Math.min(sh, this.canvas.height - oy, img.height - sy);
      const startX = Math.max(0, -ox, -sx);
      const endX = Math.min(sw, this.canvas.width - ox, img.width - sx);
      for (let yy = startY; yy < endY; yy++) {
        const srcRow = (sy + yy) * img.width;
        const dstRow = (oy + yy) * this.canvas.width;
        for (let xx = startX; xx < endX; xx++) {
          const si = (srcRow + sx + xx) * 4;
          const a0 = img._buf[si + 3];
          if (a0 === 0) continue;
          const saByte = this.globalAlpha === 1 ? a0 : Math.round(a0 * this.globalAlpha);
          if (saByte <= 0) continue;
          this.compositePixelFast((dstRow + ox + xx) * 4, img._buf[si], img._buf[si + 1], img._buf[si + 2], saByte);
        }
      }
      return;
    }

    // Transform bounding box corners to determine destination loop bounds
    const corners = [
      [dx, dy],
      [dx + dw, dy],
      [dx, dy + dh],
      [dx + dw, dy + dh],
    ];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [cx, cy] of corners) {
      const tx = this.a * cx + this.c * cy + this.e;
      const ty = this.b * cx + this.d * cy + this.f;
      if (tx < minX) minX = tx;
      if (tx > maxX) maxX = tx;
      if (ty < minY) minY = ty;
      if (ty > maxY) maxY = ty;
    }

    const det = this.a * this.d - this.b * this.c;
    if (Math.abs(det) < 1e-8) return;

    const pxStart = Math.max(0, Math.floor(minX));
    const pxEnd = Math.min(this.canvas.width, Math.ceil(maxX));
    const pyStart = Math.max(0, Math.floor(minY));
    const pyEnd = Math.min(this.canvas.height, Math.ceil(maxY));

    for (let py = pyStart; py < pyEnd; py++) {
      const ry = py + 0.5 - this.f;
      for (let px = pxStart; px < pxEnd; px++) {
        const rx = px + 0.5 - this.e;
        const localX = (this.d * rx - this.c * ry) / det;
        const localY = (-this.b * rx + this.a * ry) / det;
        const u = (localX - dx) / dw;
        const v = (localY - dy) / dh;
        if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
        const srcX = Math.min(img.width - 1, Math.max(0, Math.floor(sx + u * sw)));
        const srcY = Math.min(img.height - 1, Math.max(0, Math.floor(sy + v * sh)));

        const si = (srcY * img.width + srcX) * 4;
        const saByte = Math.round(img._buf[si + 3] * this.globalAlpha);
        if (saByte <= 0) continue;
        this.compositePixel(px, py, img._buf[si], img._buf[si + 1], img._buf[si + 2], saByte);
      }
    }
  }

  private compositePixelFast(di: number, sr: number, sg: number, sb: number, saByte: number): void {
    const buf = this.canvas._buf;
    if (saByte >= 255) {
      buf[di] = sr;
      buf[di + 1] = sg;
      buf[di + 2] = sb;
      buf[di + 3] = 255;
      return;
    }
    const sa = saByte / 255;
    const da = buf[di + 3] / 255;
    const outA = sa + da * (1 - sa);
    if (outA <= 0) {
      buf[di + 3] = 0;
      return;
    }
    buf[di] = Math.round((sr * sa + buf[di] * da * (1 - sa)) / outA);
    buf[di + 1] = Math.round((sg * sa + buf[di + 1] * da * (1 - sa)) / outA);
    buf[di + 2] = Math.round((sb * sa + buf[di + 2] * da * (1 - sa)) / outA);
    buf[di + 3] = Math.round(outA * 255);
  }

  private compositePixel(x: number, y: number, sr: number, sg: number, sb: number, saByte: number): void {
    const di = (y * this.canvas.width + x) * 4;
    const buf = this.canvas._buf;
    if (this.globalCompositeOperation === 'destination-out') {
      const keep = 1 - saByte / 255;
      buf[di + 3] = Math.round(buf[di + 3] * keep);
      return;
    }
    if (saByte >= 255 && buf[di + 3] === 0) {
      buf[di] = sr;
      buf[di + 1] = sg;
      buf[di + 2] = sb;
      buf[di + 3] = 255;
      return;
    }
    const sa = saByte / 255;
    const da = buf[di + 3] / 255;
    const outA = sa + da * (1 - sa);
    if (outA <= 0) {
      buf[di + 3] = 0;
      return;
    }
    buf[di] = Math.round((sr * sa + buf[di] * da * (1 - sa)) / outA);
    buf[di + 1] = Math.round((sg * sa + buf[di + 1] * da * (1 - sa)) / outA);
    buf[di + 2] = Math.round((sb * sa + buf[di + 2] * da * (1 - sa)) / outA);
    buf[di + 3] = Math.round(outA * 255);
  }
}

class NodeCanvas {
  private _w = 300;
  private _h = 150;
  _buf: Uint8ClampedArray;
  private _ctx: NodeCanvas2DContext;

  constructor() {
    this._buf = new Uint8ClampedArray(this._w * this._h * 4);
    this._ctx = new NodeCanvas2DContext(this);
  }

  get width(): number {
    return this._w;
  }

  set width(val: number) {
    this._w = Math.max(0, Math.floor(val));
    this._buf = new Uint8ClampedArray(this._w * this._h * 4);
  }

  get height(): number {
    return this._h;
  }

  set height(val: number) {
    this._h = Math.max(0, Math.floor(val));
    this._buf = new Uint8ClampedArray(this._w * this._h * 4);
  }

  toBlob(callback: (blob: Blob) => void): void {
    const bytes = encodePng(this as unknown as HTMLCanvasElement);
    callback(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
  }

  getContext(type: string): NodeCanvas2DContext | null {
    return type === '2d' ? this._ctx : null;
  }
}

export function installProceduralCanvas(): void {
  if (typeof document !== 'undefined') return;
  const globals = globalThis as Record<string, unknown>;
  globals.ImageData = NodeImageData;
  globals.document = {
    createElement(tag: string) {
      if (tag !== 'canvas') throw new Error('Procedural canvas only supports canvas elements.');
      return new NodeCanvas();
    },
  };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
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

export function encodePng(canvas: HTMLCanvasElement): Buffer {
  const nc = canvas as unknown as NodeCanvas;
  const w = nc.width;
  const h = nc.height;
  const stride = w * 4;
  const raw = Buffer.allocUnsafe(h * (1 + stride));
  for (let y = 0; y < h; y++) {
    const rowStart = y * (1 + stride);
    raw[rowStart] = 0; // Filter type 0 (None)
    const srcOffset = y * stride;
    raw.set(nc._buf.subarray(srcOffset, srcOffset + stride), rowStart + 1);
  }

  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

