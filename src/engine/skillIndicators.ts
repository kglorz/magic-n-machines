import { CLASS_BALANCE, CLASS_DEFS } from './classes';
import { getTwoRearHexes, isAttackFromRear } from './hex';
import { BattleUnitState } from './types';

export interface UnitLiveSkillStatus {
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
  activeTags: Array<{ label: string; tone: 'cyan' | 'amber' | 'rose' | 'violet' | 'emerald' }>;
  isFrenzied: boolean;
  backstabReady: boolean;
  healReadyOnNextHit: boolean;
}

export function getUnitLiveSkillStatus(
  unit: BattleUnitState,
  allUnits: readonly BattleUnitState[] = []
): UnitLiveSkillStatus {
  const def = CLASS_DEFS[unit.classId];
  const isPlayer = unit.team === 'player';
  const passiveName = isPlayer ? def.passiveName.player : def.passiveName.ai;
  const superName = isPlayer ? def.superName.player : def.superName.ai;
  const superReady = unit.energy >= unit.maxEnergy;

  const activeTags: UnitLiveSkillStatus['activeTags'] = [];
  if (unit.shield > 0) {
    activeTags.push({
      label: `Shield ${unit.shield} (${(unit.shieldTicks / 20).toFixed(1)}s)`,
      tone: 'cyan',
    });
  }
  if (unit.tauntTicks > 0) {
    activeTags.push({
      label: `Taunted (${(unit.tauntTicks / 20).toFixed(1)}s)`,
      tone: 'amber',
    });
  }
  if (unit.freezeTicks > 0) {
    activeTags.push({
      label: `Frozen (${(unit.freezeTicks / 20).toFixed(1)}s)`,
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
    activeTags.push({
      label: `Slowed -25% (${(unit.slowTicks / 20).toFixed(1)}s)`,
      tone: 'violet',
    });
  }

  let passiveStatus = '';
  let passiveActiveHighlight = false;
  let isFrenzied = false;
  let backstabReady = false;
  let healReadyOnNextHit = false;

  switch (unit.classId) {
    case 'knight': {
      const rearHexes = unit.tier >= 2 ? getTwoRearHexes(unit.q, unit.r, unit.facingDir) : [];
      const guardedAllies =
        unit.tier >= 2
          ? allUnits.filter(
              (a) =>
                a.alive &&
                a.team === unit.team &&
                a.id !== unit.id &&
                rearHexes.some((h) => h.q === a.q && h.r === a.r)
            ).length
          : 0;
      passiveStatus =
        unit.tier >= 2
          ? `Front -1 DMG · Guarding ${guardedAllies} rear ally`
          : 'Front Ward: -1 DMG from 4 front hexes';
      passiveActiveHighlight = guardedAllies > 0;
      break;
    }
    case 'barbarian': {
      isFrenzied = unit.hp < unit.maxHp * CLASS_BALANCE.barbarianFrenzyHpThreshold;
      const hitsUntilHeal =
        CLASS_BALANCE.barbarianHealEveryAttacks -
        (unit.attackCount % CLASS_BALANCE.barbarianHealEveryAttacks);
      healReadyOnNextHit = hitsUntilHeal === 1;
      passiveActiveHighlight = isFrenzied || healReadyOnNextHit;
      passiveStatus = `${isFrenzied ? 'Frenzy ACTIVE (+2 ATK)' : 'Frenzy (<50% HP)'} · Heal in ${hitsUntilHeal} hit${hitsUntilHeal === 1 ? '' : 's'}`;
      if (isFrenzied) {
        activeTags.push({ label: 'Frenzy +2 ATK', tone: 'rose' });
      }
      break;
    }
    case 'assassin': {
      const target = unit.targetId ? allUnits.find((u) => u.alive && u.id === unit.targetId) : undefined;
      backstabReady = target ? isAttackFromRear(target, target.facingDir, unit) : false;
      passiveActiveHighlight = backstabReady;
      const critPct = unit.tier >= 2 ? '100%' : '65%';
      passiveStatus = backstabReady
        ? `Backstab READY (${critPct} Crit${unit.tier >= 2 ? ', -1 DEF' : ''})`
        : `Rear Crit ${critPct}${unit.tier >= 2 ? ' · -1 DEF' : ''}`;
      if (backstabReady) {
        activeTags.push({ label: 'Backstab Angle', tone: 'violet' });
      }
      break;
    }
    case 'archer': {
      const maxStacks =
        unit.tier >= 2 ? CLASS_BALANCE.archerRampMaxStacksT2 : CLASS_BALANCE.archerRampMaxStacksT1;
      const interval =
        unit.tier >= 2 ? CLASS_BALANCE.archerRampIntervalT2 : CLASS_BALANCE.archerRampIntervalT1;
      const nextIn = interval - (unit.attackCount % interval);
      const bonusPct = unit.atkSpeedStacks * 15;
      passiveActiveHighlight = unit.atkSpeedStacks > 0;
      passiveStatus =
        unit.atkSpeedStacks >= maxStacks
          ? `Max Rhythm ${unit.atkSpeedStacks}/${maxStacks} (+${bonusPct}% SPD)`
          : `Rhythm ${unit.atkSpeedStacks}/${maxStacks} (+${bonusPct}% SPD) · +1 in ${nextIn}`;
      if (unit.atkSpeedStacks > 0) {
        activeTags.push({ label: `SPD +${bonusPct}%`, tone: 'emerald' });
      }
      break;
    }
    case 'mage': {
      const pct = unit.tier >= 2 ? '75%' : '50%';
      passiveStatus = `Splash ${pct} ATK to 6 adj hexes${unit.tier >= 2 ? ' (+1 Mana on 2+)' : ''}`;
      passiveActiveHighlight = unit.tier >= 2;
      break;
    }
  }

  const superStatus = superReady
    ? 'SUPER READY (Next Action)'
    : `Charging ${unit.energy}/${unit.maxEnergy} Mana`;

  return {
    passiveName,
    passiveStatus,
    passiveActiveHighlight,
    passiveTier2Unlocked: unit.tier >= 2,
    passiveTier2Text: def.passiveTier2,
    superName,
    superStatus,
    superReady,
    superTier3Unlocked: unit.tier >= 3,
    superTier3Text: def.superTier3,
    activeTags,
    isFrenzied,
    backstabReady,
    healReadyOnNextHit,
  };
}
