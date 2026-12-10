import { CLASS_BALANCE, CLASS_DEFS, MAGE_STATUS, getArcherRamp, getAssassinStealthConfig, getKnightReflectionPresentation } from './classes';
import { getFactionResourceLabel, resolveTeamClassSide } from './factions';
import { BattleUnitState, PlayerFaction } from './types';

function fmtCleanStat(val: number): string {
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(1)));
}

export interface UnitLiveSkillStatus {
  basicAttackName: string;
  passiveName: string;
  passiveStatus: string;
  passiveActiveHighlight: boolean;
  passiveTier2Unlocked: boolean;
  passiveTier2Text: string;
  superName: string;
  superStatus: string;
  superReady: boolean;
  superTier3Unlocked: boolean;
  superTier3Text: string;
  activeTags: Array<{ label: string; compactLabel?: string; tone: 'cyan' | 'amber' | 'rose' | 'violet' | 'emerald' }>;
  isFrenzied: boolean;
  healReadyOnNextHit: boolean;
}

export function getUnitLiveSkillStatus(
  unit: BattleUnitState,
  _allUnits: readonly BattleUnitState[] = [],
  playerFaction: PlayerFaction = 'magic'
): UnitLiveSkillStatus {
  const def = CLASS_DEFS[unit.classId];
  const { team } = unit;
  const side = resolveTeamClassSide(team, playerFaction);
  const resourceLabel = getFactionResourceLabel(side === 'ai' ? 'machine' : 'magic');
  const passiveName = def.passiveName[side];
  const superName = def.superName[side];
  const superReady = unit.energy >= unit.maxEnergy;

  const activeTags: UnitLiveSkillStatus['activeTags'] = [];
  if (unit.shield > 0) {
    activeTags.push({
      label: `Shield ${fmtCleanStat(unit.shield)} (${(unit.shieldTicks / 20).toFixed(1)}s)`,
      tone: 'cyan',
    });
  }
  if ((unit.reflectiveShield ?? 0) > 0 && (unit.reflectiveShieldPct ?? 0) > 0) {
    const pres = getKnightReflectionPresentation(side);
    const reflPct = Math.round((unit.reflectiveShieldPct ?? 0) * 100);
    activeTags.push({
      label: `${pres.mechanicName} ${reflPct}% · Ranged`,
      tone: side === 'player' ? 'cyan' : 'rose',
    });
  }
  if (unit.tauntTicks > 0) {
    const sourceUnit = unit.tauntSourceId
      ? _allUnits.find((u) => u.id === unit.tauntSourceId)
      : undefined;
    const sourceTeam = sourceUnit?.team ?? (team === 'player' ? 'ai' : 'player');
    const sourceSide = resolveTeamClassSide(sourceTeam, playerFaction);
    const sourceName = sourceUnit
      ? CLASS_DEFS[sourceUnit.classId][sourceSide === 'player' ? 'playerName' : 'aiName']
      : CLASS_DEFS.knight[sourceSide === 'player' ? 'playerName' : 'aiName'];
    const sourceDominionCount = _allUnits.filter(
      (u) => u.team === sourceTeam && CLASS_DEFS[u.classId].tags.includes('dominion')
    ).length;
    const dominionSuffix = sourceDominionCount >= 2 ? ' · +Dominion' : '';
    activeTags.push({
      label: `Taunted ${(unit.tauntTicks / 20).toFixed(1)}s · ${sourceName}${dominionSuffix}`,
      tone: 'amber',
    });
  }
  if (unit.freezeTicks > 0) {
    const freezeSide = resolveTeamClassSide(unit.freezeSourceTeam ?? (team === 'player' ? 'ai' : 'player'), playerFaction);
    activeTags.push({
      label: `${MAGE_STATUS.immobilized[freezeSide]} (${(unit.freezeTicks / 20).toFixed(1)}s)`,
      tone: 'cyan',
    });
  }
  if (unit.stunTicks > 0) {
    activeTags.push({
      label: `Stunned (${(unit.stunTicks / 20).toFixed(1)}s)`,
      tone: 'rose',
    });
  }
  if (unit.slowTicks > 0) {
    activeTags.push({ label: `Slowed -25% (${(unit.slowTicks / 20).toFixed(1)}s)`, tone: 'violet' });
  }
  if (unit.atkSlowTicks > 0 || unit.moveSlowTicks > 0) {
    const fieldSide = resolveTeamClassSide(unit.fieldSourceTeam ?? (team === 'player' ? 'ai' : 'player'), playerFaction);
    activeTags.push({
      label: `${MAGE_STATUS.field[fieldSide]} (${(Math.max(unit.atkSlowTicks, unit.moveSlowTicks) / 20).toFixed(1)}s)`,
      tone: 'violet',
    });
  }
  const initialVanishTicks = unit.initialVanishTicks ?? 0;
  const killVanishTicks = unit.killVanishTicks ?? (initialVanishTicks === 0 ? unit.vanishTicks ?? 0 : 0);
  const stealthCfg = getAssassinStealthConfig(unit.tier);
  const stealthPct = Math.round(stealthCfg.moveSpeedBonusPct * 100);
  if (initialVanishTicks > 0) {
    const remaining = `${(initialVanishTicks / 20).toFixed(1)}s`;
    activeTags.push({
      label: `Opening Stealth ${remaining} (+${stealthPct}% SPD · Attack/Super ok)`,
      compactLabel: `${side === 'ai' ? 'Opening cloak' : 'Opening stealth'} ${remaining}`,
      tone: 'violet',
    });
  }
  if (killVanishTicks > 0) {
    const remaining = `${(killVanishTicks / 20).toFixed(1)}s`;
    activeTags.push({
      label: `Kill Stealth ${remaining} (+${stealthPct}% SPD · Breaks on offense)`,
      compactLabel: `${side === 'ai' ? 'Takedown cloak' : 'Takedown stealth'} ${remaining}`,
      tone: 'violet',
    });
  }

  let passiveStatus = '';
  let passiveActiveHighlight = false;
  let isFrenzied = false;
  let healReadyOnNextHit = false;

  switch (unit.classId) {
    case 'knight': {
      const hitsUntilTaunt = CLASS_BALANCE.knightProvocationEveryAttacks - (unit.incomingAttackCount % CLASS_BALANCE.knightProvocationEveryAttacks);
      passiveStatus = `${passiveName} · ${hitsUntilTaunt} hit${hitsUntilTaunt === 1 ? '' : 's'} until taunt`;
      passiveActiveHighlight = unit.tauntTicks > 0;
      break;
    }
    case 'barbarian': {
      isFrenzied = unit.frenzyTicks > 0;
      const hitsUntilHeal =
        CLASS_BALANCE.barbarianHealEveryAttacks -
        (unit.attackCount % CLASS_BALANCE.barbarianHealEveryAttacks);
      healReadyOnNextHit = hitsUntilHeal === 1;
      passiveActiveHighlight = isFrenzied || healReadyOnNextHit;
      passiveStatus = `${isFrenzied ? `${passiveName} active (${(unit.frenzyTicks / 20).toFixed(1)}s)` : unit.frenzyUsed ? passiveName + " spent" : passiveName + " below " + Math.round(CLASS_BALANCE.barbarianFrenzyHpThreshold * 100) + "% HP"} · Heal in ${hitsUntilHeal} hit${hitsUntilHeal === 1 ? '' : 's'}`;
      if (isFrenzied) {
        activeTags.push({ label: passiveName, tone: 'rose' });
      }
      break;
    }
    case 'assassin': {
      const ambushReady = unit.vanishBonusReady;
      passiveActiveHighlight = initialVanishTicks > 0 || killVanishTicks > 0 || ambushReady;
      const vanishParts = [
        initialVanishTicks > 0 ? `open ${(initialVanishTicks / 20).toFixed(1)}s (+${stealthPct}% SPD)` : '',
        killVanishTicks > 0 ? `kill ${(killVanishTicks / 20).toFixed(1)}s (breaks on offense)` : '',
      ].filter(Boolean);
      passiveStatus = `${vanishParts.length ? `${passiveName} · ${vanishParts.join(' + ')}` : passiveName + ' ready on kill'}${ambushReady ? ' · next basic +30%' : ''}`;
      if (ambushReady) {
        activeTags.push({ label: 'Ambush +30%', tone: 'violet' });
      }
      break;
    }
    case 'archer': {
      const { interval, maxStacks } = getArcherRamp(unit.tier);
      const nextIn = interval - (unit.attackCount % interval);
      const bonusPct = Math.round(unit.atkSpeedStacks * CLASS_BALANCE.archerRampPctPerStack * 100);
      passiveActiveHighlight = unit.atkSpeedStacks > 0;
      passiveStatus =
        unit.atkSpeedStacks >= maxStacks
          ? `Max stacks ${unit.atkSpeedStacks}/${maxStacks} (+${bonusPct}% SPD)`
          : `Stacks ${unit.atkSpeedStacks}/${maxStacks} (+${bonusPct}% SPD) · +1 in ${nextIn}`;
      if (unit.atkSpeedStacks > 0) {
        activeTags.push({ label: `SPD +${bonusPct}%`, tone: 'emerald' });
      }
      break;
    }
    case 'mage': {
      const pct = Math.round((unit.tier >= 2 ? CLASS_BALANCE.mageSplashPctT2 : CLASS_BALANCE.mageSplashPctT1) * 100);
      passiveStatus = `${side === 'ai' ? 'Electrical arcs' : 'Fire splash'} · ${pct}% ATK to ${unit.tier >= 2 ? 4 : 2} far-side hexes`;
      passiveActiveHighlight = false;
      break;
    }
  }

  const superStatus = superReady
    ? `${resourceLabel} full`
    : `Charging ${unit.energy}/${unit.maxEnergy} ${resourceLabel}`;

  return {
    basicAttackName: def.basicAttackName[side],
    passiveName,
    passiveStatus,
    passiveActiveHighlight,
    passiveTier2Unlocked: unit.tier >= 2,
    passiveTier2Text: def.passiveTier2[side],
    superName,
    superStatus,
    superReady,
    superTier3Unlocked: unit.tier >= 3,
    superTier3Text: def.superTier3[side],
    activeTags,
    isFrenzied,
    healReadyOnNextHit,
  };
}
