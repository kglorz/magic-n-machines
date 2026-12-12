import type { BattleSnapshot } from '../engine/types';
import { COMBAT_RULES_VERSION } from '../engine/classes';
import { BATTLEFIELD_CONFIG } from '../engine/hex';
import { supportsCombatPolicy, type CombatPolicyIdentity } from '../engine/combat/controllerPolicy';

export function canReplayBattle(record?: {
  battlefieldVersion?: number;
  rulesVersion?: number;
  combatPolicy?: CombatPolicyIdentity;
} | null): boolean {
  return record?.battlefieldVersion === BATTLEFIELD_CONFIG.version && record.rulesVersion === COMBAT_RULES_VERSION &&
    supportsCombatPolicy(record.combatPolicy);
}

export function getPlaybackEndIndex(snapshots: readonly BattleSnapshot[], reducedMotion: boolean): number {
  const lastIndex = snapshots.length - 1;
  if (lastIndex < 0 || reducedMotion) return lastIndex;
  // Finish terminal super visuals while keeping the final combat state on screen.
  const effects = snapshots[lastIndex].effects;
  const remainingFrames = Math.max(0, ...effects.map((effect) =>
    effect.shadowSlash || effect.type === 'cone_rays' ? effect.ttlTicks - 1 : 0));
  return lastIndex + remainingFrames;
}

export function getPlaybackSnapshot(snapshots: readonly BattleSnapshot[], frameIndex: number): BattleSnapshot | null {
  const lastIndex = snapshots.length - 1;
  const snapshot = snapshots[Math.min(frameIndex, lastIndex)];
  if (!snapshot || frameIndex <= lastIndex) return snapshot ?? null;

  const framesAfterCombat = frameIndex - lastIndex;
  const effects = snapshot.effects
    .filter((effect) => effect.ttlTicks > framesAfterCombat)
    .map((effect) => ({ ...effect, ttlTicks: effect.ttlTicks - framesAfterCombat }));
  return { ...snapshot, effects };
}
