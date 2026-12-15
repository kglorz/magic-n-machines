import React, { useState } from 'react';
import { axialToOffset, getAllHexes, isHexInTeamZone } from '../../game/engine/hex';
import type { PlacedUnit } from '../../game/engine/types';

export interface LineSeries {
  id: string;
  label: string;
  color: string;
  dash?: string;
  points: Array<{ x: number; y: number }>;
}

export const LineSeriesChart: React.FC<{
  title: string;
  yLabel: string;
  xLabel: string;
  series: LineSeries[];
  yMin?: number;
  yMax?: number;
  formatY?: (v: number) => string;
  switchEpochs?: number[];
  height?: number;
}> = ({
  title,
  yLabel,
  xLabel,
  series,
  yMin,
  yMax,
  formatY = (v) => v.toFixed(2),
  switchEpochs = [],
  height = 240,
}) => {
  const [hoverX, setHoverX] = useState<number | null>(null);
  const allPts = series.flatMap((s) => s.points);
  if (!allPts.length) {
    return (
      <div className="border border-slate-800 bg-[#111827] p-4">
        <div className="text-sm font-medium text-slate-200 mb-2">{title}</div>
        <div className="h-40 flex items-center justify-center text-xs text-slate-500">
          No telemetry recorded yet. Run an experiment to populate this series.
        </div>
      </div>
    );
  }

  const width = 760;
  const padL = 54;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const xs = allPts.map((p) => p.x);
  const ys = allPts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs) === minX ? minX + 1 : Math.max(...xs);
  const rawMinY = yMin ?? Math.min(...ys);
  const rawMaxY = yMax ?? Math.max(...ys);
  const minY = rawMinY;
  const maxY = rawMaxY <= rawMinY ? rawMinY + 1 : rawMaxY;

  const sx = (x: number) => padL + ((x - minX) / (maxX - minX)) * innerW;
  const sy = (y: number) => padT + innerH - ((y - minY) / (maxY - minY)) * innerH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + t * (maxY - minY));
  const uniqueXs = [...new Set(xs)].sort((a, b) => a - b);

  const handleMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * width;
    const xVal = minX + ((px - padL) / innerW) * (maxX - minX);
    let nearest = uniqueXs[0];
    let bestDist = Infinity;
    for (const ux of uniqueXs) {
      const d = Math.abs(ux - xVal);
      if (d < bestDist) {
        bestDist = d;
        nearest = ux;
      }
    }
    setHoverX(nearest);
  };

  return (
    <div className="border border-slate-800 bg-[#111827] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="text-sm font-medium text-slate-200">{title}</div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
          {series.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <svg width="16" height="6" aria-hidden="true">
                <line
                  x1="0"
                  y1="3"
                  x2="16"
                  y2="3"
                  stroke={s.color}
                  strokeWidth="2"
                  strokeDasharray={s.dash}
                />
              </svg>
              <span>{s.label}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto cursor-crosshair select-none"
          onMouseMove={handleMove}
          onMouseLeave={() => setHoverX(null)}
        >
          {yTicks.map((tv, i) => {
            const y = sy(tv);
            return (
              <g key={i}>
                <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#1E293B" strokeWidth="1" />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[10px]"
                >
                  {formatY(tv)}
                </text>
              </g>
            );
          })}

          {switchEpochs.map((ep) => {
            if (ep < minX || ep > maxX) return null;
            const x = sx(ep);
            return (
              <g key={ep}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + innerH}
                  stroke="#F59E0B"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.7"
                />
                <text x={x + 3} y={padT + 10} className="fill-amber-400 font-mono text-[9px]">
                  Switch E{ep}
                </text>
              </g>
            );
          })}

          {series.map((s) => {
            if (!s.points.length) return null;
            const d = s.points
              .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`)
              .join(' ');
            return (
              <g key={s.id}>
                <path
                  d={d}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2"
                  strokeDasharray={s.dash}
                />
                {s.points.length <= 40 &&
                  s.points.map((p, idx) => (
                    <circle key={idx} cx={sx(p.x)} cy={sy(p.y)} r="2.2" fill={s.color} />
                  ))}
              </g>
            );
          })}

          {hoverX !== null && (
            <line
              x1={sx(hoverX)}
              y1={padT}
              x2={sx(hoverX)}
              y2={padT + innerH}
              stroke="#94A3B8"
              strokeWidth="1"
            />
          )}

          <line x1={padL} y1={padT + innerH} x2={width - padR} y2={padT + innerH} stroke="#334155" />
          <line x1={padL} y1={padT} x2={padL} y2={padT + innerH} stroke="#334155" />

          <text x={padL} y={height - 8} className="fill-slate-500 font-mono text-[10px]">
            {minX}
          </text>
          <text x={width - padR} y={height - 8} textAnchor="end" className="fill-slate-500 font-mono text-[10px]">
            {maxX}
          </text>
          <text
            x={padL + innerW / 2}
            y={height - 8}
            textAnchor="middle"
            className="fill-slate-400 text-[10px]"
          >
            {xLabel} · {yLabel}
          </text>
        </svg>

        {hoverX !== null && (
          <div className="mt-2 flex flex-wrap items-center gap-4 border-t border-slate-800 pt-2 text-xs font-mono tabular-nums text-slate-300">
            <span className="text-slate-400">
              {xLabel}={hoverX}
            </span>
            {series.map((s) => {
              const pt = s.points.find((p) => p.x === hoverX);
              if (!pt) return null;
              return (
                <span key={s.id} style={{ color: s.color }}>
                  {s.label}: {formatY(pt.y)}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export interface BarDatum {
  label: string;
  value: number;
  ciLow?: number;
  ciHigh?: number;
  color: string;
  subtitle?: string;
}

export const BarComparisonChart: React.FC<{
  title: string;
  items: BarDatum[];
  maxVal?: number;
  formatVal?: (v: number) => string;
}> = ({ title, items, maxVal = 1, formatVal = (v) => `${(v * 100).toFixed(1)}%` }) => {
  const effectiveMax = Math.max(maxVal, ...items.map((i) => i.ciHigh ?? i.value), 0.001);
  return (
    <div className="border border-slate-800 bg-[#111827] p-4">
      <div className="text-sm font-medium text-slate-200 mb-3">{title}</div>
      {!items.length ? (
        <div className="py-8 text-center text-xs text-slate-500">No observations recorded.</div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const pct = Math.min(100, Math.max(0, (item.value / effectiveMax) * 100));
            const loPct =
              item.ciLow !== undefined ? Math.min(100, Math.max(0, (item.ciLow / effectiveMax) * 100)) : null;
            const hiPct =
              item.ciHigh !== undefined ? Math.min(100, Math.max(0, (item.ciHigh / effectiveMax) * 100)) : null;
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="text-slate-300 font-medium">{item.label}</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {formatVal(item.value)}
                    {item.ciLow !== undefined && item.ciHigh !== undefined && (
                      <span className="text-slate-500 ml-2">
                        [{formatVal(item.ciLow)}, {formatVal(item.ciHigh)}]
                      </span>
                    )}
                    {item.subtitle && <span className="text-slate-500 ml-2">· {item.subtitle}</span>}
                  </span>
                </div>
                <div className="relative h-5 bg-[#0B0F17] border border-slate-800">
                  <div
                    className="h-full transition-all duration-150"
                    style={{ width: `${pct}%`, backgroundColor: item.color }}
                  />
                  {loPct !== null && hiPct !== null && (
                    <div
                      className="absolute top-1/2 -translate-y-1/2 h-0.5 bg-white/90"
                      style={{ left: `${loPct}%`, width: `${Math.max(0.5, hiPct - loPct)}%` }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const CLASS_GLYPH: Record<PlacedUnit['classId'], string> = {
  knight: 'K',
  barbarian: 'B',
  assassin: 'S',
  archer: 'A',
  mage: 'M',
};

export const HexFormationSvg: React.FC<{
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  caption?: string;
}> = ({ playerFormation, aiFormation, caption }) => {
  const hexes = getAllHexes();
  const radius = 16;
  const toXY = (q: number, r: number) => {
    const { col, row } = axialToOffset(q, r);
    return {
      x: radius * Math.sqrt(3) * (col + (row % 2) * 0.5) + 46,
      y: radius * 1.5 * row + 32,
    };
  };

  const pointsFor = (cx: number, cy: number, rad: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const angle = ((60 * i - 30) * Math.PI) / 180;
      return `${(cx + rad * Math.cos(angle)).toFixed(1)},${(cy + rad * Math.sin(angle)).toFixed(1)}`;
    }).join(' ');

  return (
    <div className="border border-slate-800 bg-[#111827] p-3">
      {caption && <div className="text-xs text-slate-400 mb-2">{caption}</div>}
      <svg viewBox="0 0 380 210" className="w-full h-auto">
        {hexes.map((h) => {
          const { x, y } = toXY(h.q, h.r);
          const isP = isHexInTeamZone(h.q, h.r, 'player');
          const isA = isHexInTeamZone(h.q, h.r, 'ai');
          return (
            <polygon
              key={`${h.q}_${h.r}`}
              points={pointsFor(x, y, radius - 1.5)}
              fill={isP ? '#0F2522' : isA ? '#261419' : '#0F172A'}
              stroke="#1E293B"
              strokeWidth="1"
            />
          );
        })}
        {playerFormation.map((u, idx) => {
          const { x, y } = toXY(u.q, u.r);
          return (
            <g key={`p_${idx}`}>
              <circle cx={x} cy={y} r="10.5" fill="#0D9488" stroke="#99F6E4" strokeWidth={u.tier > 1 ? 1.8 : 1} />
              <text x={x} y={y + 3.5} textAnchor="middle" className="fill-white font-mono text-[9px] font-bold">
                {CLASS_GLYPH[u.classId]}
                {u.tier}
              </text>
            </g>
          );
        })}
        {aiFormation.map((u, idx) => {
          const { x, y } = toXY(u.q, u.r);
          return (
            <g key={`a_${idx}`}>
              <circle cx={x} cy={y} r="10.5" fill="#E11D48" stroke="#FECDD3" strokeWidth={u.tier > 1 ? 1.8 : 1} />
              <text x={x} y={y + 3.5} textAnchor="middle" className="fill-white font-mono text-[9px] font-bold">
                {CLASS_GLYPH[u.classId]}
                {u.tier}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
