import type { Team } from '../types';

export const TACTICAL_POLICY_VERSION = 1;
export const TACTICAL_PROFILE_SCHEMA = 3;

export type CombatController = 'advanced' | 'basic' | 'legacy';
export type CombatControllers = Readonly<Record<Team, CombatController>>;

export interface CombatPolicyIdentity {
  controllers: CombatControllers;
  tacticalPolicyVersion: number;
}

export const CAMPAIGN_CONTROLLERS: CombatControllers = { player: 'advanced', ai: 'advanced' };
export const LEGACY_CONTROLLERS: CombatControllers = { player: 'legacy', ai: 'legacy' };

export function combatPolicyIdentity(controllers: CombatControllers): CombatPolicyIdentity {
  return { controllers, tacticalPolicyVersion: TACTICAL_POLICY_VERSION };
}

export function replayControllers(policy?: CombatPolicyIdentity): CombatControllers {
  return policy && supportsCombatPolicy(policy) ? policy.controllers : LEGACY_CONTROLLERS;
}

export function supportsCombatPolicy(policy: CombatPolicyIdentity | undefined): boolean {
  if (!policy) return true;
  const known = (controller?: CombatController) => controller === 'basic' || controller === 'advanced' || controller === 'legacy';
  return policy.tacticalPolicyVersion === TACTICAL_POLICY_VERSION &&
    known(policy.controllers?.player) && known(policy.controllers?.ai);
}
