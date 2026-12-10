import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  Grid3X3,
  Pause,
  Play,
  RotateCw,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
} from 'lucide-react';
import { approveUnitToStorage } from '../shared/assets';
import { DIRECTIONS_8, DIRECTION_MAP, Direction8 } from '../engine/directions';
import {
  ANIM_STATE_META,
  AnimState,
  BATTLER_UNITS,
  UNIT_FACTIONS,
  UnitDef,
  drawBarrierBreakCanvas,
  drawBlueBarrierBubble,
  drawRedBarrierBreakCanvas,
  drawRedBarrierBubble,
  drawTargetDummyShadowCanvas,
  getUnitAnimFrameCount,
  make8DirectionSheet,
} from '../engine/directionalSprites';
import { buildTrainingTileGrid } from '../engine/trainingGroundsTiles';
import { SPRITE_SIZE, ScaledPixelGrid, extractPaletteColors } from '../engine/pixel';
import {
  DirectCanvas,
  SheetCanvas,
  downloadCanvasPng,
  downloadCanvasSvg,
} from './SpriteCanvas';

const DIR_ROW_ORDER: Direction8[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export const DirectionalInspector: React.FC = () => {
  const [selectedUnitId, setSelectedUnitId] = useState<string>(BATTLER_UNITS[0].id);
  const [direction, setDirection] = useState<Direction8>('SE');
  const [animState, setAnimState] = useState<AnimState>('idle');
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [barrierOverlay, setBarrierOverlay] = useState<'none' | 'active' | 'break'>('none');
  const [fps, setFps] = useState(8);
  const [zoom, setZoom] = useState(1.5);
  const [copiedColor, setCopiedColor] = useState<string | null>(null);
  const [savingUnit, setSavingUnit] = useState(false);
  const [savedUnitNote, setSavedUnitNote] = useState<string | null>(null);
  const [dummyShowShadow, setDummyShowShadow] = useState(true);
  const [dummyOnTrainingTile, setDummyOnTrainingTile] = useState(true);

  const unit = useMemo<UnitDef>(
    () => BATTLER_UNITS.find((u) => u.id === selectedUnitId) ?? BATTLER_UNITS[0],
    [selectedUnitId]
  );

  const isTargetDummy = unit.id === 'target_dummy' || unit.id === 'target_dummy_angry';

  const shadowCanvas = useMemo(
    () => (isTargetDummy ? drawTargetDummyShadowCanvas() : null),
    [isTargetDummy]
  );

  const trainingTileCanvas = useMemo(
    () => (isTargetDummy && dummyOnTrainingTile ? buildTrainingTileGrid().toCanvas() : null),
    [isTargetDummy, dummyOnTrainingTile]
  );

  const animMeta = useMemo(
    () => ANIM_STATE_META.find((m) => m.id === animState) ?? ANIM_STATE_META[0],
    [animState]
  );

  const animFrameCount = getUnitAnimFrameCount(unit, animState);
  const safeFrame = frame % animFrameCount;

  const frameLabels = useMemo(() => {
    if (isTargetDummy) {
      if (animState === 'attack' && unit.id === 'target_dummy_angry' && unit.attackFrameLabels) {
        return unit.attackFrameLabels;
      }
      if (animState === 'hit') {
        return ['Tilt + Flash 1', 'Peak + Flash 2', 'Wobble Back', 'Settle'];
      }
      if (animState === 'death') {
        return [
          'Crossbar Snap',
          'Head Detach',
          'Tumble Fall',
          'Ground Impact',
          'Flat Pile (F5)',
          'Flat Hold (F6)',
          'Flat Hold (F7)',
          'Flat Hold (F8)',
          'Flat Hold (F9)',
          'Flat Hold (F10)',
        ];
      }
      return ['Rest Sway 1', 'Sway Right 2', 'Sway Peak 3', 'Return 4', 'Sway Left 5', 'Settle 6'];
    }
    return animState === 'passive' && unit.passiveFrameLabels
      ? unit.passiveFrameLabels
      : animState === 'attack' && unit.attackFrameLabels
      ? unit.attackFrameLabels
      : animState === 'super' && unit.superFrameLabels
      ? unit.superFrameLabels
      : animMeta.frameLabels;
  }, [isTargetDummy, animState, unit, animMeta]);

  useEffect(() => {
    if (!playing) return;
    const ms = Math.max(55, Math.round(1000 / fps));
    const timer = window.setInterval(() => {
      setFrame((f) => (f + 1) % animFrameCount);
    }, ms);
    return () => window.clearInterval(timer);
  }, [playing, fps, animFrameCount]);

  useEffect(() => {
    if (!autoRotate) return;
    const order: Direction8[] = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'];
    const timer = window.setInterval(() => {
      setDirection((curr) => {
        const idx = order.indexOf(curr);
        return order[(idx + 1) % order.length];
      });
    }, 750);
    return () => window.clearInterval(timer);
  }, [autoRotate]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const keyMap: Record<string, Direction8> = {
        ArrowUp: 'N',
        ArrowDown: 'S',
        ArrowLeft: 'W',
        ArrowRight: 'E',
      };
      if (keyMap[e.key]) {
        e.preventDefault();
        setAutoRotate(false);
        setDirection(keyMap[e.key]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const e403HasShield = unit.id === 'e403' && barrierOverlay === 'active';

  const currentCanvas = useMemo(() => {
    const base = unit.drawFn(direction, animState, safeFrame, e403HasShield ? { hasShield: true } : undefined);
    const needsDummyOverlay = isTargetDummy && (dummyShowShadow || dummyOnTrainingTile);
    if (barrierOverlay === 'none' && !needsDummyOverlay) return base;

    const composite = document.createElement('canvas');
    composite.width = base.width;
    composite.height = base.height;
    const ctx = composite.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      if (trainingTileCanvas) ctx.drawImage(trainingTileCanvas, 0, 0);
      if (dummyShowShadow && shadowCanvas) ctx.drawImage(shadowCanvas, 0, 0);
      ctx.drawImage(base, 0, 0);
      if (barrierOverlay === 'active') {
        const bGrid = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
        if (unit.id === 'e403') {
          drawRedBarrierBubble(bGrid, 16, 16, 12, 13, safeFrame);
        } else {
          drawBlueBarrierBubble(bGrid, 16, 16, 12, 13, safeFrame);
        }
        ctx.drawImage(bGrid.toCanvas(), 0, 0);
      } else if (barrierOverlay === 'break') {
        ctx.drawImage(
          unit.id === 'e403'
            ? drawRedBarrierBreakCanvas(base.width, base.height)
            : drawBarrierBreakCanvas(base.width, base.height),
          0,
          0
        );
      }
    }
    return composite;
  }, [
    unit,
    direction,
    animState,
    safeFrame,
    barrierOverlay,
    e403HasShield,
    isTargetDummy,
    dummyShowShadow,
    dummyOnTrainingTile,
    trainingTileCanvas,
    shadowCanvas,
  ]);

  const animFrames = useMemo(
    () =>
      Array.from({ length: animFrameCount }, (_, f) =>
        unit.drawFn(direction, animState, f, e403HasShield ? { hasShield: true } : undefined)
      ),
    [unit, direction, animState, animFrameCount, e403HasShield]
  );

  const fullSheet = useMemo(
    () => make8DirectionSheet(unit, animState, e403HasShield ? { hasShield: true } : undefined),
    [unit, animState, e403HasShield]
  );

  const palette = useMemo(() => extractPaletteColors(fullSheet), [fullSheet]);
  const dirInfo = DIRECTION_MAP[direction];
  const activeRowIdx = DIR_ROW_ORDER.indexOf(direction);

  const handleCopyColor = (hexCode: string) => {
    navigator.clipboard?.writeText(hexCode);
    setCopiedColor(hexCode);
    window.setTimeout(() => {
      setCopiedColor((curr) => (curr === hexCode ? null : curr));
    }, 1400);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#262e40] pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#f1f5f9] text-balance">
            8-Directional Unit Sprite Studio
          </h1>
          <p className="text-sm text-[#94a3b8]">
            Inspect all {ANIM_STATE_META.length} standard combat, passive &amp; cursor animations (8f standard, 12f super) across 8 directions with barrier bubble testing and SVG/PNG export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[#94a3b8] font-mono tabular-nums">
          <span>{unit.cellW}×{unit.cellH} px</span>
          <span aria-hidden="true">·</span>
          <span>8 Directions</span>
          <span aria-hidden="true">·</span>
          <span>{ANIM_STATE_META.length} Animations ({animFrameCount}f active)</span>
          <button
            type="button"
            disabled={savingUnit}
            onClick={async () => {
              setSavingUnit(true);
              setSavedUnitNote(null);
              try {
                const n = await approveUnitToStorage(unit);
                setSavedUnitNote(`Synced ${n} files`);
              } finally {
                setSavingUnit(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 border border-sky-400/40 text-sky-300 hover:bg-sky-500/25 disabled:opacity-60 font-sans font-semibold cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{savingUnit ? 'Saving...' : `Approve ${unit.name} to Game`}</span>
          </button>
          {savedUnitNote && <span className="text-emerald-400 font-sans">{savedUnitNote}</span>}
        </div>
      </div>

      {/* Main 3-Column Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Unit Roster & Palette */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-3 space-y-2">
            <div className="px-2 py-1 flex items-center justify-between text-xs font-semibold text-[#cbd5e1]">
              <span>Unit Roster</span>
              <span className="font-mono text-[#64748b] tabular-nums">
                {BATTLER_UNITS.length} {BATTLER_UNITS.length === 1 ? 'unit' : 'units'}
              </span>
            </div>
            <div className="space-y-3">
              {UNIT_FACTIONS.map((faction) => {
                const groupUnits = BATTLER_UNITS.filter((u) => u.faction === faction.id);
                if (groupUnits.length === 0) return null;
                return (
                  <div key={faction.id} className="space-y-1.5">
                    <div className="px-2 pt-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#94a3b8]">
                      <span
                        className={
                          faction.id === 'Machines'
                            ? 'text-orange-400'
                            : faction.id === 'NPC'
                            ? 'text-lime-400'
                            : 'text-sky-300'
                        }
                      >
                        {faction.label}
                      </span>
                      <span className="font-mono text-[#64748b] tabular-nums">
                        {groupUnits.length}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {groupUnits.map((u) => (
                        <UnitRosterRow
                          key={u.id}
                          unit={u}
                          active={u.id === unit.id}
                          onSelect={() => {
                            setSelectedUnitId(u.id);
                            setFrame(0);
                          }}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Knight Feature Spec & Palette */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#cbd5e1]">Sprite Palette</span>
              <span className="font-mono text-[#64748b]">
                {copiedColor ?? `${palette.length} colors`}
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {palette.slice(0, 18).map((hexCode, idx) => (
                <button
                  key={`${hexCode}-${idx}`}
                  onClick={() => handleCopyColor(hexCode)}
                  title={`Copy ${hexCode}`}
                  className="h-6 rounded border border-black/40 hover:scale-110 transition-transform cursor-pointer flex items-center justify-center"
                  style={{ backgroundColor: hexCode }}
                >
                  {copiedColor === hexCode && (
                    <Check className="w-3 h-3 text-white drop-shadow" />
                  )}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#64748b]">
              Click any swatch to copy hex color code.
            </p>
          </div>

          {/* Barrier Bubble Test Controls */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 space-y-2.5">
            <span className="text-xs font-semibold text-[#cbd5e1] block">
              Barrier Bubble Overlay Test
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => setBarrierOverlay('none')}
                className={`py-1.5 px-2 rounded-lg border text-xs font-medium cursor-pointer ${
                  barrierOverlay === 'none'
                    ? 'bg-emerald-500 border-emerald-400 text-slate-950 font-semibold'
                    : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                }`}
              >
                Off
              </button>
              <button
                onClick={() => setBarrierOverlay('active')}
                className={`py-1.5 px-2 rounded-lg border text-xs font-medium cursor-pointer inline-flex items-center justify-center gap-1 ${
                  barrierOverlay === 'active'
                    ? 'bg-sky-500 border-sky-400 text-slate-950 font-semibold'
                    : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                }`}
              >
                <Shield className="w-3 h-3" />
                <span>Bubble</span>
              </button>
              <button
                onClick={() => setBarrierOverlay('break')}
                className={`py-1.5 px-2 rounded-lg border text-xs font-medium cursor-pointer inline-flex items-center justify-center gap-1 ${
                  barrierOverlay === 'break'
                    ? 'bg-amber-500 border-amber-400 text-slate-950 font-semibold'
                    : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                }`}
              >
                <ShieldAlert className="w-3 h-3" />
                <span>Break</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Center: 6-Animation Selector, Compass Turntable & 8x6 Sheet */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-5">
            {/* 11 Required Animations Selector */}
            <div className="space-y-2">
              <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-1 bg-[#12161f] p-1 rounded-lg border border-[#262e40]">
                {ANIM_STATE_META.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => {
                      setAnimState(st.id);
                      setFrame(0);
                      if (st.id === 'lift' || st.id === 'float') {
                        setAutoRotate(false);
                        setDirection('S');
                      } else if (st.id === 'drop') {
                        setAutoRotate(false);
                        setDirection('N');
                      }
                    }}
                    className={`px-2 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      animState === st.id
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[#94a3b8]">{animMeta.summary}</p>
            </div>

            {/* Playback & Turntable Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] text-xs font-medium text-[#e2e8f0] hover:border-[#3b4761] cursor-pointer"
                >
                  {playing ? (
                    <>
                      <Pause className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Play</span>
                    </>
                  )}
                </button>
                <button
                  onClick={() => setAutoRotate((r) => !r)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    autoRotate
                      ? 'bg-[#1f293d] border-emerald-500/50 text-emerald-300'
                      : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Turntable</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <label className="flex items-center gap-1.5 text-[#94a3b8]">
                  <span>FPS</span>
                  <input
                    type="range"
                    min={4}
                    max={16}
                    value={fps}
                    onChange={(e) => setFps(Number(e.target.value))}
                    className="w-16 accent-emerald-500 cursor-pointer"
                  />
                  <span className="font-mono tabular-nums text-[#e2e8f0] w-5">
                    {fps}
                  </span>
                </label>

                <div className="flex items-center gap-1 bg-[#12161f] p-0.5 rounded border border-[#262e40]">
                  {[1, 1.5, 2].map((z) => (
                    <button
                      key={z}
                      onClick={() => setZoom(z)}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer ${
                        zoom === z
                          ? 'bg-emerald-500 text-slate-950 font-semibold'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {z}×
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Compass Ring + Center Sprite Stage */}
            <div className="checker-bg rounded-xl border border-[#252d3f] p-6 flex flex-col items-center gap-4">
              <div className="relative w-80 h-80 flex items-center justify-center">
                {DIRECTIONS_8.map((d) => {
                  const rad = (d.degrees * Math.PI) / 180;
                  const radius = 136;
                  const left = 160 + Math.cos(rad) * radius;
                  const top = 160 + Math.sin(rad) * radius;
                  const isActive = d.id === direction;
                  return (
                    <button
                      key={d.id}
                      onClick={() => {
                        setAutoRotate(false);
                        setDirection(d.id);
                      }}
                      title={d.label}
                      style={{
                        left: `${left}px`,
                        top: `${top}px`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className={`absolute w-10 h-10 rounded-lg border text-xs font-mono font-semibold flex flex-col items-center justify-center transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                          : 'bg-[#181d29]/95 border-[#2c354a] text-[#94a3b8] hover:text-white hover:border-[#475569]'
                      }`}
                    >
                      <span className="leading-none">{d.arrow}</span>
                      <span className="text-[10px] leading-none mt-0.5">{d.id}</span>
                    </button>
                  );
                })}

                <div className="w-52 h-52 rounded-xl bg-[#12161f]/80 border border-[#2c354a] flex items-center justify-center overflow-hidden">
                  <DirectCanvas source={currentCanvas} scale={isTargetDummy ? zoom * 1.15 : zoom} />
                </div>
              </div>
              {isTargetDummy && (
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setDummyShowShadow((v) => !v)}
                    className={`px-2.5 py-1 rounded-md border cursor-pointer transition-colors ${
                      dummyShowShadow
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-semibold'
                        : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    Shadow Layer (20×7 · 75%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDummyOnTrainingTile((v) => !v)}
                    className={`px-2.5 py-1 rounded-md border cursor-pointer transition-colors ${
                      dummyOnTrainingTile
                        ? 'bg-lime-500/15 border-lime-400/40 text-lime-300 font-semibold'
                        : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    Preview on Training Tile
                  </button>
                </div>
              )}

              <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#252d3f] text-xs">
                <div className="text-[#cbd5e1] space-x-2">
                  <span className="font-semibold text-white">{dirInfo.label}</span>
                  <span className="text-[#64748b]">·</span>
                  <span className="font-mono text-[#94a3b8]">
                    {dirInfo.isFlippedX
                      ? `Mirrored from ${dirInfo.baseSide}`
                      : `Canonical ${dirInfo.baseSide}`}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-emerald-400">
                  Frame {safeFrame + 1}/{animFrameCount} · {frameLabels[safeFrame] ?? ''}
                </span>
              </div>
            </div>

            {/* Frame Strip with Step Names */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#94a3b8]">
                <span>{animFrameCount}-Frame Sequence ({animMeta.label})</span>
                <span className="font-mono tabular-nums">
                  Click any frame to pause &amp; inspect
                </span>
              </div>
              <div
                className={`grid grid-cols-4 ${
                  animFrameCount > 8 ? 'sm:grid-cols-6' : 'sm:grid-cols-8'
                } gap-1.5`}
              >
                {animFrames.map((fc, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setPlaying(false);
                      setFrame(idx);
                    }}
                    className={`checker-bg rounded-lg border p-1.5 flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                      safeFrame === idx
                        ? 'border-emerald-500'
                        : 'border-[#252d3f] hover:border-[#3b4761]'
                    }`}
                  >
                    <DirectCanvas source={fc} scale={0.62} />
                    <span className="text-[10px] font-mono tabular-nums text-[#cbd5e1] truncate max-w-full">
                      {idx + 1}. {frameLabels[idx] ?? ''}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Full 8xN Directional Sheet Card */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#f1f5f9]">
                  8×{animFrameCount} Directional Sheet — {animMeta.label}
                </h2>
                <p className="text-xs text-[#94a3b8]">
                  8 rows (N → NW) × {animFrameCount} frames · {fullSheet.width}×{fullSheet.height}px native
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowGrid((g) => !g)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    showGrid
                      ? 'bg-[#1f293d] border-emerald-500/50 text-emerald-300'
                      : 'bg-[#12161f] border-[#262e40] text-[#94a3b8]'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span>Grid</span>
                </button>
                <button
                  onClick={() =>
                    downloadCanvasSvg(
                      fullSheet,
                      `${unit.id}_${animState}_8dir_${animFrameCount}f.svg`,
                      1
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-slate-950 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>SVG</span>
                </button>
                <button
                  onClick={() =>
                    downloadCanvasPng(
                      fullSheet,
                      `${unit.id}_${animState}_8dir_${animFrameCount}f_1x.png`,
                      1
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] hover:border-[#3b4761] text-xs font-medium text-[#e2e8f0] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>1× PNG</span>
                </button>
                <button
                  onClick={() =>
                    downloadCanvasPng(
                      fullSheet,
                      `${unit.id}_${animState}_8dir_${animFrameCount}f_4x.png`,
                      4
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] hover:border-[#3b4761] text-xs font-medium text-[#e2e8f0] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>4× PNG</span>
                </button>
                {shadowCanvas && (
                  <button
                    onClick={() => downloadCanvasPng(shadowCanvas, `${unit.id}_shadow_100x100.png`, 1)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] hover:border-[#3b4761] text-xs font-medium text-[#cbd5e1] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Shadow PNG</span>
                  </button>
                )}
              </div>
            </div>

            <div className="checker-bg rounded-xl border border-[#252d3f] p-4 flex items-center justify-center overflow-x-auto">
              <div className="flex items-center gap-3">
                <div
                  className="flex flex-col justify-between py-2 text-[11px] font-mono text-[#64748b] select-none"
                  style={{ height: fullSheet.height * 0.56 }}
                >
                  {DIR_ROW_ORDER.map((d) => (
                    <span
                      key={d}
                      className={`leading-none flex items-center ${
                        d === direction ? 'text-emerald-400 font-bold' : ''
                      }`}
                    >
                      {d}
                    </span>
                  ))}
                </div>
                <SheetCanvas
                  sheet={fullSheet}
                  cellW={unit.cellW}
                  cellH={unit.cellH}
                  scale={0.56}
                  showGrid={showGrid}
                  activeRow={activeRowIdx}
                  activeCol={safeFrame}
                  onSelectCell={(r, c) => {
                    setAutoRotate(false);
                    setPlaying(false);
                    setDirection(DIR_ROW_ORDER[r]);
                    setFrame(c);
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Unit Kit, Visual Spec & Stats */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-5">
            <div className="space-y-1 border-b border-[#262e40] pb-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-bold text-[#f1f5f9]">{unit.name}</h2>
                <span className="text-xs font-mono tabular-nums text-amber-400">
                  {unit.cost} Gold
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#94a3b8]">
                <span>{unit.role}</span>
                <span aria-hidden="true">·</span>
                <span>{unit.traits.join(' / ')}</span>
              </div>
            </div>

            {/* Stats */}
            <dl className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">Health</dt>
                <dd className="text-sm font-mono font-semibold tabular-nums text-emerald-400">
                  {unit.maxHp} HP
                </dd>
              </div>
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">Max Mana</dt>
                <dd className="text-sm font-mono font-semibold tabular-nums text-sky-400">
                  {unit.maxMana} MP
                </dd>
              </div>
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">Attack</dt>
                <dd className="text-sm font-mono font-semibold tabular-nums text-[#f1f5f9]">
                  {unit.attackDmg} DMG
                </dd>
              </div>
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">Armor</dt>
                <dd className="text-sm font-mono font-semibold tabular-nums text-[#f1f5f9]">
                  {unit.armor} ARM
                </dd>
              </div>
            </dl>

            {/* Attack Kit */}
            <div className="bg-[#12161f] border border-[#232a3b] rounded-xl p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-400">
                <Swords className="w-3.5 h-3.5" />
                <span>Attack: {unit.attackName}</span>
              </div>
              <p className="text-xs text-[#94a3b8] leading-relaxed">
                {unit.attackDesc}
              </p>
            </div>

            {/* Passive Kit */}
            <div className="bg-[#12161f] border border-[#232a3b] rounded-xl p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-400">
                <Shield className="w-3.5 h-3.5" />
                <span>Passive: {unit.passiveName}</span>
              </div>
              <p className="text-xs text-[#94a3b8] leading-relaxed">
                {unit.passiveDesc}
              </p>
            </div>

            {/* Super Kit */}
            <div className="bg-[#12161f] border border-[#232a3b] rounded-xl p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Super: {unit.superName}</span>
              </div>
              <p className="text-xs text-[#94a3b8] leading-relaxed">
                {unit.superDesc}
              </p>
            </div>

            {unit.conceptImageUrl && (
              <div className="space-y-2 pt-2 border-t border-[#262e40] text-xs">
                <span className="font-semibold text-[#cbd5e1] block">
                  Design Reference
                </span>
                <div className="rounded-xl overflow-hidden bg-[#2b4d6b] border border-[#232a3b] aspect-square flex items-center justify-center p-2">
                  <img
                    src={unit.conceptImageUrl}
                    alt={`${unit.name} reference concept artwork`}
                    referrerPolicy="no-referrer"
                    style={{ imageRendering: 'pixelated' }}
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>
            )}

            {/* Design Blueprint Specs */}
            <div className="space-y-2 pt-2 border-t border-[#262e40] text-xs">
              <span className="font-semibold text-[#cbd5e1] block">
                Character Design Spec
              </span>
              <ul className="space-y-1 text-[#94a3b8] leading-relaxed">
                {unit.designSpecs.map((spec) => (
                  <li key={spec}>· {spec}</li>
                ))}
              </ul>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

const UnitRosterRow: React.FC<{
  unit: UnitDef;
  active: boolean;
  onSelect: () => void;
}> = ({ unit, active, onSelect }) => {
  const thumb = useMemo(() => unit.drawFn('SE', 'idle', 0), [unit]);

  return (
    <button
      onClick={onSelect}
      className={`w-full flex items-center gap-3 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
        active
          ? 'bg-[#1f293d] border-emerald-500/60 text-white'
          : 'bg-[#12161f] border-[#232a3b] text-[#cbd5e1] hover:border-[#384561]'
      }`}
    >
      <div className="w-12 h-12 rounded-md checker-bg border border-[#262e40] flex items-center justify-center shrink-0 overflow-hidden">
        <DirectCanvas source={thumb} scale={unit.id === 'target_dummy' || unit.id === 'target_dummy_angry' ? 1.05 : 0.44} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold truncate">{unit.name}</span>
          <span className="text-[11px] font-mono tabular-nums text-amber-400 shrink-0">
            {unit.cost === 0 ? 'NPC' : `${unit.cost}g`}
          </span>
        </div>
        <div className="text-[11px] text-[#64748b] truncate">
          {unit.role} · {unit.traits.join(', ')}
        </div>
      </div>
    </button>
  );
};
