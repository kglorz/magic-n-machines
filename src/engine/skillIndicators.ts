import { CLASS_BALANCE, CLASS_DEFS } from './classes';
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
  healReadyOnNextHit: boolean;
}

export function getUnitLiveSkillStatus(
  unit: BattleUnitState,
  _allUnits: readonly BattleUnitState[] = []
): UnitLiveSkillStatus {
  const def = CLASS_DEFS[unit.classId];
  const isPlayer = unit.team === 'player';
  const passiveName = isPlayer ? def.passiveName.player : def.passiveName.ai;
  const superName = isPlayer ? def.superName.player : def.superName.ai;
  const superReady = unit.energy >= unit.maxEnergy && !(unit.classId === 'archer' && unit.overdriveTicks > 0);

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
    activeTags.push({ label: `Slowed -25% (${(unit.slowTicks / 20).toFixed(1)}s)`, tone: 'violet' });
  }
  if (unit.atkSlowTicks > 0 || unit.moveSlowTicks > 0) {
    activeTags.push({
      label: `Frost field (${(Math.max(unit.atkSlowTicks, unit.moveSlowTicks) / 20).toFixed(1)}s)`,
      tone: 'violet',
    });
  }
  const initialVanishTicks = unit.initialVanishTicks ?? 0;
  const killVanishTicks = unit.killVanishTicks ?? (initialVanishTicks === 0 ? unit.vanishTicks ?? 0 : 0);
  if (initialVanishTicks > 0) activeTags.push({ label: `Opening Vanish (${(initialVanishTicks / 20).toFixed(1)}s)`, tone: 'violet' });
  if (killVanishTicks > 0) activeTags.push({ label: `Kill Vanish (${(killVanishTicks / 20).toFixed(1)}s)`, tone: 'violet' });
  if (unit.overdriveTicks > 0) activeTags.push({ label: `Overdrive +40% SPD (${(unit.overdriveTicks / 20).toFixed(1)}s)`, tone: 'emerald' });

  let passiveStatus = '';
  let passiveActiveHighlight = false;
  let isFrenzied = false;
  let healReadyOnNextHit = false;

  switch (unit.classId) {
    case 'knight': {
      const hitsUntilTaunt = CLASS_BALANCE.knightProvocationEveryAttacks - (unit.incomingAttackCount % CLASS_BALANCE.knightProvocationEveryAttacks);
      passiveStatus = `Provocation: ${hitsUntilTaunt} hit${hitsUntilTaunt === 1 ? '' : 's'} until taunt`;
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
      passiveStatus = `${isFrenzied ? `Frenzy ACTIVE (${(unit.frenzyTicks / 20).toFixed(1)}s)` : unit.frenzyUsed ? 'Frenzy spent' : 'Frenzy below 50% HP'} · Heal in ${hitsUntilHeal} hit${hitsUntilHeal === 1 ? '' : 's'}`;
      if (isFrenzied) {
        activeTags.push({ label: 'Frenzy', tone: 'rose' });
      }
      break;
    }
    case 'assassin': {
      const ambushReady = unit.vanishBonusReady;
      passiveActiveHighlight = initialVanishTicks > 0 || killVanishTicks > 0 || ambushReady;
      const vanishParts = [
        initialVanishTicks > 0 ? `opening ${(initialVanishTicks / 20).toFixed(1)}s` : '',
        killVanishTicks > 0 ? `kill ${(killVanishTicks / 20).toFixed(1)}s` : '',
      ].filter(Boolean);
      passiveStatus = `${vanishParts.length ? `Vanish · ${vanishParts.join(' + ')}` : 'Vanish ready on a kill'}${ambushReady ? ' · next basic +30%' : ''}`;
      if (ambushReady) {
        activeTags.push({ label: 'Ambush ready', tone: 'violet' });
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
      const pct = unit.tier >= 2 ? '50%' : '30%';
      passiveStatus = `Directional splash ${pct} ATK to ${unit.tier >= 2 ? 4 : 2} far-side hexes`;
      passiveActiveHighlight = false;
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
    healReadyOnNextHit,
  };
}
