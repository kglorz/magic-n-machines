import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_DIRECTION_ORDER, UNIT_ASSET_FOLDERS, type Direction8, type UnitClassKey } from '../../src/shared/assets/types';

export const PROJECT_ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const WORKSPACE = fileURLToPath(new URL('./workspace/', import.meta.url));
export const STYLE_GUIDE = readFileSync(new URL('./style/STYLE_GUIDE.md', import.meta.url), 'utf8');
export const CATEGORIES = ['character', 'animation', 'effect', 'environment', 'interface'] as const;
export const ANIMATIONS = ['idle', 'move', 'attack', 'hit', 'death', 'passive', 'super', 'lift', 'float', 'drop', 'level_up', 'victory', 'sit'] as const;

type Faction = keyof typeof UNIT_ASSET_FOLDERS;
export type Category = typeof CATEGORIES[number];
export type Animation = typeof ANIMATIONS[number];

export interface SpriteLayout {
  columns: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  directionOrder: Direction8[];
  anchor: { x: number; y: number };
  fps: number;
  loop: boolean;
}

export interface Processing {
  sourcePadding: number;
  sourceSpacing: number;
  sourceDirectionOrder?: Direction8[];
  alphaThreshold: number | null;
  resize: 'nearest' | 'majority';
  background?: { color: string; tolerance: number };
  alignFeet: boolean;
  requireTransparency: boolean;
}

export interface ForgeRequest {
  id: string;
  category: Category;
  faction?: Faction;
  classId?: UnitClassKey;
  animation?: Animation;
  appearance: string;
  instructions: string;
  references: string[];
  provider: { kind: 'gemini'; model: string; aspectRatio?: string; imageSize?: string };
  layout: SpriteLayout;
  processing: Processing;
  target?: { portrait: 'full_body' | 'icon' | 'bust' } | { manifest: string; key: string };
}

function object(value: unknown, name: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${name} must be an object.`);
  return value as Record<string, unknown>;
}

function text(value: unknown, name: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${name} must be a nonempty string.`);
  return value.trim();
}

function choice<T>(value: unknown, choices: readonly T[], name: string): T {
  if (!choices.includes(value as T)) throw new Error(`${name} must be one of ${choices.join(', ')}.`);
  return value as T;
}

function integer(value: unknown, min: number, max: number, name: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer from ${min} to ${max}.`);
  }
  return value;
}

function boolean(value: unknown, fallback: boolean, name: string): boolean {
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') throw new Error(`${name} must be true or false.`);
  return value;
}

function point(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${name} must be a normalized coordinate between 0 and 1.`);
  }
  return value;
}

export function assertSafeId(value: string, name = 'Asset ID'): void {
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(value) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(value)) {
    throw new Error(`${name} must be a filesystem-safe identifier.`);
  }
}

function directions(value: unknown, name: string): Direction8[] {
  if (!Array.isArray(value) || value.length !== 8 || new Set(value).size !== 8) {
    throw new Error(`${name} must list each of the eight directions once.`);
  }
  return value.map((direction) => choice(direction, DEFAULT_DIRECTION_ORDER, name));
}

export function parseRequest(input: unknown): ForgeRequest {
  const data = object(input, 'Request');
  const id = text(data.id, 'id');
  assertSafeId(id);
  const category = choice(data.category, CATEGORIES, 'category');
  const unit = category === 'character' || category === 'animation';
  const isAnimation = category === 'animation';
  const faction = data.faction === undefined ? undefined : choice(data.faction, ['humanity', 'machines'] as const, 'faction');
  const classId = data.classId === undefined ? undefined : choice(data.classId, Object.keys(UNIT_ASSET_FOLDERS.humanity) as UnitClassKey[], 'classId');
  if (isAnimation && (!faction || !classId)) throw new Error('An animation request needs a faction and classId.');
  const animation = isAnimation ? choice(data.animation, ANIMATIONS, 'animation') : undefined;
  const layout = object(data.layout ?? {}, 'layout');
  const anchor = object(layout.anchor ?? { x: 0.5, y: unit ? 0.85 : 0.5 }, 'layout.anchor');
  const order = isAnimation ? directions(layout.directionOrder ?? DEFAULT_DIRECTION_ORDER, 'layout.directionOrder') : [];
  if (isAnimation && !order.every((direction, i) => direction === DEFAULT_DIRECTION_ORDER[i])) {
    throw new Error('Output directionOrder must be N, NE, E, SE, S, SW, W, NW. Set processing.sourceDirectionOrder to reorder source rows.');
  }
  const columns = integer(layout.columns ?? (isAnimation ? 8 : 1), 1, 64, 'layout.columns');
  const rows = integer(layout.rows ?? (isAnimation ? 8 : 1), 1, 64, 'layout.rows');
  if ((isAnimation && rows !== 8) || (category === 'character' && (rows !== 1 || columns !== 1))) {
    throw new Error('Animation sheets need eight direction rows. Character portraits need one cell.');
  }
  const processing = object(data.processing ?? {}, 'processing');
  if (processing.sourceDirectionOrder !== undefined && !isAnimation) {
    throw new Error('Source direction ordering only applies to character animation sheets.');
  }
  const background = processing.background === undefined ? undefined : object(processing.background, 'processing.background');
  const color = background && text(background.color, 'processing.background.color');
  if (color && !/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Background color must be #RRGGBB.');
  const provider = object(data.provider ?? {}, 'provider');
  const target = data.target === undefined ? undefined : object(data.target, 'target');
  const portrait = target?.portrait;
  if (portrait !== undefined && (category !== 'character' || !faction || !classId)) {
    throw new Error('Registering a portrait requires a character request with a known faction and classId.');
  }
  if (target?.manifest !== undefined && unit) throw new Error('Unit destinations come from the game registry.');
  if (data.references !== undefined && !Array.isArray(data.references)) throw new Error('references must be a list of manifest IDs.');

  return {
    id, category, faction, classId, animation,
    appearance: unit ? text(data.appearance, 'appearance') : typeof data.appearance === 'string' ? data.appearance.trim() : '',
    instructions: data.instructions === undefined || data.instructions === '' ? '' : text(data.instructions, 'instructions'),
    references: (data.references as unknown[] | undefined ?? []).map((ref) => text(ref, 'reference ID')),
    provider: {
      kind: choice(provider.kind ?? 'gemini', ['gemini'] as const, 'provider.kind'),
      model: text(provider.model ?? 'gemini-2.5-flash-image', 'provider.model'),
      aspectRatio: provider.aspectRatio === undefined ? undefined : text(provider.aspectRatio, 'provider.aspectRatio'),
      imageSize: provider.imageSize === undefined ? undefined : text(provider.imageSize, 'provider.imageSize'),
    },
    layout: {
      columns, rows, directionOrder: order,
      frameWidth: integer(layout.frameWidth ?? 100, 1, 2048, 'layout.frameWidth'),
      frameHeight: integer(layout.frameHeight ?? 100, 1, 2048, 'layout.frameHeight'),
      anchor: { x: point(anchor.x, 'layout.anchor.x'), y: point(anchor.y, 'layout.anchor.y') },
      fps: integer(layout.fps ?? 8, 1, 120, 'layout.fps'),
      loop: boolean(layout.loop, !!animation && ['idle', 'float', 'passive', 'victory', 'sit'].includes(animation), 'layout.loop'),
    },
    processing: {
      sourcePadding: integer(processing.sourcePadding ?? 0, 0, 4096, 'processing.sourcePadding'),
      sourceSpacing: integer(processing.sourceSpacing ?? 0, 0, 4096, 'processing.sourceSpacing'),
      sourceDirectionOrder: processing.sourceDirectionOrder === undefined ? undefined : directions(processing.sourceDirectionOrder, 'processing.sourceDirectionOrder'),
      alphaThreshold: processing.alphaThreshold === null ? null : integer(processing.alphaThreshold ?? 128, 1, 255, 'processing.alphaThreshold'),
      resize: choice(processing.resize ?? 'nearest', ['nearest', 'majority'] as const, 'processing.resize'),
      background: background && { color: color!, tolerance: integer(background.tolerance ?? 0, 0, 255, 'processing.background.tolerance') },
      alignFeet: boolean(processing.alignFeet, false, 'processing.alignFeet'),
      requireTransparency: boolean(processing.requireTransparency, unit, 'processing.requireTransparency'),
    },
    target: portrait !== undefined ? { portrait: choice(portrait, ['full_body', 'icon', 'bust'] as const, 'target.portrait') }
      : target ? { manifest: text(target.manifest, 'target.manifest'), key: text(target.key, 'target.key') } : undefined,
  };
}
