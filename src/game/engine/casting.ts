import type { UnitClassId } from './types';

export type AbilityCastId =
  | 'knight_passive_taunt'
  | 'knight_super_aegis'
  | 'barbarian_passive_frenzy'
  | 'barbarian_super_cleave'
  | 'assassin_passive_stealth'
  | 'assassin_super_shadow_slash'
  | 'archer_passive_ramp'
  | 'archer_super_barrage'
  | 'mage_passive_splash'
  | 'mage_super_nova';

export type AbilityCastKind = 'passive' | 'super';

export type AbilityCastPhase = 'windup' | 'release' | 'recovery';

export interface AbilityCastConfig {
  id: AbilityCastId;
  classId: UnitClassId;
  kind: AbilityCastKind;
  locksMovement: boolean;
  locksBasicAttack: boolean;
  windupMs: number;
  releaseMs: number;
  recoveryMs: number;
  movementLockDurationMs: number;
}

export const DEFAULT_SIM_TICK_MS = 50;

export const ABILITY_CAST_CONFIGS: Readonly<Record<AbilityCastId, AbilityCastConfig>> = {
  knight_passive_taunt: {
    id: 'knight_passive_taunt',
    classId: 'knight',
    kind: 'passive',
    locksMovement: true,
    locksBasicAttack: false,
    windupMs: 50,
    releaseMs: 100,
    recoveryMs: 100,
    movementLockDurationMs: 250,
  },
  knight_super_aegis: {
    id: 'knight_super_aegis',
    classId: 'knight',
    kind: 'super',
    locksMovement: true,
    locksBasicAttack: true,
    windupMs: 100,
    releaseMs: 150,
    recoveryMs: 150,
    movementLockDurationMs: 400,
  },
  barbarian_passive_frenzy: {
    id: 'barbarian_passive_frenzy',
    classId: 'barbarian',
    kind: 'passive',
    locksMovement: true,
    locksBasicAttack: false,
    windupMs: 50,
    releaseMs: 150,
    recoveryMs: 100,
    movementLockDurationMs: 300,
  },
  barbarian_super_cleave: {
    id: 'barbarian_super_cleave',
    classId: 'barbarian',
    kind: 'super',
    locksMovement: true,
    locksBasicAttack: true,
    windupMs: 150,
    releaseMs: 200,
    recoveryMs: 150,
    movementLockDurationMs: 500,
  },
  assassin_passive_stealth: {
    id: 'assassin_passive_stealth',
    classId: 'assassin',
    kind: 'passive',
    locksMovement: false,
    locksBasicAttack: false,
    windupMs: 0,
    releaseMs: 0,
    recoveryMs: 0,
    movementLockDurationMs: 0,
  },
  assassin_super_shadow_slash: {
    id: 'assassin_super_shadow_slash',
    classId: 'assassin',
    kind: 'super',
    locksMovement: false,
    locksBasicAttack: false,
    windupMs: 0,
    releaseMs: 0,
    recoveryMs: 0,
    movementLockDurationMs: 0,
  },
  archer_passive_ramp: {
    id: 'archer_passive_ramp',
    classId: 'archer',
    kind: 'passive',
    locksMovement: false,
    locksBasicAttack: false,
    windupMs: 0,
    releaseMs: 0,
    recoveryMs: 0,
    movementLockDurationMs: 0,
  },
  archer_super_barrage: {
    id: 'archer_super_barrage',
    classId: 'archer',
    kind: 'super',
    locksMovement: true,
    locksBasicAttack: true,
    windupMs: 150,
    releaseMs: 150,
    recoveryMs: 150,
    movementLockDurationMs: 450,
  },
  mage_passive_splash: {
    id: 'mage_passive_splash',
    classId: 'mage',
    kind: 'passive',
    locksMovement: false,
    locksBasicAttack: false,
    windupMs: 0,
    releaseMs: 0,
    recoveryMs: 0,
    movementLockDurationMs: 0,
  },
  mage_super_nova: {
    id: 'mage_super_nova',
    classId: 'mage',
    kind: 'super',
    locksMovement: true,
    locksBasicAttack: true,
    windupMs: 200,
    releaseMs: 250,
    recoveryMs: 150,
    movementLockDurationMs: 600,
  },
};

const CLASS_ABILITY_CAST_ID_MAP: Readonly<Record<UnitClassId, Readonly<Record<AbilityCastKind, AbilityCastId>>>> = {
  knight: {
    passive: 'knight_passive_taunt',
    super: 'knight_super_aegis',
  },
  barbarian: {
    passive: 'barbarian_passive_frenzy',
    super: 'barbarian_super_cleave',
  },
  assassin: {
    passive: 'assassin_passive_stealth',
    super: 'assassin_super_shadow_slash',
  },
  archer: {
    passive: 'archer_passive_ramp',
    super: 'archer_super_barrage',
  },
  mage: {
    passive: 'mage_passive_splash',
    super: 'mage_super_nova',
  },
};

export function getAbilityCastConfig(abilityId: AbilityCastId): AbilityCastConfig {
  return ABILITY_CAST_CONFIGS[abilityId];
}

export function getClassAbilityCastId(classId: UnitClassId, kind: AbilityCastKind): AbilityCastId {
  return CLASS_ABILITY_CAST_ID_MAP[classId][kind];
}

export function getClassAbilityCastConfig(classId: UnitClassId, kind: AbilityCastKind): AbilityCastConfig {
  return ABILITY_CAST_CONFIGS[CLASS_ABILITY_CAST_ID_MAP[classId][kind]];
}

export function msToCastTicks(durationMs: number, tickMs = DEFAULT_SIM_TICK_MS): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 0;
  return Math.max(1, Math.round(durationMs / Math.max(1, tickMs)));
}

export function resolveCastPhase(config: AbilityCastConfig, elapsedMs: number): AbilityCastPhase {
  if (elapsedMs < config.windupMs) return 'windup';
  if (elapsedMs < config.windupMs + config.releaseMs) return 'release';
  return 'recovery';
}
