import React, { useEffect, useRef } from 'react';
import { canvasToPngBlob, downloadBlob, downloadCanvasSvg } from '../engine/svgExport';

export { downloadCanvasSvg };

interface SheetCanvasProps {
  sheet: HTMLCanvasElement;
  cellW: number;
  cellH: number;
  scale?: number;
  showGrid?: boolean;
  activeCol?: number;
  activeRow?: number;
  onSelectCell?: (row: number, col: number) => void;
  className?: string;
}

export const SheetCanvas: React.FC<SheetCanvasProps> = ({
  sheet,
  cellW,
  cellH,
  scale = 1.5,
  showGrid = true,
  activeCol,
  activeRow,
  onSelectCell,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = Math.round(sheet.width * scale);
  const h = Math.round(sheet.height * scale);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, 0, 0, w, h);

    const cols = Math.round(sheet.width / cellW);
    const rows = Math.round(sheet.height / cellH);

    if (showGrid) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
      ctx.lineWidth = 1;
      for (let col = 1; col < cols; col++) {
        const x = Math.round(col * cellW * scale) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let row = 1; row < rows; row++) {
        const y = Math.round(row * cellH * scale) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    }

    if (
      activeRow !== undefined &&
      activeCol !== undefined &&
      activeRow >= 0 &&
      activeCol >= 0
    ) {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.strokeRect(
        activeCol * cellW * scale + 1,
        activeRow * cellH * scale + 1,
        cellW * scale - 2,
        cellH * scale - 2
      );
    }
  }, [sheet, cellW, cellH, scale, showGrid, activeCol, activeRow, w, h]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onSelectCell || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const cols = Math.round(sheet.width / cellW);
    const rows = Math.round(sheet.height / cellH);
    const col = Math.min(cols - 1, Math.max(0, Math.floor((x / rect.width) * cols)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor((y / rect.height) * rows)));
    onSelectCell(row, col);
  };

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      onClick={handleClick}
      className={`pixelated block ${onSelectCell ? 'cursor-pointer' : ''} ${className}`}
      style={{ width: w, height: h }}
    />
  );
};

interface DirectCanvasProps {
  source: HTMLCanvasElement;
  scale?: number;
  className?: string;
}

export const DirectCanvas: React.FC<DirectCanvasProps> = ({
  source,
  scale = 4,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = Math.round(source.width * scale);
  const h = Math.round(source.height * scale);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0, w, h);
  }, [source, scale, w, h]);

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      className={`pixelated block ${className}`}
      style={{ width: w, height: h }}
    />
  );
};

export function downloadCanvasPng(
  source: HTMLCanvasElement,
  filename: string,
  scale = 1
): void {
  canvasToPngBlob(source, scale).then((blob) => {
    if (blob) downloadBlob(blob, filename);
  });
}
