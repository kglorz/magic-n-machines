import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Eye, Grid3X3 } from 'lucide-react';
import {
  GAME_UI_ICONS,
  GameUiIconDef,
  RANK_BADGE_ANIM_FRAME_MS,
  RANK_BADGE_ANIM_FRAMES,
  UI_ICON_SHEET_H,
  UI_ICON_SHEET_W,
  buildGameUiIconMetadata,
  getRankBadgeCanvas,
} from '../engine/gameUiIcons';
import { UiSheetBgMode } from '../engine/gameUiSprites';
import { downloadBlob } from '../engine/svgExport';
import { DirectCanvas, downloadCanvasPng, downloadCanvasSvg } from './SpriteCanvas';

interface IconSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  selectedId: string;
  onSelectIcon: (icon: GameUiIconDef) => void;
}

export const IconSheetCanvas: React.FC<IconSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  selectedId,
  onSelectIcon,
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
      for (const ic of GAME_UI_ICONS) {
        const ox = ic.sheetX * scale;
        const oy = ic.sheetY * scale;
        const sw = ic.width * scale;
        const sh = ic.height * scale;
        const active = ic.id === selectedId;
        ctx.save();
        ctx.strokeStyle = active ? 'rgba(242, 194, 141, 0.95)' : 'rgba(138, 132, 168, 0.45)';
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

    for (const ic of GAME_UI_ICONS) {
      if (
        px >= ic.sheetX - 3 &&
        px <= ic.sheetX + ic.width + 3 &&
        py >= ic.sheetY - 3 &&
        py <= ic.sheetY + ic.height + 3
      ) {
        onSelectIcon(ic);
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

interface PixelZoomCanvasProps {
  source: HTMLCanvasElement;
  scale?: number;
  showPixelGrid: boolean;
}

const PixelZoomCanvas: React.FC<PixelZoomCanvasProps> = ({
  source,
  scale = 10,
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
  }, [source, scale, showPixelGrid, w, h]);

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      className="pixelated block"
      style={{ width: w, height: h }}
    />
  );
};

interface IconSelectorGridsProps {
  selectedId: string;
  onSelect: (id: string) => void;
}

export const IconSelectorGrids: React.FC<IconSelectorGridsProps> = ({ selectedId, onSelect }) => {
  const humanityRanks = useMemo(
    () => GAME_UI_ICONS.filter((i) => i.category === 'rank_humanity'),
    []
  );
  const machineRanks = useMemo(
    () => GAME_UI_ICONS.filter((i) => i.category === 'rank_machine'),
    []
  );
  const statusIcons = useMemo(() => GAME_UI_ICONS.filter((i) => i.category === 'status'), []);

  const [animFrame, setAnimFrame] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => {
      setAnimFrame((f) => (f + 1) % RANK_BADGE_ANIM_FRAMES);
    }, RANK_BADGE_ANIM_FRAME_MS);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="space-y-3">
      {/* Top Row: 6 Rank Badges */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-0.5">
          <span className="font-semibold text-[#E8E0D0]">
            Rank Badges · 6 in a Row (Humanity &amp; Machines)
          </span>
          <span className="font-mono text-[#64748b]">16×16px</span>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {[...humanityRanks, ...machineRanks].map((ic) => {
            const active = ic.id === selectedId;
            const isTier3 = ic.id === 'rank_humanity_master' || ic.id === 'rank_machine_gen3';
            const canvasSource = isTier3 ? getRankBadgeCanvas(ic.id, animFrame) : ic.drawFn();
            return (
              <button
                key={ic.id}
                type="button"
                onClick={() => onSelect(ic.id)}
                className={`p-2 rounded-lg border transition-colors cursor-pointer flex flex-col items-center gap-1.5 ${
                  active
                    ? 'bg-[#201b36] border-[#F2C28D] ring-1 ring-[#F2C28D]/40'
                    : 'bg-[#12161f] border-[#262e40] hover:border-[#3B3360]'
                }`}
              >
                <div className="w-full py-2 rounded bg-[#14102A] flex items-center justify-center">
                  <DirectCanvas source={canvasSource} scale={2.5} />
                </div>
                <span
                  className={`text-[10px] font-semibold truncate w-full text-center ${
                    active ? 'text-[#F2C28D]' : 'text-[#e2e8f0]'
                  }`}
                >
                  {ic.name}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bottom Grid: 16 Status Icons (8 cols × 2 rows) */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-0.5">
          <span className="font-semibold text-[#E8E0D0]">Status Icons · 8 Columns × 2 Rows</span>
          <span className="font-mono text-[#64748b]">16 icons · 16×16px</span>
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {statusIcons.map((ic) => {
            const active = ic.id === selectedId;
            return (
              <button
                key={ic.id}
                type="button"
                onClick={() => onSelect(ic.id)}
                title={`${ic.name} (${ic.motif})`}
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer flex flex-col items-center gap-1 ${
                  active
                    ? 'bg-[#201b36] border-[#F2C28D] ring-1 ring-[#F2C28D]/40'
                    : 'bg-[#12161f] border-[#262e40] hover:border-[#3B3360]'
                }`}
              >
                <div className="w-full py-1.5 rounded bg-[#14102A] flex items-center justify-center">
                  <DirectCanvas source={ic.drawFn()} scale={2} />
                </div>
                <span
                  className={`text-[9px] font-medium truncate w-full text-center leading-tight ${
                    active ? 'text-[#F2C28D]' : 'text-[#94a3b8]'
                  }`}
                >
                  {ic.name.replace('Stagger / ', '').replace('Plasma ', 'Plasma')}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

interface IconExportButtonsProps {
  sheet: HTMLCanvasElement;
  bgMode: UiSheetBgMode;
}

export const IconSheetExportButtons: React.FC<IconExportButtonsProps> = ({ sheet, bgMode }) => (
  <>
    <button
      type="button"
      onClick={() =>
        downloadCanvasPng(
          sheet,
          `ui_badges_icons_${bgMode}_${UI_ICON_SHEET_W}x${UI_ICON_SHEET_H}_1x.png`,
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
          `ui_badges_icons_${bgMode}_${UI_ICON_SHEET_W * 4}x${UI_ICON_SHEET_H * 4}_4x.png`,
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
          `ui_badges_icons_${bgMode}_${UI_ICON_SHEET_W * 8}x${UI_ICON_SHEET_H * 8}_8x.png`,
          8
        )
      }
      className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
    >
      PNG 8×
    </button>
    <button
      type="button"
      onClick={() => downloadCanvasSvg(sheet, `ui_badges_icons_${bgMode}.svg`, 1)}
      className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
    >
      SVG
    </button>
    <button
      type="button"
      onClick={() =>
        downloadBlob(
          new Blob([JSON.stringify(buildGameUiIconMetadata(), null, 2)], {
            type: 'application/json;charset=utf-8',
          }),
          'magic_and_machines_ui_badges_icons.json'
        )
      }
      className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
    >
      JSON
    </button>
  </>
);

interface IconInspectorColumnProps {
  selectedIcon: GameUiIconDef;
}

export const IconInspectorColumn: React.FC<IconInspectorColumnProps> = ({ selectedIcon }) => {
  const [showPixelGrid, setShowPixelGrid] = useState(true);
  const [backdrop, setBackdrop] = useState<'navy' | 'purple' | 'black'>('purple');
  const isAnimatedTier3 =
    selectedIcon.id === 'rank_humanity_master' || selectedIcon.id === 'rank_machine_gen3';
  const [animFrame, setAnimFrame] = useState(0);

  useEffect(() => {
    if (!isAnimatedTier3) {
      setAnimFrame(0);
      return;
    }
    const t = window.setInterval(() => {
      setAnimFrame((f) => (f + 1) % RANK_BADGE_ANIM_FRAMES);
    }, RANK_BADGE_ANIM_FRAME_MS);
    return () => window.clearInterval(t);
  }, [isAnimatedTier3]);

  const src = isAnimatedTier3
    ? getRankBadgeCanvas(selectedIcon.id, animFrame)
    : selectedIcon.drawFn();
  const sampleNeighbors = useMemo(() => {
    const ids = ['status_shield', 'status_burning', 'status_healing', 'status_overdrive'];
    return ids
      .map((id) => GAME_UI_ICONS.find((x) => x.id === id)!)
      .filter((x) => x && x.id !== selectedIcon.id)
      .slice(0, 3);
  }, [selectedIcon.id]);

  const stageBg =
    backdrop === 'black'
      ? 'bg-black'
      : backdrop === 'navy'
        ? 'bg-[#14102A]'
        : 'bg-[#2A2347]';

  return (
    <>
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono text-[#F2C28D] mb-0.5">
              ICON {String(selectedIcon.index).padStart(2, '0')} / {GAME_UI_ICONS.length} · (
              {selectedIcon.sheetX}, {selectedIcon.sheetY}) · 16×16px
            </div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>{selectedIcon.name}</span>
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block border border-white/20"
                style={{ backgroundColor: selectedIcon.accentHex }}
              />
            </h2>
            <p className="text-xs text-[#94a3b8] mt-0.5">
              {selectedIcon.categoryLabel} · {selectedIcon.motif}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPixelGrid((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors shrink-0 ${
              showPixelGrid
                ? 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]'
                : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
            }`}
          >
            <Grid3X3 className="w-3 h-3" />
            <span>1px Grid</span>
          </button>
        </div>

        {/* Zoomed 10x pixel view */}
        <div
          className={`rounded-lg ${stageBg} border border-[#3B3360] p-6 flex items-center justify-center`}
        >
          <PixelZoomCanvas source={src} scale={10} showPixelGrid={showPixelGrid} />
        </div>

        {/* Quick backdrop check so #1B1830 outline is inspectable */}
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#8A84A8]">Preview surface</span>
          <div className="flex items-center gap-1 bg-[#12161f] border border-[#262e40] rounded-md p-0.5">
            {(
              [
                { id: 'purple', label: 'Panel #2A2347' },
                { id: 'navy', label: 'Navy' },
                { id: 'black', label: 'Black' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBackdrop(opt.id)}
                className={`px-2 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                  backdrop === opt.id ? 'bg-[#2A2347] text-[#F2C28D]' : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedIcon.details}</p>

        {/* Single Icon Export */}
        <div className="grid grid-cols-4 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => downloadCanvasPng(src, `${selectedIcon.id}_16x16_1x.png`, 1)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>1×</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCanvasPng(src, `${selectedIcon.id}_64x64_4x.png`, 4)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>4×</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCanvasPng(src, `${selectedIcon.id}_128x128_8x.png`, 8)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>8×</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCanvasSvg(src, `${selectedIcon.id}_16x16.svg`, 1)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>SVG</span>
          </button>
        </div>
      </section>

      {/* In-Game Readability Scale Preview */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-[#F2C28D]" />
          <h3 className="text-sm font-bold text-white">In-Game Scale &amp; HUD Bar Check</h3>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {([1, 2, 3] as const).map((s) => (
            <div
              key={s}
              className="rounded-lg bg-[#14102A] border border-[#2A2347] p-3 flex flex-col items-center justify-center gap-2 min-h-[82px]"
            >
              <DirectCanvas source={src} scale={s} />
              <span className="text-[10px] font-mono text-[#8A84A8]">
                {s}× ({16 * s}px)
              </span>
            </div>
          ))}
        </div>

        {/* Simulated unit plate / status tray (using exact panel purple #2A2347 & border #3B3360) */}
        <div className="rounded-lg bg-[#14102A] border border-[#2A2347] p-4 space-y-2.5">
          <div className="text-[10px] uppercase tracking-wider text-[#8A84A8]">
            Simulated unit card strip (2× scale)
          </div>
          <div className="bg-[#2A2347] border-2 border-[#3B3360] p-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <div className="p-1 bg-[#14102A] border border-[#3B3360]">
                <DirectCanvas source={src} scale={2} />
              </div>
              {sampleNeighbors.map((nb) => (
                <div key={nb.id} className="p-1 bg-[#14102A] border border-[#1B1830] opacity-85">
                  <DirectCanvas source={nb.drawFn()} scale={2} />
                </div>
              ))}
            </div>
            <div className="w-16 h-2.5 bg-[#14102A] border border-[#1B1830] p-px shrink-0">
              <div className="h-full w-3/4 bg-[#4CD97B]" />
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
