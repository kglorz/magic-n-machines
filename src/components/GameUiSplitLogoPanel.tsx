import React, { useEffect, useRef, useState } from 'react';
import { Download, Eye, Grid3X3 } from 'lucide-react';
import {
  GAME_UI_SPLIT_LOGO_VARIANTS,
  SplitLogoVariantDef,
  SplitLogoVariantId,
  UI_SPLIT_SHEET_H,
  UI_SPLIT_SHEET_W,
  buildGameUiSplitLogoMetadata,
} from '../engine/gameUiSplitLogo';
import { UiSheetBgMode } from '../engine/gameUiSprites';
import { downloadBlob } from '../engine/svgExport';
import { DirectCanvas, downloadCanvasPng, downloadCanvasSvg } from './SpriteCanvas';

interface SplitLogoSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  selectedId: SplitLogoVariantId;
  onSelectVariant: (variant: SplitLogoVariantDef) => void;
}

export const SplitLogoSheetCanvas: React.FC<SplitLogoSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  selectedId,
  onSelectVariant,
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
      for (const v of GAME_UI_SPLIT_LOGO_VARIANTS) {
        const ox = v.sheetX * scale;
        const oy = v.sheetY * scale;
        const sw = v.width * scale;
        const sh = v.height * scale;
        const active = v.id === selectedId;
        ctx.save();
        ctx.strokeStyle = active
          ? 'rgba(224, 176, 80, 0.95)'
          : 'rgba(138, 132, 168, 0.45)';
        ctx.lineWidth = active ? 2 : 1;
        ctx.strokeRect(ox - 0.5, oy - 0.5, sw + 1, sh + 1);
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

    for (const v of GAME_UI_SPLIT_LOGO_VARIANTS) {
      if (
        px >= v.sheetX - 4 &&
        px <= v.sheetX + v.width + 4 &&
        py >= v.sheetY - 4 &&
        py <= v.sheetY + v.height + 4
      ) {
        onSelectVariant(v);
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

interface SplitLogoZoomCanvasProps {
  source: HTMLCanvasElement;
  scale: number;
  showPixelGrid: boolean;
}

const SplitLogoZoomCanvas: React.FC<SplitLogoZoomCanvasProps> = ({
  source,
  scale,
  showPixelGrid,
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
      ctx.strokeStyle = 'rgba(138, 132, 168, 0.2)';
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
  }, [source, scale, showPixelGrid, w, h]);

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

interface SplitLogoSelectorRowProps {
  selectedId: SplitLogoVariantId;
  onSelect: (id: SplitLogoVariantId) => void;
}

export const SplitLogoSelectorRow: React.FC<SplitLogoSelectorRowProps> = ({
  selectedId,
  onSelect,
}) => {
  return (
    <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-0.5">
        <span className="font-semibold text-[#E8E0D0]">
          3 Split Game Logo Icon Sizes in Horizontal Row
        </span>
        <span className="font-mono text-[#64748b]">64×64 · 32×32 · 16×16</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {GAME_UI_SPLIT_LOGO_VARIANTS.map((v) => {
          const active = v.id === selectedId;
          const previewScale = v.width === 64 ? 1 : v.width === 32 ? 2 : 3;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelect(v.id)}
              className={`p-2.5 rounded-lg border transition-colors cursor-pointer flex flex-col items-center gap-2 ${
                active
                  ? 'bg-[#211B3D] border-[#E0B050] ring-1 ring-[#E0B050]/40'
                  : 'bg-[#12161f] border-[#262e40] hover:border-[#3B3360]'
              }`}
            >
              <div className="w-full h-20 rounded bg-[#000000] flex items-center justify-center">
                <DirectCanvas source={v.drawFn()} scale={previewScale} />
              </div>
              <div className="w-full text-center">
                <div
                  className={`text-xs font-semibold truncate ${
                    active ? 'text-[#E0B050]' : 'text-[#e2e8f0]'
                  }`}
                >
                  {v.shortLabel}
                </div>
                <div className="text-[10px] font-mono text-[#8A84A8]">
                  0{v.index} · {v.width}×{v.height}px
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

interface SplitLogoExportButtonsProps {
  sheet: HTMLCanvasElement;
  bgMode: UiSheetBgMode;
}

export const SplitLogoExportButtons: React.FC<SplitLogoExportButtonsProps> = ({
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
            `ui_game_logo_icon_3sizes_${bgMode}_${UI_SPLIT_SHEET_W}x${UI_SPLIT_SHEET_H}_1x.png`,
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
            `ui_game_logo_icon_3sizes_${bgMode}_${UI_SPLIT_SHEET_W * 4}x${UI_SPLIT_SHEET_H * 4}_4x.png`,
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
            `ui_game_logo_icon_3sizes_${bgMode}_${UI_SPLIT_SHEET_W * 8}x${UI_SPLIT_SHEET_H * 8}_8x.png`,
            8
          )
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
      >
        PNG 8×
      </button>
      <button
        type="button"
        onClick={() =>
          downloadCanvasSvg(sheet, `ui_game_logo_icon_3sizes_${bgMode}.svg`, 1)
        }
        className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
      >
        SVG
      </button>
      <button
        type="button"
        onClick={() =>
          downloadBlob(
            new Blob([JSON.stringify(buildGameUiSplitLogoMetadata(), null, 2)], {
              type: 'application/json;charset=utf-8',
            }),
            'magic_and_machines_game_logo_icon.json'
          )
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
      >
        JSON
      </button>
    </>
  );
};

interface SplitLogoInspectorColumnProps {
  selectedVariant: SplitLogoVariantDef;
  onSelectId: (id: SplitLogoVariantId) => void;
}

export const SplitLogoInspectorColumn: React.FC<SplitLogoInspectorColumnProps> = ({
  selectedVariant,
  onSelectId,
}) => {
  const [showPixelGrid, setShowPixelGrid] = useState(true);
  const [backdrop, setBackdrop] = useState<'black' | 'navy' | 'panel'>('black');

  const src = selectedVariant.drawFn();
  const zoomScale =
    selectedVariant.width === 16 ? 12 : selectedVariant.width === 32 ? 6 : 4;

  const stageBg =
    backdrop === 'black'
      ? 'bg-black'
      : backdrop === 'navy'
        ? 'bg-[#14102A]'
        : 'bg-[#2A2347]';

  const filePrefix = `game_logo_${selectedVariant.id}`;

  return (
    <>
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono text-[#E0B050] mb-0.5">
              SPLIT GAME ICON · VARIANT 0{selectedVariant.index} / 03 ·{' '}
              {selectedVariant.width}×{selectedVariant.height}px
            </div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>{selectedVariant.name}</span>
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block border border-white/20"
                style={{ backgroundColor: '#B8A0FF' }}
              />
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block border border-white/20"
                style={{ backgroundColor: '#FF2A3A' }}
              />
            </h2>
            <p className="text-xs text-[#94a3b8] mt-0.5">
              Sheet ({selectedVariant.sheetX}, {selectedVariant.sheetY}) · Arcane{' '}
              <span className="text-[#B8A0FF]">#B8A0FF</span> | Void Eye{' '}
              <span className="text-[#FF6E7A]">#FF2A3A</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPixelGrid((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors shrink-0 ${
              showPixelGrid
                ? 'bg-[#E0B050]/15 border-[#E0B050]/45 text-[#E0B050]'
                : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
            }`}
          >
            <Grid3X3 className="w-3 h-3" />
            <span>1px Grid</span>
          </button>
        </div>

        {/* Zoomed pixel view */}
        <div
          className={`rounded-lg ${stageBg} border border-[#3B3360] p-6 flex items-center justify-center min-h-[260px]`}
        >
          <SplitLogoZoomCanvas
            source={src}
            scale={zoomScale}
            showPixelGrid={showPixelGrid}
          />
        </div>

        {/* Backdrop surface check */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-[#8A84A8]">Surface check ({zoomScale}× zoom)</span>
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
                    ? 'bg-[#211B3D] text-[#E0B050]'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedVariant.details}</p>

        {/* Single Variant Export */}
        <div className="grid grid-cols-4 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() =>
              downloadCanvasPng(
                src,
                `${filePrefix}_${selectedVariant.width}x${selectedVariant.height}_1x.png`,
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
                `${filePrefix}_${selectedVariant.width * 4}x${selectedVariant.height * 4}_4x.png`,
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
                `${filePrefix}_${selectedVariant.width * 8}x${selectedVariant.height * 8}_8x.png`,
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
                `${filePrefix}_${selectedVariant.width}x${selectedVariant.height}.svg`,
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

      {/* Native 1× Readability Comparison */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-[#E0B050]" />
          <h3 className="text-sm font-bold text-white">
            1× Native Readability Strip (64×64 · 32×32 · 16×16)
          </h3>
        </div>

        <div className="rounded-lg bg-black border border-[#2A2347] p-4 flex items-center justify-around gap-3">
          {GAME_UI_SPLIT_LOGO_VARIANTS.map((v) => {
            const active = v.id === selectedVariant.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => onSelectId(v.id)}
                className={`p-2 rounded-md border flex flex-col items-center gap-2 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1a1530] border-[#E0B050]'
                    : 'bg-transparent border-transparent hover:border-[#3B3360]'
                }`}
              >
                <div className="h-16 flex items-center justify-center">
                  <DirectCanvas source={v.drawFn()} scale={1} />
                </div>
                <span className="text-[10px] font-mono text-[#8A84A8]">
                  {v.width}×{v.height}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );
};
