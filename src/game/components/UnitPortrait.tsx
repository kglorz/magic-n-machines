import React, { useEffect, useState } from 'react';
import { assetManager, gameAssetAdapter, type PortraitVariant } from '../../shared/assets';
import { resolveTeamAssetFaction, resolveTeamClassSide, getClassNameForSide } from '../engine/factions';
import type { PlayerFaction, Team, UnitClassId } from '../engine/types';
import { UnitShapeIcon } from './UnitShapeIcon';
import { drawPrepPortrait } from './prepPortraits';

interface UnitPortraitProps {
  classId: UnitClassId;
  team?: Team;
  playerFaction?: PlayerFaction;
  tier?: 1 | 2 | 3;
  variant?: PortraitVariant;
  size?: number;
  colorBlindMode?: boolean;
  className?: string;
  alt?: string;
}

export const UnitPortrait: React.FC<UnitPortraitProps> = ({
  classId,
  team = 'player',
  playerFaction = 'magic',
  tier = 1,
  variant = 'bust',
  size = 32,
  colorBlindMode = false,
  className = '',
  alt,
}) => {
  const [rev, setRev] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const unsub = assetManager.subscribe(() => {
      setImgFailed(false);
      setRev((r) => r + 1);
    });
    return unsub;
  }, []);

  const assetFaction = resolveTeamAssetFaction(team, playerFaction);
  const classSide = resolveTeamClassSide(team, playerFaction);
  const resolved = gameAssetAdapter.getUnitPortraitAsset(assetFaction, classId, variant);
  useEffect(() => {
    setImgFailed(false);
    if (resolved) {
      void assetManager.loadImage(resolved).then((img) => {
        if (!img) setImgFailed(true);
      });
    }
  }, [resolved?.url, resolved?.id, rev]);

  const label = alt ?? getClassNameForSide(classId, team, playerFaction);

  if (resolved?.url && !imgFailed) {
    return (
      <img
        src={resolved.url}
        alt={label}
        width={size}
        height={size}
        draggable={false}
        onError={() => setImgFailed(true)}
        style={{
          width: className.includes('prep-portrait') ? undefined : size,
          height: className.includes('prep-portrait') ? undefined : size,
          imageRendering: 'pixelated',
          objectFit: 'contain',
        }}
        className={`shrink-0 select-none ${className}`}
      />
    );
  }

  return (
    <PrepPortraitFallback
      classId={classId}
      team={classSide}
      tier={tier}
      size={size}
      colorBlindMode={colorBlindMode}
      className={className}
    />
  );
};

const PrepPortraitFallback: React.FC<{
  classId: UnitClassId;
  team: Team;
  tier: 1 | 2 | 3;
  size: number;
  colorBlindMode: boolean;
  className?: string;
}> = ({ classId, team, tier, size, colorBlindMode, className }) => {
  const [canvasFailed, setCanvasFailed] = useState(false);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) {
      setCanvasFailed(true);
      return;
    }
    ctx.clearRect(0, 0, size, size);
    drawPrepPortrait(ctx, classId, team, 0, 0, size);
  }, [classId, team, size]);

  if (canvasFailed) {
    return (
      <UnitShapeIcon
        classId={classId}
        team={team}
        tier={tier}
        size={size}
        colorBlindMode={colorBlindMode}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      aria-hidden="true"
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      className={`shrink-0 ${className ?? ''}`}
    />
  );
};
