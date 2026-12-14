import { getArenaLayoutForFaction, resolveTeamAssetFaction } from '../engine/factions';
import { axialToOffset, GRID_COLS } from '../engine/hex';
import type { AxialCoord, BattleSnapshot, PlayerFaction } from '../engine/types';
import type { Cue } from './AudioManager';

export function boardPan({ q, r }: AxialCoord, faction: PlayerFaction = 'magic') {
  const direction = getArenaLayoutForFaction(faction) === 'machines_west' ? -1 : 1;
  return direction * .8 * (2 * axialToOffset(q, r).col / (GRID_COLS - 1) - 1);
}

export interface Playback {
  battle: object;
  frame: BattleSnapshot;
  playing: boolean;
  introDone: boolean;
}

export function battleCues(last: Playback | null, now: Playback, faction: PlayerFaction) {
  const cues: { cue: Cue; pan: number }[] = [];
  const { frame } = now;
  if (!now.playing) return cues;
  const start = !last || last.battle !== now.battle;
  if (start && !now.introDone) cues.push({ cue: 'battle', pan: 0 });
  if (!now.introDone) return cues;
  const opening = !start && !last.introDone && frame.tick === last.frame.tick;
  // Seeks, paused steps and terminal effect tails don't represent new actions.
  if (start || !last.playing || (!opening && frame.tick !== last.frame.tick + 1)) return cues;
  if (frame.isSuddenDeath && !last.frame.isSuddenDeath) cues.push({ cue: 'sudden', pan: 0 });
  const fresh = frame.effects.filter(e => e.ttlTicks === e.maxTtlTicks);
  for (const effect of fresh) {
    const side = resolveTeamAssetFaction(effect.team, faction);
    const pan = boardPan(effect, faction);
    if (effect.type === 'stealth_end') cues.push({ cue: `${side}.decloak`, pan });
    if (effect.type === 'shield_reflect_ripple') cues.push({ cue: `${side}.reflect`, pan });
    if (effect.type === 'retaliation_burst') cues.push({ cue: `${side}.retaliation`, pan });
  }
  const previous = new Map(last.frame.units.map(u => [u.id, u]));
  // The overtime drain reduces HP every tick. Sound a single pulse when
  // anyone crosses a quarter-health boundary, even for a simultaneous wipe.
  if (frame.isSuddenDeath && frame.units.some(u => {
    const prev = previous.get(u.id);
    return prev?.alive && Math.ceil(prev.hp * 4 / u.maxHp) > Math.ceil(u.hp * 4 / u.maxHp);
  })) cues.push({ cue: 'drain', pan: 0 });
  for (const u of frame.units) {
    const prev = previous.get(u.id);
    if (!prev?.alive) continue;
    const key = `${resolveTeamAssetFaction(u.team, faction)}.${u.classId}` as const;
    const pan = boardPan(u, faction);
    const events = fresh.filter(e => e.sourceId === u.id);
    const cast = u.activeCast;
    const entered = cast && (opening || prev.activeCast?.startedTick !== cast.startedTick);
    const teleport = events.some(e => e.type === 'shadow_slash' || e.type === 'teleport');
    const release = teleport || events.some(e =>
      ['barbarian_cleave', 'cone_rays', 'flower_aoe', 'aoe_ring'].includes(e.type));
    const passive = (u.classId === 'assassin' && ((opening && u.vanishTicks > 0) || u.killVanishTicks > prev.killVanishTicks))
      || (u.classId === 'barbarian' && !prev.frenzyTicks && u.frenzyTicks > 0)
      || (u.classId === 'archer' && u.atkSpeedStacks > prev.atkSpeedStacks)
      || events.some(e => e.type === 'taunt_ring' || e.type === 'splash_arc');
    // A stationary cast can start before the area effect, or have no ring for a self shield.
    if ((entered && cast.kind === 'super') || (prev.activeCast?.kind !== 'super' &&
        (release || (u.classId === 'knight' && prev.energy >= u.maxEnergy && u.energy === 0 && u.alive)))) {
      cues.push({ cue: `${key}.super`, pan });
    }
    if ((entered && cast.kind === 'passive') || (passive && prev.activeCast?.kind !== 'passive')) {
      cues.push({ cue: `${key}.passive`, pan });
    }
    if (u.attackCount > prev.attackCount) cues.push({ cue: `${key}.attack`, pan });
    if (!teleport && (prev.q !== u.q || prev.r !== u.r)) cues.push({ cue: `${key}.move`, pan });
    if (u.damageTaken > prev.damageTaken || u.hitFlashTicks > prev.hitFlashTicks) {
      cues.push({ cue: `${key}.impact`, pan });
    }
    if (!u.alive) cues.push({ cue: `${key}.death`, pan });
  }
  return cues;
}
