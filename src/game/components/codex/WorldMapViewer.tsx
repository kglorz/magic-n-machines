import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WORLD_REGIONS, type WorldRegionId } from '../../codex/codexData';
import {
  ATLAS_H,
  ATLAS_W,
  CONTINENT_COAST,
  DEFAULT_SANDBOX_SEED,
  SANDBOX_CELL_SIZE,
  SANDBOX_COLUMNS,
  SANDBOX_ROWS,
  SANDBOX_TERRAIN,
  generateWorldSandbox,
  sandboxCellAt,
  sandboxTileAt,
  type SandboxCell,
} from '../../codex/worldSandbox';
import { renderWorldSandbox } from '../../codex/worldSandboxArt';
import { PixelUiIcon } from '../PixelUiIcons';

interface WorldMapViewerProps {
  selectedRegionId: WorldRegionId;
  onSelectRegion: (id: WorldRegionId) => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 2.8;
const ZOOM_STEP = 0.3;
const HOME_CAMERA = { zoom: 1, x: 0, y: 0 };
const COAST_POINTS = CONTINENT_COAST.map((point) => point.join(',')).join(' ');

function clampPan(nextX: number, nextY: number, zoom: number) {
  const limitX = (ATLAS_W * (zoom - 1)) / (2 * zoom);
  const limitY = (ATLAS_H * (zoom - 1)) / (2 * zoom);
  return {
    x: Math.max(-limitX, Math.min(limitX, nextX)),
    y: Math.max(-limitY, Math.min(limitY, nextY)),
  };
}

function sameCell(a: SandboxCell, b: SandboxCell) {
  return a.col === b.col && a.row === b.row;
}

const CURSOR_STEPS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export const WorldMapViewer: React.FC<WorldMapViewerProps> = ({
  selectedRegionId,
  onSelectRegion,
}) => {
  const [camera, setCamera] = useState(HOME_CAMERA);
  const [hoveredId, setHoveredId] = useState<WorldRegionId | null>(null);
  const [dragging, setDragging] = useState(false);
  const [view, setView] = useState<'sandbox' | 'atlas'>('sandbox');
  const [seed, setSeed] = useState(DEFAULT_SANDBOX_SEED);
  const [seedInput, setSeedInput] = useState(DEFAULT_SANDBOX_SEED);
  const [terrainImage, setTerrainImage] = useState<string | null>(null);
  const [surveyCell, setSurveyCell] = useState<SandboxCell | null>(null);
  const [camps, setCamps] = useState<SandboxCell[]>([]);

  const tiles = useMemo(() => generateWorldSandbox(seed), [seed]);
  const surveyedTile = surveyCell ? sandboxTileAt(tiles, surveyCell) : null;
  const campMarked = surveyCell ? camps.some((camp) => sameCell(camp, surveyCell)) : false;
  const surveyedTerrain = surveyedTile ? SANDBOX_TERRAIN[surveyedTile.terrain] : null;
  const { zoom } = camera;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<SVGGElement | null>(null);
  const dragOriginRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    panX: number;
    panY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => setTerrainImage(renderWorldSandbox(tiles)), [tiles]);

  const applyZoom = useCallback((delta: number) => {
    setCamera((current) => {
      const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((current.zoom + delta).toFixed(2))));
      return { zoom, ...clampPan(current.x, current.y, zoom) };
    });
  }, []);

  const resetView = () => setCamera(HOME_CAMERA);

  const focusSelectedRegion = () => {
    const region = WORLD_REGIONS.find((r) => r.id === selectedRegionId);
    if (!region) return;
    setCamera((current) => {
      const zoom = current.zoom < 1.3 ? 1.6 : current.zoom;
      return { zoom, ...clampPan(ATLAS_W / 2 - region.x, ATLAS_H / 2 - region.y, zoom) };
    });
  };

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (event.deltaY !== 0) applyZoom(event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP);
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [applyZoom]);

  const changeSeed = (input: string) => {
    const next = input.trim() || DEFAULT_SANDBOX_SEED;
    setSeedInput(next);
    if (next === seed) return;
    setSeed(next);
    setSurveyCell(null);
    setCamps([]);
  };

  const survey = (cell: SandboxCell) => {
    setSurveyCell(cell);
    const regionId = sandboxTileAt(tiles, cell).regionId;
    if (regionId) onSelectRegion(regionId);
  };

  const selectPin = (region: (typeof WORLD_REGIONS)[number]) => {
    onSelectRegion(region.id);
    if (view === 'sandbox') setSurveyCell(sandboxCellAt(region.x, region.y));
  };

  const toggleCamp = () => {
    if (!surveyCell || !surveyedTerrain?.camp) return;
    setCamps((current) => campMarked ? current.filter((cell) => !sameCell(cell, surveyCell)) : [...current, surveyCell]);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as Element).closest('[data-region-marker]')) return;
    if (view === 'atlas' && zoom === 1) return;
    dragOriginRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      panX: camera.x,
      panY: camera.y,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || event.pointerId !== origin.pointerId) return;
    const dx = event.clientX - origin.clientX;
    const dy = event.clientY - origin.clientY;
    if (!origin.moved && Math.hypot(dx, dy) < 5) return;
    origin.moved = true;
    if (zoom === 1) return;
    const bounds = mapRef.current?.ownerSVGElement?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return;
    setDragging(true);
    setCamera({
      zoom,
      ...clampPan(origin.panX + dx * ATLAS_W / bounds.width / zoom, origin.panY + dy * ATLAS_H / bounds.height / zoom, zoom),
    });
  };

  const endPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || event.pointerId !== origin.pointerId) return;
    dragOriginRef.current = null;
    setDragging(false);
    if (event.type !== 'pointerup' || origin.moved || view !== 'sandbox') return;
    const matrix = mapRef.current?.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const cell = sandboxCellAt(point.x, point.y);
    if (cell) survey(cell);
  };

  const handleStageKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.currentTarget !== e.target) return;
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      applyZoom(ZOOM_STEP);
    } else if (e.key === '-') {
      e.preventDefault();
      applyZoom(-ZOOM_STEP);
    } else if (e.key === '0') {
      e.preventDefault();
      resetView();
    } else if (CURSOR_STEPS[e.key]) {
      const [dx, dy] = CURSOR_STEPS[e.key];
      if (view === 'sandbox' && (zoom === 1 || e.shiftKey)) {
        e.preventDefault();
        const region = WORLD_REGIONS.find(({ id }) => id === selectedRegionId) ?? WORLD_REGIONS[0];
        const start = surveyCell ?? { col: Math.floor(region.x / SANDBOX_CELL_SIZE), row: Math.floor(region.y / SANDBOX_CELL_SIZE) };
        survey({
          col: Math.max(0, Math.min(SANDBOX_COLUMNS - 1, start.col + dx)),
          row: Math.max(0, Math.min(SANDBOX_ROWS - 1, start.row + dy)),
        });
      } else if (zoom > 1) {
        e.preventDefault();
        const step = 36 / zoom;
        setCamera({ zoom, ...clampPan(camera.x - dx * step, camera.y - dy * step, zoom) });
      }
    }
  };

  const viewTransform = `translate(${ATLAS_W / 2} ${ATLAS_H / 2}) scale(${zoom}) translate(${-ATLAS_W / 2 + camera.x} ${-ATLAS_H / 2 + camera.y})`;

  return (
    <div className="war-panel p-3.5 flex min-w-0 flex-col gap-3 min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 codex-divider-b pb-2.5">
        <div>
          <div className="codex-section-kicker">Continental Atlas</div>
          <h2 className="font-display text-sm font-bold text-[#F5C26B]">
            Shattered Horizon Continent · Region Survey
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1" role="group" aria-label="Map view">
            <button type="button" aria-pressed={view === 'sandbox'} onClick={() => setView('sandbox')}
              className={`codex-ctrl-btn px-2.5 py-1 text-[10px] ${view === 'sandbox' ? 'is-active' : ''}`}>
              Sandbox
            </button>
            <button type="button" aria-pressed={view === 'atlas'} onClick={() => setView('atlas')}
              className={`codex-ctrl-btn px-2.5 py-1 text-[10px] ${view === 'atlas' ? 'is-active' : ''}`}>
              Atlas
            </button>
          </div>
          <button
            type="button"
            onClick={() => applyZoom(-ZOOM_STEP)}
            disabled={zoom <= MIN_ZOOM}
            className="codex-ctrl-btn px-2.5 py-1 text-[10px] font-mono tabular-nums whitespace-nowrap"
            aria-label="Zoom out map"
          >
            −
          </button>
          <span className="codex-bevel-box px-2 py-1 text-[10px] font-mono text-[#EDE3CE] tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => applyZoom(ZOOM_STEP)}
            disabled={zoom >= MAX_ZOOM}
            className="codex-ctrl-btn px-2.5 py-1 text-[10px] font-mono tabular-nums whitespace-nowrap"
            aria-label="Zoom in map"
          >
            +
          </button>
          <button
            type="button"
            onClick={focusSelectedRegion}
            className="codex-ctrl-btn px-2.5 py-1 text-[10px] whitespace-nowrap"
            title="Center map on selected region"
          >
            <PixelUiIcon name="crosshair" size={11} />
            <span>Center</span>
          </button>
          <button
            type="button"
            onClick={resetView}
            disabled={zoom === 1}
            className="codex-ctrl-btn px-2.5 py-1 text-[10px] whitespace-nowrap"
          >
            Reset
          </button>
        </div>
      </div>

      {view === 'sandbox' && (
        <form className="codex-sandbox-toolbar" onSubmit={(event) => {
          event.preventDefault();
          changeSeed(seedInput);
        }}>
          <label className="codex-sandbox-seed">
            <span>Map Seed</span>
            <input className="codex-search-input" value={seedInput} maxLength={32}
              onChange={(event) => setSeedInput(event.target.value)} />
          </label>
          <button type="submit" className="codex-ctrl-btn px-2.5 py-1 text-[10px]">Apply</button>
          <button type="button" className="codex-ctrl-btn px-2.5 py-1 text-[10px]"
            onClick={() => changeSeed(Math.floor(Math.random() * 0x100000000).toString(36))}>
            New Seed
          </button>
        </form>
      )}

      <div
        ref={stageRef}
        role="region"
        tabIndex={0}
        onKeyDown={handleStageKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onLostPointerCapture={endPointer}
        className={`codex-bevel-box codex-map-stage relative overflow-hidden select-none ${
          zoom > 1 ? `touch-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'}` : 'touch-pan-y'
        }`}
        aria-label={view === 'sandbox'
          ? 'Terrain sandbox. Click to survey terrain. Plus and minus zoom. Arrow keys survey at overview and pan while zoomed. Hold Shift with an arrow key to survey while zoomed.'
          : 'Continental atlas. Plus and minus zoom. Arrow keys or drag to pan while zoomed. Select a pin to inspect its region.'}
      >
        <svg
          viewBox={`0 0 ${ATLAS_W} ${ATLAS_H}`}
          className="w-full h-auto block"
          role="group"
          aria-label="Shattered Horizon continent"
        >
          <defs>
            <pattern id="atlasGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#18222D"
                strokeWidth="1"
              />
            </pattern>
            <linearGradient id="oceanGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0E141C" />
              <stop offset="65%" stopColor="#121A24" />
              <stop offset="100%" stopColor="#101822" />
            </linearGradient>
            <linearGradient id="landBaseGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#262E36" />
              <stop offset="50%" stopColor="#2A2F2A" />
              <stop offset="100%" stopColor="#352B21" />
            </linearGradient>
          </defs>

          <rect width={ATLAS_W} height={ATLAS_H} fill="url(#oceanGrad)" />
          <rect width={ATLAS_W} height={ATLAS_H} fill="url(#atlasGrid)" opacity="0.6" />

          <g ref={mapRef} transform={viewTransform}>
            {view === 'sandbox' && terrainImage ? (
              <g pointerEvents="none" aria-hidden="true">
                <image href={terrainImage} width={ATLAS_W} height={ATLAS_H} className="codex-sandbox-terrain" />
                <path d="M 270 108 L 341 153 L 389 215 L 446 294 L 425 426 M 162 278 L 254 300 L 350 326 L 446 294 L 492 235 L 542 146"
                  stroke="#e4bc78" strokeWidth="1.4" strokeDasharray="4 5" fill="none" opacity="0.6" />
                {camps.map(({ col, row }) => (
                  <g key={`${col},${row}`} transform={`translate(${(col + 0.5) * SANDBOX_CELL_SIZE}, ${(row + 0.5) * SANDBOX_CELL_SIZE})`}>
                    <path d="M -6 4 L 0 -6 L 6 4 Z" fill="#E4BC78" stroke="#221b16" strokeWidth="1.5" />
                    <path d="M -2 4 L 0 0 L 2 4" fill="#60452E" />
                  </g>
                ))}
                {surveyCell && (
                  <rect x={surveyCell.col * SANDBOX_CELL_SIZE - 3} y={surveyCell.row * SANDBOX_CELL_SIZE - 3}
                    width={SANDBOX_CELL_SIZE + 6} height={SANDBOX_CELL_SIZE + 6}
                    fill="none" stroke="#FFF0CC" strokeWidth="1.4" />
                )}
              </g>
            ) : (
              <AtlasIllustration />
            )}

            {/* Compass Rose in SW Ocean */}
            <g transform="translate(88, 512)" opacity="0.72">
              <circle cx="0" cy="0" r="24" fill="#10151C" stroke="#46515A" strokeWidth="1.2" />
              <polygon points="0,-20 5,-4 0,-8 -5,-4" fill="#E4BC78" />
              <polygon points="0,20 5,4 0,8 -5,4" fill="#64748B" />
              <polygon points="-20,0 -4,-5 -8,0 -4,5" fill="#64748B" />
              <polygon points="20,0 4,-5 8,0 4,5" fill="#64748B" />
              <text x="0" y="-26" textAnchor="middle" fill="#EADCC0" fontSize="10" fontFamily="monospace">
                N
              </text>
            </g>

            {/* Interactive Region Pins */}
            {WORLD_REGIONS.map((region, idx) => {
              const isSelected = region.id === selectedRegionId;
              const isHovered = hoveredId === region.id;
              return (
                <g
                  key={region.id}
                  data-region-marker="true"
                  transform={`translate(${region.x}, ${region.y})`}
                  className="cursor-pointer"
                  tabIndex={0}
                  role="button"
                  aria-label={`Select ${region.name}`}
                  aria-pressed={isSelected}
                  onMouseEnter={() => setHoveredId(region.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => selectPin(region)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      selectPin(region);
                    }
                  }}
                >
                  {(isSelected || isHovered) && (
                    <circle
                      cx={0}
                      cy={0}
                      r={isSelected ? 22 : 18}
                      fill="none"
                      stroke={region.accentColor}
                      strokeWidth={isSelected ? 2.5 : 1.5}
                      strokeDasharray={isSelected ? undefined : '4 3'}
                    />
                  )}
                  <rect
                    x={-11}
                    y={-11}
                    width={22}
                    height={22}
                    fill={isSelected ? region.accentColor : '#101216'}
                    stroke={region.accentColor}
                    strokeWidth={2}
                  />
                  <text
                    x={0}
                    y={4}
                    textAnchor="middle"
                    fill={isSelected ? '#101216' : '#EADCC0'}
                    fontSize="11"
                    fontWeight="bold"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {idx + 1}
                  </text>

                  {/* Crisp nameplate */}
                  <g transform={`translate(0, ${region.y > 495 ? -24 : 24})`}>
                    <rect
                      x={-78}
                      y={-9}
                      width={156}
                      height={17}
                      fill={isSelected ? '#1C2228' : '#101216'}
                      fillOpacity={0.94}
                      stroke={isSelected ? region.accentColor : '#46515A'}
                      strokeWidth={isSelected ? 1.5 : 1}
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      fill={isSelected ? region.accentColor : '#EADCC0'}
                      fontSize="9"
                      fontWeight="bold"
                      style={{ fontFamily: 'var(--font-body)' }}
                    >
                      {region.name.length > 25 ? `${region.name.slice(0, 23)}…` : region.name}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {view === 'sandbox' ? (
        <div className="codex-sandbox-toolbar">
          <div className="codex-sandbox-survey" aria-live="polite" aria-label="Terrain survey">
            {surveyCell && surveyedTerrain ? (
              <>
                <span className="codex-sandbox-swatch" style={{ backgroundColor: surveyedTerrain.palette[1] }} aria-hidden="true" />
                <strong>{surveyedTerrain.name}</strong>
                <span>{surveyCell.col}, {surveyCell.row}</span>
              </>
            ) : <span>Select terrain to survey.</span>}
          </div>
          <div className="codex-sandbox-camps">
            <button type="button" onClick={toggleCamp} disabled={!surveyedTerrain?.camp}
              className="codex-ctrl-btn px-2.5 py-1 text-[10px]">
              {campMarked ? 'Remove Camp' : 'Mark Camp'}
            </button>
            <button type="button" onClick={() => setCamps([])} disabled={camps.length === 0}
              className="codex-ctrl-btn px-2.5 py-1 text-[10px]">
              Clear Camps
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block bg-[#E4BC78] border-2 border-[#0D0B10]" />
            Humanity Homelands
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block bg-[#EA580C] border-2 border-[#0D0B10]" />
            Volcanic / Rift Zones
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block bg-[#64BFC5] border-2 border-[#0D0B10]" />
            Crash Site &amp; Cybernetic Infection
          </span>
        </div>
        <span className="font-mono text-[var(--text-muted)]">
          Scroll or +/- to zoom · Drag when zoomed to pan
        </span>
        </div>
      )}
    </div>
  );
};

function AtlasIllustration() {
  return (
    <g aria-hidden="true">
      {/* Subtle sea contour ring */}
      <path
        d="M 110 215 L 155 110 L 265 55 L 445 50 L 650 75 L 820 140 L 860 250 L 810 385 L 735 495 L 650 562 L 515 552 L 385 510 L 235 462 L 125 360 Z"
        fill="none"
        stroke="#1C3140"
        strokeWidth="2"
        strokeDasharray="6 6"
      />

      {/* Main Continent Polygon */}
      <polygon
        points={COAST_POINTS}
        fill="url(#landBaseGrad)"
        stroke="#525F6B"
        strokeWidth="3"
      />

      {/* 1. Northern Snowy Mountains */}
      <path
        d="M 170 132 L 268 74 L 440 66 L 478 138 L 365 166 L 210 174 Z"
        fill="#334354"
        stroke="#7A94AE"
        strokeWidth="1.5"
      />
      {/* Snow peaks */}
      <path
        d="M 218 134 L 245 90 L 274 134 M 268 124 L 304 78 L 340 128 M 342 130 L 378 82 L 416 130"
        fill="#CFE0F0"
        stroke="#6D849B"
        strokeWidth="1.5"
      />

      {/* 2. Land of Ice and Fire */}
      <path
        d="M 455 82 L 620 96 L 655 178 L 548 214 L 456 170 Z"
        fill="#3A3134"
        stroke="#B46934"
        strokeWidth="1.5"
      />
      {/* Ice meets magma rift + Magic Tower silhouette */}
      <path d="M 476 112 L 520 148 L 494 176" stroke="#99D5F2" strokeWidth="2.5" fill="none" />
      <path d="M 594 118 L 558 154 L 598 186" stroke="#F97316" strokeWidth="2.5" fill="none" />
      <path
        d="M 536 164 L 542 124 L 548 164 Z"
        fill="#E4BC78"
        stroke="#101216"
        strokeWidth="1.2"
      />

      {/* 3. Northeastern & Eastern Volcanic Region */}
      <path
        d="M 632 94 L 788 148 L 836 244 L 784 358 L 675 322 L 642 204 Z"
        fill="#35201D"
        stroke="#C2410C"
        strokeWidth="1.5"
      />
      <polygon points="738,188 766,144 794,188" fill="#472822" stroke="#EA580C" strokeWidth="1.4" />
      <polygon points="764,264 794,214 824,264" fill="#472822" stroke="#EA580C" strokeWidth="1.4" />
      <circle cx="766" cy="144" r="5" fill="#F97316" />
      <circle cx="794" cy="214" r="6" fill="#FB923C" />

      {/* 4. Western Deep Forest */}
      <path
        d="M 122 230 L 214 174 L 304 208 L 284 342 L 222 414 L 146 355 L 118 286 Z"
        fill="#1E332B"
        stroke="#347D5B"
        strokeWidth="1.5"
      />
      {[
        [162, 232],
        [194, 212],
        [224, 246],
        [152, 294],
        [190, 316],
        [236, 304],
        [206, 360],
      ].map(([tx, ty], i) => (
        <polygon
          key={i}
          points={`${tx},${ty - 14} ${tx - 10},${ty + 6} ${tx + 10},${ty + 6}`}
          fill="#295240"
          stroke="#438F6D"
          strokeWidth="1"
        />
      ))}

      {/* 5. Central Kingdom & Plains */}
      <path
        d="M 304 208 L 548 214 L 645 278 L 605 362 L 325 360 L 284 342 Z"
        fill="#2E2E24"
        stroke="#B18A50"
        strokeWidth="1.5"
      />
      {/* Royal trade roads */}
      <path
        d="M 446 294 L 270 112 M 446 294 L 166 280 M 446 294 L 542 152 M 446 294 L 426 420"
        fill="none"
        stroke="#9D7D49"
        strokeWidth="2"
        strokeDasharray="5 4"
        opacity="0.7"
      />
      {/* Castle keep glyph */}
      <rect x="434" y="280" width="24" height="22" fill="#60452E" stroke="#E4BC78" strokeWidth="1.5" />
      <rect x="432" y="274" width="6" height="6" fill="#B18A50" />
      <rect x="443" y="274" width="6" height="6" fill="#B18A50" />
      <rect x="454" y="274" width="6" height="6" fill="#B18A50" />

      {/* 6. Southern Desert (Distinct from Cybernetic Crash Site) */}
      <path
        d="M 255 370 L 580 368 L 555 462 L 420 486 L 265 442 Z"
        fill="#4B3820"
        stroke="#D97706"
        strokeWidth="1.5"
      />
      {/* Dune ridges */}
      <path
        d="M 300 402 Q 345 388 390 404 M 415 416 Q 465 402 518 418 M 340 444 Q 395 430 446 446"
        fill="none"
        stroke="#B45309"
        strokeWidth="2"
      />
      {/* Separation ridge between Southern Desert & Extreme Southern Crash Site */}
      <path
        d="M 500 485 L 556 462 L 640 444 L 700 468"
        fill="none"
        stroke="#7A8692"
        strokeWidth="3"
        strokeDasharray="4 2"
      />

      {/* 7. Extreme Southern Crash Site, Time Portal & Subtle Cybernetic Infection */}
      <path
        d="M 526 476 L 692 456 L 714 476 L 642 544 L 535 536 Z"
        fill="#152A2F"
        stroke="#64BFC5"
        strokeWidth="2"
      />
      {/* Subtle cybernetic infection veins creeping cleanly along extreme south */}
      <g className="codex-corruption-veins" stroke="#37A7B2" strokeWidth="1.8" fill="none">
        <path d="M 615 524 L 592 496 L 566 502" />
        <path d="M 615 524 L 642 492 L 668 498" />
        <path d="M 615 524 L 614 478 L 632 464" />
        <circle cx="615" cy="524" r="18" stroke="#DA454B" strokeWidth="1.5" strokeDasharray="3 3" />
      </g>
    </g>
  );
}
