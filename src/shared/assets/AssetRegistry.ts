import type { AssetCache } from './AssetCache';
import type { AssetStorage } from './AssetStorage';
import {
  DEFAULT_DIRECTION_ORDER,
  inferCategoryFromPath,
  normalizeRelativeAssetPath,
  type AssetRegistryEntry,
  type SpriteSheetAssetMetadata,
  type StaticImageMetadata,
  type UnitManifestJson,
} from './types';

// Vite replaces glob calls at build time, so the environment check gates plain Node tests.
// Explicit dot-directory patterns keep the Machine Assassin in the bundled inventory.
const BUNDLED_IMAGE_URLS: Record<string, string> =
  import.meta.env
    ? import.meta.glob<string>(
        [
          '../../assets/**/*.{png,webp,jpg,jpeg}',
          '../../assets/units/machines/.exe/**/*.{png,webp,jpg,jpeg}',
          '../../assets/**/.exe/**/*.{png,webp,jpg,jpeg}',
        ],
        { eager: true, query: '?url', import: 'default' }
      )
    : {};

const BUNDLED_MANIFEST_JSONS: Record<string, Record<string, unknown>> =
  import.meta.env
    ? import.meta.glob<Record<string, unknown>>(
        [
          '../../assets/**/manifest.json',
          '../../assets/units/machines/.exe/manifest.json',
          '../../assets/**/.exe/manifest.json',
        ],
        { eager: true, import: 'default' }
      )
    : {};

export interface BundledAssetSources {
  images: Readonly<Record<string, string>>;
  manifests: Readonly<Record<string, Record<string, unknown>>>;
}

const bundledSources: BundledAssetSources = { images: BUNDLED_IMAGE_URLS, manifests: BUNDLED_MANIFEST_JSONS };

export class AssetRegistry {
  private bundled = new Map<string, AssetRegistryEntry>();
  private unitManifests = new Map<string, UnitManifestJson>();
  private combatEffectsMeta = new Map<string, SpriteSheetAssetMetadata>();
  private combatProjectileMeta = new Map<string, Record<string, SpriteSheetAssetMetadata>>();
  private combatStatusMeta = new Map<string, SpriteSheetAssetMetadata>();
  private combatCalloutMeta = new Map<string, SpriteSheetAssetMetadata>();
  private combatParticleMeta = new Map<string, SpriteSheetAssetMetadata>();
  private staticManifestMeta = new Map<string, StaticImageMetadata>();

  constructor(
    private readonly storage: AssetStorage,
    private readonly cache: AssetCache,
    sources: BundledAssetSources = bundledSources
  ) {
    this.indexBundledAssets(sources);
  }

  private indexBundledAssets({ images, manifests }: BundledAssetSources): void {
    // 1. Parse all manifest.json metadata first
    for (const [globPath, json] of Object.entries(manifests)) {
      const relManifest = normalizeRelativeAssetPath(globPath);
      if (!json || typeof json !== 'object') continue;

      if (
        (relManifest.startsWith('units/') || relManifest.startsWith('world/npcs/')) &&
        'animations' in json
      ) {
        const unitManifest = json as unknown as UnitManifestJson;
        const unitDir = relManifest.replace(/\/manifest\.json$/, '');
        this.unitManifests.set(unitDir, unitManifest);
      } else if (relManifest === 'combat/effects/manifest.json' && 'effects' in json) {
        const effects = json.effects as Record<string, { file: string } & SpriteSheetAssetMetadata>;
        for (const [effId, meta] of Object.entries(effects)) {
          this.combatEffectsMeta.set(effId, this.normalizeSheetMeta(meta));
          if (meta.file) {
            this.staticManifestMeta.set(`combat/effects/${meta.file}`, meta);
          }
        }
      } else if (relManifest === 'combat/projectiles/manifest.json' && 'projectiles' in json) {
        const projs = json.projectiles as Record<
          string,
          { states: Record<string, { file: string } & SpriteSheetAssetMetadata> }
        >;
        for (const [projId, entry] of Object.entries(projs)) {
          const map: Record<string, SpriteSheetAssetMetadata> = {};
          for (const [st, meta] of Object.entries(entry.states ?? {})) {
            const norm = this.normalizeSheetMeta(meta);
            map[st] = norm;
            if (meta.file) {
              this.staticManifestMeta.set(`combat/projectiles/${meta.file}`, norm);
            }
          }
          this.combatProjectileMeta.set(projId, map);
        }
      } else if (relManifest === 'combat/status/manifest.json' && 'statuses' in json) {
        const statuses = json.statuses as Record<string, { file: string; bgFile?: string; fgFile?: string } & SpriteSheetAssetMetadata>;
        for (const [id, meta] of Object.entries(statuses)) {
          const norm = this.normalizeSheetMeta(meta);
          this.combatStatusMeta.set(id, norm);
          if (meta.file) this.staticManifestMeta.set(`combat/status/${meta.file}`, norm);
          if (meta.bgFile) this.staticManifestMeta.set(`combat/status/${meta.bgFile}`, norm);
          if (meta.fgFile) this.staticManifestMeta.set(`combat/status/${meta.fgFile}`, norm);
        }
      } else if (relManifest === 'combat/callouts/manifest.json' && 'callouts' in json) {
        const callouts = json.callouts as Record<string, { file: string } & SpriteSheetAssetMetadata>;
        for (const [id, meta] of Object.entries(callouts)) {
          const norm = this.normalizeSheetMeta(meta);
          this.combatCalloutMeta.set(id, norm);
          if (meta.file) this.staticManifestMeta.set(`combat/callouts/${meta.file}`, norm);
        }
      } else if (relManifest === 'combat/particles/manifest.json' && 'particles' in json) {
        const particles = json.particles as Record<string, { file: string } & SpriteSheetAssetMetadata>;
        for (const [id, meta] of Object.entries(particles)) {
          const norm = this.normalizeSheetMeta(meta);
          this.combatParticleMeta.set(id, norm);
          if (meta.file) this.staticManifestMeta.set(`combat/particles/${meta.file}`, norm);
        }
      } else if ('assets' in json && json.assets && typeof json.assets === 'object') {
        const baseDir = relManifest.replace(/\/?manifest\.json$/, '');
        const assetsObj = json.assets as Record<string, { file: string } & StaticImageMetadata>;
        for (const item of Object.values(assetsObj)) {
          if (item?.file) {
            const rel = baseDir ? `${baseDir}/${item.file}` : item.file;
            this.staticManifestMeta.set(rel, item);
          }
        }
      }
    }

    // 2. Register every image file from bundled src/assets/
    for (const [globPath, url] of Object.entries(images)) {
      const rel = normalizeRelativeAssetPath(globPath);
      let meta: SpriteSheetAssetMetadata | StaticImageMetadata | undefined =
        this.staticManifestMeta.get(rel);

      // Attach unit sprite metadata if inside a unit folder
      if (!meta && (rel.startsWith('units/') || rel.startsWith('world/npcs/'))) {
        const spriteMatch = rel.match(/^(.+)\/sprites\/([^/]+)\.(png|webp)$/);
        if (spriteMatch) {
          const [, unitDir, animName] = spriteMatch;
          const unitMan = this.unitManifests.get(unitDir);
          const animMeta = unitMan?.animations?.[animName];
          if (animMeta) {
            meta = this.normalizeSheetMeta(animMeta);
          }
        } else {
          const portraitMatch = rel.match(/^(.+)\/portraits\/(icon|bust|full_body)\.(png|webp)$/);
          if (portraitMatch) {
            const [, unitDir, variant] = portraitMatch;
            const pMeta = this.unitManifests.get(unitDir)?.portraits?.[variant as 'icon' | 'bust' | 'full_body'];
            if (pMeta) meta = pMeta;
          }
        }
      }

      this.bundled.set(rel, {
        id: rel,
        relativePath: rel,
        category: inferCategoryFromPath(rel),
        source: 'bundled',
        url,
        metadata: meta,
      });
    }
  }

  private normalizeSheetMeta(raw: Partial<SpriteSheetAssetMetadata>): SpriteSheetAssetMetadata {
    const dirOrder =
      raw.directionOrder && raw.directionOrder.length > 0
        ? raw.directionOrder
        : raw.directions && raw.directions.length > 0
          ? raw.directions
          : [...DEFAULT_DIRECTION_ORDER];
    const rows = raw.rows ?? dirOrder.length;
    const cols = raw.columns ?? raw.framesPerDirection ?? 8;
    const frameW = raw.frameWidth ?? (raw.width ? Math.round(raw.width / cols) : 100);
    const frameH = raw.frameHeight ?? (raw.height ? Math.round(raw.height / rows) : 100);
    return {
      width: raw.width ?? frameW * cols,
      height: raw.height ?? frameH * rows,
      rows,
      columns: cols,
      framesPerDirection: raw.framesPerDirection ?? cols,
      frameWidth: frameW,
      frameHeight: frameH,
      directions: raw.directions && raw.directions.length > 0 ? raw.directions : dirOrder,
      directionOrder: dirOrder,
      fps: raw.fps ?? 8,
      loop: raw.loop ?? false,
      anchor: raw.anchor ?? { x: 0.5, y: 0.85 },
      padding: raw.padding ?? 0,
      spacing: raw.spacing ?? 0,
      frameRects: raw.frameRects,
      anchorMode: raw.anchorMode,
      spreadTier: raw.spreadTier,
      effectKind: raw.effectKind,
    };
  }

  getUnitManifest(unitDir: string): UnitManifestJson | undefined {
    return this.unitManifests.get(normalizeRelativeAssetPath(unitDir));
  }

  getUnitAnimationMetadata(
    unitDir: string,
    animation: string
  ): SpriteSheetAssetMetadata | undefined {
    const rel = `${normalizeRelativeAssetPath(unitDir)}/sprites/${animation}.png`;
    const bundledMeta = this.unitManifests.get(normalizeRelativeAssetPath(unitDir))?.animations?.[animation];
    const override = this.getEntry(rel);
    if (override?.source === 'storage' && override.metadata) return this.normalizeSheetMeta(override.metadata);
    return bundledMeta ? this.normalizeSheetMeta(bundledMeta) : undefined;
  }

  getCombatEffectMetadata(effectId: string): SpriteSheetAssetMetadata | undefined {
    return this.combatEffectsMeta.get(effectId);
  }

  getCombatProjectileMetadata(
    projectileId: string,
    state: string
  ): SpriteSheetAssetMetadata | undefined {
    return this.combatProjectileMeta.get(projectileId)?.[state];
  }

  getCombatStatusMetadata(statusId: string): SpriteSheetAssetMetadata | undefined {
    return this.combatStatusMeta.get(statusId);
  }

  getCombatCalloutMetadata(calloutId: string): SpriteSheetAssetMetadata | undefined {
    return this.combatCalloutMeta.get(calloutId);
  }

  getCombatParticleMetadata(particleId: string): SpriteSheetAssetMetadata | undefined {
    return this.combatParticleMeta.get(particleId);
  }

  getEntry(relativePath: string): AssetRegistryEntry | undefined {
    const rel = normalizeRelativeAssetPath(relativePath);
    const stored = this.storage.getRecord(rel);
    const bundledEntry = this.bundled.get(rel);

    if (stored && stored.approved !== false) {
      let url = this.cache.getObjectUrl(rel);
      if (!url) {
        const blob = this.storage.getCachedBlobSync(rel);
        if (blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          url = URL.createObjectURL(blob);
          this.cache.registerObjectUrl(rel, url);
        }
      }
      if (url) {
        const mergedMeta = stored.metadata
          ? this.normalizeSheetMeta({
              ...(bundledEntry?.metadata as Partial<SpriteSheetAssetMetadata> | undefined),
              ...stored.metadata,
              width: stored.width,
              height: stored.height,
            })
          : bundledEntry?.metadata;
        return {
          id: rel,
          relativePath: rel,
          category: stored.category,
          source: 'storage',
          url,
          metadata: mergedMeta,
          updatedAt: stored.updatedAt,
        };
      }
    }

    return bundledEntry;
  }

  hasBundled(relativePath: string): boolean {
    return this.bundled.has(normalizeRelativeAssetPath(relativePath));
  }

  listBundledPaths(): string[] {
    return Array.from(this.bundled.keys()).sort();
  }

  listAllEntries(): AssetRegistryEntry[] {
    const map = new Map<string, AssetRegistryEntry>();
    for (const entry of this.bundled.values()) {
      map.set(entry.relativePath, entry);
    }
    for (const stored of this.storage.listRecords()) {
      const override = this.getEntry(stored.relativePath);
      if (override) {
        map.set(override.relativePath, override);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  }
}
