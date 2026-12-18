import { CLASS_BALANCE as rules, computeDominionDurationSec, getArcherRamp, getAssassinStealthConfig,
  getClassAbilityCastConfig, msToCastTicks } from '../classes';
import { hexDistance } from '../hex';
import type { BattleUnitState as Unit } from '../types';
import { getEffectiveAttackSpeedForUnit, predictBasicDamageOutcomes, predictHitOutcome } from './damage';
import { isUnitInvisible, type TargetingContext } from './state';
import { TICKS_PER_SECOND } from './timing';

const fraction = (n: number) => Math.max(0, Math.min(1, n));
const mana = (u: Unit) => fraction(u.energy / Math.max(1, u.maxEnergy));

// One attack horizon. No speculative crit rolls or copies of the combat state.
export function offensiveOpportunity(ctx: TargetingContext, actor: Unit, victim: Unit, travelTicks: number,
  hit = predictBasicDamageOutcomes(actor, victim, ctx.synergyRanks[actor.team]),
) {
  const direct = hit.expectedHpDamage / Math.max(1, victim.maxHp);
  const execution = (1 - hit.critChance) * Number(hit.normal >= victim.hp) +
    hit.critChance * Number(hit.critical >= victim.hp);
  const readiness = mana(actor);
  const interval = TICKS_PER_SECOND / getEffectiveAttackSpeedForUnit(actor, ctx.synergyRanks[actor.team]);
  const delay = Math.max(0, travelTicks - actor.actionCooldownTicks);
  const uptime = interval / (interval + delay);
  const disabled = Math.max(victim.freezeTicks, victim.stunTicks, victim.actionCooldownTicks);
  const threat = mana(victim) * interval / (interval + disabled);
  const healing = actor.classId === 'barbarian' && (actor.attackCount + 1) % rules.barbarianHealEveryAttacks === 0
    ? Math.min(actor.maxHp - actor.hp, Math.ceil(actor.maxHp * rules.barbarianHealPctMaxHp)) / actor.maxHp : 0;
  const frenzy = actor.classId === 'barbarian' ? fraction((actor.frenzyTicks - travelTicks) / interval) : 0;
  let ramp = 0;
  if (actor.classId === 'archer') {
    const { interval: every, maxStacks } = getArcherRamp(actor.tier);
    ramp = fraction((actor.atkSpeedStacks + Number((actor.attackCount + 1) % every === 0)) / maxStacks);
  }
  const stealth = actor.classId === 'assassin' && actor.vanishTicks > travelTicks
    ? fraction((actor.vanishTicks - travelTicks) / interval) : 0;
  const reset = actor.classId === 'assassin'
    ? execution * fraction(getAssassinStealthConfig(actor.tier).killSec * TICKS_PER_SECOND / interval) : 0;
  return { direct, execution, readiness, uptime, threat, healing, frenzy, ramp, stealth, reset };
}

// Only announced targets and allies able to attack in the next two ticks.
export function focusValue(ctx: TargetingContext, actor: Unit, target: Unit, direct: number) {
  let committed = 0;
  for (const ally of ctx.units) {
    if (ally === actor || !ally.alive || ally.team !== actor.team || ally.targetId !== target.id ||
        ally.actionCooldownTicks > 2 || ally.stunTicks || ally.freezeTicks || ally.activeCast?.locksBasicAttack ||
        hexDistance(ally, target) > ally.range) continue;
    committed += predictBasicDamageOutcomes(ally, target, ctx.synergyRanks[ally.team]).expectedHpDamage;
  }
  if (committed >= target.hp) return -1;
  return committed > 0 && committed + direct * target.maxHp >= target.hp ? 1 : 0;
}

export function prevention(ctx: TargetingContext, recipient: Unit, grant: number) {
  let incoming = 0;
  for (const enemy of ctx.units) {
    if (!enemy.alive || enemy.team === recipient.team || isUnitInvisible(enemy) ||
        enemy.freezeTicks || enemy.stunTicks || hexDistance(enemy, recipient) > enemy.range) continue;
    const hit = predictBasicDamageOutcomes(enemy, recipient, ctx.synergyRanks[enemy.team]);
    incoming += hit.expectedHpDamage * (enemy.targetId === recipient.id ? 1 : 0.25);
  }
  return fraction(incoming / Math.max(1, grant));
}

export function freezeOpportunity(ctx: TargetingContext, mage: Unit, target: Unit, raw: number) {
  const hit = predictHitOutcome(target, raw);
  if (hit.actualHpLost >= target.hp) return 0;
  const base = mage.tier === 3 ? rules.mageSuperFreezeSecT3 : rules.mageSuperFreezeSecT1;
  const duration = msToCastTicks(1000 * computeDominionDurationSec(mage.classId, ctx.synergyRanks[mage.team], base));
  const free = duration - Math.max(target.freezeTicks, target.stunTicks, target.actionCooldownTicks);
  const rate = getEffectiveAttackSpeedForUnit(target, ctx.synergyRanks[target.team]);
  return fraction(free * rate / (2 * TICKS_PER_SECOND)) * (0.7 + 0.3 * mana(target));
}

export function castTimeCost(ctx: TargetingContext, actor: Unit) {
  const config = getClassAbilityCastConfig(actor.classId, 'super');
  const lock = config.locksBasicAttack ? config.windupMs + config.releaseMs + config.recoveryMs : 0;
  return fraction(lock * getEffectiveAttackSpeedForUnit(actor, ctx.synergyRanks[actor.team]) / 1000 - 1);
}
