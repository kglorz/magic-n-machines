import type { BattleSnapshot } from '../engine/types';

export function getPlaybackEndIndex(snapshots: readonly BattleSnapshot[], reducedMotion: boolean): number {
  const lastIndex = snapshots.length - 1;
  if (lastIndex < 0 || reducedMotion) return lastIndex;
  // Keep the final combat state on screen until any terminal Shadow Slash materializes.
  const effects = snapshots[lastIndex].effects;
  const remainingFrames = Math.max(0, ...effects.map((effect) => effect.shadowSlash ? effect.ttlTicks - 1 : 0));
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
