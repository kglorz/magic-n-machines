import { CLASS_DEFS, getTierDisplayName } from './classes';
import type { AssetFaction, PlayerFaction, Team, Tier, UnitClassId } from './types';

export function resolveTeamAssetFaction(
  team: Team,
  playerFaction: PlayerFaction = 'magic'
): AssetFaction {
  if (playerFaction === 'machine') {
    return team === 'player' ? 'machines' : 'humanity';
  }
  return team === 'player' ? 'humanity' : 'machines';
}

export function resolveTeamClassSide(
  team: Team,
  playerFaction: PlayerFaction = 'magic'
): Team {
  return resolveTeamAssetFaction(team, playerFaction) === 'humanity' ? 'player' : 'ai';
}

export function getArenaLayoutForFaction(
  playerFaction: PlayerFaction = 'magic'
): 'castle_west' | 'machines_west' {
  return playerFaction === 'machine' ? 'machines_west' : 'castle_west';
}

export function getFactionCurrencyLabel(playerFaction: PlayerFaction = 'magic'): 'Valor' | 'Chips' {
  return playerFaction === 'machine' ? 'Chips' : 'Valor';
}

export function getFactionResourceLabel(playerFaction: PlayerFaction = 'magic'): 'Mana' | 'Energy' {
  return playerFaction === 'machine' ? 'Energy' : 'Mana';
}

export function getFactionName(playerFaction: PlayerFaction = 'magic'): 'Magic' | 'Machine' {
  return playerFaction === 'machine' ? 'Machine' : 'Magic';
}

export function getFactionForceLabel(assetFaction: AssetFaction): 'Humanity' | 'Machines' {
  return assetFaction === 'humanity' ? 'Humanity' : 'Machines';
}

export function getFactionBannerLabel(assetFaction: AssetFaction): 'Heroes' | 'Machines' {
  return assetFaction === 'humanity' ? 'Heroes' : 'Machines';
}

export function getClassNameForSide(
  classId: UnitClassId,
  team: Team,
  playerFaction: PlayerFaction = 'magic'
): string {
  const side = resolveTeamClassSide(team, playerFaction);
  return side === 'player' ? CLASS_DEFS[classId].playerName : CLASS_DEFS[classId].aiName;
}

export function getTierNameForSide(
  tier: Tier,
  team: Team,
  playerFaction: PlayerFaction = 'magic'
): string {
  return getTierDisplayName(tier, resolveTeamClassSide(team, playerFaction));
}
