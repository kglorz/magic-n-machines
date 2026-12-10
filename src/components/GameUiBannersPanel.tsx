import React, { useEffect, useRef, useState } from 'react';
import { Download, Eye, Grid3X3 } from 'lucide-react';
import {
  BannerId,
  GAME_UI_BANNERS,
  GameUiBannerDef,
  UI_BANNER_H,
  UI_BANNER_SHEET_H,
  UI_BANNER_SHEET_W,
  UI_BANNER_W,
  buildGameUiBannersMetadata,
} from '../engine/gameUiBanners';
import { UiSheetBgMode } from '../engine/gameUiSprites';
import { downloadBlob } from '../engine/svgExport';
import { DirectCanvas, downloadCanvasPng, downloadCanvasSvg } from './SpriteCanvas';

interface BannerSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  selectedId: BannerId;
  onSelectBanner: (banner: GameUiBannerDef) => void;
}

export const BannerSheetCanvas: React.FC<BannerSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  selectedId,
  onSelectBanner,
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
      for (const b of GAME_UI_BANNERS) {
        const ox = b.sheetX * scale;
        const oy = b.sheetY * scale;
        const bw = b.width * scale;
        const bh = b.height * scale;
        const active = b.id === selectedId;

        ctx.save();
        ctx.strokeStyle = active
          ? 'rgba(245, 196, 81, 0.95)'
          : 'rgba(138, 132, 168, 0.45)';
        ctx.lineWidth = active ? 2 : 1;
        ctx.strokeRect(ox - 0.5, oy - 0.5, bw + 1, bh + 1);

        if (active) {
          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = 'rgba(46, 230, 208, 0.75)';
          ctx.lineWidth = 1;
          ctx.strokeRect(
            (b.sheetX + b.innerBox.x) * scale + 0.5,
            (b.sheetY + b.innerBox.y) * scale + 0.5,
            b.innerBox.w * scale - 1,
            b.innerBox.h * scale - 1
          );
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

    for (const b of GAME_UI_BANNERS) {
      if (
        px >= b.sheetX - 4 &&
        px <= b.sheetX + b.width + 4 &&
        py >= b.sheetY - 4 &&
        py <= b.sheetY + b.height + 4
      ) {
        onSelectBanner(b);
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

interface BannerZoomCanvasProps {
  source: HTMLCanvasElement;
  innerBox: { x: number; y: number; w: number; h: number };
  scale: number;
  showGuides: boolean;
}

const BannerZoomCanvas: React.FC<BannerZoomCanvasProps> = ({
  source,
  innerBox,
  scale,
  showGuides,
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

    if (showGuides) {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(46, 230, 208, 0.85)';
      ctx.lineWidth = 1;
      ctx.strokeRect(
        innerBox.x * scale + 0.5,
        innerBox.y * scale + 0.5,
        innerBox.w * scale - 1,
        innerBox.h * scale - 1
      );
      ctx.restore();
    }
  }, [source, innerBox, scale, showGuides, w, h]);

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      className="pixelated block max-w-full h-auto"
    />
  );
};

interface BannerSelectorListProps {
  selectedId: BannerId;
  onSelect: (id: BannerId) => void;
}

export const BannerSelectorList: React.FC<BannerSelectorListProps> = ({
  selectedId,
  onSelect,
}) => {
  return (
    <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-0.5">
        <span className="font-semibold text-[#E8E0D0]">
          4 Stacked Ribbon Banners ({UI_BANNER_W}×{UI_BANNER_H}px each)
        </span>
        <span className="font-mono text-[#64748b]">
          Victory · Defeat · Draw · Epoch Complete
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {GAME_UI_BANNERS.map((b) => {
          const active = b.id === selectedId;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => onSelect(b.id)}
              className={`p-2.5 rounded-lg border transition-colors cursor-pointer flex flex-col items-center gap-2 ${
                active
                  ? 'bg-[#2A2347] border-[#F5C451] ring-1 ring-[#F5C451]/40'
                  : 'bg-[#12161f] border-[#262e40] hover:border-[#3B3360]'
              }`}
            >
              <div className="w-full py-2.5 px-2 rounded bg-[#000000] flex items-center justify-center overflow-hidden">
                <DirectCanvas source={b.drawFn()} scale={2} className="max-w-full h-auto" />
              </div>
              <div className="w-full flex items-center justify-between text-[11px] px-1">
                <span
                  className={`font-semibold truncate ${
                    active ? 'text-[#FFE588]' : 'text-[#e2e8f0]'
                  }`}
                >
                  0{b.index}. {b.shortLabel}
                </span>
                <span className="font-mono text-[10px] text-[#8A84A8]">
                  {b.width}×{b.height}px
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

interface BannerExportButtonsProps {
  sheet: HTMLCanvasElement;
  bgMode: UiSheetBgMode;
}

export const BannerExportButtons: React.FC<BannerExportButtonsProps> = ({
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
            `ui_banners_4x1_${bgMode}_${UI_BANNER_SHEET_W}x${UI_BANNER_SHEET_H}_1x.png`,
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
            `ui_banners_4x1_${bgMode}_${UI_BANNER_SHEET_W * 4}x${UI_BANNER_SHEET_H * 4}_4x.png`,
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
            `ui_banners_4x1_${bgMode}_${UI_BANNER_SHEET_W * 8}x${UI_BANNER_SHEET_H * 8}_8x.png`,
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
          downloadCanvasSvg(sheet, `ui_banners_4x1_${bgMode}.svg`, 1)
        }
        className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
      >
        SVG
      </button>
      <button
        type="button"
        onClick={() =>
          downloadBlob(
            new Blob([JSON.stringify(buildGameUiBannersMetadata(), null, 2)], {
              type: 'application/json;charset=utf-8',
            }),
            'magic_and_machines_banners_metadata.json'
          )
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
      >
        JSON
      </button>
    </>
  );
};

interface BannerInspectorColumnProps {
  selectedBanner: GameUiBannerDef;
  onSelectId: (id: BannerId) => void;
}

export const BannerInspectorColumn: React.FC<BannerInspectorColumnProps> = ({
  selectedBanner,
  onSelectId,
}) => {
  const [showSafeRegion, setShowSafeRegion] = useState(true);
  const [backdrop, setBackdrop] = useState<'black' | 'navy' | 'panel'>('black');

  const src = selectedBanner.drawFn();
  const stageBg =
    backdrop === 'black'
      ? 'bg-black'
      : backdrop === 'navy'
        ? 'bg-[#14102A]'
        : 'bg-[#2A2347]';

  const filePrefix = `banner_0${selectedBanner.index}_${selectedBanner.id}`;

  return (
    <>
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono text-[#F5C451] mb-0.5">
              BANNER 0{selectedBanner.index} / 04 · {selectedBanner.width}×{selectedBanner.height}
              px
            </div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>{selectedBanner.name}</span>
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block border border-white/20"
                style={{ backgroundColor: selectedBanner.accentHex }}
              />
            </h2>
            <p className="text-xs text-[#94a3b8] mt-0.5">
              Sheet ({selectedBanner.sheetX}, {selectedBanner.sheetY}) · Empty interior:{' '}
              <span className="text-[#cbd5e1]">
                {selectedBanner.innerBox.w}×{selectedBanner.innerBox.h}px
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowSafeRegion((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors shrink-0 ${
              showSafeRegion
                ? 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]'
                : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
            }`}
          >
            <Grid3X3 className="w-3 h-3" />
            <span>Safe Box</span>
          </button>
        </div>

        {/* 3x zoomed banner view */}
        <div
          className={`rounded-lg ${stageBg} border border-[#3B3360] p-5 flex items-center justify-center min-h-[190px] overflow-x-auto`}
        >
          <BannerZoomCanvas
            source={src}
            innerBox={selectedBanner.innerBox}
            scale={3}
            showGuides={showSafeRegion}
          />
        </div>

        {/* Surface contrast check */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-[#8A84A8]">Surface check (3× zoom)</span>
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
                    ? 'bg-[#2A2347] text-[#F5C451]'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedBanner.details}</p>

        {/* Single Banner Export */}
        <div className="grid grid-cols-4 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() =>
              downloadCanvasPng(
                src,
                `${filePrefix}_${selectedBanner.width}x${selectedBanner.height}_1x.png`,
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
                `${filePrefix}_${selectedBanner.width * 4}x${selectedBanner.height * 4}_4x.png`,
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
                `${filePrefix}_${selectedBanner.width * 8}x${selectedBanner.height * 8}_8x.png`,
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
                `${filePrefix}_${selectedBanner.width}x${selectedBanner.height}.svg`,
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

      {/* Native 1× Stacked Preview */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-[#F5C451]" />
          <h3 className="text-sm font-bold text-white">1× Native Stack (160×40 each)</h3>
        </div>

        <div className="rounded-lg bg-black border border-[#2A2347] p-4 flex flex-col items-center gap-2">
          {GAME_UI_BANNERS.map((b) => {
            const active = b.id === selectedBanner.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onSelectId(b.id)}
                className={`p-1 rounded border cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#2A2347]/60 border-[#F5C451]'
                    : 'bg-transparent border-transparent hover:border-[#3B3360]'
                }`}
              >
                <DirectCanvas source={b.drawFn()} scale={1} />
              </button>
            );
          })}
        </div>
      </section>
    </>
  );
};
