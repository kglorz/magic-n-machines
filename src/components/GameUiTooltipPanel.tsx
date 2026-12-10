import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Eye, Grid3X3 } from 'lucide-react';
import { UiSheetBgMode } from '../engine/gameUiSprites';
import {
  GAME_UI_TOOLTIP_PIECES,
  GameUiTooltipPieceDef,
  TooltipSheetFilter,
  buildGameUiTooltipMetadata,
  getFilteredTooltipPieces,
  getTooltipSheetDimensions,
} from '../engine/gameUiTooltip';
import { downloadBlob } from '../engine/svgExport';
import { DirectCanvas, downloadCanvasPng, downloadCanvasSvg } from './SpriteCanvas';

interface TooltipSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  filter: TooltipSheetFilter;
  selectedId: string;
  onSelectPiece: (piece: GameUiTooltipPieceDef) => void;
}

export const TooltipSheetCanvas: React.FC<TooltipSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  filter,
  selectedId,
  onSelectPiece,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = sheet.width * scale;
  const h = sheet.height * scale;
  const pieces = useMemo(() => getFilteredTooltipPieces(filter), [filter]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, 0, 0, w, h);

    if (showGuides) {
      for (const p of pieces) {
        const ox = p.drawX * scale;
        const oy = p.drawY * scale;
        const pw = p.width * scale;
        const ph = p.height * scale;
        const active = p.id === selectedId;

        ctx.save();
        ctx.strokeStyle = active
          ? 'rgba(245, 196, 81, 0.95)'
          : 'rgba(138, 132, 168, 0.45)';
        ctx.lineWidth = active ? 2 : 1;
        ctx.strokeRect(ox - 0.5, oy - 0.5, pw + 1, ph + 1);

        if (p.slot24) {
          ctx.strokeStyle = 'rgba(46, 230, 208, 0.72)';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.strokeRect(
            (p.drawX + p.slot24.x) * scale + 0.5,
            (p.drawY + p.slot24.y) * scale + 0.5,
            p.slot24.w * scale - 1,
            p.slot24.h * scale - 1
          );
        }
        ctx.restore();
      }
    }
  }, [sheet, scale, showGuides, pieces, selectedId, w, h]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * sheet.width;
    const py = ((e.clientY - rect.top) / rect.height) * sheet.height;

    for (const p of pieces) {
      if (
        px >= p.drawX - 3 &&
        px <= p.drawX + p.width + 3 &&
        py >= p.drawY - 3 &&
        py <= p.drawY + p.height + 3
      ) {
        onSelectPiece(p);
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

interface TooltipPieceZoomCanvasProps {
  source: HTMLCanvasElement;
  scale: number;
  showPixelGrid: boolean;
  slot24?: { x: number; y: number; w: number; h: number };
  showSlotBox: boolean;
}

const TooltipPieceZoomCanvas: React.FC<TooltipPieceZoomCanvasProps> = ({
  source,
  scale,
  showPixelGrid,
  slot24,
  showSlotBox,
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
      ctx.strokeStyle = 'rgba(138, 132, 168, 0.18)';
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

    if (showSlotBox && slot24) {
      ctx.save();
      ctx.strokeStyle = 'rgba(46, 230, 208, 0.9)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(
        slot24.x * scale + 0.5,
        slot24.y * scale + 0.5,
        slot24.w * scale - 1,
        slot24.h * scale - 1
      );
      ctx.restore();
    }
  }, [source, scale, showPixelGrid, slot24, showSlotBox, w, h]);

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

interface TooltipSelectorGridProps {
  selectedId: string;
  onSelect: (id: string) => void;
}

export const TooltipSelectorGrid: React.FC<TooltipSelectorGridProps> = ({
  selectedId,
  onSelect,
}) => {
  const stats = useMemo(
    () => GAME_UI_TOOLTIP_PIECES.filter((p) => p.category === 'stat'),
    []
  );
  const abilities = useMemo(
    () => GAME_UI_TOOLTIP_PIECES.filter((p) => p.category === 'ability'),
    []
  );
  const chrome = useMemo(
    () =>
      GAME_UI_TOOLTIP_PIECES.filter(
        (p) => p.category === 'divider' || p.category === 'arrow'
      ),
    []
  );

  return (
    <div className="space-y-3">
      {/* Row 1: 9 Stat Icons (12x12) */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-0.5">
          <span className="font-semibold text-[#E8E0D0]">
            (1) Stat Icons Row (Attack → Crit · Mana + Energy)
          </span>
          <span className="font-mono text-[#64748b]">12×12px each</span>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
          {stats.map((st) => {
            const active = st.id === selectedId;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelect(st.id)}
                title={`${st.name} — ${st.summary}`}
                className={`p-2 rounded-lg border transition-colors cursor-pointer flex flex-col items-center gap-1.5 ${
                  active
                    ? 'bg-[#2A2347] border-[#F5C451] ring-1 ring-[#F5C451]/40'
                    : 'bg-[#12161f] border-[#262e40] hover:border-[#3B3360]'
                }`}
              >
                <div className="w-full py-1.5 rounded bg-black flex items-center justify-center">
                  <DirectCanvas source={st.drawFn()} scale={2} />
                </div>
                <span
                  className={`text-[10px] font-semibold truncate w-full text-center ${
                    active ? 'text-[#F5C451]' : 'text-[#e2e8f0]'
                  }`}
                >
                  {st.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Rows 2-4: Empty Ability Row Frames (200x36) */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-0.5">
          <span className="font-semibold text-[#E8E0D0]">
            (2) Ability Row Frames (24×24 Icon Slot + Empty Label Tabs)
          </span>
          <span className="font-mono text-[#64748b]">200×36px each · zero text</span>
        </div>
        <div className="grid grid-cols-1 gap-2">
          {abilities.map((ab) => {
            const active = ab.id === selectedId;
            return (
              <button
                key={ab.id}
                type="button"
                onClick={() => onSelect(ab.id)}
                className={`p-2.5 rounded-lg border transition-colors cursor-pointer flex flex-wrap items-center justify-between gap-3 ${
                  active
                    ? 'bg-[#2A2347] border-[#F5C451] ring-1 ring-[#F5C451]/40'
                    : 'bg-[#12161f] border-[#262e40] hover:border-[#3B3360]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-xs border border-white/20 shrink-0"
                    style={{ backgroundColor: ab.accentHex }}
                  />
                  <span
                    className={`text-xs font-semibold truncate ${
                      active ? 'text-[#F5C451]' : 'text-white'
                    }`}
                  >
                    {ab.name}
                  </span>
                </div>
                <div className="py-1.5 px-2.5 rounded bg-black flex items-center justify-center overflow-x-auto">
                  <DirectCanvas source={ab.drawFn()} scale={1.5} />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Rows 5-6: Divider & Tooltip Arrow */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-0.5">
          <span className="font-semibold text-[#E8E0D0]">
            (3) Divider Line &amp; (4) Down-Pointing Arrow
          </span>
          <span className="font-mono text-[#64748b]">200×7px &amp; 13×9px</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {chrome.map((ch) => {
            const active = ch.id === selectedId;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => onSelect(ch.id)}
                className={`p-2.5 rounded-lg border transition-colors cursor-pointer flex flex-col items-center gap-2 ${
                  ch.category === 'divider' ? 'sm:col-span-2' : ''
                } ${
                  active
                    ? 'bg-[#2A2347] border-[#F5C451] ring-1 ring-[#F5C451]/40'
                    : 'bg-[#12161f] border-[#262e40] hover:border-[#3B3360]'
                }`}
              >
                <div className="w-full py-2.5 px-2 rounded bg-black flex items-center justify-center overflow-x-auto min-h-[42px]">
                  <DirectCanvas
                    source={ch.drawFn()}
                    scale={ch.category === 'arrow' ? 2.5 : 1.25}
                  />
                </div>
                <span
                  className={`text-[11px] font-semibold ${
                    active ? 'text-[#F5C451]' : 'text-[#e2e8f0]'
                  }`}
                >
                  {ch.name}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

interface TooltipSheetExportButtonsProps {
  sheet: HTMLCanvasElement;
  bgMode: UiSheetBgMode;
  filter: TooltipSheetFilter;
}

export const TooltipSheetExportButtons: React.FC<TooltipSheetExportButtonsProps> = ({
  sheet,
  bgMode,
  filter,
}) => {
  const { w, h } = getTooltipSheetDimensions(filter);
  const tag = `tooltip_${filter}`;
  return (
    <>
      <button
        type="button"
        onClick={() =>
          downloadCanvasPng(sheet, `ui_${tag}_${bgMode}_${w}x${h}_1x.png`, 1)
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
      >
        PNG 1×
      </button>
      <button
        type="button"
        onClick={() =>
          downloadCanvasPng(sheet, `ui_${tag}_${bgMode}_${w * 4}x${h * 4}_4x.png`, 4)
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
      >
        PNG 4×
      </button>
      <button
        type="button"
        onClick={() =>
          downloadCanvasPng(sheet, `ui_${tag}_${bgMode}_${w * 8}x${h * 8}_8x.png`, 8)
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
      >
        PNG 8×
      </button>
      <button
        type="button"
        onClick={() => downloadCanvasSvg(sheet, `ui_${tag}_${bgMode}.svg`, 1)}
        className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
      >
        SVG
      </button>
      <button
        type="button"
        onClick={() =>
          downloadBlob(
            new Blob([JSON.stringify(buildGameUiTooltipMetadata(filter), null, 2)], {
              type: 'application/json;charset=utf-8',
            }),
            `magic_and_machines_${tag}.json`
          )
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
      >
        JSON
      </button>
    </>
  );
};

interface TooltipInspectorColumnProps {
  selectedPiece: GameUiTooltipPieceDef;
}

export const TooltipInspectorColumn: React.FC<TooltipInspectorColumnProps> = ({
  selectedPiece,
}) => {
  const [showPixelGrid, setShowPixelGrid] = useState(true);
  const [showSlotBox, setShowSlotBox] = useState(true);

  const src = selectedPiece.drawFn();
  const zoomScale =
    selectedPiece.width <= 16
      ? 12
      : selectedPiece.width <= 32
        ? 8
        : 2;

  return (
    <>
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono text-[#F5C451] mb-0.5">
              PIECE {String(selectedPiece.index).padStart(2, '0')} / {GAME_UI_TOOLTIP_PIECES.length} ·{' '}
              {selectedPiece.width}×{selectedPiece.height}px
            </div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>{selectedPiece.name}</span>
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block border border-white/20"
                style={{ backgroundColor: selectedPiece.accentHex }}
              />
            </h2>
            <p className="text-xs text-[#94a3b8] mt-0.5">{selectedPiece.summary}</p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {selectedPiece.slot24 && (
              <button
                type="button"
                onClick={() => setShowSlotBox((v) => !v)}
                className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                  showSlotBox
                    ? 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]'
                    : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                }`}
              >
                24×24 Slot
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowPixelGrid((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                showPixelGrid
                  ? 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]'
                  : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
              }`}
            >
              <Grid3X3 className="w-3 h-3" />
              <span>1px Grid</span>
            </button>
          </div>
        </div>

        {/* Zoom View */}
        <div className="rounded-lg bg-black border border-[#2A2347] p-5 min-h-[140px] flex items-center justify-center overflow-x-auto">
          <TooltipPieceZoomCanvas
            source={src}
            scale={zoomScale}
            showPixelGrid={showPixelGrid}
            slot24={selectedPiece.slot24}
            showSlotBox={showSlotBox}
          />
        </div>

        <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedPiece.details}</p>

        {/* Single Piece Export */}
        <div className="grid grid-cols-4 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() =>
              downloadCanvasPng(
                src,
                `tooltip_${selectedPiece.id}_${selectedPiece.width}x${selectedPiece.height}_1x.png`,
                1
              )
            }
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>1×</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCanvasPng(
                src,
                `tooltip_${selectedPiece.id}_${selectedPiece.width * 4}x${selectedPiece.height * 4}_4x.png`,
                4
              )
            }
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>4×</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCanvasPng(
                src,
                `tooltip_${selectedPiece.id}_${selectedPiece.width * 8}x${selectedPiece.height * 8}_8x.png`,
                8
              )
            }
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>8×</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCanvasSvg(
                src,
                `tooltip_${selectedPiece.id}_${selectedPiece.width}x${selectedPiece.height}.svg`,
                1
              )
            }
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>SVG</span>
          </button>
        </div>
      </section>

      {/* Native 1× & Assembled Tooltip Readability Check */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-[#F5C451]" />
          <h3 className="text-sm font-bold text-white">1× Native Size &amp; Assembly Check</h3>
        </div>

        <div className="space-y-3">
          <div className="rounded-lg bg-black border border-[#2A2347] p-3 space-y-2">
            <div className="text-[10px] font-mono text-[#8A84A8]">
              SELECTED PIECE AT 1× ({selectedPiece.width}×{selectedPiece.height}px)
            </div>
            <div className="flex justify-center py-2 overflow-x-auto">
              <DirectCanvas source={src} scale={1} />
            </div>
          </div>

          <div className="rounded-lg bg-black border border-[#2A2347] p-3 space-y-2">
            <div className="text-[10px] font-mono text-[#8A84A8]">
              ALL 9 STAT ICONS AT 1× IN A ROW (12×12px)
            </div>
            <div className="flex items-center justify-center gap-2 py-2 flex-wrap">
              {GAME_UI_TOOLTIP_PIECES.filter((p) => p.category === 'stat').map((st) => (
                <DirectCanvas key={st.id} source={st.drawFn()} scale={1} />
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
