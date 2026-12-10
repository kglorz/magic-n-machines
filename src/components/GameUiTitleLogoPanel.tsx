import React, { useEffect, useRef, useState } from 'react';
import { Download, Eye, Grid3X3 } from 'lucide-react';
import { UiSheetBgMode } from '../engine/gameUiSprites';
import {
  GAME_UI_TITLE_LOGO_PARTS,
  GameUiTitleLogoPartDef,
  LOGO_BLOCK_SIZE,
  TitleLogoPieceId,
  UI_LOGO_H,
  UI_LOGO_W,
  buildGameUiTitleLogoMetadata,
  makeGameUiTitleLogo,
} from '../engine/gameUiTitleLogo';
import { downloadBlob } from '../engine/svgExport';
import { DirectCanvas, downloadCanvasPng, downloadCanvasSvg } from './SpriteCanvas';

interface TitleLogoSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  selectedId: TitleLogoPieceId;
  onSelectPart: (id: TitleLogoPieceId) => void;
}

export const TitleLogoSheetCanvas: React.FC<TitleLogoSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  selectedId,
  onSelectPart,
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
      const lines = GAME_UI_TITLE_LOGO_PARTS.filter((p) => p.id !== 'full_logo');
      for (const part of lines) {
        const active = selectedId === part.id;
        ctx.save();
        ctx.strokeStyle = active
          ? 'rgba(242, 194, 141, 0.92)'
          : 'rgba(138, 132, 168, 0.4)';
        ctx.lineWidth = active ? 2 : 1;
        ctx.setLineDash(active ? [] : [4, 3]);
        ctx.strokeRect(
          part.sheetX * scale - 0.5,
          part.sheetY * scale - 0.5,
          part.width * scale + 1,
          part.height * scale + 1
        );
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

    const lines = GAME_UI_TITLE_LOGO_PARTS.filter((p) => p.id !== 'full_logo');
    for (const part of lines) {
      if (
        px >= part.sheetX &&
        px <= part.sheetX + part.width &&
        py >= part.sheetY &&
        py <= part.sheetY + part.height
      ) {
        onSelectPart(part.id);
        return;
      }
    }
    onSelectPart('full_logo');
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

interface TitleLogoZoomCanvasProps {
  source: HTMLCanvasElement;
  scale: number;
  showPixelGrid: boolean;
  showBlockGrid: boolean;
}

const TitleLogoZoomCanvas: React.FC<TitleLogoZoomCanvasProps> = ({
  source,
  scale,
  showPixelGrid,
  showBlockGrid,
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
      ctx.strokeStyle = 'rgba(138, 132, 168, 0.14)';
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

    if (showBlockGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(242, 194, 141, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = LOGO_BLOCK_SIZE; x < source.width; x += LOGO_BLOCK_SIZE) {
        const px = x * scale + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
      }
      for (let y = LOGO_BLOCK_SIZE; y < source.height; y += LOGO_BLOCK_SIZE) {
        const py = y * scale + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [source, scale, showPixelGrid, showBlockGrid, w, h]);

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

interface TitleLogoSelectorGridProps {
  selectedId: TitleLogoPieceId;
  onSelect: (id: TitleLogoPieceId) => void;
}

export const TitleLogoSelectorGrid: React.FC<TitleLogoSelectorGridProps> = ({
  selectedId,
  onSelect,
}) => {
  return (
    <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-0.5">
        <span className="font-semibold text-[#E8E0D0]">
          Wordmark Breakdown (Inspect Full Logo or Individual Lines)
        </span>
        <span className="font-mono text-[#64748b]">{UI_LOGO_W}×{UI_LOGO_H}px native</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {GAME_UI_TITLE_LOGO_PARTS.map((part) => {
          const active = part.id === selectedId;
          return (
            <button
              key={part.id}
              type="button"
              onClick={() => onSelect(part.id)}
              className={`p-2.5 rounded-lg border transition-colors cursor-pointer flex flex-col gap-2 text-left ${
                active
                  ? 'bg-[#2A2347] border-[#F2C28D] ring-1 ring-[#F2C28D]/40'
                  : 'bg-[#12161f] border-[#262e40] hover:border-[#3B3360]'
              }`}
            >
              <div className="w-full py-2 px-2 rounded bg-black flex items-center justify-center min-h-[62px] overflow-x-auto">
                <DirectCanvas
                  source={part.drawFn('black')}
                  scale={part.id === 'full_logo' ? 0.65 : 0.75}
                />
              </div>
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className={`text-xs font-semibold truncate ${
                    active ? 'text-[#F2C28D]' : 'text-white'
                  }`}
                >
                  {part.shortLabel}
                </span>
                <span className="text-[10px] font-mono text-[#8A84A8] shrink-0">
                  {part.width}×{part.height}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

interface TitleLogoExportButtonsProps {
  sheet: HTMLCanvasElement;
  bgMode: UiSheetBgMode;
}

export const TitleLogoExportButtons: React.FC<TitleLogoExportButtonsProps> = ({
  sheet,
  bgMode,
}) => {
  return (
    <>
      <button
        type="button"
        onClick={() =>
          downloadCanvasPng(sheet, `title_logo_${bgMode}_${UI_LOGO_W}x${UI_LOGO_H}_1x.png`, 1)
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
            `title_logo_${bgMode}_${UI_LOGO_W * 4}x${UI_LOGO_H * 4}_4x.png`,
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
            `title_logo_${bgMode}_${UI_LOGO_W * 8}x${UI_LOGO_H * 8}_8x.png`,
            8
          )
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
      >
        PNG 8×
      </button>
      <button
        type="button"
        onClick={() => downloadCanvasSvg(sheet, `title_logo_${bgMode}.svg`, 1)}
        className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
      >
        SVG
      </button>
      <button
        type="button"
        onClick={() =>
          downloadBlob(
            new Blob([JSON.stringify(buildGameUiTitleLogoMetadata(), null, 2)], {
              type: 'application/json;charset=utf-8',
            }),
            'magic_and_machines_title_logo.json'
          )
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
      >
        JSON
      </button>
    </>
  );
};

interface TitleLogoInspectorColumnProps {
  selectedPart: GameUiTitleLogoPartDef;
}

export const TitleLogoInspectorColumn: React.FC<TitleLogoInspectorColumnProps> = ({
  selectedPart,
}) => {
  const [showPixelGrid, setShowPixelGrid] = useState(false);
  const [showBlockGrid, setShowBlockGrid] = useState(true);

  const srcBlack = selectedPart.drawFn('black');
  const srcTrans = selectedPart.drawFn('transparent');
  const fullNight = makeGameUiTitleLogo('night');
  const fullBlack = makeGameUiTitleLogo('black');
  const zoomScale = selectedPart.id === 'full_logo' ? 2 : 2;

  return (
    <>
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono text-[#F2C28D] mb-0.5">
              WORDMARK PART 0{selectedPart.index} / {GAME_UI_TITLE_LOGO_PARTS.length} ·{' '}
              {selectedPart.width}×{selectedPart.height}px
            </div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>{selectedPart.name}</span>
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block border border-white/20"
                style={{ backgroundColor: selectedPart.accentHex }}
              />
            </h2>
            <p className="text-xs text-[#94a3b8] mt-0.5">{selectedPart.summary}</p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowBlockGrid((v) => !v)}
              className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                showBlockGrid
                  ? 'bg-[#F2C28D]/15 border-[#F2C28D]/45 text-[#F2C28D]'
                  : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
              }`}
            >
              4×4 Blocks
            </button>
            <button
              type="button"
              onClick={() => setShowPixelGrid((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                showPixelGrid
                  ? 'bg-[#8EC0F0]/15 border-[#8EC0F0]/45 text-[#8EC0F0]'
                  : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
              }`}
            >
              <Grid3X3 className="w-3 h-3" />
              <span>1px Grid</span>
            </button>
          </div>
        </div>

        {/* Zoomed Pixel Block Check */}
        <div className="rounded-lg bg-black border border-[#2A2347] p-5 min-h-[160px] flex items-center justify-center overflow-x-auto">
          <TitleLogoZoomCanvas
            source={srcBlack}
            scale={zoomScale}
            showPixelGrid={showPixelGrid}
            showBlockGrid={showBlockGrid}
          />
        </div>

        <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedPart.details}</p>

        {/* Part Exports */}
        <div className="grid grid-cols-4 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() =>
              downloadCanvasPng(
                srcTrans,
                `title_${selectedPart.id}_${selectedPart.width}x${selectedPart.height}_1x.png`,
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
                srcTrans,
                `title_${selectedPart.id}_${selectedPart.width * 4}x${selectedPart.height * 4}_4x.png`,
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
                srcTrans,
                `title_${selectedPart.id}_${selectedPart.width * 8}x${selectedPart.height * 8}_8x.png`,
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
                srcTrans,
                `title_${selectedPart.id}_${selectedPart.width}x${selectedPart.height}.svg`,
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

      {/* Native 1× & Menu Night Backdrop Preview */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-[#F2C28D]" />
          <h3 className="text-sm font-bold text-white">1× Native &amp; Main Menu Contrast</h3>
        </div>

        <div className="space-y-3">
          <div className="rounded-lg bg-black border border-[#2A2347] p-3 space-y-2">
            <div className="text-[10px] font-mono text-[#8A84A8]">
              1× NATIVE PIXELS ON FLAT BLACK ({UI_LOGO_W}×{UI_LOGO_H}px)
            </div>
            <div className="flex justify-center py-2 overflow-x-auto">
              <DirectCanvas source={fullBlack} scale={1} />
            </div>
          </div>

          <div className="rounded-lg bg-[#14102A] border border-[#3B3360] p-3 space-y-2">
            <div className="text-[10px] font-mono text-[#8A84A8]">
              MENU HEADER CONTRAST CHECK ON #14102A NIGHT SKY
            </div>
            <div className="flex justify-center py-2 overflow-x-auto">
              <DirectCanvas source={fullNight} scale={1} />
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
