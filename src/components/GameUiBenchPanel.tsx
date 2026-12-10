import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Eye, Grid3X3, Pause, Play, Users } from 'lucide-react';
import { Direction8 } from '../engine/directions';
import { BATTLER_UNITS } from '../engine/directionalSprites';
import {
  BenchFaction,
  BenchSheetFilter,
  BenchState,
  GameUiBenchSlotDef,
  UI_BENCH_H,
  UI_BENCH_SHEET_GAP_Y,
  UI_BENCH_SHEET_H,
  UI_BENCH_SHEET_MARGIN,
  UI_BENCH_SHEET_W,
  UI_BENCH_STANDING_Y,
  UI_BENCH_W,
  buildGameUiBenchMetadata,
  getBenchSlots,
  makeGameUiBenchStrip,
} from '../engine/gameUiBench';
import { UiSheetBgMode } from '../engine/gameUiSprites';
import { downloadBlob } from '../engine/svgExport';
import { DirectCanvas, downloadCanvasPng, downloadCanvasSvg } from './SpriteCanvas';

interface BenchSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  faction: BenchFaction;
  filter: BenchSheetFilter;
  selectedKey: string;
  onSelectSlot: (slot: GameUiBenchSlotDef) => void;
}

export const BenchSheetCanvas: React.FC<BenchSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  faction,
  filter,
  selectedKey,
  onSelectSlot,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = sheet.width * scale;
  const h = sheet.height * scale;
  const isMachine = faction === 'machines';

  const stripTargets = useMemo(() => {
    const activeSlots = getBenchSlots(faction, 'active');
    const dimSlots = getBenchSlots(faction, 'dim');
    if (filter === 'both') {
      return [
        {
          state: 'active' as const,
          ox: UI_BENCH_SHEET_MARGIN,
          oy: UI_BENCH_SHEET_MARGIN,
          slots: activeSlots,
        },
        {
          state: 'dim' as const,
          ox: UI_BENCH_SHEET_MARGIN,
          oy: UI_BENCH_SHEET_MARGIN + UI_BENCH_H + UI_BENCH_SHEET_GAP_Y,
          slots: dimSlots,
        },
      ];
    }
    return [
      {
        state: filter,
        ox: 0,
        oy: 0,
        slots: filter === 'dim' ? dimSlots : activeSlots,
      },
    ];
  }, [faction, filter]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, 0, 0, w, h);

    if (showGuides) {
      for (const target of stripTargets) {
        for (const slot of target.slots) {
          const sx = (target.ox + slot.stripX) * scale;
          const sy = (target.oy + slot.stripY) * scale;
          const sw = slot.width * scale;
          const sh = slot.height * scale;
          const active = slot.key === selectedKey;
          ctx.save();
          ctx.strokeStyle = active
            ? isMachine
              ? 'rgba(46, 230, 208, 0.95)'
              : 'rgba(242, 194, 141, 0.95)'
            : 'rgba(138, 132, 168, 0.45)';
          ctx.lineWidth = active ? 2 : 1;
          ctx.strokeRect(sx - 0.5, sy - 0.5, sw + 1, sh + 1);

          const standY = Math.round((target.oy + slot.stripY + slot.standingOffsetY) * scale) + 0.5;
          ctx.strokeStyle = isMachine
            ? 'rgba(158, 232, 255, 0.7)'
            : 'rgba(46, 230, 208, 0.65)';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(sx + 6 * scale, standY);
          ctx.lineTo(sx + sw - 6 * scale, standY);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }, [sheet, scale, showGuides, isMachine, stripTargets, selectedKey, w, h]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * sheet.width;
    const py = ((e.clientY - rect.top) / rect.height) * sheet.height;

    for (const target of stripTargets) {
      for (const slot of target.slots) {
        const sx = target.ox + slot.stripX;
        const sy = target.oy + slot.stripY;
        if (px >= sx - 2 && px <= sx + slot.width + 2 && py >= sy - 3 && py <= sy + slot.height + 3) {
          onSelectSlot(slot);
          return;
        }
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

interface BenchSlotZoomCanvasProps {
  source: HTMLCanvasElement;
  scale?: number;
  standingOffsetY: number;
  showPixelGrid: boolean;
  showStandLine: boolean;
}

const BenchSlotZoomCanvas: React.FC<BenchSlotZoomCanvasProps> = ({
  source,
  scale = 5,
  standingOffsetY,
  showPixelGrid,
  showStandLine,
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
      ctx.strokeStyle = 'rgba(138, 132, 168, 0.16)';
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

    if (showStandLine) {
      ctx.save();
      const sy = Math.round(standingOffsetY * scale) + 0.5;
      ctx.strokeStyle = 'rgba(46, 230, 208, 0.85)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
      ctx.stroke();
      ctx.restore();
    }
  }, [source, scale, standingOffsetY, showPixelGrid, showStandLine, w, h]);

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

interface BenchSlotSelectorGridProps {
  faction: BenchFaction;
  selectedKey: string;
  onSelect: (key: string) => void;
}

export const BenchSlotSelectorGrid: React.FC<BenchSlotSelectorGridProps> = ({
  faction,
  selectedKey,
  onSelect,
}) => {
  const isMachine = faction === 'machines';

  const rows: Array<{ state: BenchState; title: string; items: GameUiBenchSlotDef[] }> = useMemo(
    () => [
      {
        state: 'active',
        title: isMachine
          ? 'Strip 1 · Active Tech Dock Slots (5 × 40px)'
          : 'Strip 1 · Active Wooden Camp Bench Slots (5 × 40px)',
        items: getBenchSlots(faction, 'active'),
      },
      {
        state: 'dim',
        title: 'Strip 2 · Dim & Desaturated Slots (Units On Board)',
        items: getBenchSlots(faction, 'dim'),
      },
    ],
    [faction, isMachine]
  );

  return (
    <div className="space-y-3">
      {rows.map((group) => (
        <section
          key={group.state}
          className="bg-[#181d29] border border-[#262e40] rounded-xl p-3.5 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-0.5">
            <span className="font-semibold text-[#E8E0D0]">{group.title}</span>
            <span className="font-mono text-[#64748b]">40×48px empty slot · flat top y=30</span>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {group.items.map((slot) => {
              const active = slot.key === selectedKey;
              return (
                <button
                  key={slot.key}
                  type="button"
                  onClick={() => onSelect(slot.key)}
                  title={`${slot.name} — ${slot.propsSummary}`}
                  className={`p-2 rounded-lg border transition-colors cursor-pointer flex flex-col items-center gap-1.5 ${
                    active
                      ? isMachine
                        ? 'bg-[#162530] border-[#2EE6D0] ring-1 ring-[#2EE6D0]/40'
                        : 'bg-[#2C1E1A] border-[#F2C28D] ring-1 ring-[#F2C28D]/40'
                      : 'bg-[#12161f] border-[#262e40] hover:border-[#7C523D]'
                  }`}
                >
                  <div className="w-full py-1.5 rounded bg-[#14102A] flex items-center justify-center">
                    <DirectCanvas source={slot.drawFn()} scale={1.5} />
                  </div>
                  <span
                    className={`text-[10px] font-semibold truncate w-full text-center ${
                      active ? (isMachine ? 'text-[#2EE6D0]' : 'text-[#F2C28D]') : 'text-[#e2e8f0]'
                    }`}
                  >
                    {slot.index}. {slot.unitLabel}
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

interface BenchSheetExportButtonsProps {
  sheet: HTMLCanvasElement;
  bgMode: UiSheetBgMode;
  faction: BenchFaction;
  filter: BenchSheetFilter;
}

export const BenchSheetExportButtons: React.FC<BenchSheetExportButtonsProps> = ({
  sheet,
  bgMode,
  faction,
  filter,
}) => {
  const w = filter === 'both' ? UI_BENCH_SHEET_W : UI_BENCH_W;
  const h = filter === 'both' ? UI_BENCH_SHEET_H : UI_BENCH_H;
  const tag = `${faction}_${filter === 'both' ? 'active_and_dim' : filter}`;
  return (
    <>
      <button
        type="button"
        onClick={() =>
          downloadCanvasPng(sheet, `ui_bench_${tag}_${bgMode}_${w}x${h}_1x.png`, 1)
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
      >
        PNG 1×
      </button>
      <button
        type="button"
        onClick={() =>
          downloadCanvasPng(sheet, `ui_bench_${tag}_${bgMode}_${w * 4}x${h * 4}_4x.png`, 4)
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
      >
        PNG 4×
      </button>
      <button
        type="button"
        onClick={() =>
          downloadCanvasPng(sheet, `ui_bench_${tag}_${bgMode}_${w * 8}x${h * 8}_8x.png`, 8)
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
      >
        PNG 8×
      </button>
      <button
        type="button"
        onClick={() => downloadCanvasSvg(sheet, `ui_bench_${tag}_${bgMode}.svg`, 1)}
        className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
      >
        SVG
      </button>
      <button
        type="button"
        onClick={() =>
          downloadBlob(
            new Blob([JSON.stringify(buildGameUiBenchMetadata(filter, faction), null, 2)], {
              type: 'application/json;charset=utf-8',
            }),
            `magic_and_machines_bench_${tag}.json`
          )
        }
        className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
      >
        JSON
      </button>
    </>
  );
};

interface BenchInspectorColumnProps {
  selectedSlot: GameUiBenchSlotDef;
  onSelectKey: (key: string) => void;
}

export const BenchInspectorColumn: React.FC<BenchInspectorColumnProps> = ({
  selectedSlot,
  onSelectKey,
}) => {
  const [showPixelGrid, setShowPixelGrid] = useState(true);
  const [showStandLine, setShowStandLine] = useState(true);

  const src = selectedSlot.drawFn();
  const isMachine = selectedSlot.faction === 'machines';
  const counterKey = `${selectedSlot.faction}_${selectedSlot.id}_${
    selectedSlot.state === 'active' ? 'dim' : 'active'
  }`;
  const activeStrip1x = useMemo(
    () => makeGameUiBenchStrip('active', 'black', selectedSlot.faction),
    [selectedSlot.faction]
  );
  const dimStrip1x = useMemo(
    () => makeGameUiBenchStrip('dim', 'black', selectedSlot.faction),
    [selectedSlot.faction]
  );

  const accentLabelClass = isMachine ? 'text-[#2EE6D0]' : 'text-[#F2C28D]';

  return (
    <>
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className={`text-[11px] font-mono ${accentLabelClass} mb-0.5`}>
              {selectedSlot.faction.toUpperCase()} · SLOT 0{selectedSlot.index} / 05 ·{' '}
              {selectedSlot.state.toUpperCase()} · 40×48px
            </div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>{selectedSlot.name}</span>
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block border border-white/20"
                style={{ backgroundColor: selectedSlot.accentHex }}
              />
            </h2>
            <p className="text-xs text-[#94a3b8] mt-0.5">{selectedSlot.propsSummary}</p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowStandLine((v) => !v)}
              className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                showStandLine
                  ? 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]'
                  : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
              }`}
            >
              Top Line
            </button>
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

        {/* 5× Zoom View */}
        <div
          className={`rounded-lg ${
            isMachine
              ? 'bg-[#22303C] border border-[#2C5258]'
              : 'bg-[#32221D] border border-[#7C523D]'
          } p-5 flex items-center justify-center`}
        >
          <BenchSlotZoomCanvas
            source={src}
            scale={5}
            standingOffsetY={selectedSlot.standingOffsetY}
            showPixelGrid={showPixelGrid}
            showStandLine={showStandLine}
          />
        </div>

        {/* Active vs Dim State Switch */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1 bg-[#12161f] border border-[#262e40] rounded-md p-0.5">
            <button
              type="button"
              onClick={() => onSelectKey(`${selectedSlot.faction}_${selectedSlot.id}_active`)}
              className={`px-2.5 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                selectedSlot.state === 'active'
                  ? isMachine
                    ? 'bg-[#22303C] text-[#2EE6D0]'
                    : 'bg-[#52352A] text-[#F2C28D]'
                  : 'text-[#94a3b8] hover:text-white'
              }`}
            >
              Active (On Bench)
            </button>
            <button
              type="button"
              onClick={() => onSelectKey(`${selectedSlot.faction}_${selectedSlot.id}_dim`)}
              className={`px-2.5 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                selectedSlot.state === 'dim'
                  ? isMachine
                    ? 'bg-[#22303C] text-[#869AB0]'
                    : 'bg-[#2A2347] text-[#8A84A8]'
                  : 'text-[#94a3b8] hover:text-white'
              }`}
            >
              Dim (On Board)
            </button>
          </div>
          <button
            type="button"
            onClick={() => onSelectKey(counterKey)}
            className="text-[#8A84A8] hover:text-white cursor-pointer underline-offset-2 hover:underline"
          >
            Compare {selectedSlot.state === 'active' ? 'Dim' : 'Active'}
          </button>
        </div>

        <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedSlot.details}</p>

        {/* Single Slot Export */}
        <div className="grid grid-cols-4 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => downloadCanvasPng(src, `bench_slot_${selectedSlot.key}_40x48_1x.png`, 1)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>1×</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCanvasPng(src, `bench_slot_${selectedSlot.key}_160x192_4x.png`, 4)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>4×</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCanvasPng(src, `bench_slot_${selectedSlot.key}_320x384_8x.png`, 8)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>8×</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCanvasSvg(src, `bench_slot_${selectedSlot.key}_40x48.svg`, 1)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>SVG</span>
          </button>
        </div>
      </section>

      {/* Sample: Units Standing on Respective Benches (Humanity & Machines) */}
      <UnitsOnRespectiveBenchesSample activeFaction={selectedSlot.faction} />

      {/* Native 1× Strip Readability Check */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Eye className={`w-4 h-4 ${accentLabelClass}`} />
          <h3 className="text-sm font-bold text-white">
            1× Native Strip Readability (216×56px)
          </h3>
        </div>

        <div className="space-y-3">
          <div className="rounded-lg bg-black border border-[#2A2347] p-3 space-y-2">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#8A84A8]">
              <span>ACTIVE STRIP (ON BENCH) · 216×56</span>
              <button
                type="button"
                onClick={() =>
                  downloadCanvasPng(
                    activeStrip1x,
                    `ui_bench_${selectedSlot.faction}_active_216x56_1x.png`,
                    1
                  )
                }
                className={`${accentLabelClass} hover:underline cursor-pointer`}
              >
                Download 1× PNG
              </button>
            </div>
            <div className="flex justify-center py-1 overflow-x-auto">
              <DirectCanvas source={activeStrip1x} scale={1} />
            </div>
          </div>

          <div className="rounded-lg bg-black border border-[#2A2347] p-3 space-y-2">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#8A84A8]">
              <span>DIM / DESATURATED STRIP (ON BOARD) · 216×56</span>
              <button
                type="button"
                onClick={() =>
                  downloadCanvasPng(
                    dimStrip1x,
                    `ui_bench_${selectedSlot.faction}_dim_216x56_1x.png`,
                    1
                  )
                }
                className="text-[#8A84A8] hover:text-white hover:underline cursor-pointer"
              >
                Download 1× PNG
              </button>
            </div>
            <div className="flex justify-center py-1 overflow-x-auto">
              <DirectCanvas source={dimStrip1x} scale={1} />
            </div>
          </div>
        </div>
      </section>
    </>
  );
};

const BENCH_SLOT_UNIT_MAP: Record<BenchFaction, Array<{ slotLabel: string; unitId: string }>> = {
  humanity: [
    { slotLabel: 'Knight', unitId: 'knight' },
    { slotLabel: 'Archer', unitId: 'archer' },
    { slotLabel: 'Mage', unitId: 'mage' },
    { slotLabel: 'Assassin', unitId: 'assassin' },
    { slotLabel: 'Barbarian', unitId: 'barbarian' },
  ],
  machines: [
    { slotLabel: 'E-403', unitId: 'e403' },
    { slotLabel: '==>', unitId: 'strider' },
    { slotLabel: 'Z4P', unitId: 'z4p' },
    { slotLabel: '.exe', unitId: 'exe' },
    { slotLabel: 'rzr', unitId: 'rzr' },
  ],
};

const FactionBenchWithUnitsCanvas: React.FC<{
  faction: BenchFaction;
  facing: Direction8;
  frame: number;
}> = ({ faction, facing, frame }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scale = 2;
  const headroom = 34;
  const nativeW = UI_BENCH_W;
  const nativeH = UI_BENCH_H + headroom;
  const w = nativeW * scale;
  const h = nativeH * scale;

  const strip = useMemo(() => makeGameUiBenchStrip('active', 'transparent', faction), [faction]);
  const slots = useMemo(() => getBenchSlots(faction, 'active'), [faction]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;

    // Draw the 216x56 bench strip anchored below the 34px unit headroom
    ctx.drawImage(strip, 0, headroom * scale, UI_BENCH_W * scale, UI_BENCH_H * scale);

    // Draw each unit centered horizontally in its matched slot with feet grounded at y = 30
    const pairs = BENCH_SLOT_UNIT_MAP[faction];
    const unitDrawSize = 52 * scale;
    const standingLineY = (headroom + UI_BENCH_STANDING_Y) * scale;

    slots.forEach((slot, idx) => {
      const mapping = pairs[idx];
      if (!mapping) return;
      const unit = BATTLER_UNITS.find((u) => u.id === mapping.unitId);
      if (!unit) return;
      const sprite = unit.drawFn(facing, 'idle', frame);
      const cx = (slot.stripX + slot.width / 2) * scale;
      const drawX = Math.round(cx - unitDrawSize / 2);
      const drawY = Math.round(standingLineY - unitDrawSize * 0.77);
      ctx.drawImage(sprite, drawX, drawY, unitDrawSize, unitDrawSize);
    });
  }, [strip, slots, faction, facing, frame, w, h]);

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      className="pixelated block max-w-full h-auto mx-auto"
    />
  );
};

const UnitsOnRespectiveBenchesSample: React.FC<{ activeFaction: BenchFaction }> = ({
  activeFaction,
}) => {
  const [facing, setFacing] = useState<Direction8>('S');
  const [animate, setAnimate] = useState(true);
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    if (!animate) return;
    const id = window.setInterval(() => {
      setFrame((f) => (f + 1) % 8);
    }, 150);
    return () => window.clearInterval(id);
  }, [animate]);

  const orderedFactions: BenchFaction[] =
    activeFaction === 'machines' ? ['machines', 'humanity'] : ['humanity', 'machines'];

  return (
    <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-[#F2C28D]" />
            <span>Units on Respective Benches Sample</span>
          </h3>
          <p className="text-[11px] text-[#94a3b8] mt-0.5">
            All 10 roster units grounded at standing line y=30 on their custom bench slots
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex items-center bg-[#12161f] border border-[#262e40] rounded-md p-0.5 text-[11px] font-mono">
            {(['S', 'SE'] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => setFacing(dir)}
                className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition-colors ${
                  facing === dir ? 'bg-[#2a3349] text-white' : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                {dir}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setAnimate((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#12161f] border border-[#262e40] hover:border-[#3b4760] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
          >
            {animate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{animate ? 'Pause' : 'Idle'}</span>
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {orderedFactions.map((fac) => {
          const isMac = fac === 'machines';
          return (
            <div
              key={fac}
              className={`rounded-lg p-3 border space-y-2 ${
                isMac
                  ? 'bg-[#101821] border-[#2C5258]'
                  : 'bg-[#1D1516] border-[#7C523D]/70'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className={isMac ? 'text-[#2EE6D0] font-semibold' : 'text-[#F2C28D] font-semibold'}>
                  {isMac
                    ? 'MACHINES DOCK · E-403 · ==> · Z4P · .exe · rzr'
                    : 'HUMANITY CAMP · Knight · Archer · Mage · Assassin · Barbarian'}
                </span>
                <span className="text-[#8A84A8]">2× scale</span>
              </div>
              <div className="overflow-x-auto">
                <FactionBenchWithUnitsCanvas faction={fac} facing={facing} frame={frame} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

