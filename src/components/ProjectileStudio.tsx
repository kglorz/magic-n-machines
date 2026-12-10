import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Check,
  Crosshair,
  Download,
  Grid3X3,
  Pause,
  Play,
  RotateCw,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';
import { DIRECTIONS_8, DIRECTION_MAP, Direction8, vectorToDirection8 } from '../engine/directions';
import {
  PROJECTILES,
  PROJECTILE_ANIM_META,
  ProjectileAnimState,
  ProjectileDef,
  makeProjectile8DirectionSheet,
} from '../engine/projectileSprites';
import { extractPaletteColors } from '../engine/pixel';
import { ExportFormat, canvasToPngBlob, canvasToSvgBlob } from '../engine/svgExport';
import {
  DirectCanvas,
  SheetCanvas,
  downloadCanvasPng,
  downloadCanvasSvg,
} from './SpriteCanvas';

const DIR_ROW_ORDER: Direction8[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export const ProjectileStudio: React.FC = () => {
  const [selectedProjId, setSelectedProjId] = useState<string>(PROJECTILES[0].id);
  const [direction, setDirection] = useState<Direction8>('E');
  const [animState, setAnimState] = useState<ProjectileAnimState>('flight');
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [fps, setFps] = useState(10);
  const [zoom, setZoom] = useState(2);
  const [copiedColor, setCopiedColor] = useState<string | null>(null);
  const [deflectTestMode, setDeflectTestMode] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('svg');
  const [packingZip, setPackingZip] = useState(false);

  const proj = useMemo<ProjectileDef>(
    () => PROJECTILES.find((p) => p.id === selectedProjId) ?? PROJECTILES[0],
    [selectedProjId]
  );

  const animMeta = useMemo(
    () => PROJECTILE_ANIM_META.find((m) => m.id === animState) ?? PROJECTILE_ANIM_META[0],
    [animState]
  );

  useEffect(() => {
    if (!playing) return;
    const ms = Math.max(55, Math.round(1000 / fps));
    const timer = window.setInterval(() => {
      setFrame((f) => (f + 1) % proj.framesPerAnim);
    }, ms);
    return () => window.clearInterval(timer);
  }, [playing, fps, proj.framesPerAnim]);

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

  const currentCanvas = useMemo(
    () => proj.drawFn(direction, animState, frame),
    [proj, direction, animState, frame]
  );

  const animFrames = useMemo(
    () =>
      Array.from({ length: proj.framesPerAnim }, (_, f) =>
        proj.drawFn(direction, animState, f)
      ),
    [proj, direction, animState]
  );

  const fullSheet = useMemo(
    () => makeProjectile8DirectionSheet(proj, animState),
    [proj, animState]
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

  const handleExportProjectileZip = async () => {
    if (packingZip) return;
    setPackingZip(true);
    try {
      const zip = new JSZip();
      const isSvg = exportFormat === 'svg';
      const folderSvg = isSvg ? zip.folder('sheets_svg') : null;
      const folder1x = !isSvg ? zip.folder('sheets_1x') : null;
      const folder4x = !isSvg ? zip.folder('sheets_4x') : null;
      const manifest: Array<{
        projectileId: string;
        format: ExportFormat;
        name: string;
        phase: string;
        directions: string[];
        framesPerAnim: number;
        cellW: number;
        cellH: number;
      }> = [];

      for (const meta of PROJECTILE_ANIM_META) {
        const sheet = makeProjectile8DirectionSheet(proj, meta.id);
        if (isSvg && folderSvg) {
          folderSvg.file(
            `${proj.id}_${meta.id}_8dir_${proj.framesPerAnim}f.svg`,
            canvasToSvgBlob(sheet, 1)
          );
        } else {
          const blob1x = await canvasToPngBlob(sheet, 1);
          const blob4x = await canvasToPngBlob(sheet, 4);
          if (blob1x && folder1x) {
            folder1x.file(`${proj.id}_${meta.id}_8dir_${proj.framesPerAnim}f_1x.png`, blob1x);
          }
          if (blob4x && folder4x) {
            folder4x.file(`${proj.id}_${meta.id}_8dir_${proj.framesPerAnim}f_4x.png`, blob4x);
          }
        }
        manifest.push({
          projectileId: proj.id,
          format: exportFormat,
          name: proj.name,
          phase: meta.id,
          directions: DIR_ROW_ORDER,
          framesPerAnim: proj.framesPerAnim,
          cellW: proj.cellW,
          cellH: proj.cellH,
        });
      }

      zip.file('manifest.json', JSON.stringify(manifest, null, 2));
      const archiveBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(archiveBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${proj.id}-sprite-pack-${exportFormat}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setPackingZip(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#262e40] pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#f1f5f9] text-balance">
            8-Directional Projectile Sprite Studio
          </h1>
          <p className="text-sm text-[#94a3b8]">
            Inspect all {PROJECTILE_ANIM_META.length} projectile phases (Launch, Flight, Impact, Deflect) across 8 trajectories with live ballistics preview and SVG/PNG ZIP export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[#94a3b8] font-mono tabular-nums">
          <span>{proj.cellW}×{proj.cellH} px</span>
          <span aria-hidden="true">·</span>
          <span>8 Directions</span>
          <span aria-hidden="true">·</span>
          <span>{PROJECTILE_ANIM_META.length} Phases × {proj.framesPerAnim} Frames</span>
        </div>
      </div>

      {/* Main 3-Column Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Projectile Roster, Palette & Ballistics Simulator */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-3 space-y-2">
            <div className="px-2 py-1 flex items-center justify-between text-xs font-semibold text-[#cbd5e1]">
              <span>Projectile Roster</span>
              <span className="font-mono text-[#64748b] tabular-nums">
                {PROJECTILES.length} types
              </span>
            </div>
            <div className="space-y-1.5">
              {PROJECTILES.map((item) => (
                <ProjectileRosterRow
                  key={item.id}
                  proj={item}
                  active={item.id === proj.id}
                  onSelect={() => {
                    setSelectedProjId(item.id);
                    setFrame(0);
                  }}
                />
              ))}
            </div>
          </div>

          {/* Palette */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#cbd5e1]">Projectile Palette</span>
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

          {/* Live Trajectory & Impact Simulator */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#cbd5e1] flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
                <span>Live Trajectory Range</span>
              </span>
              <button
                onClick={() => setDeflectTestMode((m) => !m)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                  deflectTestMode
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                }`}
              >
                <Shield className="w-3 h-3" />
                <span>{deflectTestMode ? 'Shield On' : 'Direct Hit'}</span>
              </button>
            </div>
            <TrajectorySimulator proj={proj} deflectMode={deflectTestMode} />
            <p className="text-[11px] text-[#64748b]">
              Click inside the range canvas to aim &amp; fire along any of the 8 directions.
            </p>
          </div>
        </aside>

        {/* Center: Phase Selector, Compass Turntable & 8x8 Sheet */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-5">
            {/* 4 Projectile Phases */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-[#12161f] p-1 rounded-lg border border-[#262e40]">
                {PROJECTILE_ANIM_META.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => {
                      setAnimState(st.id);
                      setFrame(0);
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
                  {[1.5, 2, 2.5].map((z) => (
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
                  <DirectCanvas source={currentCanvas} scale={zoom} />
                </div>
              </div>

              <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#252d3f] text-xs">
                <div className="text-[#cbd5e1] space-x-2">
                  <span className="font-semibold text-white">{dirInfo.label}</span>
                  <span className="text-[#64748b]">·</span>
                  <span className="font-mono text-[#94a3b8]">
                    {dirInfo.degrees}° Vector
                  </span>
                </div>
                <span className="font-mono tabular-nums text-emerald-400">
                  Frame {frame + 1}/{proj.framesPerAnim} · {animMeta.frameLabels[frame]}
                </span>
              </div>
            </div>

            {/* 8-Frame Strip */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#94a3b8]">
                <span>{proj.framesPerAnim}-Frame Sequence ({animMeta.label})</span>
                <span className="font-mono tabular-nums">
                  Click any frame to pause &amp; inspect
                </span>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                {animFrames.map((fc, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setPlaying(false);
                      setFrame(idx);
                    }}
                    className={`checker-bg rounded-lg border p-1.5 flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                      frame === idx
                        ? 'border-emerald-500'
                        : 'border-[#252d3f] hover:border-[#3b4761]'
                    }`}
                  >
                    <DirectCanvas source={fc} scale={0.85} />
                    <span className="text-[10px] font-mono tabular-nums text-[#cbd5e1] truncate max-w-full">
                      {idx + 1}. {animMeta.frameLabels[idx]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Full 8x8 Directional Sheet Card */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#f1f5f9]">
                  8×{proj.framesPerAnim} Directional Sheet — {animMeta.label}
                </h2>
                <p className="text-xs text-[#94a3b8]">
                  8 rows (N → NW) × {proj.framesPerAnim} frames · {fullSheet.width}×{fullSheet.height}px native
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
                      `${proj.id}_${animState}_8dir_${proj.framesPerAnim}f.svg`,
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
                      `${proj.id}_${animState}_8dir_${proj.framesPerAnim}f_1x.png`,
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
                      `${proj.id}_${animState}_8dir_${proj.framesPerAnim}f_4x.png`,
                      4
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] hover:border-[#3b4761] text-xs font-medium text-[#e2e8f0] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>4× PNG</span>
                </button>
              </div>
            </div>

            <div className="checker-bg rounded-xl border border-[#252d3f] p-4 flex items-center justify-center overflow-x-auto">
              <div className="flex items-center gap-3">
                <div
                  className="flex flex-col justify-between py-2 text-[11px] font-mono text-[#64748b] select-none"
                  style={{ height: fullSheet.height * 0.85 }}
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
                  cellW={proj.cellW}
                  cellH={proj.cellH}
                  scale={0.85}
                  showGrid={showGrid}
                  activeRow={activeRowIdx}
                  activeCol={frame}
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

        {/* Right: Projectile Spec, Ballistics & Pack Export */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-5">
            <div className="space-y-1 border-b border-[#262e40] pb-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-bold text-[#f1f5f9]">{proj.name}</h2>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#94a3b8]">
                <span>{proj.sourceUnit}</span>
                <span aria-hidden="true">·</span>
                <span>{proj.abilityName}</span>
              </div>
            </div>

            {/* Ballistics Stats */}
            <dl className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">Velocity</dt>
                <dd className="text-sm font-mono font-semibold tabular-nums text-emerald-400">
                  {proj.speedPxPerSec} px/s
                </dd>
              </div>
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">Damage</dt>
                <dd className="text-sm font-mono font-semibold tabular-nums text-rose-400">
                  {proj.damage} DMG
                </dd>
              </div>
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">Max Range</dt>
                <dd className="text-sm font-mono font-semibold tabular-nums text-sky-400">
                  {proj.rangeHexes} Hexes
                </dd>
              </div>
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">Cell Size</dt>
                <dd className="text-sm font-mono font-semibold tabular-nums text-[#f1f5f9]">
                  {proj.cellW}×{proj.cellH}
                </dd>
              </div>
            </dl>

            {/* Behavior Card */}
            <div className="bg-[#12161f] border border-[#232a3b] rounded-xl p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                <Zap className="w-3.5 h-3.5" />
                <span>Behavior: {proj.behavior}</span>
              </div>
              <p className="text-xs text-[#94a3b8] leading-relaxed">
                {proj.description}
              </p>
            </div>

            {/* Design Specs */}
            <div className="space-y-2 pt-2 border-t border-[#262e40] text-xs">
              <span className="font-semibold text-[#cbd5e1] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>Projectile Design Spec</span>
              </span>
              <ul className="space-y-1 text-[#94a3b8] leading-relaxed">
                {proj.designSpecs.map((spec) => (
                  <li key={spec}>· {spec}</li>
                ))}
              </ul>
            </div>

            {/* Export Projectile Pack */}
            <div className="space-y-2 pt-2 border-t border-[#262e40]">
              <div className="grid grid-cols-2 gap-1 bg-[#12161f] border border-[#262e40] rounded-lg p-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setExportFormat('svg')}
                  className={`py-1 rounded font-semibold transition-colors cursor-pointer ${
                    exportFormat === 'svg'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  SVG (Default)
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat('png')}
                  className={`py-1 rounded font-semibold transition-colors cursor-pointer ${
                    exportFormat === 'png'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  PNG (1× / 4×)
                </button>
              </div>
              <button
                onClick={handleExportProjectileZip}
                disabled={packingZip}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {packingZip
                    ? `Packing ${exportFormat.toUpperCase()} ZIP...`
                    : `Export Projectile Pack (${exportFormat.toUpperCase()} ZIP)`}
                </span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

const ProjectileRosterRow: React.FC<{
  proj: ProjectileDef;
  active: boolean;
  onSelect: () => void;
}> = ({ proj, active, onSelect }) => {
  const thumb = useMemo(() => proj.drawFn('NE', 'flight', 0), [proj]);

  return (
    <button
      onClick={onSelect}
      className={`w-full flex items-center gap-3 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
        active
          ? 'bg-[#1f293d] border-emerald-500/60 text-white'
          : 'bg-[#12161f] border-[#232a3b] text-[#cbd5e1] hover:border-[#384561]'
      }`}
    >
      <div className="w-12 h-12 rounded-md checker-bg border border-[#262e40] flex items-center justify-center shrink-0">
        <DirectCanvas source={thumb} scale={0.68} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold truncate">{proj.name}</span>
          <span className="text-[11px] font-mono tabular-nums text-amber-400 shrink-0">
            {proj.damage}d
          </span>
        </div>
        <div className="text-[11px] text-[#64748b] truncate">
          {proj.sourceUnit} · {proj.behavior}
        </div>
      </div>
    </button>
  );
};

const TrajectorySimulator: React.FC<{
  proj: ProjectileDef;
  deflectMode: boolean;
}> = ({ proj, deflectMode }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetRef = useRef<{ x: number; y: number }>({ x: 205, y: 80 });
  const projRef = useRef(proj);
  const deflectRef = useRef(deflectMode);
  projRef.current = proj;
  deflectRef.current = deflectMode;

  const shotStateRef = useRef<{
    t: number;
    phase: ProjectileAnimState;
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    dir: Direction8;
  }>({
    t: 0,
    phase: 'launch',
    startX: 35,
    startY: 80,
    endX: 205,
    endY: 80,
    dir: 'E',
  });

  useEffect(() => {
    const startX = 34;
    const startY = 80;
    const endX = targetRef.current.x;
    const endY = targetRef.current.y;
    shotStateRef.current = {
      t: 0,
      phase: 'launch',
      startX,
      startY,
      endX,
      endY,
      dir: vectorToDirection8(endX - startX, endY - startY),
    };
  }, [proj.id]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const s = shotStateRef.current;
      s.t += dt;

      const launchDur = 0.24;
      const flightDur = 0.56;
      const hitDur = 0.45;
      const totalDur = launchDur + flightDur + hitDur;

      if (s.t >= totalDur) {
        s.t = 0;
        s.startX = 34;
        s.startY = 80;
        s.endX = targetRef.current.x;
        s.endY = targetRef.current.y;
        s.dir = vectorToDirection8(s.endX - s.startX, s.endY - s.startY);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const W = canvas.width;
          const H = canvas.height;
          ctx.clearRect(0, 0, W, H);
          ctx.imageSmoothingEnabled = false;

          // Subtle tactical range grid
          ctx.fillStyle = '#0f131c';
          ctx.fillRect(0, 0, W, H);
          ctx.strokeStyle = '#1e2536';
          ctx.lineWidth = 1;
          for (let gx = 20; gx < W; gx += 20) {
            ctx.beginPath();
            ctx.moveTo(gx + 0.5, 0);
            ctx.lineTo(gx + 0.5, H);
            ctx.stroke();
          }
          for (let gy = 20; gy < H; gy += 20) {
            ctx.beginPath();
            ctx.moveTo(0, gy + 0.5);
            ctx.lineTo(W, gy + 0.5);
            ctx.stroke();
          }

          // Trajectory dotted guide
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
          ctx.beginPath();
          ctx.moveTo(s.startX, s.startY);
          ctx.lineTo(s.endX, s.endY);
          ctx.stroke();
          ctx.restore();

          // Launcher marker
          ctx.fillStyle = '#10b981';
          ctx.beginPath();
          ctx.arc(s.startX, s.startY, 4.5, 0, Math.PI * 2);
          ctx.fill();

          // Target marker (with optional blue barrier arc)
          ctx.fillStyle = deflectRef.current ? '#38bdf8' : '#f43f5e';
          ctx.beginPath();
          ctx.arc(s.endX, s.endY, 6, 0, Math.PI * 2);
          ctx.fill();
          if (deflectRef.current) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(s.endX, s.endY, 13, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Active phase + frame + position
          let phase: ProjectileAnimState = 'launch';
          let frame = 0;
          let px = s.startX;
          let py = s.startY;

          if (s.t < launchDur) {
            phase = 'launch';
            const u = s.t / launchDur;
            frame = Math.min(7, Math.floor(u * 8));
            px = s.startX + (s.endX - s.startX) * (u * 0.14);
            py = s.startY + (s.endY - s.startY) * (u * 0.14);
          } else if (s.t < launchDur + flightDur) {
            phase = 'flight';
            const u = (s.t - launchDur) / flightDur;
            frame = Math.min(7, Math.floor(u * 8));
            const travelU = 0.14 + u * 0.86;
            px = s.startX + (s.endX - s.startX) * travelU;
            py = s.startY + (s.endY - s.startY) * travelU;
          } else {
            phase = deflectRef.current ? 'deflect' : 'impact';
            const u = (s.t - launchDur - flightDur) / hitDur;
            frame = Math.min(7, Math.floor(u * 8));
            px = s.endX;
            py = s.endY;
          }

          const sprite = projRef.current.drawFn(s.dir, phase, frame);
          const drawSize = 52;
          ctx.drawImage(
            sprite,
            Math.round(px - drawSize / 2),
            Math.round(py - drawSize / 2),
            drawSize,
            drawSize
          );
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleRangeClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * c.width;
    const y = ((e.clientY - rect.top) / rect.height) * c.height;
    const clampedX = Math.max(70, Math.min(c.width - 18, x));
    const clampedY = Math.max(18, Math.min(c.height - 18, y));
    targetRef.current = { x: clampedX, y: clampedY };
    shotStateRef.current = {
      t: 0,
      phase: 'launch',
      startX: 34,
      startY: 80,
      endX: clampedX,
      endY: clampedY,
      dir: vectorToDirection8(clampedX - 34, clampedY - 80),
    };
  };

  return (
    <canvas
      ref={canvasRef}
      width={240}
      height={160}
      onClick={handleRangeClick}
      className="w-full h-auto rounded-lg border border-[#262e40] cursor-crosshair pixelated block"
    />
  );
};
