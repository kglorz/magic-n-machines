import { assetManager } from './AssetManager';
import {
  ABILITY_ASSET_REGISTRY,
  DEFAULT_DIRECTION_ORDER,
  UNIT_ASSET_FOLDERS,
  type Direction8,
  type PortraitVariant,
  type ResolvedAsset,
  type SpriteSheetAssetMetadata,
  type UnitClassKey,
} from './types';

export interface SpriteFrameSlice {
  image: HTMLImageElement;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  metadata: SpriteSheetAssetMetadata;
  row: number;
  column: number;
}

export interface UnitAnimationPlaybackSpec {
  frameCount: number;
  fps: number;
  loop: boolean;
  resolvedAnimation: string;
}

/**
 * Converts hex-grid facing index (0..5) or vector angle into 8-direction label matching Sprite Suit rows:
 * ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].
 */
export function facingAngleToDirection8(angleRad: number): Direction8 {
  const rowIdx = (Math.round(angleRad / (Math.PI / 4)) + 2 + 8) % 8;
  return DEFAULT_DIRECTION_ORDER[rowIdx] ?? 'SE';
}

export function hexDirIndexToAngleRad(facingDir: number): number {
  const angles = [0, -Math.PI / 3, (-2 * Math.PI) / 3, Math.PI, (2 * Math.PI) / 3, Math.PI / 3];
  return angles[facingDir] ?? 0;
}

export function directionIndexInMetadata(
  dir: Direction8,
  metadata: SpriteSheetAssetMetadata
): number {
  const order = metadata.directionOrder?.length ? metadata.directionOrder : DEFAULT_DIRECTION_ORDER;
  const exact = order.indexOf(dir);
  if (exact >= 0) return Math.min(exact, Math.max(0, metadata.rows - 1));
  // For single-row 1D effects (rows === 1) or fallback
  return 0;
}

export function sliceSpriteFrame(
  image: HTMLImageElement,
  metadata: SpriteSheetAssetMetadata,
  direction: Direction8,
  frame: number
): SpriteFrameSlice {
  const row = directionIndexInMetadata(direction, metadata);
  const totalCols = Math.max(1, metadata.framesPerDirection || metadata.columns || 8);
  const clampedCol = metadata.loop
    ? ((Math.floor(frame) % totalCols) + totalCols) % totalCols
    : Math.max(0, Math.min(totalCols - 1, Math.floor(frame)));

  if (metadata.frameRects && metadata.frameRects.length > 0) {
    const rectIdx = Math.min(
      metadata.frameRects.length - 1,
      Math.max(0, row * totalCols + clampedCol)
    );
    const rect = metadata.frameRects[rectIdx];
    return {
      image,
      sx: rect.x,
      sy: rect.y,
      sw: rect.width,
      sh: rect.height,
      metadata,
      row,
      column: clampedCol,
    };
  }

  const pad = metadata.padding ?? 0;
  const spacing = metadata.spacing ?? 0;
  const sw = metadata.frameWidth || Math.floor(image.naturalWidth / Math.max(1, metadata.columns));
  const sh = metadata.frameHeight || Math.floor(image.naturalHeight / Math.max(1, metadata.rows));
  const sx = pad + clampedCol * (sw + spacing);
  const sy = pad + row * (sh + spacing);

  return {
    image,
    sx,
    sy,
    sw,
    sh,
    metadata,
    row,
    column: clampedCol,
  };
}

export class GameAssetAdapter {
  constructor(private readonly assets = assetManager) {}

  private toAssetFaction(team: 'player' | 'ai' | 'humanity' | 'machines'): 'humanity' | 'machines' {
    return team === 'player' || team === 'humanity' ? 'humanity' : 'machines';
  }

  getUnitFolderSpec(team: 'player' | 'ai' | 'humanity' | 'machines', classId: UnitClassKey) {
    const faction = this.toAssetFaction(team);
    return UNIT_ASSET_FOLDERS[faction][classId];
  }

  getDisplayName(team: 'player' | 'ai' | 'humanity' | 'machines', classId: UnitClassKey): string {
    return this.getUnitFolderSpec(team, classId).displayName;
  }

  getAbilityMapping(team: 'player' | 'ai' | 'humanity' | 'machines', classId: UnitClassKey) {
    const faction = this.toAssetFaction(team);
    return ABILITY_ASSET_REGISTRY[faction][classId];
  }

  getUnitAnimationSpec(
    team: 'player' | 'ai' | 'humanity' | 'machines',
    classId: UnitClassKey,
    animation: string
  ): UnitAnimationPlaybackSpec {
    const faction = this.toAssetFaction(team);
    const resolved = this.assets.resolveUnitSprite(faction, classId, animation);
    const meta =
      resolved?.metadata ??
      this.assets.resolver.getUnitAnimationMetadata(faction, classId, animation);
    if (meta) {
      return {
        frameCount: meta.framesPerDirection || meta.columns || 8,
        fps: meta.fps || 8,
        loop: Boolean(meta.loop),
        resolvedAnimation: resolved?.resolvedAnimation ?? animation,
      };
    }
    return {
      frameCount: animation === 'super' && !(faction === 'machines' && classId === 'assassin') ? 12 : 8,
      fps: 8,
      loop: animation === 'idle' || animation === 'passive' || animation === 'float',
      resolvedAnimation: animation,
    };
  }

  resolveAndGetUnitFrameSync(
    team: 'player' | 'ai' | 'humanity' | 'machines',
    classId: UnitClassKey,
    animation: string,
    facingDirOrAngle: number,
    frame: number,
    inputIsAngleRad = false
  ): SpriteFrameSlice | null {
    const resolved = this.assets.resolveUnitSprite(team, classId, animation);
    if (!resolved) return null;
    const img = this.assets.getImageSync(resolved);
    if (!img) {
      // Trigger lazy load if caller forgot to preload
      void this.assets.loadImage(resolved);
      return null;
    }
    const meta = this.assets.resolver.inferSheetMetadataFromImage(img, resolved.metadata);
    const angle = inputIsAngleRad ? facingDirOrAngle : hexDirIndexToAngleRad(facingDirOrAngle);
    const dir = facingAngleToDirection8(angle);
    const effectiveFrame = resolved.usedFallback ? 0 : frame;
    return sliceSpriteFrame(img, meta, dir, effectiveFrame);
  }

  getUnitPortraitAsset(
    team: 'player' | 'ai' | 'humanity' | 'machines',
    classId: UnitClassKey,
    variant: PortraitVariant = 'bust'
  ): ResolvedAsset | null {
    return this.assets.resolveUnitPortrait(team, classId, variant);
  }

  resolveAndGetCombatEffectFrameSync(
    effectId: string,
    progress01: number,
    direction: Direction8 = 'SE'
  ): SpriteFrameSlice | null {
    const resolved = this.assets.resolver.resolveCombatEffect(effectId);
    if (!resolved) return null;
    const img = this.assets.getImageSync(resolved);
    if (!img) {
      void this.assets.loadImage(resolved);
      return null;
    }
    const meta = this.assets.resolver.inferSheetMetadataFromImage(img, resolved.metadata);
    const totalCols = Math.max(1, meta.framesPerDirection || meta.columns);
    const frameIdx = Math.min(totalCols - 1, Math.max(0, Math.floor(progress01 * totalCols)));
    return sliceSpriteFrame(img, meta, direction, frameIdx);
  }

  resolveAndGetProjectileFrameSync(
    projectileId: string,
    state: 'launch' | 'flight' | 'impact' | 'deflect',
    angleRad: number,
    frame: number
  ): SpriteFrameSlice | null {
    const resolved = this.assets.resolver.resolveCombatProjectile(projectileId, state);
    if (!resolved) return null;
    const img = this.assets.getImageSync(resolved);
    if (!img) {
      void this.assets.loadImage(resolved);
      return null;
    }
    const meta = this.assets.resolver.inferSheetMetadataFromImage(img, resolved.metadata);
    const dir = facingAngleToDirection8(angleRad);
    return sliceSpriteFrame(img, meta, dir, frame);
  }

  resolveAndGetStatusFrameSync(
    kind: 'frozen' | 'paralyzed' | 'stunned',
    layer: 'combined' | 'bg' | 'fg',
    frame: number
  ): SpriteFrameSlice | null {
    const resolved = this.assets.resolver.resolveCombatStatus(kind, layer);
    if (!resolved) return null;
    const img = this.assets.getImageSync(resolved);
    if (!img) {
      void this.assets.loadImage(resolved);
      return null;
    }
    const meta = this.assets.resolver.inferSheetMetadataFromImage(img, resolved.metadata);
    return sliceSpriteFrame(img, meta, 'SE', frame);
  }

  resolveAndGetCalloutFrameSync(
    kind: 'taunted' | 'angry',
    frame: number
  ): SpriteFrameSlice | null {
    const resolved = this.assets.resolver.resolveCombatCallout(kind);
    if (!resolved) return null;
    const img = this.assets.getImageSync(resolved);
    if (!img) {
      void this.assets.loadImage(resolved);
      return null;
    }
    const meta = this.assets.resolver.inferSheetMetadataFromImage(img, resolved.metadata);
    return sliceSpriteFrame(img, meta, 'SE', frame);
  }
}

export const gameAssetAdapter = new GameAssetAdapter();
