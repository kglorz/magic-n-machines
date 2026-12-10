import React from 'react';
import { CLASS_DEFS } from '../engine/classes';
import { Team, Tier, UnitClassId } from '../engine/types';

interface UnitShapeIconProps {
  classId: UnitClassId;
  team?: Team;
  tier?: Tier;
  size?: number;
  colorBlindMode?: boolean;
}

export const UnitShapeIcon: React.FC<UnitShapeIconProps> = ({
  classId,
  team = 'player',
  tier = 1,
  size = 34,
  colorBlindMode = false,
}) => {
  const def = CLASS_DEFS[classId];
  const fill =
    team === 'player'
      ? colorBlindMode
        ? '#0072B2'
        : '#2563EB'
      : colorBlindMode
        ? '#D55E00'
        : '#EA580C';
  const stroke =
    team === 'player'
      ? colorBlindMode
        ? '#7DD3FC'
        : '#93C5FD'
      : colorBlindMode
        ? '#FDE68A'
        : '#FED7AA';

  const r = size * 0.34 * (0.8 + def.sizeScale * 0.24);
  const cx = size / 2;
  const cy = size / 2;

  const polygonPoints = (sides: number, rotRad: number) => {
    const pts: string[] = [];
    for (let i = 0; i < sides; i++) {
      const a = rotRad + (i * 2 * Math.PI) / sides;
      pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
    }
    return pts.join(' ');
  };

  const dash = team === 'ai' ? '4 2.5' : undefined;
  const pipSpacing = Math.max(4, size * 0.14);
  const pipStartX = cx - ((tier - 1) * pipSpacing) / 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="shrink-0"
      aria-hidden="true"
    >
      {tier >= 2 && (
        <circle
          cx={cx}
          cy={cy}
          r={size * 0.44}
          fill="none"
          stroke="#F5C542"
          strokeWidth={tier === 3 ? 2.4 : 1.25}
          strokeOpacity={tier === 3 ? 0.95 : 0.72}
        />
      )}

      {def.shape === 'square' && (
        <rect
          x={cx - r * 0.88}
          y={cy - r * 0.88}
          width={r * 1.76}
          height={r * 1.76}
          rx={2.5}
          fill={fill}
          stroke={stroke}
          strokeWidth={1.75}
          strokeDasharray={dash}
        />
      )}

      {def.shape === 'pentagon' && (
        <polygon
          points={polygonPoints(5, -Math.PI / 2)}
          fill={fill}
          stroke={stroke}
          strokeWidth={1.75}
          strokeDasharray={dash}
        />
      )}

      {def.shape === 'triangle' && (
        <polygon
          points={polygonPoints(3, -Math.PI / 2)}
          fill={fill}
          stroke={stroke}
          strokeWidth={1.75}
          strokeDasharray={dash}
        />
      )}

      {def.shape === 'circle' && (
        <circle
          cx={cx}
          cy={cy}
          r={r * 0.9}
          fill={fill}
          stroke={stroke}
          strokeWidth={1.75}
          strokeDasharray={dash}
        />
      )}

      {def.shape === 'hexagon' && (
        <polygon
          points={polygonPoints(6, -Math.PI / 2)}
          fill={fill}
          stroke={stroke}
          strokeWidth={1.75}
          strokeDasharray={dash}
        />
      )}

      <text
        x={cx}
        y={cy + (tier >= 2 ? -0.5 : 0.5)}
        textAnchor="middle"
        dominantBaseline="central"
        fill="#FFFFFF"
        fontSize={size * 0.31}
        fontWeight={700}
        fontFamily='"Press Start 2P", "Silkscreen", monospace'
      >
        {def.initial}
      </text>

      {tier >= 2 &&
        Array.from({ length: tier }).map((_, idx) => (
          <circle
            key={idx}
            cx={pipStartX + idx * pipSpacing}
            cy={cy + r * 0.62}
            r={Math.max(1.3, size * 0.045)}
            fill="#F5C542"
          />
        ))}
    </svg>
  );
};
