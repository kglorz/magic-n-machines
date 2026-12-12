import { clonePSOProfile } from '../classes';
import type { ClassPSOProfile, PlacedUnit, PSOWeights, UnitClassId } from '../types';

const PARAM_KEYS: Record<UnitClassId, readonly (keyof PSOWeights)[]> = {
  knight: ['w_allyProtection', 'w_engagement', 'p_shield'],
  barbarian: ['w_cluster', 'w_nearest', 'p_cleave'],
  assassin: ['w_execute', 'w_backline', 'p_shadowSlash'],
  archer: ['w_effectiveDamage', 'd_kite', 'p_volley'],
  mage: ['w_splash', 'd_kite', 'p_freeze'],
};

export function getDeployedClasses(formation: readonly PlacedUnit[]): UnitClassId[] {
  return Array.from(new Set(formation.map((u) => u.classId))).sort();
}

export function clamp01(x: number | undefined): number {
  return Math.max(0, Math.min(1, typeof x === 'number' && Number.isFinite(x) ? x : 0.5));
}

function keysFor(cls: UnitClassId, profile: ClassPSOProfile): readonly (keyof PSOWeights)[] {
  return cls === 'knight' || profile.schemaVersion === 2 ? PARAM_KEYS[cls] : [...PARAM_KEYS[cls], 'w_assistance'];
}

export function vectorToProfile(vec: number[], classes: UnitClassId[], base: ClassPSOProfile): ClassPSOProfile {
  const profile = clonePSOProfile(base, base.schemaVersion);
  let offset = 0;
  for (const cls of classes) {
    const values: PSOWeights = {};
    for (const key of keysFor(cls, profile)) values[key] = clamp01(vec[offset++]);
    profile[cls] = values;
  }
  return profile;
}

export function profileToVector(profile: ClassPSOProfile, classes: UnitClassId[]): number[] {
  return classes.flatMap((cls) => keysFor(cls, profile).map((key) => clamp01(profile[cls][key])));
}

export function profileKey(profile: ClassPSOProfile, classes: UnitClassId[]): string {
  return classes.map((cls) => keysFor(cls, profile).map((key) => clamp01(profile[cls][key]).toFixed(3)).join(',')).join('|');
}

export function addToProfile(base: ClassPSOProfile, classes: UnitClassId[], delta: number[]): ClassPSOProfile {
  const vec = profileToVector(base, classes).map((value, i) => clamp01(value + delta[i]));
  return vectorToProfile(vec, classes, base);
}

export function alternativeProfile(base: ClassPSOProfile, classes: UnitClassId[], variant: number): ClassPSOProfile {
  const values = profileToVector(base, classes).map((value, i) => {
    const phase = (i + variant) % 3;
    return clamp01(phase === 0 ? Math.max(value, 0.8) : phase === 1 ? Math.min(value, 0.25) : 0.5);
  });
  return vectorToProfile(values, classes, base);
}
