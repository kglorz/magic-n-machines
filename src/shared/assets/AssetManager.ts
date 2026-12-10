import { AssetCache } from './AssetCache';
import { AssetLoader, type ScreenPreloadTarget } from './AssetLoader';
import { AssetRegistry, type BundledAssetSources } from './AssetRegistry';
import { AssetResolver } from './AssetResolver';
import { AssetStorage } from './AssetStorage';
import type { PortraitVariant, ResolvedAsset, UnitClassKey } from './types';

export class AssetManager {
  readonly cache = new AssetCache();
  readonly storage = new AssetStorage();
  readonly registry: AssetRegistry;
  readonly resolver: AssetResolver;
  readonly loader: AssetLoader;

  private listeners = new Set<() => void>();
  private unsubStorage: (() => void) | null = null;

  constructor(sources?: BundledAssetSources) {
    this.registry = new AssetRegistry(this.storage, this.cache, sources);
    this.resolver = new AssetResolver(this.registry);
    this.loader = new AssetLoader(this.storage, this.cache, this.registry, this.resolver, () => this.notifyListeners());
    this.unsubStorage = this.storage.subscribe(() => {
      this.notifyListeners();
    });
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Ignore subscriber failures
      }
    }
  }

  async init(): Promise<void> {
    await this.storage.init();
  }

  resolveByPath(relativePath: string): ResolvedAsset | null {
    return this.resolver.resolveByPath(relativePath);
  }

  resolveUnitSprite(
    teamOrFaction: 'player' | 'ai' | 'humanity' | 'machines',
    classId: UnitClassKey,
    animation: string
  ): ResolvedAsset | null {
    return this.resolver.resolveUnitSprite(teamOrFaction, classId, animation);
  }

  resolveUnitPortrait(
    teamOrFaction: 'player' | 'ai' | 'humanity' | 'machines',
    classId: UnitClassKey,
    variant: PortraitVariant = 'bust'
  ): ResolvedAsset | null {
    return this.resolver.resolveUnitPortrait(teamOrFaction, classId, variant);
  }

  getImageSync(resolved: ResolvedAsset | null | undefined): HTMLImageElement | null {
    return this.loader.getLoadedImageSync(resolved);
  }

  async loadImage(resolved: ResolvedAsset | null | undefined): Promise<HTMLImageElement | null> {
    return this.loader.loadImage(resolved);
  }

  async preloadScreen(screen: ScreenPreloadTarget): Promise<void> {
    return this.loader.preloadScreen(screen);
  }

  async preloadMatchUnits(
    units: Array<{ team: 'player' | 'ai' | 'humanity' | 'machines'; classId: UnitClassKey }>,
    animations?: string[]
  ): Promise<void> {
    return this.loader.preloadMatchUnits(units, animations);
  }

  dispose(): void {
    this.unsubStorage?.();
    this.cache.clear();
    this.listeners.clear();
  }
}

export const assetManager = new AssetManager();
