import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Download, Eye, Grid3X3, MousePointer2 } from 'lucide-react';
import {
  CursorId,
  GAME_UI_CURSORS,
  GameUiCursorDef,
  UI_CURSOR_SHEET_H,
  UI_CURSOR_SHEET_W,
  UI_CURSOR_SIZE,
  buildGameUiCursorMetadata,
} from '../engine/gameUiCursors';
import { UiSheetBgMode } from '../engine/gameUiSprites';
import { downloadBlob } from '../engine/svgExport';
import { DirectCanvas, downloadCanvasPng, downloadCanvasSvg } from './SpriteCanvas';

interface CursorSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  selectedId: CursorId;
  onSelectCursor: (cursor: GameUiCursorDef) => void;
}

export const CursorSheetCanvas: React.FC<CursorSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  selectedId,
  onSelectCursor,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = sheet.width * scale;
  const h = sheet.height * scale;

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, 0, 0, w, h);

    if (showGuides) {
      for (const cur of GAME_UI_CURSORS) {
        const ox = cur.sheetX * scale;
        const oy = cur.sheetY * scale;
        const sw = cur.width * scale;
        const sh = cur.height * scale;
        const active = cur.id === selectedId;

        ctx.save();
        ctx.strokeStyle = active ? 'rgba(232, 224, 208, 0.95)' : 'rgba(138, 132, 168, 0.45)';
        ctx.lineWidth = active ? 2 : 1;
        ctx.strokeRect(ox - 0.5, oy - 0.5, sw + 1, sh + 1);

        // Tiny hotspot indicator inside active cell
        if (active) {
          const hx = (cur.sheetX + cur.hotspotX + 0.5) * scale;
          const hy = (cur.sheetY + cur.hotspotY + 0.5) * scale;
          ctx.strokeStyle = 'rgba(46, 230, 208, 0.9)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(hx - 4, hy);
          ctx.lineTo(hx + 4, hy);
          ctx.moveTo(hx, hy - 4);
          ctx.lineTo(hx, hy + 4);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }, [sheet, scale, showGuides, selectedId, w, h]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * sheet.width;
    const py = ((e.clientY - rect.top) / rect.height) * sheet.height;

    for (const cur of GAME_UI_CURSORS) {
      if (
        px >= cur.sheetX - 4 &&
        px <= cur.sheetX + cur.width + 4 &&
        py >= cur.sheetY - 4 &&
        py <= cur.sheetY + cur.height + 4
      ) {
        onSelectCursor(cur);
        return;
      }
    }
  };

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      onClick={handleClick}
      className="pixelated block max-w-full h-auto cursor-pointer"
    />
  );
};

interface CursorPixelZoomCanvasProps {
  source: HTMLCanvasElement;
  scale: number;
  showPixelGrid: boolean;
  showHotspot: boolean;
  hotspotX: number;
  hotspotY: number;
}

const CursorPixelZoomCanvas: React.FC<CursorPixelZoomCanvasProps> = ({
  source,
  scale,
  showPixelGrid,
  showHotspot,
  hotspotX,
  hotspotY,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = source.width * scale;
  const h = source.height * scale;

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0, w, h);

    if (showPixelGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(138, 132, 168, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 1; x < source.width; x++) {
        const px = x * scale + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
      }
      for (let y = 1; y < source.height; y++) {
        const py = y * scale + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (showHotspot) {
      const hx = hotspotX * scale;
      const hy = hotspotY * scale;
      ctx.save();
      ctx.strokeStyle = 'rgba(46, 230, 208, 0.95)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(hx + 0.5, hy + 0.5, scale - 1, scale - 1);
      ctx.strokeStyle = 'rgba(46, 230, 208, 0.45)';
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(hx + scale / 2, 0);
      ctx.lineTo(hx + scale / 2, h);
      ctx.moveTo(0, hy + scale / 2);
      ctx.lineTo(w, hy + scale / 2);
      ctx.stroke();
      ctx.restore();
    }
  }, [source, scale, showPixelGrid, showHotspot, hotspotX, hotspotY, w, h]);

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      className="pixelated block max-w-full h-auto"
      style={{ width: w, height: h }}
    />
  );
};

interface CursorSelectorGridProps {
  selectedId: CursorId;
  onSelect: (id: CursorId) => void;
}

export const CursorSelectorGrid: React.FC<CursorSelectorGridProps> = ({
  selectedId,
  onSelect,
}) => {
  return (
    <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-0.5">
        <span className="font-semibold text-[#E8E0D0]">
          6 Game Cursors · 3×2 Sheet Layout
        </span>
        <span className="font-mono text-[#64748b]">
          24×24px · Cream Fill (#E8E0D0) + Navy Outline (#1B1830)
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {GAME_UI_CURSORS.map((cur) => {
          const active = cur.id === selectedId;
          return (
            <button
              key={cur.id}
              type="button"
              onClick={() => onSelect(cur.id)}
              className={`p-2.5 rounded-lg border transition-colors cursor-pointer flex flex-col items-center gap-2 ${
                active
                  ? 'bg-[#201b36] border-[#E8E0D0] ring-1 ring-[#E8E0D0]/35'
                  : 'bg-[#12161f] border-[#262e40] hover:border-[#3B3360]'
              }`}
            >
              <div className="w-full flex items-center justify-between text-[10px] font-mono">
                <span className={active ? 'text-[#E8E0D0] font-bold' : 'text-[#8A84A8]'}>
                  0{cur.index}
                </span>
                <span className="text-[#64748b]">
                  24×24
                </span>
              </div>
              <div className="w-full h-16 rounded bg-[#000000] flex items-center justify-center">
                <DirectCanvas source={cur.drawFn()} scale={2} />
              </div>
              <div className="w-full text-center">
                <div
                  className={`text-xs font-semibold truncate ${
                    active ? 'text-[#FFF9EC]' : 'text-[#e2e8f0]'
                  }`}
                >
                  {cur.shortLabel}
                </div>
                <div className="text-[10px] text-[#8A84A8] truncate">{cur.roleLabel}</div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

interface CursorSheetExportButtonsProps {
  sheet: HTMLCanvasElement;
  bgMode: UiSheetBgMode;
}

export const CursorSheetExportButtons: React.FC<CursorSheetExportButtonsProps> = ({
  sheet,
  bgMode,
}) => {
  return (
    <>
      <button
        type="button"
        onClick={() =>
          downloadCanvasPng(
            sheet,
            `ui_cursors_3x2_${bgMode}_${UI_CURSOR_SHEET_W}x${UI_CURSOR_SHEET_H}_1x.png`,
            1
          )
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
      >
        PNG 1×
      </button>
      <button
        type="button"
        onClick={() =>
          downloadCanvasPng(
            sheet,
            `ui_cursors_3x2_${bgMode}_${UI_CURSOR_SHEET_W * 4}x${UI_CURSOR_SHEET_H * 4}_4x.png`,
            4
          )
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
      >
        PNG 4×
      </button>
      <button
        type="button"
        onClick={() =>
          downloadCanvasPng(
            sheet,
            `ui_cursors_3x2_${bgMode}_${UI_CURSOR_SHEET_W * 8}x${UI_CURSOR_SHEET_H * 8}_8x.png`,
            8
          )
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
      >
        PNG 8×
      </button>
      <button
        type="button"
        onClick={() => downloadCanvasSvg(sheet, `ui_cursors_3x2_${bgMode}.svg`, 1)}
        className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
      >
        SVG
      </button>
      <button
        type="button"
        onClick={() =>
          downloadBlob(
            new Blob([JSON.stringify(buildGameUiCursorMetadata(), null, 2)], {
              type: 'application/json;charset=utf-8',
            }),
            'magic_and_machines_ui_cursors.json'
          )
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
      >
        JSON
      </button>
    </>
  );
};

interface CursorInspectorColumnProps {
  selectedCursor: GameUiCursorDef;
  onSelectId: (id: CursorId) => void;
}

export const CursorInspectorColumn: React.FC<CursorInspectorColumnProps> = ({
  selectedCursor,
  onSelectId,
}) => {
  const [showPixelGrid, setShowPixelGrid] = useState(true);
  const [showHotspot, setShowHotspot] = useState(true);
  const [backdrop, setBackdrop] = useState<'black' | 'navy' | 'panel'>('black');
  const [cursorTestScale, setCursorTestScale] = useState<1 | 2>(1);

  const src = useMemo(() => selectedCursor.drawFn(), [selectedCursor]);

  const cursorCssValue = useMemo(() => {
    const out = document.createElement('canvas');
    out.width = UI_CURSOR_SIZE * cursorTestScale;
    out.height = UI_CURSOR_SIZE * cursorTestScale;
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(src, 0, 0, out.width, out.height);
    }
    const url = out.toDataURL('image/png');
    const hx = selectedCursor.hotspotX * cursorTestScale;
    const hy = selectedCursor.hotspotY * cursorTestScale;
    return `url("${url}") ${hx} ${hy}, auto`;
  }, [src, cursorTestScale, selectedCursor.hotspotX, selectedCursor.hotspotY]);

  const stageBg =
    backdrop === 'black'
      ? 'bg-black'
      : backdrop === 'navy'
        ? 'bg-[#14102A]'
        : 'bg-[#2A2347]';

  const filePrefix = `0${selectedCursor.index}_cursor_${selectedCursor.id}`;

  return (
    <>
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono text-[#E8E0D0] mb-0.5">
              CURSOR 0{selectedCursor.index} / 06 · ROW {selectedCursor.row + 1}, COL{' '}
              {selectedCursor.col + 1} · 24×24px
            </div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>{selectedCursor.name}</span>
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block border border-white/20"
                style={{ backgroundColor: selectedCursor.accentHex }}
              />
            </h2>
            <p className="text-xs text-[#94a3b8] mt-0.5">
              Sheet ({selectedCursor.sheetX}, {selectedCursor.sheetY}) · Hotspot (
              {selectedCursor.hotspotX}, {selectedCursor.hotspotY}) · {selectedCursor.roleLabel}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowHotspot((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                showHotspot
                  ? 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]'
                  : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
              }`}
            >
              <Crosshair className="w-3 h-3" />
              <span>Hotspot</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPixelGrid((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                showPixelGrid
                  ? 'bg-[#E8E0D0]/15 border-[#E8E0D0]/45 text-[#E8E0D0]'
                  : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
              }`}
            >
              <Grid3X3 className="w-3 h-3" />
              <span>1px Grid</span>
            </button>
          </div>
        </div>

        {/* Zoomed pixel view */}
        <div
          className={`rounded-lg ${stageBg} border border-[#3B3360] p-6 flex items-center justify-center min-h-[248px]`}
        >
          <CursorPixelZoomCanvas
            source={src}
            scale={8}
            showPixelGrid={showPixelGrid}
            showHotspot={showHotspot}
            hotspotX={selectedCursor.hotspotX}
            hotspotY={selectedCursor.hotspotY}
          />
        </div>

        {/* Backdrop surface check */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-[#8A84A8]">Surface check (8× zoom)</span>
          <div className="flex items-center gap-1 bg-[#12161f] border border-[#262e40] rounded-md p-0.5">
            {(
              [
                { id: 'black', label: 'Black #000' },
                { id: 'navy', label: 'Navy #14102A' },
                { id: 'panel', label: 'Panel #2A2347' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBackdrop(opt.id)}
                className={`px-2 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                  backdrop === opt.id
                    ? 'bg-[#2A2347] text-[#E8E0D0]'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedCursor.details}</p>

        {/* Single Cursor Export */}
        <div className="grid grid-cols-4 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => downloadCanvasPng(src, `${filePrefix}_24x24_1x.png`, 1)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>1×</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCanvasPng(src, `${filePrefix}_96x96_4x.png`, 4)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>4×</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCanvasPng(src, `${filePrefix}_192x192_8x.png`, 8)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>8×</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCanvasSvg(src, `${filePrefix}_24x24.svg`, 1)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>SVG</span>
          </button>
        </div>
      </section>

      {/* Live Hover Cursor Test Area + 1x Strip */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MousePointer2 className="w-4 h-4 text-[#E8E0D0]" />
            <h3 className="text-sm font-bold text-white">Live Hardware Cursor Test</h3>
          </div>
          <div className="flex items-center gap-1 bg-[#12161f] border border-[#262e40] rounded-md p-0.5 text-[11px]">
            {([1, 2] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setCursorTestScale(s)}
                className={`px-2 py-0.5 rounded font-mono font-semibold cursor-pointer transition-colors ${
                  cursorTestScale === s
                    ? 'bg-[#2A2347] text-[#E8E0D0]'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                {s}× ({24 * s}px)
              </button>
            ))}
          </div>
        </div>

        <div
          style={{ cursor: cursorCssValue }}
          className="rounded-lg bg-[#14102A] border border-dashed border-[#3B3360] p-5 text-center space-y-1.5 select-none"
        >
          <div className="text-xs font-semibold text-[#E8E0D0]">
            Move cursor here to preview “{selectedCursor.name}”
          </div>
          <div className="text-[11px] font-mono text-[#8A84A8]">
            Hotspot: ({selectedCursor.hotspotX * cursorTestScale},{' '}
            {selectedCursor.hotspotY * cursorTestScale}) · Hover to feel pointer feel
          </div>
        </div>

        <div className="pt-1 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#cbd5e1]">
            <Eye className="w-3.5 h-3.5 text-[#8A84A8]" />
            <span>1× Native Readability Strip (All 6 Cursors)</span>
          </div>
          <div className="rounded-lg bg-black border border-[#2A2347] p-3 grid grid-cols-6 gap-1">
            {GAME_UI_CURSORS.map((cur) => {
              const active = cur.id === selectedCursor.id;
              return (
                <button
                  key={cur.id}
                  type="button"
                  onClick={() => onSelectId(cur.id)}
                  className={`py-2 px-1 rounded-md border flex flex-col items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#201b36] border-[#E8E0D0]'
                      : 'bg-transparent border-transparent hover:border-[#3B3360]'
                  }`}
                >
                  <DirectCanvas source={cur.drawFn()} scale={1} />
                  <span className="text-[9px] font-mono text-[#8A84A8] truncate w-full text-center">
                    {cur.id}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
};
