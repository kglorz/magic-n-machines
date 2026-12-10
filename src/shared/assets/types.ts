export type Direction8 = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

export const DEFAULT_DIRECTION_ORDER: readonly Direction8[] = [
  'N',
  'NE',
  'E',
  'SE',
  'S',
  'SW',
  'W',
  'NW',
] as const;

export type AssetSourceType = 'storage' | 'bundled';

export type AssetFaction = 'humanity' | 'machines' | 'npc';

export type UnitClassKey = 'knight' | 'barbarian' | 'assassin' | 'archer' | 'mage';

export type UnitAnimationName =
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

export type PortraitVariant = 'icon' | 'bust' | 'full_body';

export type AssetCategory =
  | 'branding'
  | 'factions'
  | 'units'
  | 'combat'
  | 'battlefield'
  | 'world'
  | 'story'
  | 'ui'
  | 'audio'
  | 'fonts'
  | 'placeholders';

export interface AssetAnchor {
  x: number;
  y: number;
}

export interface SpriteFrameRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SpriteSheetAssetMetadata {
  width: number;
  height: number;
  rows: number;
  columns: number;
  framesPerDirection: number;
  frameWidth: number;
  frameHeight: number;
  directions: Direction8[];
  directionOrder: Direction8[];
  fps: number;
  loop: boolean;
  anchor: AssetAnchor;
  padding: number;
  spacing: number;
  frameRects?: SpriteFrameRect[];
  anchorMode?: 'caster' | 'target';
  spreadTier?: number;
  effectKind?: string;
}

export interface StaticAtlasMetadata {
  columns: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  padding: number;
  spacing: number;
  content?: SpriteFrameRect;
}

export interface StaticImageMetadata {
  width: number;
  height: number;
  rows?: number;
  columns?: number;
  anchor?: AssetAnchor;
  atlas?: StaticAtlasMetadata;
}

export type BattlefieldAssetName =
  | 'castle_grounds'
  | 'robot_crash_site'
  | 'ashen_clearing'
  | 'hex_overlays'
  | 'castle_keep_pieces'
  | 'robot_crash_pieces'
  | 'time_portal_dormant'
  | 'time_portal_active'
  | 'time_portal_activating'
  | 'time_portal_him_eyes';

export interface UnitAssetFolderSpec {
  classId: UnitClassKey;
  faction: 'humanity' | 'machines';
  engineUnitId: string;
  folderName: string;
  relativeDir: string;
  displayName: string;
}

export const UNIT_ASSET_FOLDERS: Record<
  'humanity' | 'machines',
  Record<UnitClassKey, UnitAssetFolderSpec>
> = {
  humanity: {
    knight: {
      classId: 'knight',
      faction: 'humanity',
      engineUnitId: 'knight',
      folderName: 'knight',
      relativeDir: 'units/humanity/knight',
      displayName: 'Knight',
    },
    barbarian: {
      classId: 'barbarian',
      faction: 'humanity',
      engineUnitId: 'barbarian',
      folderName: 'barbarian',
      relativeDir: 'units/humanity/barbarian',
      displayName: 'Barbarian',
    },
    assassin: {
      classId: 'assassin',
      faction: 'humanity',
      engineUnitId: 'assassin',
      folderName: 'assassin',
      relativeDir: 'units/humanity/assassin',
      displayName: 'Assassin',
    },
    archer: {
      classId: 'archer',
      faction: 'humanity',
      engineUnitId: 'archer',
      folderName: 'archer',
      relativeDir: 'units/humanity/archer',
      displayName: 'Archer',
    },
    mage: {
      classId: 'mage',
      faction: 'humanity',
      engineUnitId: 'mage',
      folderName: 'mage',
      relativeDir: 'units/humanity/mage',
      displayName: 'Mage',
    },
  },
  machines: {
    knight: {
      classId: 'knight',
      faction: 'machines',
      engineUnitId: 'e403',
      folderName: 'E-403',
      relativeDir: 'units/machines/E-403',
      displayName: 'E-403',
    },
    barbarian: {
      classId: 'barbarian',
      faction: 'machines',
      engineUnitId: 'rzr',
      folderName: 'rzr',
      relativeDir: 'units/machines/rzr',
      displayName: 'rzr',
    },
    assassin: {
      classId: 'assassin',
      faction: 'machines',
      engineUnitId: 'exe',
      folderName: '.exe',
      relativeDir: 'units/machines/.exe',
      displayName: '.exe',
    },
    archer: {
      classId: 'archer',
      faction: 'machines',
      engineUnitId: 'strider',
      folderName: 'eq_eq_gt',
      relativeDir: 'units/machines/eq_eq_gt',
      displayName: '==>',
    },
    mage: {
      classId: 'mage',
      faction: 'machines',
      engineUnitId: 'z4p',
      folderName: 'Z4P',
      relativeDir: 'units/machines/Z4P',
      displayName: 'Z4P',
    },
  },
};

export const UNIT_ASSET_BY_ENGINE_ID: Record<string, UnitAssetFolderSpec> = Object.fromEntries(
  (['humanity', 'machines'] as const).flatMap((faction) =>
    (Object.values(UNIT_ASSET_FOLDERS[faction]) as UnitAssetFolderSpec[]).map((spec) => [
      spec.engineUnitId,
      spec,
    ])
  )
);

export interface UnitManifestJson {
  schemaVersion: number;
  unitId: string;
  classId: string;
  faction: AssetFaction;
  displayName: string;
  folder: string;
  defaultFps: number;
  cellWidth: number;
  cellHeight: number;
  directionOrder: Direction8[];
  portraits: Record<
    PortraitVariant,
    { file: string; width: number; height: number }
  >;
  animations: Record<string, { file: string } & SpriteSheetAssetMetadata>;
}

export interface StoredAssetRecord {
  id: string;
  relativePath: string;
  category: AssetCategory;
  mimeType: string;
  width: number;
  height: number;
  updatedAt: number;
  metadata?: Partial<SpriteSheetAssetMetadata>;
  approved?: boolean;
}

export interface AssetRegistryEntry {
  id: string;
  relativePath: string;
  category: AssetCategory;
  source: AssetSourceType;
  url: string;
  metadata?: SpriteSheetAssetMetadata | StaticImageMetadata;
  updatedAt?: number;
}

export interface ResolvedAsset {
  id: string;
  relativePath: string;
  source: AssetSourceType;
  url: string;
  category: AssetCategory;
  metadata?: SpriteSheetAssetMetadata;
  staticMetadata?: StaticImageMetadata;
  usedFallback?: boolean;
  requestedAnimation?: string;
  resolvedAnimation?: string;
}

export interface AbilityVisualMapping {
  projectileId?: string;
  basicAttackEffectId?: string;
  passiveEffectIds?: { tier1: string; tier2: string };
  superEffectIds?: { tier1: string; tier3: string };
  calloutKind?: 'taunted' | 'angry';
  statusKind?: 'frozen' | 'paralyzed' | 'stunned';
}

export const ABILITY_ASSET_REGISTRY: Record<
  'humanity' | 'machines',
  Record<UnitClassKey, AbilityVisualMapping>
> = {
  humanity: {
    knight: { calloutKind: 'taunted' },
    barbarian: {
      calloutKind: 'angry',
      superEffectIds: { tier1: 'whirlwind_cleave', tier3: 'whirlwind_cleave' },
      statusKind: 'stunned',
    },
    assassin: {
      superEffectIds: { tier1: 'shadow_x_slash', tier3: 'shadow_x_slash' },
    },
    archer: {
      projectileId: 'archer_arrow',
      superEffectIds: { tier1: 'archer_lightning_volley', tier3: 'archer_lightning_volley_t3' },
    },
    mage: {
      projectileId: 'fire_bolt',
      passiveEffectIds: { tier1: 'fireball_cascade_t1', tier2: 'fireball_cascade_t2' },
      superEffectIds: { tier1: 'glacier_nova_t1', tier3: 'glacier_nova_t3' },
      statusKind: 'frozen',
    },
  },
  machines: {
    knight: { calloutKind: 'taunted' },
    barbarian: {
      calloutKind: 'angry',
      superEffectIds: { tier1: 'core_split_saw', tier3: 'core_split_saw' },
      statusKind: 'stunned',
    },
    assassin: {
      superEffectIds: { tier1: 'exe_cyber_slash', tier3: 'exe_cyber_slash' },
    },
    archer: {
      projectileId: 'plasma_laser',
      superEffectIds: { tier1: 'strider_plasma_volley', tier3: 'strider_plasma_volley_t3' },
    },
    mage: {
      projectileId: 'lightning_bolt',
      passiveEffectIds: { tier1: 'z4p_chain_lightning', tier2: 'z4p_chain_lightning_t2' },
      superEffectIds: { tier1: 'z4p_thunder_signal', tier3: 'z4p_thunder_signal_t3' },
      statusKind: 'paralyzed',
    },
  },
};

export function inferCategoryFromPath(relativePath: string): AssetCategory {
  const clean = relativePath.replace(/^\/+/, '');
  const seg = clean.split('/')[0];
  switch (seg) {
    case 'branding':
    case 'factions':
    case 'units':
    case 'combat':
    case 'battlefield':
    case 'world':
    case 'story':
    case 'ui':
    case 'audio':
    case 'fonts':
    case 'placeholders':
      return seg;
    case 'battlefields':
      return 'battlefield';
    default:
      return 'placeholders';
  }
}

export function normalizeRelativeAssetPath(input: string): string {
  return input
    .replace(/^(\.\.\/)+assets\//, '')
    .replace(/^\/?src\/assets\//, '')
    .replace(/^assets\//, '')
    .replace(/^\/+/, '');
}
