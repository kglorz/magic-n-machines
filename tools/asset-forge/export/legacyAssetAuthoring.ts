import JSZip from 'jszip';
import { AssetManager } from '../../../src/shared/assets/AssetManager';
import {
  DEFAULT_DIRECTION_ORDER,
  UNIT_ASSET_FOLDERS,
  normalizeRelativeAssetPath,
  type AssetRegistryEntry,
  type PortraitVariant,
  type SpriteSheetAssetMetadata,
  type StoredAssetRecord,
  type UnitClassKey,
} from '../../../src/shared/assets/types';

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode canvas blob'));
    }, 'image/png');
  });
}

export class LegacyAssetAuthoring extends AssetManager {
  async replaceAssetFromCanvas(
    relativePath: string,
    canvas: HTMLCanvasElement,
    metadata?: Partial<SpriteSheetAssetMetadata>
  ): Promise<StoredAssetRecord> {
    const clean = normalizeRelativeAssetPath(relativePath);
    await this.storage.init();
    if (this.storage.hasAsset(clean)) {
      throw new Error(`Legacy library already contains ${clean}. Recover it before registering a reviewed replacement with Asset Forge.`);
    }
    const blob = await canvasToBlob(canvas);
    this.cache.invalidate(`storage:${clean}`);
    this.cache.invalidate(clean);
    const url = URL.createObjectURL(blob);
    this.cache.registerObjectUrl(clean, url);
    const rec = await this.storage.saveAsset({
      relativePath: clean,
      blob,
      width: canvas.width,
      height: canvas.height,
      metadata,
      approved: true,
    });
    const entry = this.resolver.resolveByPath(clean);
    if (entry) {
      await this.loader.loadImage(entry);
    }
    return rec;
  }

  async approveUnitSheet(params: {
    faction: 'humanity' | 'machines';
    classId: UnitClassKey;
    animation: string;
    canvas: HTMLCanvasElement;
    metadata?: Partial<SpriteSheetAssetMetadata>;
  }): Promise<StoredAssetRecord | null> {
    const folderSpec = UNIT_ASSET_FOLDERS[params.faction]?.[params.classId];
    if (!folderSpec) return null;
    const anim = params.animation === 'hop' ? 'move' : params.animation;
    const cols = params.metadata?.columns ?? Math.max(1, Math.round(params.canvas.width / 100));
    const rows = params.metadata?.rows ?? 8;
    const frameW = Math.round(params.canvas.width / cols);
    const frameH = Math.round(params.canvas.height / rows);

    return this.replaceAssetFromCanvas(`${folderSpec.relativeDir}/sprites/${anim}.png`, params.canvas, {
      width: params.canvas.width,
      height: params.canvas.height,
      rows,
      columns: cols,
      framesPerDirection: cols,
      frameWidth: frameW,
      frameHeight: frameH,
      directions: [...DEFAULT_DIRECTION_ORDER],
      directionOrder: [...DEFAULT_DIRECTION_ORDER],
      fps: anim === 'super' && cols === 12 ? 12 : 8,
      loop: anim === 'idle' || anim === 'passive' || anim === 'float' || anim === 'victory' || anim === 'sit',
      anchor: { x: 0.5, y: 0.85 },
      padding: 0,
      spacing: 0,
      ...params.metadata,
    });
  }

  async approveUnitPortrait(params: {
    faction: 'humanity' | 'machines';
    classId: UnitClassKey;
    variant: PortraitVariant;
    canvas: HTMLCanvasElement;
  }): Promise<StoredAssetRecord | null> {
    const folderSpec = UNIT_ASSET_FOLDERS[params.faction]?.[params.classId];
    if (!folderSpec) return null;
    return this.replaceAssetFromCanvas(`${folderSpec.relativeDir}/portraits/${params.variant}.png`, params.canvas);
  }

  listAllEntries(): AssetRegistryEntry[] {
    return this.registry.listAllEntries();
  }

  /**
   * Exports a clean `src/assets/`-ready ZIP containing all active assets
   * (persisted overrides taking priority over bundled files), preserving
   * exact unit folder names including `.exe` and `eq_eq_gt`, plus manifests.
   */
  async exportSrcAssetsBundleZip(): Promise<Blob> {
    await this.storage.init();
    const zip = new JSZip();
    const entries = this.registry.listAllEntries();
    const snapshot: Record<string, unknown> = {};

    for (const entry of entries) {
      let bytes: Blob | null = null;
      if (entry.source === 'storage') {
        bytes = await this.storage.getBlob(entry.relativePath);
      }
      if (!bytes) {
        const res = await fetch(entry.url);
        if (res.ok) {
          bytes = await res.blob();
        }
      }
      if (bytes) {
        zip.file(`src/assets/${entry.relativePath}`, bytes);
        snapshot[entry.relativePath] = {
          source: entry.source,
          category: entry.category,
          metadata: entry.metadata ?? null,
        };
      }
    }

    zip.file(
      'src/assets/bundle-snapshot.json',
      JSON.stringify(
        {
          schemaVersion: 1,
          exportedAt: new Date().toISOString(),
          assetCount: Object.keys(snapshot).length,
          assets: snapshot,
        },
        null,
        2
      )
    );

    return zip.generateAsync({ type: 'blob' });
  }

}
export const assetAuthoring = new LegacyAssetAuthoring();
