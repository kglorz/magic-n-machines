import { clonePSOProfile, COMBAT_RULES_VERSION, getDefaultPSOProfile, UNIT_CLASS_IDS } from '../classes';
import { CAMPAIGN_CONTROLLERS, TACTICAL_POLICY_VERSION, TACTICAL_PROFILE_SCHEMA, type CombatControllers } from '../combat/controllerPolicy';
import { BATTLEFIELD_CONFIG } from '../hex';
import type { ClassPSOProfile, Team } from '../types';
import { profileToVector } from './tacticalProfile';

export const SHARED_TACTICAL_MEMORY_VERSION = 1;
export const MAX_TACTICAL_ALTERNATIVES = 4;

export interface TacticalApplication {
  enabled: boolean;
  applyTo: Readonly<Record<Team, boolean>>;
}

export const SHARED_TACTICAL_APPLICATION: TacticalApplication = { enabled: true, applyTo: { player: true, ai: true } };

export function sharedBattleInputs(profile: ClassPSOProfile, application: TacticalApplication) {
  const usesProfile = (side: Team) => application.enabled && application.applyTo[side];
  const controllers: CombatControllers = {
    player: usesProfile('player') ? CAMPAIGN_CONTROLLERS.player : 'basic',
    ai: usesProfile('ai') ? CAMPAIGN_CONTROLLERS.ai : 'basic',
  };
  return {
    controllers,
    playerWeights: usesProfile('player') ? profile : getDefaultPSOProfile(),
    aiWeights: usesProfile('ai') ? profile : getDefaultPSOProfile(),
  };
}

export interface SharedTacticalScore {
  samples: number;
  wins: number;
  fitness: number;
  sides: Record<Team, { wins: number; samples: number; fitness: number }>;
  contexts: Record<string, { wins: number; samples: number; fitness: number }>;
}

export interface SharedTacticalValidation {
  status: 'accepted' | 'retained' | 'insufficient' | 'deadline';
  incumbent?: SharedTacticalScore;
  challenger?: SharedTacticalScore;
  milliseconds: number;
  battles: number;
}

export interface SharedTacticalAlternative {
  profile: ClassPSOProfile;
  context: number[];
  uses?: number;
  epoch: number;
  validation: SharedTacticalValidation;
}

export interface SharedTacticalMemory {
  version: number;
  rulesVersion: number;
  battlefieldVersion: number;
  policyVersion: number;
  incumbent: ClassPSOProfile;
  revision: number;
  validatedEpoch: number;
  reviewedEpoch?: number;
  incumbentContext?: number[];
  validation?: SharedTacticalValidation;
  alternatives: SharedTacticalAlternative[];
  migrationCandidates: ClassPSOProfile[];
}

export function tacticalProfileIdentity(profile: ClassPSOProfile): string {
  return profileToVector(profile, [...UNIT_CLASS_IDS]).join(',');
}

export function newSharedTacticalMemory(): SharedTacticalMemory {
  return {
    version: SHARED_TACTICAL_MEMORY_VERSION, rulesVersion: COMBAT_RULES_VERSION,
    battlefieldVersion: BATTLEFIELD_CONFIG.version, policyVersion: TACTICAL_POLICY_VERSION,
    incumbent: getDefaultPSOProfile(), revision: 0, validatedEpoch: 0, alternatives: [], migrationCandidates: [],
  };
}

function usableProfile(value: ClassPSOProfile | undefined): value is ClassPSOProfile {
  return Boolean(value && (value.schemaVersion === undefined || value.schemaVersion === 2 ||
    value.schemaVersion === TACTICAL_PROFILE_SCHEMA) && UNIT_CLASS_IDS.every((cls) => {
    const weights = value[cls];
    return weights && typeof weights === 'object' && Object.values(weights).some((weight) =>
      typeof weight === 'number' && Number.isFinite(weight));
  }));
}

export function recoverSharedTacticalMemory(
  saved: SharedTacticalMemory | undefined, compatibleLegacy: readonly (ClassPSOProfile | undefined)[] = [],
): SharedTacticalMemory {
  const fresh = newSharedTacticalMemory();
  if (saved?.version === fresh.version && saved.rulesVersion === fresh.rulesVersion &&
      saved.battlefieldVersion === fresh.battlefieldVersion && saved.policyVersion === fresh.policyVersion &&
      usableProfile(saved.incumbent)) {
    return {
      ...saved, incumbent: clonePSOProfile(saved.incumbent),
      alternatives: (saved.alternatives ?? []).filter((entry) => usableProfile(entry.profile) &&
        Array.isArray(entry.context) && [7, 24, 40].includes(entry.context.length) && entry.context.every(Number.isFinite) && entry.validation?.status === 'accepted').slice(0, MAX_TACTICAL_ALTERNATIVES),
      migrationCandidates: (saved.migrationCandidates ?? []).filter(usableProfile).map((profile) => clonePSOProfile(profile))
        .slice(0, MAX_TACTICAL_ALTERNATIVES),
    };
  }
  const seen = new Set([tacticalProfileIdentity(fresh.incumbent)]);
  for (const candidate of compatibleLegacy) {
    if (!usableProfile(candidate)) continue;
    const profile = clonePSOProfile(candidate);
    const key = tacticalProfileIdentity(profile);
    if (seen.has(key)) continue;
    seen.add(key);
    fresh.migrationCandidates.push(profile);
  }
  fresh.migrationCandidates = fresh.migrationCandidates.slice(0, MAX_TACTICAL_ALTERNATIVES);
  return fresh;
}
