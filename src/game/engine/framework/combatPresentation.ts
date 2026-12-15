import { getClassAbilityCastId } from '../casting';
import { CLASS_DEFS, getKnightReflectionPresentation, MAGE_STATUS } from '../classes';
import { resolveTeamClassSide } from '../factions';
import { hexDistance, isHexInTeamZone } from '../hex';
import type { AxialCoord, BattleResult, BattleSnapshot, BattleUnitState, CombatLogEntry,
  PlayerFaction, RetaliationProjectileState, ShadowSlashTier3Event, Team, VisualEffect } from '../types';
import type { RawBattle, UnitIdentity } from './runtime';

const TICK_MS = 50;
const NO_ID = -1;
const UNIT_WIDTH = 41;
const PROJECTILE_WIDTH = 12;
const EVENT_WIDTH = 13;

export enum NativeEvent {
  Move, BasicAttack, Super, Passive, Damage, Heal, Shield, Taunt, Freeze, Stun, Knockback, Vanish, Reveal,
  RetaliationLaunch, RetaliationImpact, RetaliationCancel, Defeat, Overclock, SuddenDeath, Teleport,
  CloneStrike, CloneRelocate, BarrageRay,
}

interface BattleEvent {
  tick: number;
  kind: NativeEvent;
  actor: number;
  target: number;
  hex: AxialCoord;
  origin: AxialCoord;
  value: number;
  critical: boolean;
  detail: number;
  aux: number;
  hitValue: number;
}

function decodeEvents(rows: Float64Array | undefined): BattleEvent[] {
  const events: BattleEvent[] = [];
  if (!rows) return events;
  for (let i = 0; i < rows.length; i += EVENT_WIDTH) {
    const [tick, kind, actor, target, q, r, value, critical, oq, or, detail, aux, hitValue] = rows.subarray(i, i + EVENT_WIDTH);
    events.push({ tick, kind, actor, target, hex: { q, r }, origin: { q: oq, r: or }, value,
      critical: Boolean(critical), detail, aux, hitValue });
  }
  return events;
}

function readUnit(rows: Float64Array, cursor: number, identity: UnitIdentity,
  roster: UnitIdentity[], tick: number): BattleUnitState {
  const [q, r, hp, energy, shield, shieldTicks, reflectiveShield, reflectiveShieldPct, reflectiveShieldTicks,
    tauntTicks, taunter, freezeTicks, stunTicks, atkSlowTicks, moveSlowTicks, attackCount, incomingAttackCount,
    atkSpeedStacks, hpLostRemainder, frenzyTicks, frenzy, initialVanishTicks, killVanishTicks, ambush,
    actionCooldownTicks, moveCooldownTicks, superWaitTicks, facingDir, target, alive, kills, damageDealt,
    damageTaken, protectionTarget, protectionAlly, freezeSource, startedTick, durationTicks, windupTicks,
    releaseTicks, locksBasic] = rows.subarray(cursor, cursor + UNIT_WIDTH);
  const kind = locksBasic ? 'super' : 'passive';
  const age = tick - startedTick;
  const activeCast: BattleUnitState['activeCast'] = startedTick < 0 ? null : {
    abilityId: getClassAbilityCastId(identity.classId, kind), kind,
    phase: age < windupTicks ? 'windup' : age < windupTicks + releaseTicks ? 'release' : 'recovery',
    startedTick, durationTicks, remainingTicks: durationTicks - age, locksMovement: true,
    locksBasicAttack: Boolean(locksBasic), lockedHex: { q, r },
  };
  return { ...identity, q, r, hp, energy, shield, shieldTicks, reflectiveShield, reflectiveShieldPct,
    reflectiveShieldTicks, reflectiveShieldOwnerId: reflectiveShield > 0 ? identity.id : null, tauntTicks,
    tauntSourceId: roster[taunter]?.id ?? null, freezeTicks, freezeSourceTeam: roster[freezeSource]?.team,
    fieldSourceTeam: moveSlowTicks > 0 || atkSlowTicks > 0 ? otherTeam(identity.team) : undefined,
    stunTicks, slowTicks: 0, atkSlowTicks, moveSlowTicks, attackCount, incomingAttackCount, atkSpeedStacks,
    hpLostRemainder, frenzyTicks, frenzyUsed: Boolean(frenzy), initialVanishTicks, killVanishTicks,
    vanishTicks: Math.max(initialVanishTicks, killVanishTicks), vanishBonusReady: Boolean(ambush),
    actionCooldownTicks, moveCooldownTicks, superWaitTicks, facingDir, targetId: roster[target]?.id ?? null,
    alive: Boolean(alive), hitFlashTicks: 0, kills, damageDealt, damageTaken, activeCast,
    protectionTargetId: roster[protectionTarget]?.id ?? null, protectionAllyId: roster[protectionAlly]?.id ?? null,
  };
}

function unpackFrames(rows: Float64Array, roster: UnitIdentity[], overclock: boolean, faction: PlayerFaction): BattleSnapshot[] {
  const frames: BattleSnapshot[] = [];
  for (let cursor = 0; cursor < rows.length;) {
    const tick = rows[cursor++];
    const units = roster.map(identity => {
      const unit = readUnit(rows, cursor, identity, roster, tick);
      cursor += UNIT_WIDTH;
      return unit;
    });
    const retaliationProjectiles: RetaliationProjectileState[] = [];
    const projectiles = rows[cursor++];
    for (let i = 0; i < projectiles; ++i) {
      const [source, target, x, y, damageBudget, launchedTick, travelTicksElapsed, id, startQ, startR,
        absorbedFromShield, reflectionPct] = rows.subarray(cursor, cursor + PROJECTILE_WIDTH);
      cursor += PROJECTILE_WIDTH;
      const from = units[source];
      const to = units[target];
      const currentR = -y / 1.5;
      retaliationProjectiles.push({ id: `refl_${id}`, sourceId: from.id, sourceTeam: from.team, targetId: to.id,
        startQ, startR, currentQ: x / Math.sqrt(3) - currentR / 2, currentR, targetQ: to.q, targetR: to.r,
        damageBudget, absorbedFromShield, reflectionPct, shardCount: from.tier === 3 ? 5 : 3,
        visualStyle: getKnightReflectionPresentation(resolveTeamClassSide(from.team, faction)).visualStyle,
        launchedTick, travelTicksElapsed, status: 'traveling' });
    }
    const isSuddenDeath = tick > 600;
    frames.push({ tick, elapsedMs: tick * TICK_MS, isSuddenDeath, units, effects: [], retaliationProjectiles,
      overclockCountdownMs: overclock && !isSuddenDeath ? (40 - tick % 40) * TICK_MS : null });
  }
  return frames;
}

const location = (cell?: AxialCoord) => cell ? { q: cell.q, r: cell.r } : undefined;
const destination = (cell: AxialCoord) => ({ targetQ: cell.q, targetR: cell.r });
const sourceHex = (cell: AxialCoord) => ({ sourceQ: cell.q, sourceR: cell.r });
const otherTeam = (team: Team): Team => team === 'player' ? 'ai' : 'player';
const short = (amount: number) => Number(amount.toFixed(2)).toString();

function presentation(events: BattleEvent[], roster: UnitIdentity[], frames: BattleSnapshot[], faction: PlayerFaction) {
  const logs: CombatLogEntry[] = [];
  const effects: { tick: number; effect: VisualEffect }[] = [];
  const labels = roster.map(unit => {
    const def = CLASS_DEFS[unit.classId];
    return `${resolveTeamClassSide(unit.team, faction) === 'player' ? def.playerName : def.aiName} T${unit.tier}`;
  });
  const cloneGroups = new Map<string, ShadowSlashTier3Event>();
  const rays = new Map<string, VisualEffect>();
  const barrages = new Map<string, NonNullable<CombatLogEntry['archerBarrage']>>();
  const eventsByTickActorTarget = new Map<string, AxialCoord>();
  const coordinate = (id: number, tick: number, fallback: AxialCoord) =>
    location(frames[tick]?.units[id]) ?? location(frames[tick - 1]?.units[id]) ?? fallback;
  const add = (event: BattleEvent, fx: Omit<VisualEffect, 'id' | 'maxTtlTicks'>) => {
    const effect = { id: `native_${effectId++}`, maxTtlTicks: fx.ttlTicks, ...fx };
    effects.push({ tick: event.tick, effect });
    return effect;
  };
  let effectId = 0;
  for (const e of events) {
    const actor = roster[e.actor];
    const target = roster[e.target];
    const team = actor?.team ?? (target ? otherTeam(target.team) : 'player');
    const side = resolveTeamClassSide(team, faction);
    const def = actor && CLASS_DEFS[actor.classId];
    const base = { team, classId: actor?.classId, casterTier: actor?.tier, sourceId: actor?.id, ...e.hex };
    const label = labels[e.actor];
    const targetLabel = labels[e.target];
    const key = `${e.tick}/${e.actor}`;
    const log = (type: CombatLogEntry['type'], message: string, system = false) => {
      const item: CombatLogEntry = { tick: e.tick, timeSec: e.tick * TICK_MS / 1000, team: system ? 'system' : team,
        type, message, sourceId: actor?.id, targetId: target?.id };
      logs.push(item);
      return item;
    };
    switch (e.kind) {
      case NativeEvent.BasicAttack: {
        if (!actor) break;
        const ranged = actor.classId === 'archer' || actor.classId === 'mage';
        add(e, { ...base, ...e.origin, ...destination(e.hex), type: ranged ? 'projectile' : 'melee_swipe',
          isCrit: e.critical, projectileStyle: actor.classId === 'mage' ? side === 'player' ? 'orb' : 'twin_lightning' :
            side === 'player' ? 'arrow' : 'pulse', ttlTicks: 5 });
        break;
      }
      case NativeEvent.Damage: {
        add(e, { ...base, type: 'damage', text: short(e.hitValue) + (e.critical ? '!' : ''), isCrit: e.critical, ttlTicks: 14 });
        if (e.detail === 2) {
          const previous = eventsByTickActorTarget.get(key);
          add(e, { ...base, ...(previous ?? e.origin), ...destination(e.hex), ...sourceHex(e.origin), type: 'splash_arc', ttlTicks: 8 });
        }
        if (e.detail === 1) eventsByTickActorTarget.set(key, e.hex);
        if (e.detail === 3) add(e, { ...base, type: 'shatter', ttlTicks: 10 });
        const attackLabel = e.detail === 1 ? def?.basicAttackName[side] : e.detail === 2 ? def?.passiveName[side] :
          e.detail === 3 ? MAGE_STATUS.secondaryHit[side] : e.detail === 4 || e.detail === 5 ? def?.superName[side] : undefined;
        if (label && targetLabel && (attackLabel || e.critical)) {
          log(e.critical ? 'crit' : 'attack', `${label} ${e.critical ? 'crits' : 'hits'} ${targetLabel}${attackLabel ? ` (${attackLabel})` : ''} for ${short(e.hitValue)}`);
        }
        const barrage = barrages.get(key);
        if (e.detail === 5 && barrage && target) {
          ++barrage.hits;
          const count = barrage.hitsByTarget.find(item => item.targetId === target.id);
          if (count) count.count++;
          else barrage.hitsByTarget.push({ ...e.hex, targetId: target.id, count: 1 });
        }
        break;
      }
      case NativeEvent.Super: {
        if (!actor || !def) break;
        const cast = log('super', `${label} casts ${def.superName[side]}!`);
        if (actor.classId === 'mage') {
          add(e, { ...base, ...sourceHex(e.origin), type: 'flower_aoe', ttlTicks: actor.tier === 3 ? 80 : 14 });
        } else if (actor.classId === 'barbarian') {
          add(e, { ...base, ...e.origin, type: 'barbarian_cleave', directions: [e.detail], ttlTicks: 10 });
        } else if (actor.classId === 'assassin' && actor.tier === 3) {
          const previous = frames[e.tick - 1]?.units[e.actor];
          const details: ShadowSlashTier3Event = { assassinId: actor.id, timestampMs: e.tick * TICK_MS,
            origin: e.origin, originFacingDir: e.detail, initialVanishActive: Boolean(previous?.initialVanishTicks),
            criticalChance: e.value, availableTargets: e.aux, clones: [], winningCloneIndex: 0, finalPosition: e.origin,
            manaRefund: 0, vanishTriggered: false, activationReason: 'utility', superPatience: 0.5, backlineInfiltration: false };
          cloneGroups.set(key, details);
          cast.shadowSlash = details;
          add(e, { ...base, ...e.origin, type: 'shadow_slash', shadowSlash: details, ttlTicks: 8 });
        } else if (actor.classId === 'archer') {
          const barrage = { origin: e.origin, aim: e.hex, potentialHits: 0, projectileCount: 0, hits: 0, hitsByTarget: [] };
          barrages.set(key, barrage);
          cast.archerBarrage = barrage;
          const effect = add(e, { ...base, ...e.origin, type: 'cone_rays', rayAnglesRad: [], rayLengths: [], ttlTicks: 10 });
          rays.set(key, effect);
        }
        break;
      }
      case NativeEvent.BarrageRay: {
        const effect = rays.get(key);
        const barrage = barrages.get(key);
        if (effect && barrage) {
          effect.rayAnglesRad?.push(e.value);
          effect.rayLengths?.push(e.detail);
          barrage.projectileCount++;
          barrage.potentialHits += e.aux;
        }
        break;
      }
      case NativeEvent.Passive:
        if (label && def) log('status', `${label} activates ${def.passiveName[side]}`);
        break;
      case NativeEvent.Heal:
        add(e, { ...base, type: 'heal', text: `+${short(e.value)}`, ttlTicks: 12 });
        break;
      case NativeEvent.Shield:
        if (e.actor !== e.target) add(e, { ...base, type: 'aoe_ring', radiusHexes: 0, ttlTicks: 12 });
        break;
      case NativeEvent.Taunt: {
        if (!effects.some(row => row.tick === e.tick && row.effect.type === 'taunt_ring' && row.effect.sourceId === actor?.id)) {
          add(e, { ...base, ...e.origin, type: 'taunt_ring', radiusHexes: e.detail || (actor?.tier === 1 ? 2 : 3), ttlTicks: 9 });
        }
        break;
      }
      case NativeEvent.Stun:
        if (targetLabel) log('status', `${targetLabel} is stunned for ${e.value * TICK_MS / 1000}s`);
        break;
      case NativeEvent.Vanish:
        add(e, { ...base, type: 'aoe_ring', ttlTicks: 12 });
        if (label && def) log('status', `${label} activates kill-triggered ${def.passiveName[side]}`);
        break;
      case NativeEvent.Reveal:
        add(e, { ...base, type: 'stealth_end', ttlTicks: 8 });
        break;
      case NativeEvent.Teleport: {
        const victim = coordinate(e.target, e.tick, e.hex);
        add(e, { ...base, ...e.origin, ...destination(e.hex), victimQ: victim.q, victimR: victim.r, type: 'teleport', ttlTicks: 10 });
        add(e, { ...base, ...destination(victim), type: 'melee_swipe', ttlTicks: 6 });
        break;
      }
      case NativeEvent.CloneStrike: {
        const details = cloneGroups.get(key);
        if (!details || !target) break;
        const targetHex = coordinate(e.target, e.tick, e.hex);
        details.clones.push({ targetId: target.id, targetHex, landingHex: e.hex, facingDir: e.detail,
          targetDistance: hexDistance(details.origin, targetHex), actualHPDamage: e.value, critical: e.critical, killed: Boolean(e.aux) });
        break;
      }
      case NativeEvent.CloneRelocate: {
        const details = cloneGroups.get(key);
        if (!details) break;
        details.winningCloneIndex = Math.max(0, details.clones.findIndex(clone => clone.targetId === target?.id));
        details.finalPosition = e.hex;
        details.manaRefund = e.value;
        details.vanishTriggered = Boolean(e.value);
        details.backlineInfiltration = !isHexInTeamZone(details.origin.q, details.origin.r, otherTeam(team)) &&
          isHexInTeamZone(e.hex.q, e.hex.r, otherTeam(team));
        break;
      }
      case NativeEvent.RetaliationLaunch:
      case NativeEvent.RetaliationImpact:
      case NativeEvent.RetaliationCancel: {
        const type = e.kind === NativeEvent.RetaliationLaunch ? 'shield_reflect_ripple' :
          e.kind === NativeEvent.RetaliationImpact ? 'retaliation_burst' : 'retaliation_cancel';
        add(e, { ...base, type, projectileId: `refl_${e.detail}`, reflectionPct: e.aux,
          shardCount: actor?.tier === 3 ? 5 : 3, ...destination(coordinate(e.target, e.tick, e.hex)), ttlTicks: 9 });
        if (e.kind === NativeEvent.RetaliationImpact) {
          add(e, { ...base, type: 'damage', text: short(e.hitValue), ttlTicks: 14 });
          log('attack', `${label}'s ${getKnightReflectionPresentation(side).mechanicName} strikes ${targetLabel} for ${short(e.value)} HP`);
        }
        break;
      }
      case NativeEvent.Defeat:
        log('kill', label ? `${label} eliminated ${targetLabel}` :
          e.tick > 600 ? `${targetLabel} fell to Time-Up HP drain` : `${targetLabel} was eliminated`);
        break;
      case NativeEvent.Overclock:
        log('overclock', 'Singularity Overclock grants 1 Mana to all units', true);
        break;
      case NativeEvent.SuddenDeath:
        log('overclock', 'Time Up (30.0s) — Sudden Death! All units halt and HP rapidly drains.', true);
        break;
    }
  }
  let next = 0;
  let eventCursor = 0;
  const flash = new Map<number, number>();
  const tauntDurations = new Map<number, number>();
  let active: typeof effects = [];
  for (const frame of frames) {
    while (next < effects.length && effects[next].tick <= frame.tick) active.push(effects[next++]);
    active = active.filter(row => row.tick + row.effect.maxTtlTicks > frame.tick);
    frame.effects = active.map(row => ({ ...row.effect, ttlTicks: row.effect.maxTtlTicks - (frame.tick - row.tick) }));
    while (eventCursor < events.length && events[eventCursor].tick <= frame.tick) {
      const e = events[eventCursor++];
      if ((e.kind === NativeEvent.Damage || e.kind === NativeEvent.RetaliationImpact) && e.target !== NO_ID) {
        flash.set(e.target, e.tick + 3);
      }
      if (e.kind === NativeEvent.Taunt) tauntDurations.set(e.target, e.value);
    }
    for (const [index, until] of flash) frame.units[index].hitFlashTicks = Math.max(0, until - frame.tick);
    for (const [index, duration] of tauntDurations) {
      if (frame.units[index].tauntTicks > 0) frame.units[index].tauntDurationTicks = duration;
    }
  }
  return logs;
}

export type FrameworkBattleResult = BattleResult & { nativeFitness: RawBattle['nativeFitness'] };

export function projectBattle(raw: RawBattle, recordLogs: boolean): FrameworkBattleResult {
  if (raw.tsProjected) {
    return recordLogs ? raw.tsProjected : { ...raw.tsProjected, logs: [] };
  }
  const { roster, overclock, unitStride, eventStride, projectileStride, finalFrame, frames, events, ...result } = raw;
  if (unitStride !== UNIT_WIDTH || eventStride !== EVENT_WIDTH || projectileStride !== PROJECTILE_WIDTH) {
    throw new Error('Incompatible WebAssembly combat packet layout');
  }
  const faction = result.playerFaction ?? 'magic';
  const snapshots = frames && unpackFrames(frames, roster, overclock, faction);
  const finalUnits = unpackFrames(finalFrame, roster, overclock, faction)[0].units;
  const logs = presentation(decodeEvents(events), roster, snapshots ?? [], faction);
  return { ...result, finalUnits, snapshots, logs: recordLogs ? logs : [] };
}
