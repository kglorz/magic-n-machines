import type { AssetCache } from './AssetCache';
import type { AssetRegistry } from './AssetRegistry';
import type { AssetResolver } from './AssetResolver';
import type { AssetStorage } from './AssetStorage';
import {
  UNIT_ASSET_FOLDERS,
  type PortraitVariant,
  type ResolvedAsset,
  type UnitClassKey,
} from './types';

export type ScreenPreloadTarget = 'TITLE' | 'PLAN' | 'BATTLE' | 'ALL';

export const BATTLEFIELD_PRELOAD_ASSETS = [
  'castle_grounds',
  'robot_crash_site',
  'ashen_clearing',
  'hex_overlays',
  'castle_keep_pieces',
  'robot_crash_pieces',
  'time_portal_dormant',
  'time_portal_active',
  'time_portal_activating',
  'time_portal_him_eyes',
] as const;

export class AssetLoader {
  private storageInitDone = false;

  constructor(
    private readonly storage: AssetStorage,
    private readonly cache: AssetCache,
    private readonly registry: AssetRegistry,
    private readonly resolver: AssetResolver,
    private readonly onImageLoaded?: () => void
  ) {}

  private cacheKey(resolved: ResolvedAsset): string {
    return `${resolved.source}:${resolved.relativePath}:${resolved.url}`;
  }

  getLoadedImageSync(resolved: ResolvedAsset | null | undefined): HTMLImageElement | null {
    if (!resolved) return null;
    const key = this.cacheKey(resolved);
    const cached = this.cache.getImage(key);
    if (cached && cached.complete && cached.naturalWidth > 0) {
      return cached;
    }
    return null;
  }

  async loadImage(resolved: ResolvedAsset | null | undefined): Promise<HTMLImageElement | null> {
    if (!resolved || typeof Image === 'undefined') return null;

    if (!this.storageInitDone) {
      this.storageInitDone = true;
      await this.storage.init();
      // Re-resolve in case persistent IndexedDB loaded an override
      const refreshed = this.resolver.resolveByPath(resolved.relativePath);
      if (refreshed) {
        resolved = refreshed;
      }
    }

    const key = this.cacheKey(resolved);
    const existing = this.cache.getImage(key);
    if (existing && existing.complete && existing.naturalWidth > 0) {
      return existing;
    }

    const pending = this.cache.getInFlight(key);
    if (pending) return pending;

    const promise = new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        this.cache.clearInFlight(key);
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          this.cache.setImage(key, img);
          this.onImageLoaded?.();
          resolve(img);
        } else {
          this.cache.markFailed(key);
          resolve(null);
        }
      };
      img.onerror = () => {
        this.cache.clearInFlight(key);
        this.cache.markFailed(key);
        resolve(null);
      };
      img.src = resolved!.url;
    });

    this.cache.setInFlight(key, promise);
    return promise;
  }

  async preloadUnit(
    faction: 'humanity' | 'machines',
    classId: UnitClassKey,
    animations: string[] = ['idle', 'move', 'attack', 'hit', 'death', 'passive', 'super', 'lift', 'float', 'drop'],
    portraitVariants: PortraitVariant[] = ['icon', 'bust', 'full_body']
  ): Promise<void> {
    const tasks: Array<Promise<HTMLImageElement | null>> = [];
    for (const anim of animations) {
      const res = this.resolver.resolveUnitSprite(faction, classId, anim);
      if (res) tasks.push(this.loadImage(res));
    }
    for (const variant of portraitVariants) {
      const res = this.resolver.resolveUnitPortrait(faction, classId, variant);
      if (res) tasks.push(this.loadImage(res));
    }
    await Promise.all(tasks);
  }

  async preloadMatchUnits(
    units: Array<{ team: 'player' | 'ai' | 'humanity' | 'machines'; classId: UnitClassKey }>,
    animations?: string[]
  ): Promise<void> {
    await this.storage.init();
    const seen = new Set<string>();
    const tasks: Array<Promise<void>> = [];
    for (const u of units) {
      const faction =
        u.team === 'humanity' || u.team === 'machines'
          ? u.team
          : u.team === 'player'
            ? 'humanity'
            : 'machines';
      const key = `${faction}:${u.classId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      tasks.push(this.preloadUnit(faction, u.classId, animations));
    }
    await Promise.all(tasks);
  }

  async preloadScreen(screen: ScreenPreloadTarget): Promise<void> {
    await this.storage.init();
    const tasks: Array<Promise<unknown>> = [];

    if (screen === 'TITLE' || screen === 'ALL') {
      for (const name of [
        'title_logo',
        'title_logo_magic',
        'title_logo_machines',
        'split_logo',
        'him_logo',
      ] as const) {
        const res = this.resolver.resolveBranding(name);
        if (res) tasks.push(this.loadImage(res));
      }
      for (const faction of ['humanity', 'machines'] as const) {
        const emblem = this.resolver.resolveFactionEmblem(faction);
        if (emblem) tasks.push(this.loadImage(emblem));
      }
      for (const uiName of ['icons', 'synergy_humanity', 'synergy_machines'] as const) {
        const res = this.resolver.resolveUi(uiName);
        if (res) tasks.push(this.loadImage(res));
      }
      for (const cls of Object.keys(UNIT_ASSET_FOLDERS.humanity) as UnitClassKey[]) {
        tasks.push(this.preloadUnit('humanity', cls, ['idle', 'victory'], ['bust', 'full_body']));
      }
      for (const cls of Object.keys(UNIT_ASSET_FOLDERS.machines) as UnitClassKey[]) {
        tasks.push(this.preloadUnit('machines', cls, ['idle', 'victory'], ['icon', 'bust']));
      }
    }

    if (screen === 'PLAN' || screen === 'ALL') {
      for (const name of ['split_logo', 'him_logo'] as const) {
        const res = this.resolver.resolveBranding(name);
        if (res) tasks.push(this.loadImage(res));
      }
      for (const faction of ['humanity', 'machines'] as const) {
        const emblem = this.resolver.resolveFactionEmblem(faction);
        if (emblem) tasks.push(this.loadImage(emblem));
        for (const cls of Object.keys(UNIT_ASSET_FOLDERS[faction]) as UnitClassKey[]) {
          tasks.push(this.preloadUnit(faction, cls, ['idle', 'victory', 'lift', 'float', 'drop'], ['icon', 'bust', 'full_body']));
        }
      }
      for (const uiName of ['icons', 'synergy_humanity', 'synergy_machines'] as const) {
        const res = this.resolver.resolveUi(uiName);
        if (res) tasks.push(this.loadImage(res));
      }
      for (const bf of BATTLEFIELD_PRELOAD_ASSETS) {
        const res = this.resolver.resolveBattlefield(bf);
        if (res) tasks.push(this.loadImage(res));
      }
    }

    if (screen === 'BATTLE' || screen === 'ALL') {
      for (const name of ['split_logo', 'him_logo'] as const) {
        const res = this.resolver.resolveBranding(name);
        if (res) tasks.push(this.loadImage(res));
      }
      for (const faction of ['humanity', 'machines'] as const) {
        const emblem = this.resolver.resolveFactionEmblem(faction);
        if (emblem) tasks.push(this.loadImage(emblem));
      }
      for (const uiName of ['icons', 'synergy_humanity', 'synergy_machines'] as const) {
        const res = this.resolver.resolveUi(uiName);
        if (res) tasks.push(this.loadImage(res));
      }
      for (const bf of BATTLEFIELD_PRELOAD_ASSETS) {
        const res = this.resolver.resolveBattlefield(bf);
        if (res) tasks.push(this.loadImage(res));
      }
      for (const faction of ['humanity', 'machines'] as const) {
        for (const cls of Object.keys(UNIT_ASSET_FOLDERS[faction]) as UnitClassKey[]) {
          tasks.push(
            this.preloadUnit(faction, cls, ['idle', 'move', 'attack', 'hit', 'death', 'passive', 'super', 'victory'], ['icon', 'bust'])
          );
        }
      }
      for (const proj of ['archer_arrow', 'fire_bolt', 'plasma_laser', 'lightning_bolt'] as const) {
        for (const st of ['launch', 'flight', 'impact', 'deflect'] as const) {
          const res = this.resolver.resolveCombatProjectile(proj, st);
          if (res) tasks.push(this.loadImage(res));
        }
      }
      for (const eff of [
        'whirlwind_cleave',
        'core_split_saw',
        'fireball_cascade_t1',
        'fireball_cascade_t2',
        'glacier_nova_t1',
        'glacier_nova_t3',
        'shadow_x_slash',
        'exe_cyber_slash',
        'archer_lightning_volley',
        'archer_lightning_volley_t3',
        'strider_plasma_volley',
        'strider_plasma_volley_t3',
        'z4p_chain_lightning',
        'z4p_chain_lightning_t2',
        'z4p_thunder_signal',
        'z4p_thunder_signal_t3',
      ]) {
        const res = this.resolver.resolveCombatEffect(eff);
        if (res) tasks.push(this.loadImage(res));
      }
      for (const status of ['frozen', 'paralyzed', 'stunned'] as const) {
        for (const layer of ['combined', 'bg', 'fg'] as const) {
          const res = this.resolver.resolveCombatStatus(status, layer);
          if (res) tasks.push(this.loadImage(res));
        }
      }
      for (const co of ['taunted', 'angry'] as const) {
        const res = this.resolver.resolveCombatCallout(co);
        if (res) tasks.push(this.loadImage(res));
      }
    }

    await Promise.all(tasks);
  }
}
