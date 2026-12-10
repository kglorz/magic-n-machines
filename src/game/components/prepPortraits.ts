import { getSpriteSuiteUnitDef } from '../../engine/hexArenaBoard';
import type { Team, UnitClassId } from '../engine/types';

const cachedPortraitSource = new Map<string, HTMLCanvasElement>();

function getSuitePortraitCanvas(team: Team, classId: UnitClassId): HTMLCanvasElement {
  const key = `${team}:${classId}`;
  const existing = cachedPortraitSource.get(key);
  if (existing) return existing;
  const def = getSpriteSuiteUnitDef(team, classId);
  const canvas = def.drawFn(team === 'ai' ? 'SW' : 'SE', 'idle', 0);
  cachedPortraitSource.set(key, canvas);
  return canvas;
}

export function drawPrepPortrait(
  context: CanvasRenderingContext2D,
  classId: UnitClassId,
  team: Team,
  left: number,
  top: number,
  size: number,
) {
  const src = getSuitePortraitCanvas(team, classId);
  // Crop lightly around the central 68x68 region of the 100x100 Sprite Suite cell for crisp framing
  const cropPad = 14;
  const sw = Math.max(1, src.width - cropPad * 2);
  const sh = Math.max(1, src.height - cropPad * 2);
  context.save();
  context.imageSmoothingEnabled = false;
  context.drawImage(src, cropPad, cropPad, sw, sh, Math.round(left), Math.round(top), size, size);
  context.restore();
}
