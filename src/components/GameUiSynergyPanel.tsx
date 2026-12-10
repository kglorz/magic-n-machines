import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Eye, Grid3X3 } from 'lucide-react';
import {
  GameUiSynergyIconDef,
  SynergyFaction,
  SynergySheetFilter,
  UI_SYN_COLS,
  UI_SYN_MARGIN,
  UI_SYN_ROW_SHEET_H,
  UI_SYN_SHEET_H,
  UI_SYN_SHEET_W,
  buildGameUiSynergyMetadata,
  getSynergyIcons,
} from '../engine/gameUiSynergy';
import { UiSheetBgMode } from '../engine/gameUiSprites';
import { downloadBlob } from '../engine/svgExport';
import { DirectCanvas, downloadCanvasPng, downloadCanvasSvg } from './SpriteCanvas';

interface SynergySheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  faction: SynergyFaction;
  tierFilter: SynergySheetFilter;
  selectedId: string;
  onSelectIcon: (icon: GameUiSynergyIconDef) => void;
}

export const SynergySheetCanvas: React.FC<SynergySheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  faction,
  tierFilter,
  selectedId,
  onSelectIcon,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = sheet.width * scale;
  const h = sheet.height * scale;

  const visibleIcons = useMemo(() => {
    const all = getSynergyIcons(faction);
    return tierFilter === 'all' ? all : all.filter((ic) => ic.tier === tierFilter);
  }, [faction, tierFilter]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, 0, 0, w, h);

    if (showGuides) {
      for (const ic of visibleIcons) {
        const ox = ic.sheetX * scale;
        const oy = (tierFilter === 'all' ? ic.sheetY : UI_SYN_MARGIN) * scale;
        const sw = ic.width * scale;
        const sh = ic.height * scale;
        const active = ic.id === selectedId;
        ctx.save();
        ctx.strokeStyle = active
          ? faction === 'machines'
            ? 'rgba(46, 230, 208, 0.95)'
            : 'rgba(242, 194, 141, 0.95)'
          : 'rgba(138, 132, 168, 0.45)';
        ctx.lineWidth = active ? 2 : 1;
        ctx.strokeRect(ox - 0.5, oy - 0.5, sw + 1, sh + 1);
        ctx.restore();
      }
    }
  }, [sheet, scale, showGuides, faction, tierFilter, selectedId, visibleIcons, w, h]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * sheet.width;
    const py = ((e.clientY - rect.top) / rect.height) * sheet.height;

    for (const ic of visibleIcons) {
      const sy = tierFilter === 'all' ? ic.sheetY : UI_SYN_MARGIN;
      if (
        px >= ic.sheetX - 3 &&
        px <= ic.sheetX + ic.width + 3 &&
        py >= sy - 3 &&
        py <= sy + ic.height + 3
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

interface SynergyPixelZoomCanvasProps {
  source: HTMLCanvasElement;
  scale?: number;
  showPixelGrid: boolean;
}

const SynergyPixelZoomCanvas: React.FC<SynergyPixelZoomCanvasProps> = ({
  source,
  scale = 8,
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

interface SynergySelectorGridProps {
  faction: SynergyFaction;
  selectedId: string;
  onSelect: (id: string) => void;
}

export const SynergySelectorGrid: React.FC<SynergySelectorGridProps> = ({
  faction,
  selectedId,
  onSelect,
}) => {
  const rows = useMemo(() => {
    const icons = getSynergyIcons(faction);
    return [
      {
        tier: 'inactive' as const,
        title: 'Row 1 · Inactive (Muted Gray)',
        items: icons.filter((i) => i.tier === 'inactive'),
      },
      {
        tier: 'lv1' as const,
        title:
          faction === 'machines'
            ? 'Row 2 · Level 1 (Teal #2EE6D0 + "1")'
            : 'Row 2 · Level 1 (Normal Gold + "1")',
        items: icons.filter((i) => i.tier === 'lv1'),
      },
      {
        tier: 'lv2' as const,
        title: 'Row 3 · Level 2 (Bright Robust + "2")',
        items: icons.filter((i) => i.tier === 'lv2'),
      },
    ];
  }, [faction]);

  const activeRingClass =
    faction === 'machines'
      ? 'bg-[#152436] border-[#2EE6D0] ring-1 ring-[#2EE6D0]/40'
      : 'bg-[#201b36] border-[#F2C28D] ring-1 ring-[#F2C28D]/40';
  const activeTextClass = faction === 'machines' ? 'text-[#2EE6D0]' : 'text-[#F2C28D]';

  return (
    <div className="space-y-3">
      {rows.map((group) => (
        <section
          key={group.tier}
          className="bg-[#181d29] border border-[#262e40] rounded-xl p-3.5 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-0.5">
            <span className="font-semibold text-[#E8E0D0]">{group.title}</span>
            <span className="font-mono text-[#64748b]">5 cells · 24×24px</span>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {group.items.map((ic) => {
              const active = ic.id === selectedId;
              return (
                <button
                  key={ic.id}
                  type="button"
                  onClick={() => onSelect(ic.id)}
                  title={`${ic.fullName} — ${ic.effect}`}
                  className={`p-2 rounded-lg border transition-colors cursor-pointer flex flex-col items-center gap-1.5 ${
                    active
                      ? activeRingClass
                      : 'bg-[#12161f] border-[#262e40] hover:border-[#3B3360]'
                  }`}
                >
                  <div className="w-full py-2 rounded bg-[#000000] flex items-center justify-center">
                    <DirectCanvas source={ic.drawFn()} scale={2} />
                  </div>
                  <span
                    className={`text-[10px] font-semibold truncate w-full text-center ${
                      active ? activeTextClass : 'text-[#e2e8f0]'
                    }`}
                  >
                    {ic.name}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};

interface SynergySheetExportButtonsProps {
  sheet: HTMLCanvasElement;
  bgMode: UiSheetBgMode;
  faction: SynergyFaction;
  tierFilter: SynergySheetFilter;
}

export const SynergySheetExportButtons: React.FC<SynergySheetExportButtonsProps> = ({
  sheet,
  bgMode,
  faction,
  tierFilter,
}) => {
  const h = tierFilter === 'all' ? UI_SYN_SHEET_H : UI_SYN_ROW_SHEET_H;
  const tag = `${faction}_${tierFilter === 'all' ? '5x3_all' : `5x1_${tierFilter}`}`;
  return (
    <>
      <button
        type="button"
        onClick={() =>
          downloadCanvasPng(sheet, `ui_synergy_${tag}_${bgMode}_${UI_SYN_SHEET_W}x${h}_1x.png`, 1)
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
            `ui_synergy_${tag}_${bgMode}_${UI_SYN_SHEET_W * 4}x${h * 4}_4x.png`,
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
            `ui_synergy_${tag}_${bgMode}_${UI_SYN_SHEET_W * 8}x${h * 8}_8x.png`,
            8
          )
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
      >
        PNG 8×
      </button>
      <button
        type="button"
        onClick={() => downloadCanvasSvg(sheet, `ui_synergy_${tag}_${bgMode}.svg`, 1)}
        className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
      >
        SVG
      </button>
      <button
        type="button"
        onClick={() =>
          downloadBlob(
            new Blob([JSON.stringify(buildGameUiSynergyMetadata(tierFilter, faction), null, 2)], {
              type: 'application/json;charset=utf-8',
            }),
            `magic_and_machines_synergy_${tag}.json`
          )
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
      >
        JSON
      </button>
    </>
  );
};

interface SynergyInspectorColumnProps {
  selectedIcon: GameUiSynergyIconDef;
  onSelectId: (id: string) => void;
}

export const SynergyInspectorColumn: React.FC<SynergyInspectorColumnProps> = ({
  selectedIcon,
  onSelectId,
}) => {
  const [showPixelGrid, setShowPixelGrid] = useState(true);
  const [backdrop, setBackdrop] = useState<'navy' | 'purple' | 'black'>('black');

  const src = selectedIcon.drawFn();
  const isMachine = selectedIcon.faction === 'machines';

  const allFactionIcons = useMemo(
    () => getSynergyIcons(selectedIcon.faction),
    [selectedIcon.faction]
  );

  const tierVariants = useMemo(
    () => allFactionIcons.filter((ic) => ic.synergyId === selectedIcon.synergyId),
    [allFactionIcons, selectedIcon.synergyId]
  );

  const hudRow = useMemo(
    () => allFactionIcons.filter((ic) => ic.tier === selectedIcon.tier),
    [allFactionIcons, selectedIcon.tier]
  );

  const stageBg =
    backdrop === 'black'
      ? 'bg-black'
      : backdrop === 'navy'
        ? 'bg-[#14102A]'
        : isMachine
          ? 'bg-[#1C283C]'
          : 'bg-[#2A2347]';

  const accentLabelClass = isMachine ? 'text-[#2EE6D0]' : 'text-[#F2C28D]';

  return (
    <>
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className={`text-[11px] font-mono ${accentLabelClass} mb-0.5`}>
              {selectedIcon.faction.toUpperCase()} · SYNERGY 0{selectedIcon.col + 1} / 0{UI_SYN_COLS} ·{' '}
              {selectedIcon.tierLabel.toUpperCase()} · 24×24px
            </div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>{selectedIcon.name}</span>
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block border border-white/20"
                style={{ backgroundColor: selectedIcon.accentHex }}
              />
            </h2>
            <p className="text-xs text-[#94a3b8] mt-0.5">
              {selectedIcon.motif} · <span className="text-[#E8E0D0]">{selectedIcon.effect}</span>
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

        {/* Zoomed 8× pixel view */}
        <div
          className={`rounded-lg ${stageBg} border border-[#3B3360] p-6 flex items-center justify-center`}
        >
          <SynergyPixelZoomCanvas source={src} scale={8} showPixelGrid={showPixelGrid} />
        </div>

        {/* Backdrop check + Tier switcher for selected archetype */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1 bg-[#12161f] border border-[#262e40] rounded-md p-0.5">
            {tierVariants.map((variant) => {
              const active = variant.id === selectedIcon.id;
              const shortLabel =
                variant.tier === 'inactive'
                  ? 'Inactive'
                  : variant.tier === 'lv1'
                    ? 'Lv 1'
                    : 'Lv 2';
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => onSelectId(variant.id)}
                  className={`px-2 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                    active
                      ? isMachine
                        ? 'bg-[#1C283C] text-[#2EE6D0]'
                        : 'bg-[#2A2347] text-[#F2C28D]'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  {shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 bg-[#12161f] border border-[#262e40] rounded-md p-0.5">
            {(
              [
                { id: 'black', label: 'Black' },
                { id: 'navy', label: 'Navy' },
                { id: 'purple', label: isMachine ? 'Steel' : 'Panel' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBackdrop(opt.id)}
                className={`px-2 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                  backdrop === opt.id
                    ? isMachine
                      ? 'bg-[#1C283C] text-[#2EE6D0]'
                      : 'bg-[#2A2347] text-[#F2C28D]'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedIcon.details}</p>

        {/* Single Emblem Export */}
        <div className="grid grid-cols-4 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => downloadCanvasPng(src, `${selectedIcon.id}_24x24_1x.png`, 1)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>1×</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCanvasPng(src, `${selectedIcon.id}_96x96_4x.png`, 4)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>4×</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCanvasPng(src, `${selectedIcon.id}_192x192_8x.png`, 8)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>8×</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCanvasSvg(src, `${selectedIcon.id}_24x24.svg`, 1)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>SVG</span>
          </button>
        </div>
      </section>

      {/* In-Game Readability & Synergy HUD Comparison */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Eye className={`w-4 h-4 ${accentLabelClass}`} />
          <h3 className="text-sm font-bold text-white">
            24px Native Readability &amp; Tier Progression
          </h3>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {([1, 2, 3] as const).map((s) => (
            <div
              key={s}
              className="rounded-lg bg-[#14102A] border border-[#2A2347] p-3 flex flex-col items-center justify-center gap-2 min-h-[96px]"
            >
              <DirectCanvas source={src} scale={s} />
              <span className="text-[10px] font-mono text-[#8A84A8]">
                {s}× ({24 * s}px)
              </span>
            </div>
          ))}
        </div>

        {/* Tier progression strip for this synergy */}
        <div className="rounded-lg bg-[#14102A] border border-[#2A2347] p-3.5 space-y-2.5">
          <div className="text-[10px] uppercase tracking-wider text-[#8A84A8]">
            {selectedIcon.name} tier progression (2× scale)
          </div>
          <div className="grid grid-cols-3 gap-2">
            {tierVariants.map((variant) => {
              const active = variant.id === selectedIcon.id;
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => onSelectId(variant.id)}
                  className={`p-2 rounded-md border flex flex-col items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? isMachine
                        ? 'bg-[#1C283C] border-[#2EE6D0]'
                        : 'bg-[#2A2347] border-[#F2C28D]'
                      : 'bg-[#1B1830]/60 border-[#3B3360] hover:border-[#8A84A8]'
                  }`}
                >
                  <DirectCanvas source={variant.drawFn()} scale={2} />
                  <span className="text-[10px] font-mono text-[#E8E0D0]">
                    {variant.tier === 'inactive'
                      ? 'Inactive'
                      : variant.tier === 'lv1'
                        ? 'Level 1'
                        : 'Level 2'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Simulated 5-synergy HUD strip */}
        <div className="rounded-lg bg-[#14102A] border border-[#2A2347] p-3.5 space-y-2">
          <div className="text-[10px] uppercase tracking-wider text-[#8A84A8]">
            Simulated synergy bar · {selectedIcon.faction} · {selectedIcon.tierLabel} (2×)
          </div>
          <div
            className={`${
              isMachine
                ? 'bg-[#1C283C] border-2 border-[#188C84]'
                : 'bg-[#2A2347] border-2 border-[#3B3360]'
            } px-3 py-2 flex items-center justify-between gap-2`}
          >
            {hudRow.map((ic) => (
              <button
                key={ic.id}
                type="button"
                onClick={() => onSelectId(ic.id)}
                title={ic.name}
                className={`p-1 rounded transition-colors cursor-pointer ${
                  ic.id === selectedIcon.id
                    ? isMachine
                      ? 'bg-[#14102A] ring-1 ring-[#2EE6D0]'
                      : 'bg-[#14102A] ring-1 ring-[#F2C28D]'
                    : 'bg-[#14102A]/65 hover:bg-[#14102A]'
                }`}
              >
                <DirectCanvas source={ic.drawFn()} scale={2} />
              </button>
            ))}
          </div>
        </div>
      </section>
    </>
  );
};
