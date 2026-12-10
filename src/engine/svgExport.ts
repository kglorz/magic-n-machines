/**
 * Crisp Vector SVG & PNG Sprite Exporter
 * Converts pixel-art HTMLCanvasElement sheets into lossless, infinitely scalable
 * vector SVG (<path> rectangles grouped by RGBA color with 2D run merging).
 */

export type ExportFormat = 'svg' | 'png';

interface ActiveSpan {
  x: number;
  y: number;
  w: number;
  h: number;
  col: number;
}

function colorIntToAttrs(col: number): { hex: string; alphaAttr: string } {
  const r = (col >>> 24) & 255;
  const g = (col >>> 16) & 255;
  const b = (col >>> 8) & 255;
  const a = col & 255;
  const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
    .toString(16)
    .padStart(2, '0')}`;
  const alphaAttr = a < 255 ? ` fill-opacity="${(a / 255).toFixed(3)}"` : '';
  return { hex, alphaAttr };
}

export function canvasToSvgString(source: HTMLCanvasElement, scale = 1): string {
  const w = source.width;
  const h = source.height;
  const outW = Math.max(1, Math.round(w * scale));
  const outH = Math.max(1, Math.round(h * scale));

  if (w <= 0 || h <= 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${Math.max(1, w)} ${Math.max(1, h)}" shape-rendering="crispEdges"/>`;
  }

  const ctx = source.getContext('2d');
  if (!ctx) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges"/>`;
  }

  const data = ctx.getImageData(0, 0, w, h).data;
  const pathsByColor = new Map<number, string[]>();
  let active = new Map<string, ActiveSpan>();

  const flushSpan = (span: ActiveSpan) => {
    let list = pathsByColor.get(span.col);
    if (!list) {
      list = [];
      pathsByColor.set(span.col, list);
    }
    list.push(`M${span.x} ${span.y}h${span.w}v${span.h}H${span.x}z`);
  };

  for (let y = 0; y < h; y++) {
    const nextActive = new Map<string, ActiveSpan>();
    const rowBase = y * w * 4;
    let x = 0;

    while (x < w) {
      const idx = rowBase + x * 4;
      const a = data[idx + 3];
      if (a === 0) {
        x++;
        continue;
      }

      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const col = (((r << 24) | (g << 16) | (b << 8) | a) >>> 0);
      const startX = x;
      x++;

      while (x < w) {
        const nIdx = rowBase + x * 4;
        if (
          data[nIdx + 3] !== a ||
          data[nIdx] !== r ||
          data[nIdx + 1] !== g ||
          data[nIdx + 2] !== b
        ) {
          break;
        }
        x++;
      }

      const runW = x - startX;
      const key = `${startX},${runW},${col}`;
      const prev = active.get(key);
      if (prev) {
        prev.h += 1;
        active.delete(key);
        nextActive.set(key, prev);
      } else {
        nextActive.set(key, { x: startX, y, w: runW, h: 1, col });
      }
    }

    for (const leftover of active.values()) {
      flushSpan(leftover);
    }
    active = nextActive;
  }

  for (const leftover of active.values()) {
    flushSpan(leftover);
  }

  const pathElements: string[] = [];
  for (const [col, segments] of pathsByColor.entries()) {
    const { hex, alphaAttr } = colorIntToAttrs(col);
    pathElements.push(`<path fill="${hex}"${alphaAttr} d="${segments.join('')}"/>`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${pathElements.join('')}</svg>`;
}

export function canvasToSvgBlob(source: HTMLCanvasElement, scale = 1): Blob {
  const svg = canvasToSvgString(source, scale);
  return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
}

export function canvasToPngBlob(source: HTMLCanvasElement, scale = 1): Promise<Blob | null> {
  return new Promise((resolve) => {
    const out = document.createElement('canvas');
    out.width = source.width * scale;
    out.height = source.height * scale;
    const ctx = out.getContext('2d');
    if (!ctx) {
      resolve(null);
      return;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0, out.width, out.height);
    out.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadCanvasSvg(
  source: HTMLCanvasElement,
  filename: string,
  scale = 1
): void {
  const blob = canvasToSvgBlob(source, scale);
  downloadBlob(blob, filename);
}
