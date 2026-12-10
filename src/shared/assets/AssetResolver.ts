import type { AssetRegistry } from './AssetRegistry';
import {
  DEFAULT_DIRECTION_ORDER,
  UNIT_ASSET_FOLDERS,
  normalizeRelativeAssetPath,
  type BattlefieldAssetName,
  type PortraitVariant,
  type ResolvedAsset,
  type SpriteSheetAssetMetadata,
  type StaticImageMetadata,
  type UnitClassKey,
} from './types';

function toFaction(teamOrFaction: 'player' | 'ai' | 'humanity' | 'machines'): 'humanity' | 'machines' {
  if (teamOrFaction === 'player' || teamOrFaction === 'humanity') return 'humanity';
  return 'machines';
}

export class AssetResolver {
  constructor(private readonly registry: AssetRegistry) {}

  resolveByPath(relativePath: string): ResolvedAsset | null {
    const clean = normalizeRelativeAssetPath(relativePath);
    const entry = this.registry.getEntry(clean);
    if (!entry) return null;
    const isSheet =
      entry.metadata &&
      'rows' in entry.metadata &&
      'columns' in entry.metadata &&
      'frameWidth' in entry.metadata;
    return {
      id: entry.id,
      relativePath: entry.relativePath,
      source: entry.source,
      url: entry.url,
      category: entry.category,
      metadata: isSheet ? (entry.metadata as SpriteSheetAssetMetadata) : undefined,
      staticMetadata: !isSheet ? (entry.metadata as StaticImageMetadata | undefined) : undefined,
    };
  }

  resolveUnitSprite(
    teamOrFaction: 'player' | 'ai' | 'humanity' | 'machines',
    classId: UnitClassKey,
    animation: string
  ): ResolvedAsset | null {
    const faction = toFaction(teamOrFaction);
    const folderSpec = UNIT_ASSET_FOLDERS[faction]?.[classId];
    if (!folderSpec) return null;

    const requested = animation === 'hop' ? 'move' : animation;
    const candidates = [requested];
    if (requested !== 'idle') {
      candidates.push('idle');
    }

    for (const animName of candidates) {
      for (const ext of ['png', 'webp']) {
        const rel = `${folderSpec.relativeDir}/sprites/${animName}.${ext}`;
        const entry = this.registry.getEntry(rel);
        if (entry) {
          const meta =
            this.registry.getUnitAnimationMetadata(folderSpec.relativeDir, animName) ??
            (entry.metadata as SpriteSheetAssetMetadata | undefined);
          return {
            id: entry.id,
            relativePath: entry.relativePath,
            source: entry.source,
            url: entry.url,
            category: 'units',
            metadata: meta,
            usedFallback: animName !== requested,
            requestedAnimation: animation,
            resolvedAnimation: animName,
          };
        }
      }
    }

    return null;
  }

  getUnitAnimationMetadata(
    teamOrFaction: 'player' | 'ai' | 'humanity' | 'machines',
    classId: UnitClassKey,
    animation: string
  ): SpriteSheetAssetMetadata | undefined {
    const faction = toFaction(teamOrFaction);
    const folderSpec = UNIT_ASSET_FOLDERS[faction]?.[classId];
    if (!folderSpec) return undefined;
    const requested = animation === 'hop' ? 'move' : animation;
    return (
      this.registry.getUnitAnimationMetadata(folderSpec.relativeDir, requested) ??
      this.registry.getUnitAnimationMetadata(folderSpec.relativeDir, 'idle')
    );
  }

  resolveUnitPortrait(
    teamOrFaction: 'player' | 'ai' | 'humanity' | 'machines',
    classId: UnitClassKey,
    variant: PortraitVariant = 'bust'
  ): ResolvedAsset | null {
    const faction = toFaction(teamOrFaction);
    const folderSpec = UNIT_ASSET_FOLDERS[faction]?.[classId];
    if (!folderSpec) return null;

    const order: PortraitVariant[] =
      variant === 'icon'
        ? ['icon', 'bust', 'full_body']
        : variant === 'full_body'
          ? ['full_body', 'bust', 'icon']
          : ['bust', 'full_body', 'icon'];

    for (const v of order) {
      for (const ext of ['png', 'webp']) {
        const rel = `${folderSpec.relativeDir}/portraits/${v}.${ext}`;
        const entry = this.registry.getEntry(rel);
        if (entry) {
          return {
            id: entry.id,
            relativePath: entry.relativePath,
            source: entry.source,
            url: entry.url,
            category: 'units',
            staticMetadata: entry.metadata as StaticImageMetadata | undefined,
            usedFallback: v !== variant,
          };
        }
      }
    }

    return null;
  }

  resolveCombatProjectile(
    projectileId: string,
    state: 'launch' | 'flight' | 'impact' | 'deflect' = 'flight'
  ): ResolvedAsset | null {
    const rel = `combat/projectiles/${projectileId}/${state}.png`;
    const entry = this.registry.getEntry(rel);
    if (!entry) return null;
    const meta =
      this.registry.getCombatProjectileMetadata(projectileId, state) ??
      (entry.metadata as SpriteSheetAssetMetadata | undefined);
    return {
      id: entry.id,
      relativePath: entry.relativePath,
      source: entry.source,
      url: entry.url,
      category: 'combat',
      metadata: meta,
    };
  }

  resolveCombatEffect(effectId: string): ResolvedAsset | null {
    const rel = `combat/effects/${effectId}.png`;
    const entry = this.registry.getEntry(rel);
    if (!entry) return null;
    const meta =
      this.registry.getCombatEffectMetadata(effectId) ??
      (entry.metadata as SpriteSheetAssetMetadata | undefined);
    return {
      id: entry.id,
      relativePath: entry.relativePath,
      source: entry.source,
      url: entry.url,
      category: 'combat',
      metadata: meta,
    };
  }

  resolveCombatStatus(
    kind: 'frozen' | 'paralyzed' | 'stunned',
    layer: 'combined' | 'bg' | 'fg' = 'combined'
  ): ResolvedAsset | null {
    const statusId = `${kind}_status`;
    const suffix = layer === 'combined' ? '' : `_${layer}`;
    const rel = `combat/status/${statusId}${suffix}.png`;
    const entry = this.registry.getEntry(rel);
    if (!entry) return null;
    const meta =
      this.registry.getCombatStatusMetadata(statusId) ??
      (entry.metadata as SpriteSheetAssetMetadata | undefined);
    return {
      id: entry.id,
      relativePath: entry.relativePath,
      source: entry.source,
      url: entry.url,
      category: 'combat',
      metadata: meta,
    };
  }

  resolveCombatCallout(kind: 'taunted' | 'angry'): ResolvedAsset | null {
    const calloutId = `${kind}_callout`;
    const rel = `combat/callouts/${calloutId}.png`;
    const entry = this.registry.getEntry(rel);
    if (!entry) return null;
    const meta =
      this.registry.getCombatCalloutMetadata(calloutId) ??
      (entry.metadata as SpriteSheetAssetMetadata | undefined);
    return {
      id: entry.id,
      relativePath: entry.relativePath,
      source: entry.source,
      url: entry.url,
      category: 'combat',
      metadata: meta,
    };
  }

  resolveCombatParticle(
    id: 'ambient_arena_wind' | 'ambient_ashen_embers' | 'ambient_biome_motes'
  ): ResolvedAsset | null {
    const rel = `combat/particles/${id}.png`;
    const entry = this.registry.getEntry(rel);
    if (!entry) return null;
    const meta =
      this.registry.getCombatParticleMetadata(id) ??
      (entry.metadata as SpriteSheetAssetMetadata | undefined);
    return {
      id: entry.id,
      relativePath: entry.relativePath,
      source: entry.source,
      url: entry.url,
      category: 'combat',
      metadata: meta,
    };
  }

  resolveBranding(
    name: 'title_logo' | 'title_logo_magic' | 'title_logo_machines' | 'split_logo' | 'him_logo'
  ): ResolvedAsset | null {
    return this.resolveByPath(`branding/${name}.png`);
  }

  resolveFactionEmblem(faction: 'humanity' | 'machines'): ResolvedAsset | null {
    return this.resolveByPath(`factions/${faction}_emblem.png`);
  }

  resolveUi(
    name:
      | 'panels'
      | 'buttons'
      | 'icons'
      | 'synergy_humanity'
      | 'synergy_machines'
      | 'bench_humanity'
      | 'bench_machines'
      | 'discard_humanity'
      | 'discard_machines'
      | 'tooltips'
      | 'banners'
      | 'cursors'
  ): ResolvedAsset | null {
    return this.resolveByPath(`ui/${name}.png`);
  }

  resolveBattlefield(name: BattlefieldAssetName): ResolvedAsset | null {
    return this.resolveByPath(`battlefield/${name}.png`);
  }

  resolvePlaceholderFallback(): ResolvedAsset | null {
    return this.resolveByPath('placeholders/unit_fallback.png');
  }

  inferSheetMetadataFromImage(
    img: HTMLImageElement,
    explicit?: SpriteSheetAssetMetadata
  ): SpriteSheetAssetMetadata {
    if (explicit) return explicit;
    const rows = 8;
    const cols =
      img.naturalWidth === 1200 && img.naturalHeight === 800
        ? 12
        : img.naturalWidth > 0 && img.naturalHeight > 0 && img.naturalHeight % rows === 0
          ? Math.max(1, Math.round(img.naturalWidth / (img.naturalHeight / rows)))
          : 8;
    const frameWidth = Math.max(1, Math.floor(img.naturalWidth / cols));
    const frameHeight = Math.max(1, Math.floor(img.naturalHeight / rows));
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      rows,
      columns: cols,
      framesPerDirection: cols,
      frameWidth,
      frameHeight,
      directions: [...DEFAULT_DIRECTION_ORDER],
      directionOrder: [...DEFAULT_DIRECTION_ORDER],
      fps: cols === 12 ? 12 : 8,
      loop: false,
      anchor: { x: 0.5, y: 0.85 },
      padding: 0,
      spacing: 0,
    };
  }
}
