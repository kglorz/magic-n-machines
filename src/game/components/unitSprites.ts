import {
  assetManager,
  facingAngleToDirection8,
  gameAssetAdapter,
  hexDirIndexToAngleRad,
  type Direction8,
  type ScreenPreloadTarget,
  type UnitAnimationPlaybackSpec,
} from '../../shared/assets';
import { DIR_ANGLES_RAD } from '../engine/hex';
import type { AssetFaction, Team, UnitClassId } from '../engine/types';

export type TeamOrFaction = Team | AssetFaction;

export type SpriteAnimation =
  | 'idle'
  | 'move'
  | 'attack'
  | 'hit'
  | 'death'
  | 'passive'
  | 'super'
  | 'lift'
  | 'float'
  | 'drop'
  | 'level_up'
  | 'victory'
  | 'sit';

let loadingPromise: Promise<void> | undefined;

export function loadUnitSprites(): Promise<void> {
  if (typeof Image === 'undefined') {
    return Promise.resolve();
  }
  loadingPromise ??= assetManager
    .init()
    .then(() => Promise.all([assetManager.preloadScreen('PLAN'), assetManager.preloadScreen('BATTLE')]))
    .then(() => undefined);
  return loadingPromise;
}

export function preloadScreenAssets(screen: ScreenPreloadTarget): Promise<void> {
  if (typeof Image === 'undefined') {
    return Promise.resolve();
  }
  return assetManager.init().then(() => assetManager.preloadScreen(screen));
}

export function preloadMatchSprites(
  units: Array<{ team: TeamOrFaction; classId: UnitClassId }>,
  animations?: string[]
): Promise<void> {
  if (typeof Image === 'undefined') {
    return Promise.resolve();
  }
  return assetManager.init().then(() => assetManager.preloadMatchUnits(units, animations));
}

export function getUnitAnimationSpec(
  team: TeamOrFaction,
  classId: UnitClassId,
  animation: SpriteAnimation
): UnitAnimationPlaybackSpec {
  return gameAssetAdapter.getUnitAnimationSpec(team, classId, animation);
}

/**
 * Computes { row, column } for a directional sprite sheet.
 * Preserves the default 8x8 contract tested by battlefield.test.ts while
 * allowing variable column/row counts driven by asset metadata.
 */
export function getSpriteFrame(
  facingDir: number,
  animationFrame: number,
  totalColumns = 8,
  totalRows = 8
) {
  const angle = DIR_ANGLES_RAD[facingDir] ?? 0;
  const rows = Math.max(1, totalRows);
  const cols = Math.max(1, totalColumns);
  const row = (Math.round(angle / (Math.PI / 4)) + 2 + rows) % rows;
  const column = Math.max(0, Math.min(cols - 1, Math.floor(animationFrame)));
  return { row, column };
}

function normalizeAnchorCoord(val: number | undefined, extent: number, fallback: number): number {
  if (val === undefined || !Number.isFinite(val)) return fallback;
  return val > 1 ? val / Math.max(1, extent) : val;
}

export function drawUnitSprite(
  ctx: CanvasRenderingContext2D,
  team: TeamOrFaction,
  classId: UnitClassId,
  animation: SpriteAnimation,
  facingDir: number,
  frame: number,
  x: number,
  y: number,
  radius: number
): boolean {
  const slice = gameAssetAdapter.resolveAndGetUnitFrameSync(team, classId, animation, facingDir, frame, false);
  if (!slice) return false;

  const scale = (2.5 * radius) / Math.max(slice.sw, slice.sh);
  const dw = slice.sw * scale;
  const dh = slice.sh * scale;
  const anchorX = normalizeAnchorCoord(slice.metadata.anchor?.x, slice.sw, 0.5);
  const anchorY = normalizeAnchorCoord(slice.metadata.anchor?.y, slice.sh, 0.85);
  const destX = x - dw * anchorX;
  const destY = y + radius * (anchorY >= 0.99 ? 0.85 : 0.48) - dh * anchorY;

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(slice.image, slice.sx, slice.sy, slice.sw, slice.sh, destX, destY, dw, dh);
  return true;
}

export function hasUnitSpriteLoaded(
  team: TeamOrFaction,
  classId: UnitClassId,
  animation: SpriteAnimation = 'idle'
): boolean {
  const resolved = assetManager.resolveUnitSprite(team, classId, animation);
  return Boolean(resolved && assetManager.getImageSync(resolved));
}

export function drawCombatEffectSprite(
  ctx: CanvasRenderingContext2D,
  effectId: string,
  progress01: number,
  x: number,
  y: number,
  drawSize: number,
  facingDirOrAngle = 3,
  isAngleRad = false
): boolean {
  const angle = isAngleRad ? facingDirOrAngle : hexDirIndexToAngleRad(facingDirOrAngle);
  const dir: Direction8 = facingAngleToDirection8(angle);
  const slice = gameAssetAdapter.resolveAndGetCombatEffectFrameSync(effectId, progress01, dir);
  if (!slice) return false;

  const scale = drawSize / Math.max(slice.sw, slice.sh);
  const dw = slice.sw * scale;
  const dh = slice.sh * scale;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(slice.image, slice.sx, slice.sy, slice.sw, slice.sh, x - dw / 2, y - dh / 2, dw, dh);
  return true;
}

export function drawProjectileSprite(
  ctx: CanvasRenderingContext2D,
  projectileId: string,
  state: 'launch' | 'flight' | 'impact' | 'deflect',
  angleRad: number,
  frame: number,
  x: number,
  y: number,
  drawSize: number
): boolean {
  const slice = gameAssetAdapter.resolveAndGetProjectileFrameSync(projectileId, state, angleRad, frame);
  if (!slice) return false;

  const scale = drawSize / Math.max(slice.sw, slice.sh);
  const dw = slice.sw * scale;
  const dh = slice.sh * scale;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(slice.image, slice.sx, slice.sy, slice.sw, slice.sh, x - dw / 2, y - dh / 2, dw, dh);
  return true;
}

export function drawStatusSpriteLayer(
  ctx: CanvasRenderingContext2D,
  kind: 'frozen' | 'paralyzed' | 'stunned',
  layer: 'bg' | 'fg',
  frame: number,
  x: number,
  y: number,
  radius: number
): boolean {
  const slice = gameAssetAdapter.resolveAndGetStatusFrameSync(kind, layer, frame);
  if (!slice) return false;

  const scale = (2.5 * radius) / Math.max(slice.sw, slice.sh);
  const dw = slice.sw * scale;
  const dh = slice.sh * scale;
  const anchorX = normalizeAnchorCoord(slice.metadata.anchor?.x, slice.sw, 0.5);
  const anchorY = normalizeAnchorCoord(slice.metadata.anchor?.y, slice.sh, 0.85);
  const destX = x - dw * anchorX;
  const destY = y + radius * (anchorY >= 0.99 ? 0.85 : 0.48) - dh * anchorY;

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(slice.image, slice.sx, slice.sy, slice.sw, slice.sh, destX, destY, dw, dh);
  return true;
}

export function drawCalloutSprite(
  ctx: CanvasRenderingContext2D,
  kind: 'taunted' | 'angry',
  frame: number,
  tipX: number,
  tipY: number,
  drawHeight: number
): boolean {
  const slice = gameAssetAdapter.resolveAndGetCalloutFrameSync(kind, frame);
  if (!slice) return false;

  const scale = drawHeight / Math.max(1, slice.sh);
  const dw = slice.sw * scale;
  const dh = slice.sh * scale;
  const anchorX = normalizeAnchorCoord(slice.metadata.anchor?.x, slice.sw, 4 / 36);
  const anchorY = normalizeAnchorCoord(slice.metadata.anchor?.y, slice.sh, 26 / 32);

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    slice.image,
    slice.sx,
    slice.sy,
    slice.sw,
    slice.sh,
    tipX - dw * anchorX,
    tipY - dh * anchorY,
    dw,
    dh
  );
  return true;
}
