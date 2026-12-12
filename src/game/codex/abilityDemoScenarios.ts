import {
  CLASS_BALANCE,
  CLASS_DEFS,
  MAGE_STATUS,
  getArcherRamp,
  getArcherSuper,
  getAssassinStealthConfig,
  getDefaultPSOProfile,
  getTierDisplayName,
  getUnitStatsForTier,
} from '../engine/classes';
import {
  HEX_DIRS,
  axialToOffset,
  getArcherBarrageRays,
  hexDistance,
  hexKey,
  isValidHex,
  offsetToAxial,
} from '../engine/hex';
import { runBattleSimulation } from '../engine/framework/combat';
import { CAMPAIGN_CONTROLLERS, type CombatControllers } from '../engine/combat/controllerPolicy';
import type {
  AxialCoord,
  BattleResult,
  BattleSnapshot,
  ClassPSOProfile,
  PlacedUnit,
  Team,
  Tier,
  UnitClassId,
} from '../engine/types';
import type { TrainingDemoConfig, TrainingDemoUnitOverride } from '../engine/simulator';

export type AbilityDemoId = 'basic' | 'passive' | 'super';

export type DemoEntityRole = 'demonstrated' | 'ally' | 'dummy';

export interface DemoEntityMeta {
  id: string;
  role: DemoEntityRole;
  label: string;
  dummyBehavior?: 'stationary' | 'attacker' | 'low_hp' | 'blocker' | 'redirect_attacker';
  dummyVariant?: 'sad' | 'angry';
}

export interface TrainingGroundBounds {
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
}

export interface AbilityDemoScenario {
  id: string;
  team: Team;
  classId: UnitClassId;
  tier: Tier;
  abilityId: AbilityDemoId;
  abilityName: string;
  title: string;
  summary: string;
  setupNote?: string;
  bounds: TrainingGroundBounds;
  demonstratedUnitId: string;
  playerFormation: PlacedUnit[];
  aiFormation: PlacedUnit[];
  playerWeights: ClassPSOProfile;
  aiWeights: ClassPSOProfile;
  trainingDemo: TrainingDemoConfig;
  entityMeta: Record<string, DemoEntityMeta>;
  seed: number;
  resetDelayMs: number;
  safetyTimeoutMs: number;
  completionCheck: (result: BattleResult) => {
    completed: boolean;
    ticksToShow: number;
    summaryMetric: string;
  };
}

export interface AbilityDemoRunResult {
  scenario: AbilityDemoScenario;
  result: BattleResult;
  playbackSnapshots: BattleSnapshot[];
  completed: boolean;
  summaryMetric: string;
}

const DIR_E = 0;
const DIR_NE = 1;
const DIR_NW = 2;
const DIR_W = 3;
const DIR_SW = 4;
const DIR_SE = 5;

function stepHex(origin: AxialCoord, dirIdx: number, distance = 1): AxialCoord {
  const d = HEX_DIRS[dirIdx];
  return {
    q: origin.q + d.q * distance,
    r: origin.r + d.r * distance,
  };
}

function buildDemoWeights(): ClassPSOProfile {
  const weights = getDefaultPSOProfile();
  return {
    schemaVersion: weights.schemaVersion,
    knight: { ...weights.knight, p_shield: 0, w_allyProtection: 0.7, w_engagement: 0.7 },
    barbarian: { ...weights.barbarian, p_cleave: 0, w_cluster: 0.9, w_nearest: 0.5 },
    assassin: { ...weights.assassin, p_shadowSlash: 0, w_execute: 0.85, w_backline: 0.7 },
    archer: { ...weights.archer, p_volley: 0, w_effectiveDamage: 0.8, d_kite: 0.5 },
    mage: { ...weights.mage, p_freeze: 0, w_splash: 0.9, d_kite: 0.5 },
  };
}

function opposingTeam(team: Team): Team {
  return team === 'player' ? 'ai' : 'player';
}

function seedFor(classId: UnitClassId, team: Team, tier: Tier, abilityId: AbilityDemoId): number {
  const clsIdx = ['knight', 'barbarian', 'assassin', 'archer', 'mage'].indexOf(classId) + 1;
  const abIdx = ['basic', 'passive', 'super'].indexOf(abilityId) + 1;
  return 1000 + clsIdx * 100 + (team === 'player' ? 10 : 20) + tier * 3 + abIdx;
}

interface PlacedEntityBuilder {
  side: Team;
  unit: PlacedUnit;
  meta: DemoEntityMeta;
  override?: TrainingDemoUnitOverride;
}

function assembleFormations(
  entities: PlacedEntityBuilder[],
  maxTicks: number
): {
  playerFormation: PlacedUnit[];
  aiFormation: PlacedUnit[];
  entityMeta: Record<string, DemoEntityMeta>;
  trainingDemo: TrainingDemoConfig;
} {
  const playerFormation: PlacedUnit[] = [];
  const aiFormation: PlacedUnit[] = [];
  const entityMeta: Record<string, DemoEntityMeta> = {};
  const unitOverrides: Record<string, TrainingDemoUnitOverride> = {};

  for (const item of entities) {
    if (!isValidHex(item.unit.q, item.unit.r)) {
      throw new Error(`Invalid demo hex (${item.unit.q}, ${item.unit.r}) for ${item.unit.id}`);
    }
    if (item.side === 'player') {
      playerFormation.push(item.unit);
    } else {
      aiFormation.push(item.unit);
    }
    entityMeta[item.unit.id] = item.meta;
    if (item.override) {
      unitOverrides[item.unit.id] = item.override;
    }
  }

  return {
    playerFormation,
    aiFormation,
    entityMeta,
    trainingDemo: {
      unitOverrides,
      maxTicks,
      tailTicksAfterTeamWipe: 8,
    },
  };
}

function makeDummyAxial(
  id: string,
  side: Team,
  coord: AxialCoord,
  behavior: NonNullable<DemoEntityMeta['dummyBehavior']>,
  override: TrainingDemoUnitOverride,
  label = 'Target Dummy'
): PlacedEntityBuilder {
  return {
    side,
    unit: {
      id,
      classId: 'barbarian',
      tier: 1,
      q: coord.q,
      r: coord.r,
    },
    meta: {
      id,
      role: 'dummy',
      label,
      dummyBehavior: behavior,
      dummyVariant:
        behavior === 'attacker' || behavior === 'redirect_attacker' ? 'angry' : 'sad',
    },
    override: {
      maxHp: 300,
      hp: 300,
      atk: 0,
      def: 2,
      energy: 0,
      facingDir: DIR_NW, // face NW toward SE-oriented demonstrated unit
      allowMove: false,
      allowBasicAttack: false,
      allowSuper: false,
      ...override,
    },
  };
}

function makeDemoUnitAxial(
  id: string,
  team: Team,
  classId: UnitClassId,
  tier: Tier,
  coord: AxialCoord,
  override: TrainingDemoUnitOverride
): PlacedEntityBuilder {
  const def = CLASS_DEFS[classId];
  return {
    side: team,
    unit: { id, classId, tier, q: coord.q, r: coord.r },
    meta: {
      id,
      role: 'demonstrated',
      label: `${team === 'player' ? def.playerName : def.aiName} (${getTierDisplayName(tier, team)})`,
    },
    override: {
      facingDir: DIR_SE, // Ability Inspector showcases units facing southeast
      ...override,
    },
  };
}

function makeAllyUnitAxial(
  id: string,
  team: Team,
  coord: AxialCoord,
  override: TrainingDemoUnitOverride,
  label = 'Allied Guard'
): PlacedEntityBuilder {
  // Archer shares zero synergy tags with Knight (precision, artillery vs vanguard, dominion)
  return {
    side: team,
    unit: { id, classId: 'archer', tier: 1, q: coord.q, r: coord.r },
    meta: {
      id,
      role: 'ally',
      label,
    },
    override: {
      facingDir: DIR_SE,
      allowMove: false,
      allowBasicAttack: false,
      allowSuper: false,
      ...override,
    },
  };
}

export const AbilityDemoScenarioFactory = {
  create(params: {
    team: Team;
    classId: UnitClassId;
    tier: Tier;
    abilityId: AbilityDemoId;
  }): AbilityDemoScenario {
    const { team, classId, tier, abilityId } = params;
    const def = CLASS_DEFS[classId];
    const stats = getUnitStatsForTier(classId, tier);
    const dummySide = opposingTeam(team);
    const demoId = `demo_${team}_${classId}`;
    const weights = buildDemoWeights();
    const seed = seedFor(classId, team, tier, abilityId);
    const unitName = team === 'player' ? def.playerName : def.aiName;

    const abilityName =
      abilityId === 'basic'
        ? def.basicAttackName[team]
        : abilityId === 'passive'
          ? def.passiveName[team]
          : def.superName[team];

    // 1. KNIGHT / E-403 (SE facing)
    if (classId === 'knight') {
      if (abilityId === 'basic') {
        const casterHex = offsetToAxial(3, 4);
        const dummyHex = stepHex(casterHex, DIR_SE, 1);
        const built = assembleFormations(
          [
            makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
              allowMove: false,
              allowBasicAttack: true,
              allowSuper: false,
              initialActionCooldownTicks: 4,
            }),
            makeDummyAxial('demo_dummy_main', dummySide, dummyHex, 'stationary', {
              maxHp: 240,
              def: 2,
            }),
          ],
          58
        );
        return {
          id: `${team}_${classId}_t${tier}_${abilityId}`,
          team,
          classId,
          tier,
          abilityId,
          abilityName,
          title: `${unitName} · ${abilityName}`,
          summary: `${def.basicAttackDescription[team]} Adjacent strike dealing ${stats.atk} raw ATK.`,
          bounds: { minCol: 2, maxCol: 4, minRow: 2, maxRow: 5 },
          demonstratedUnitId: demoId,
          ...built,
          playerWeights: weights,
          aiWeights: weights,
          seed,
          resetDelayMs: 1300,
          safetyTimeoutMs: 5500,
          completionCheck: (res) => {
            const u = res.telemetry?.units.find((x) => x.id === demoId);
            const attacks = u?.basicAttacks ?? 0;
            return {
              completed: attacks >= 2,
              ticksToShow: Math.min(res.ticks, 54),
              summaryMetric: `${attacks} strikes · ${u?.actualDamageDealt ?? 0} dmg`,
            };
          },
        };
      }

      if (abilityId === 'passive') {
        const radius =
          tier >= 2
            ? CLASS_BALANCE.knightProvocationRadiusT2
            : CLASS_BALANCE.knightProvocationRadiusT1;
        const durSec =
          tier >= 2
            ? CLASS_BALANCE.knightProvocationDurationT2Sec
            : CLASS_BALANCE.knightProvocationDurationT1Sec;
        const casterHex = offsetToAxial(4, 3);
        const frontHex = stepHex(casterHex, DIR_SE, 1);
        const flankHex = stepHex(casterHex, DIR_W, 2);
        const baitHex = stepHex(flankHex, DIR_NW, 1);
        const built = assembleFormations(
          [
            makeAllyUnitAxial(
              'demo_ally_bait',
              team,
              baitHex,
              {
                maxHp: 220,
                hp: 70,
                def: 4,
              },
              team === 'player' ? 'Allied Archer' : 'Allied ==>'
            ),
            makeDummyAxial(
              'demo_dummy_redirect',
              dummySide,
              flankHex,
              'redirect_attacker',
              {
                maxHp: 350,
                atk: 9,
                def: 4,
                facingDir: DIR_NW,
                allowMove: true,
                allowBasicAttack: true,
                basicAttackIntervalTicks: 14,
                initialActionCooldownTicks: 2,
              },
              'Flank Dummy (2 hex)'
            ),
            makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
              incomingAttackCount: CLASS_BALANCE.knightProvocationEveryAttacks - 1,
              allowMove: false,
              allowBasicAttack: false,
              allowSuper: false,
            }),
            makeDummyAxial(
              'demo_dummy_trigger',
              dummySide,
              frontHex,
              'attacker',
              {
                maxHp: 350,
                atk: 10,
                def: 4,
                facingDir: DIR_NW,
                allowMove: false,
                allowBasicAttack: true,
                basicAttackIntervalTicks: 20,
                initialActionCooldownTicks: 5,
              },
              'Front Dummy (1 hex)'
            ),
          ],
          58
        );
        return {
          id: `${team}_${classId}_t${tier}_${abilityId}`,
          team,
          classId,
          tier,
          abilityId,
          abilityName,
          title: `${unitName} · ${abilityName}`,
          summary: `${CLASS_BALANCE.knightProvocationEveryAttacks}th hit taken triggers ${radius}-hex provocation (${durSec}s), pulling nearby attackers onto ${unitName}.`,
          setupNote: `Starts one qualifying hit away from provocation so the next dummy attack triggers it immediately.`,
          bounds: { minCol: 1, maxCol: 6, minRow: 1, maxRow: 5 },
          demonstratedUnitId: demoId,
          ...built,
          playerWeights: weights,
          aiWeights: weights,
          seed,
          resetDelayMs: 1400,
          safetyTimeoutMs: 6000,
          completionCheck: (res) => {
            const u = res.telemetry?.units.find((x) => x.id === demoId);
            const forced = res.telemetry?.tactical?.byTeam[dummySide].attacksForcedByTaunt ?? 0;
            const passives = u?.passiveActivations ?? 0;
            return {
              completed: passives >= 1 && forced >= 1,
              ticksToShow: Math.min(res.ticks, 54),
              summaryMetric: `${radius}-hex taunt (${durSec}s) · ${forced} redirected hit${forced === 1 ? '' : 's'}`,
            };
          },
        };
      }

      // Knight / E-403 Super
      const isT3 = tier === 3;
      const casterHex = offsetToAxial(3, 4);
      const frontHex = stepHex(casterHex, DIR_SE, 1);
      const allyHex = offsetToAxial(3 + CLASS_BALANCE.knightAllyShieldRadiusT3, 4);
      const flankHex = stepHex(allyHex, DIR_W, 1);
      const entities: PlacedEntityBuilder[] = isT3
        ? [
            makeDummyAxial(
              'demo_dummy_flank',
              dummySide,
              flankHex,
              'attacker',
              {
                maxHp: 400,
                atk: 15,
                def: 3,
                facingDir: DIR_E,
                allowMove: false,
                allowBasicAttack: true,
                basicAttackIntervalTicks: 18,
                initialActionCooldownTicks: 10,
              },
              'Flank Attacker'
            ),
            makeAllyUnitAxial(
              'demo_ally_shield',
              team,
              allyHex,
              {
                maxHp: 180,
                hp: 90,
                def: 2,
              },
              team === 'player' ? 'Allied Archer' : 'Allied ==>'
            ),
            makeAllyUnitAxial('demo_ally_unshielded', team, stepHex(casterHex, DIR_NW, 1),
              { maxHp: 180, hp: 180, def: 2 }, 'Healthy Ally'),
            makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
              energy: stats.energyCost,
              allowMove: false,
              allowBasicAttack: true,
              allowSuper: true,
              initialActionCooldownTicks: 1,
            }),
            makeDummyAxial(
              'demo_dummy_front',
              dummySide,
              frontHex,
              'attacker',
              {
                maxHp: 400,
                atk: 18,
                def: 3,
                facingDir: DIR_NW,
                allowMove: false,
                allowBasicAttack: true,
                basicAttackIntervalTicks: 18,
                initialActionCooldownTicks: 8,
              },
              'Front Attacker'
            ),
          ]
        : [
            makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
              energy: stats.energyCost,
              allowMove: false,
              allowBasicAttack: true,
              allowSuper: true,
              initialActionCooldownTicks: 1,
            }),
            makeDummyAxial(
              'demo_dummy_front',
              dummySide,
              frontHex,
              'attacker',
              {
                maxHp: 400,
                atk: 18,
                def: 3,
                facingDir: DIR_NW,
                allowMove: false,
                allowBasicAttack: true,
                basicAttackIntervalTicks: 18,
                initialActionCooldownTicks: 8,
              },
              'Front Attacker'
            ),
          ];
      const built = assembleFormations(entities, 56);
      return {
        id: `${team}_${classId}_t${tier}_${abilityId}`,
        team,
        classId,
        tier,
        abilityId,
        abilityName,
        title: `${unitName} · ${abilityName}`,
        summary: isT3
          ? `30% self-shield and one nonreflective bubble within ${CLASS_BALANCE.knightAllyShieldRadiusT3} hexes. The bubble raises the ally's shield to 20% of the caster's maximum HP.`
          : `20% max-HP self-shield (${CLASS_BALANCE.knightShieldDurationSec}s), absorbing incoming dummy damage.`,
        setupNote: isT3 ? 'The caster starts charged so the wounded ally receives a bubble five hexes away.'
          : `Starts at full ${team === 'player' ? 'Mana' : 'Energy'} (${stats.energyCost}) to demonstrate ${abilityName} immediately.`,
        bounds: isT3
          ? { minCol: 1, maxCol: 9, minRow: 2, maxRow: 6 }
          : { minCol: 2, maxCol: 5, minRow: 2, maxRow: 5 },
        demonstratedUnitId: demoId,
        ...built,
        playerWeights: weights,
        aiWeights: weights,
        seed,
        resetDelayMs: 1400,
        safetyTimeoutMs: 5500,
        completionCheck: (res) => {
          const u = res.telemetry?.units.find((x) => x.id === demoId);
          return {
            completed:
              (u?.supersCast ?? 0) >= 1 &&
              (u?.shieldAbsorbed ?? 0) > 0 &&
              (!isT3 || (u?.shieldGrantedAllies ?? 0) > 0),
            ticksToShow: Math.min(res.ticks, 50),
            summaryMetric: isT3
              ? `+${u?.shieldGrantedSelf ?? 0} self / +${u?.shieldGrantedAllies ?? 0} ally shield · ${
                  (u?.shieldAbsorbed ?? 0) + (u?.shieldAbsorbedForAllies ?? 0)
                } absorbed`
              : `+${u?.shieldGrantedSelf ?? 0} shield · ${u?.shieldAbsorbed ?? 0} absorbed`,
          };
        },
      };
    }

    // 2. BARBARIAN / rzr (SE facing)
    if (classId === 'barbarian') {
      if (abilityId === 'basic') {
        const casterHex = offsetToAxial(3, 4);
        const dummyHex = stepHex(casterHex, DIR_SE, 1);
        const built = assembleFormations(
          [
            makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
              allowMove: false,
              allowBasicAttack: true,
              allowSuper: false,
              initialActionCooldownTicks: 4,
            }),
            makeDummyAxial('demo_dummy_main', dummySide, dummyHex, 'stationary', {
              maxHp: 240,
              def: 2,
            }),
          ],
          52
        );
        return {
          id: `${team}_${classId}_t${tier}_${abilityId}`,
          team,
          classId,
          tier,
          abilityId,
          abilityName,
          title: `${unitName} · ${abilityName}`,
          summary: `${def.basicAttackDescription[team]} Heavy melee strike dealing ${stats.atk} raw ATK.`,
          bounds: { minCol: 2, maxCol: 4, minRow: 2, maxRow: 5 },
          demonstratedUnitId: demoId,
          ...built,
          playerWeights: weights,
          aiWeights: weights,
          seed,
          resetDelayMs: 1300,
          safetyTimeoutMs: 5000,
          completionCheck: (res) => {
            const u = res.telemetry?.units.find((x) => x.id === demoId);
            return {
              completed: (u?.basicAttacks ?? 0) >= 2,
              ticksToShow: Math.min(res.ticks, 48),
              summaryMetric: `${u?.basicAttacks ?? 0} cleaves · ${u?.actualDamageDealt ?? 0} dmg`,
            };
          },
        };
      }

      if (abilityId === 'passive') {
        const startHp = Math.floor(stats.hp * CLASS_BALANCE.barbarianFrenzyHpThreshold) + 2;
        const atkBonusPct = Math.round(100 * (tier >= 2 ? CLASS_BALANCE.barbarianFrenzyAtkPctT2 : CLASS_BALANCE.barbarianFrenzyAtkPctT1));
        const spdBonusPct = Math.round(100 * (tier >= 2 ? CLASS_BALANCE.barbarianFrenzySpeedPctT2 : CLASS_BALANCE.barbarianFrenzySpeedPctT1));
        const casterHex = offsetToAxial(3, 4);
        const dummyHex = stepHex(casterHex, DIR_SE, 1);
        const built = assembleFormations(
          [
            makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
              hp: startHp,
              attackCount: 0,
              allowMove: false,
              allowBasicAttack: true,
              allowSuper: false,
              initialActionCooldownTicks: 2,
            }),
            makeDummyAxial('demo_dummy_main', dummySide, dummyHex, 'attacker', {
              maxHp: 450,
              atk: 14,
              def: 2,
              facingDir: DIR_NW,
              allowMove: false,
              allowBasicAttack: true,
              basicAttackIntervalTicks: 100,
              initialActionCooldownTicks: 10,
            }),
          ],
          70
        );
        return {
          id: `${team}_${classId}_t${tier}_${abilityId}`,
          team,
          classId,
          tier,
          abilityId,
          abilityName,
          title: `${unitName} · ${abilityName}`,
          summary: `Below ${CLASS_BALANCE.barbarianFrenzyHpThreshold * 100}% HP, gain +${atkBonusPct}% ATK and +${spdBonusPct}% attack speed. Heal ${CLASS_BALANCE.barbarianHealPctMaxHp * 100}% max HP every ${CLASS_BALANCE.barbarianHealEveryAttacks} basic attacks.`,
          setupNote: `Starts slightly above 50% HP (${startHp}/${stats.hp}) so the dummy strike triggers ${abilityName}.`,
          bounds: { minCol: 2, maxCol: 4, minRow: 2, maxRow: 5 },
          demonstratedUnitId: demoId,
          ...built,
          playerWeights: weights,
          aiWeights: weights,
          seed,
          resetDelayMs: 1400,
          safetyTimeoutMs: 6500,
          completionCheck: (res) => {
            const u = res.telemetry?.units.find((x) => x.id === demoId);
            return {
              completed: (u?.passiveActivations ?? 0) >= 2 && (u?.healingDone ?? 0) > 0,
              ticksToShow: Math.min(res.ticks, 66),
              summaryMetric: `Frenzy +${atkBonusPct}%/${spdBonusPct}% · Healed +${u?.healingDone ?? 0} HP`,
            };
          },
        };
      }

      // Barbarian / rzr Super — 6 surrounding dummies; T3 knocks back all 6 and stuns all 6
      const isT3 = tier === 3;
      const casterHex = offsetToAxial(4, 3);
      const ringDirs = [
        { id: 'demo_dummy_e', dir: DIR_E, facingDir: DIR_W },
        { id: 'demo_dummy_ne', dir: DIR_NE, facingDir: DIR_SW },
        { id: 'demo_dummy_nw', dir: DIR_NW, facingDir: DIR_SE },
        { id: 'demo_dummy_w', dir: DIR_W, facingDir: DIR_E },
        { id: 'demo_dummy_sw', dir: DIR_SW, facingDir: DIR_NE },
        { id: 'demo_dummy_se', dir: DIR_SE, facingDir: DIR_NW },
      ];
      const entities: PlacedEntityBuilder[] = [
        makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
          energy: stats.energyCost,
          allowMove: false,
          allowBasicAttack: true,
          allowSuper: true,
          initialActionCooldownTicks: 1,
        }),
        ...ringDirs.map((spec) =>
          makeDummyAxial(
            spec.id,
            dummySide,
            stepHex(casterHex, spec.dir, 1),
            'stationary',
            {
              maxHp: 260,
              def: 2,
              facingDir: spec.facingDir,
            }
          )
        ),
      ];
      const built = assembleFormations(entities, 52);
      return {
        id: `${team}_${classId}_t${tier}_${abilityId}`,
        team,
        classId,
        tier,
        abilityId,
        abilityName,
        title: `${unitName} · ${abilityName}`,
        summary: isT3
          ? `Sweeps all 6 adjacent hexes (42 raw, 3 DEF pen), knocks all hit enemies back 1 hex, and stuns them for ${CLASS_BALANCE.barbarianStunSec}s.`
          : 'Sweeps all 6 adjacent hexes for 30 raw AoE damage.',
        setupNote: `Starts at full ${team === 'player' ? 'Mana' : 'Energy'} (${stats.energyCost}) surrounded by 6 dummies.`,
        bounds: { minCol: 2, maxCol: 6, minRow: 1, maxRow: 5 },
        demonstratedUnitId: demoId,
        ...built,
        playerWeights: weights,
        aiWeights: weights,
        seed,
        resetDelayMs: 1400,
        safetyTimeoutMs: 5500,
        completionCheck: (res) => {
          const u = res.telemetry?.units.find((x) => x.id === demoId);
          const stunnedCount = (res.snapshots ?? []).reduce((best, snap) => {
            const c = snap.units.filter((x) => x.team === dummySide && x.stunTicks > 0).length;
            return Math.max(best, c);
          }, 0);
          return {
            completed: (u?.supersCast ?? 0) >= 1 && (!isT3 || stunnedCount === 6),
            ticksToShow: Math.min(res.ticks, 44),
            summaryMetric: isT3
              ? `6 targets knocked back & stunned (${CLASS_BALANCE.barbarianStunSec}s)`
              : `6 adjacent targets cleaved · 30 raw AoE`,
          };
        },
      };
    }

    // 3. ASSASSIN / .exe (SE facing)
    if (classId === 'assassin') {
      if (abilityId === 'basic') {
        const casterHex = offsetToAxial(3, 4);
        const dummyHex = stepHex(casterHex, DIR_SE, 1);
        const built = assembleFormations(
          [
            makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
              initialVanishTicks: 0,
              allowMove: false,
              allowBasicAttack: true,
              allowSuper: false,
              initialActionCooldownTicks: 4,
            }),
            makeDummyAxial('demo_dummy_main', dummySide, dummyHex, 'stationary', {
              maxHp: 220,
              def: 2,
            }),
          ],
          42
        );
        return {
          id: `${team}_${classId}_t${tier}_${abilityId}`,
          team,
          classId,
          tier,
          abilityId,
          abilityName,
          title: `${unitName} · ${abilityName}`,
          summary: `${def.basicAttackDescription[team]} High-crit melee strike dealing ${stats.atk} raw ATK (${Math.round(
            stats.critRate * 100
          )}% crit).`,
          bounds: { minCol: 2, maxCol: 4, minRow: 2, maxRow: 5 },
          demonstratedUnitId: demoId,
          ...built,
          playerWeights: weights,
          aiWeights: weights,
          seed,
          resetDelayMs: 1300,
          safetyTimeoutMs: 4800,
          completionCheck: (res) => {
            const u = res.telemetry?.units.find((x) => x.id === demoId);
            return {
              completed: (u?.basicAttacks ?? 0) >= 2,
              ticksToShow: Math.min(res.ticks, 38),
              summaryMetric: `${u?.basicAttacks ?? 0} strikes · ${u?.actualDamageDealt ?? 0} dmg`,
            };
          },
        };
      }

      if (abilityId === 'passive') {
        const stealth = getAssassinStealthConfig(tier);
        const ambushPct = Math.round((stealth.ambushMultiplier - 1) * 100);
        const casterHex = offsetToAxial(2, 5);
        const fragileHex = stepHex(casterHex, DIR_SE, 1);
        const ambushHex = stepHex(casterHex, DIR_SE, 3);
        const built = assembleFormations(
          [
            makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
              allowMove: true,
              allowBasicAttack: true,
              allowSuper: false,
              initialActionCooldownTicks: 8,
            }),
            makeDummyAxial(
              'demo_dummy_fragile',
              dummySide,
              fragileHex,
              'low_hp',
              {
                maxHp: 60,
                hp: 12,
                def: 0,
                facingDir: DIR_NW,
              },
              'Low-HP Dummy'
            ),
            makeDummyAxial(
              'demo_dummy_ambush',
              dummySide,
              ambushHex,
              'attacker',
              {
                maxHp: 260,
                hp: 260,
                atk: 8,
                def: 2,
                facingDir: DIR_NW,
                allowMove: false,
                allowBasicAttack: true,
                basicAttackIntervalTicks: 18,
                initialActionCooldownTicks: 2,
              },
              'Ambush Target'
            ),
          ],
          68
        );
        return {
          id: `${team}_${classId}_t${tier}_${abilityId}`,
          team,
          classId,
          tier,
          abilityId,
          abilityName,
          title: `${unitName} · ${abilityName}`,
          summary: `Opens hidden for up to ${stealth.openingSec}s, ending after the first hit. Takedowns grant ${stealth.killSec}s of concealment${ambushPct > 0 ? ` and prime a ${ambushPct}% Ambush bonus` : ''}.`,
          bounds: { minCol: 1, maxCol: 5, minRow: 1, maxRow: 5 },
          demonstratedUnitId: demoId,
          ...built,
          playerWeights: weights,
          aiWeights: weights,
          seed,
          resetDelayMs: 1400,
          safetyTimeoutMs: 6500,
          completionCheck: (res) => {
            const u = res.telemetry?.units.find((x) => x.id === demoId);
            return {
              completed: (u?.kills ?? 0) >= 1 && (u?.killStealthActivations ?? 0) >= 1 && (u?.basicAttacks ?? 0) >= 2,
              ticksToShow: Math.min(res.ticks, 60),
              summaryMetric: `${stealth.openingSec}s opening · ${stealth.killSec}s on kill`,
            };
          },
        };
      }

      // Assassin / .exe Super: attacks adjacent dummy first to reach full energy, then teleports behind farther dummy (3 farther dummies at T3)
      const isT3 = tier === 3;
      const casterHex = offsetToAxial(1, 5); // {q: -1, r: 5}
      const adjacentHex = stepHex(casterHex, DIR_SE, 1); // {q: 0, r: 4} -> (2, 4)
      const upperFarHex = offsetToAxial(4, 5); // {q: 2, r: 5}, dist 3 from caster, rear (5, 4)
      const midHex = offsetToAxial(4, 3); // {q: 3, r: 3}, dist 4 from caster, rear (5, 2)
      const farHex = stepHex(casterHex, DIR_SE, 4); // {q: 3, r: 1} -> (3, 1), rear (4, 0)
      const entities: PlacedEntityBuilder[] = isT3
        ? [
            makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
              energy: stats.energyCost - 1,
              initialVanishTicks: 0,
              allowMove: false,
              allowBasicAttack: true,
              allowSuper: true,
              initialActionCooldownTicks: 2,
            }),
            makeDummyAxial(
              'demo_dummy_adjacent',
              dummySide,
              adjacentHex,
              'stationary',
              {
                maxHp: 320,
                hp: 320,
                def: 6,
                facingDir: DIR_NW,
              },
              'Front Dummy'
            ),
            makeDummyAxial(
              'demo_dummy_upper_far',
              dummySide,
              upperFarHex,
              'stationary',
              {
                maxHp: 140,
                hp: 140,
                def: 6,
                facingDir: DIR_NW,
              },
              'Upper Target (3 hex)'
            ),
            makeDummyAxial(
              'demo_dummy_mid',
              dummySide,
              midHex,
              'stationary',
              {
                maxHp: 140,
                hp: 140,
                def: 6,
                facingDir: DIR_NW,
              },
              'Flank Dummy (4 hex)'
            ),
            makeDummyAxial(
              'demo_dummy_far',
              dummySide,
              farHex,
              'low_hp',
              {
                maxHp: 220,
                hp: 26,
                def: 0,
                facingDir: DIR_NW,
              },
              'Backline Target (4 hex)'
            ),
          ]
        : [
            makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
              energy: stats.energyCost - 1,
              initialVanishTicks: 0,
              allowMove: false,
              allowBasicAttack: true,
              allowSuper: true,
              initialActionCooldownTicks: 2,
            }),
            makeDummyAxial(
              'demo_dummy_adjacent',
              dummySide,
              adjacentHex,
              'stationary',
              {
                maxHp: 320,
                hp: 320,
                def: 2,
                facingDir: DIR_NW,
              },
              'Front Dummy'
            ),
            makeDummyAxial(
              'demo_dummy_far',
              dummySide,
              farHex,
              'low_hp',
              {
                maxHp: 140,
                hp: 70,
                def: 2,
                facingDir: DIR_NW,
              },
              'Backline Target (4 hex)'
            ),
          ];
      const built = assembleFormations(entities, isT3 ? 64 : 56);
      return {
        id: `${team}_${classId}_t${tier}_${abilityId}`,
        team,
        classId,
        tier,
        abilityId,
        abilityName,
        title: `${unitName} · ${abilityName}`,
        summary: isT3
          ? `Clones strike targets within ${CLASS_BALANCE.assassinSuperRadiusT3} hexes. The caster relocates to the landing that dealt the most HP damage.`
          : `Teleports next to the farthest reachable target within ${CLASS_BALANCE.assassinSuperRadiusT1} hexes.`,
        setupNote: isT3
          ? `Starts 1 ${team === 'player' ? 'Mana' : 'Energy'} below full (${stats.energyCost - 1}/${stats.energyCost}) so ${unitName} strikes once, then 3 clones blink to the 3 farther dummies.`
          : `Starts 1 ${team === 'player' ? 'Mana' : 'Energy'} below full (${stats.energyCost - 1}/${stats.energyCost}) so ${unitName} strikes once, then teleports behind the far dummy.`,
        bounds: { minCol: 1, maxCol: 5, minRow: 0, maxRow: 5 },
        demonstratedUnitId: demoId,
        ...built,
        playerWeights: weights,
        aiWeights: weights,
        seed,
        resetDelayMs: 1400,
        safetyTimeoutMs: 5500,
        completionCheck: (res) => {
          const u = res.telemetry?.units.find((x) => x.id === demoId);
          const cloneCast = res.logs.find((l) => l.shadowSlash)?.shadowSlash;
          return {
            completed:
              (u?.basicAttacks ?? 0) >= 1 &&
              (u?.supersCast ?? 0) >= 1 &&
              (!isT3 ||
                ((cloneCast?.clones.length ?? 0) === 3 &&
                  cloneCast!.clones.every((c) => c.targetDistance >= 3))),
            ticksToShow: Math.min(res.ticks, isT3 ? 58 : 50),
            summaryMetric: isT3
              ? `${cloneCast?.clones.length ?? 0} clones blinked to far targets · backline kill + 1 ${team === 'player' ? 'Mana' : 'Energy'} refund`
              : `Strike → 4-hex blink behind target · ${u?.actualDamageDealt ?? 0} dmg`,
          };
        },
      };
    }

    // 4. ARCHER / ==> (SE facing)
    if (classId === 'archer') {
      if (abilityId === 'basic') {
        const casterHex = offsetToAxial(1, 5);
        const dummyHex = stepHex(casterHex, DIR_SE, 4);
        const built = assembleFormations(
          [
            makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
              allowMove: false,
              allowBasicAttack: true,
              allowSuper: false,
              initialActionCooldownTicks: 4,
            }),
            makeDummyAxial(
              'demo_dummy_main',
              dummySide,
              dummyHex,
              'stationary',
              {
                maxHp: 240,
                def: 2,
              },
              'Range Dummy (4 hex)'
            ),
          ],
          42
        );
        return {
          id: `${team}_${classId}_t${tier}_${abilityId}`,
          team,
          classId,
          tier,
          abilityId,
          abilityName,
          title: `${unitName} · ${abilityName}`,
          summary: `${def.basicAttackDescription[team]} 4-hex ranged strike dealing ${stats.atk} raw ATK.`,
          bounds: { minCol: 1, maxCol: 4, minRow: 1, maxRow: 5 },
          demonstratedUnitId: demoId,
          ...built,
          playerWeights: weights,
          aiWeights: weights,
          seed,
          resetDelayMs: 1300,
          safetyTimeoutMs: 4800,
          completionCheck: (res) => {
            const u = res.telemetry?.units.find((x) => x.id === demoId);
            return {
              completed: (u?.basicAttacks ?? 0) >= 2,
              ticksToShow: Math.min(res.ticks, 38),
              summaryMetric: `${u?.basicAttacks ?? 0} shots at 4-hex range`,
            };
          },
        };
      }

      if (abilityId === 'passive') {
        const ramp = getArcherRamp(tier);
        const casterHex = offsetToAxial(1, 5);
        const dummyHex = stepHex(casterHex, DIR_SE, 4);
        const built = assembleFormations(
          [
            makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
              attackCount: ramp.interval - 1,
              allowMove: false,
              allowBasicAttack: true,
              allowSuper: false,
              initialActionCooldownTicks: 2,
            }),
            makeDummyAxial(
              'demo_dummy_main',
              dummySide,
              dummyHex,
              'stationary',
              {
                maxHp: 600,
                def: 2,
              },
              'Durable Dummy'
            ),
          ],
          110
        );
        return {
          id: `${team}_${classId}_t${tier}_${abilityId}`,
          team,
          classId,
          tier,
          abilityId,
          abilityName,
          title: `${unitName} · ${abilityName}`,
          summary: `Every ${ramp.interval} hits grants +${CLASS_BALANCE.archerRampPctPerStack * 100}% attack speed, up to ${ramp.maxStacks} stacks.`,
          setupNote: `Accelerated start: pre-seeded at ${ramp.interval - 1} shots so shot 1 grants stack 1 (Normal: ${ramp.interval} shots/stack).`,
          bounds: { minCol: 1, maxCol: 4, minRow: 1, maxRow: 5 },
          demonstratedUnitId: demoId,
          ...built,
          playerWeights: weights,
          aiWeights: weights,
          seed,
          resetDelayMs: 1400,
          safetyTimeoutMs: 7500,
          completionCheck: (res) => {
            const finalU = res.finalUnits.find((x) => x.id === demoId);
            const maxReached = Math.max(
              finalU?.atkSpeedStacks ?? 0,
              ...(res.snapshots ?? []).map(
                (s) => s.units.find((x) => x.id === demoId)?.atkSpeedStacks ?? 0
              )
            );
            return {
              completed: maxReached >= ramp.maxStacks,
              ticksToShow: Math.min(res.ticks, 108),
              summaryMetric: `${maxReached}/${ramp.maxStacks} stacks (+${maxReached * 15}% ATK SPD)`,
            };
          },
        };
      }

      // Archer / ==> Super: place dummies along every SE firing ray for both 3-ray (T1/T2) and 5-ray (T3)
      const superCfg = getArcherSuper(tier);
      const casterHex = offsetToAxial(1, 5);
      const aimHex = stepHex(casterHex, DIR_SE, 3);
      const farCenterHex = stepHex(casterHex, DIR_SE, 5);
      const rays = getArcherBarrageRays(casterHex, DIR_SE, aimHex, superCfg.projectileCount);

      const usedKeys = new Set<string>([hexKey(casterHex.q, casterHex.r), hexKey(aimHex.q, aimHex.r)]);
      const rayDummies: PlacedEntityBuilder[] = [
        makeDummyAxial(
          'demo_dummy_aim',
          dummySide,
          aimHex,
          'stationary',
          {
            maxHp: 300,
            def: 4,
          },
          'Center Ray Target'
        ),
      ];

      if (isValidHex(farCenterHex.q, farCenterHex.r) && !usedKeys.has(hexKey(farCenterHex.q, farCenterHex.r))) {
        usedKeys.add(hexKey(farCenterHex.q, farCenterHex.r));
        rayDummies.push(
          makeDummyAxial(
            'demo_dummy_far_line',
            dummySide,
            farCenterHex,
            'stationary',
            {
              maxHp: 300,
              def: 4,
            },
            '5-Hex Line Target'
          )
        );
      }

      let minCol = axialToOffset(casterHex.q, casterHex.r).col;
      let maxCol = Math.max(minCol, axialToOffset(farCenterHex.q, farCenterHex.r).col);
      let minRow = axialToOffset(farCenterHex.q, farCenterHex.r).row;
      let maxRow = axialToOffset(casterHex.q, casterHex.r).row;

      const midRayIndex = Math.floor(rays.length / 2);
      rays.forEach((ray, rayIdx) => {
        if (rayIdx === midRayIndex) return;
        const chosen =
          ray.hexes.find((h) => !usedKeys.has(hexKey(h.q, h.r)) && hexDistance(casterHex, h) >= 3) ??
          ray.hexes.find((h) => !usedKeys.has(hexKey(h.q, h.r)));
        if (chosen) {
          usedKeys.add(hexKey(chosen.q, chosen.r));
          const off = axialToOffset(chosen.q, chosen.r);
          minCol = Math.min(minCol, off.col);
          maxCol = Math.max(maxCol, off.col);
          minRow = Math.min(minRow, off.row);
          maxRow = Math.max(maxRow, off.row);
          rayDummies.push(
            makeDummyAxial(
              `demo_dummy_ray_${rayIdx}`,
              dummySide,
              chosen,
              'stationary',
              {
                maxHp: 300,
                def: 4,
              },
              `Ray ${rayIdx + 1} Target`
            )
          );
        }
      });

      const built = assembleFormations(
        [
          makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
            energy: stats.energyCost,
            allowMove: false,
            allowBasicAttack: false,
            allowSuper: true,
            initialActionCooldownTicks: 1,
          }),
          ...rayDummies,
        ],
        38
      );
      return {
        id: `${team}_${classId}_t${tier}_${abilityId}`,
        team,
        classId,
        tier,
        abilityId,
        abilityName,
        title: `${unitName} · ${abilityName}`,
        summary: `Fires ${superCfg.projectileCount} piercing rays (${superCfg.rawDamage} raw, ${superCfg.ignoreDef} DEF pen) up to 6 hexes.`,
        setupNote: `Dummies aligned along all ${superCfg.projectileCount} firing rays; starts at full ${team === 'player' ? 'Mana' : 'Energy'} (${stats.energyCost}).`,
        bounds: {
          minCol: Math.max(0, minCol),
          maxCol: Math.min(9, maxCol + 1),
          minRow: Math.max(0, minRow),
          maxRow: Math.min(6, maxRow),
        },
        demonstratedUnitId: demoId,
        ...built,
        playerWeights: weights,
        aiWeights: weights,
        seed,
        resetDelayMs: 1400,
        safetyTimeoutMs: 4800,
        completionCheck: (res) => {
          const barrage = res.logs.find((l) => l.archerBarrage)?.archerBarrage;
          return {
            completed: Boolean(barrage) && barrage!.projectileCount === superCfg.projectileCount,
            ticksToShow: Math.min(res.ticks, 34),
            summaryMetric: `${barrage?.projectileCount ?? 0} rays · ${barrage?.hits ?? 0} total hits (${superCfg.ignoreDef} DEF pen)`,
          };
        },
      };
    }

    // 5. MAGE / Z4P (SE facing)
    if (abilityId === 'basic') {
      const casterHex = offsetToAxial(1, 5);
      const dummyHex = stepHex(casterHex, DIR_SE, 3);
      const built = assembleFormations(
        [
          makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
            allowMove: false,
            allowBasicAttack: true,
            allowSuper: false,
            initialActionCooldownTicks: 4,
          }),
          makeDummyAxial('demo_dummy_main', dummySide, dummyHex, 'stationary', {
            maxHp: 220,
            def: 2,
          }),
        ],
        48
      );
      return {
        id: `${team}_${classId}_t${tier}_${abilityId}`,
        team,
        classId,
        tier,
        abilityId,
        abilityName,
        title: `${unitName} · ${abilityName}`,
        summary: `${def.basicAttackDescription[team]} 3-hex ranged strike dealing ${stats.atk} raw ATK.`,
        bounds: { minCol: 1, maxCol: 4, minRow: 1, maxRow: 5 },
        demonstratedUnitId: demoId,
        ...built,
        playerWeights: weights,
        aiWeights: weights,
        seed,
        resetDelayMs: 1300,
        safetyTimeoutMs: 5000,
        completionCheck: (res) => {
          const u = res.telemetry?.units.find((x) => x.id === demoId);
          return {
            completed: (u?.basicAttacks ?? 0) >= 2,
            ticksToShow: Math.min(res.ticks, 44),
            summaryMetric: `${u?.basicAttacks ?? 0} casts · ${u?.actualDamageDealt ?? 0} dmg`,
          };
        },
      };
    }

    if (abilityId === 'passive') {
      const splashPct = tier >= 2 ? 50 : 30;
      const rearCount = tier >= 2 ? CLASS_BALANCE.mageSplashHexesT2 : CLASS_BALANCE.mageSplashHexesT1;
      // Primary sits on center row=3 so it outranks NE neighbor on row=4 in target selection.
      const casterHex = offsetToAxial(1, 6);
      const primaryHex = stepHex(casterHex, DIR_SE, 3);
      const built = assembleFormations(
        [
          makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
            allowMove: false,
            allowBasicAttack: true,
            allowSuper: false,
            initialActionCooldownTicks: 4,
          }),
          makeDummyAxial(
            'demo_dummy_primary',
            dummySide,
            primaryHex,
            'stationary',
            {
              maxHp: 280,
              def: 2,
            },
            'Primary Target'
          ),
          // 4 far-side adjacent hexes for incomingDir = NW: dirs SW, SE, E, NE
          makeDummyAxial(
            'demo_dummy_rear_sw',
            dummySide,
            stepHex(primaryHex, DIR_SW, 1),
            'stationary',
            { maxHp: 240, def: 2 },
            'Rear SW'
          ),
          makeDummyAxial(
            'demo_dummy_rear_se',
            dummySide,
            stepHex(primaryHex, DIR_SE, 1),
            'stationary',
            { maxHp: 240, def: 2 },
            'Rear SE'
          ),
          makeDummyAxial(
            'demo_dummy_rear_e',
            dummySide,
            stepHex(primaryHex, DIR_E, 1),
            'stationary',
            { maxHp: 240, def: 2 },
            'Far E'
          ),
          makeDummyAxial(
            'demo_dummy_rear_ne',
            dummySide,
            stepHex(primaryHex, DIR_NE, 1),
            'stationary',
            { maxHp: 240, def: 2 },
            'Far NE'
          ),
        ],
        52
      );
      return {
        id: `${team}_${classId}_t${tier}_${abilityId}`,
        team,
        classId,
        tier,
        abilityId,
        abilityName,
        title: `${unitName} · ${abilityName}`,
        summary: `Basic attacks splash ${splashPct}% ATK onto ${rearCount} far-side adjacent hexes behind the primary target.`,
        bounds: { minCol: 1, maxCol: 4, minRow: 2, maxRow: 6 },
        demonstratedUnitId: demoId,
        ...built,
        playerWeights: weights,
        aiWeights: weights,
        seed,
        resetDelayMs: 1300,
        safetyTimeoutMs: 5200,
        completionCheck: (res) => {
          const u = res.telemetry?.units.find((x) => x.id === demoId);
          const splashHits = res.telemetry?.tactical?.byTeam[team].mageSplashHits ?? 0;
          return {
            completed: (u?.basicAttacks ?? 0) >= 1 && splashHits >= rearCount,
            ticksToShow: Math.min(res.ticks, 48),
            summaryMetric: `${rearCount}-hex splash (${splashPct}% ATK) · ${splashHits} total arc hits`,
          };
        },
      };
    }

    // Mage / Z4P Super
    const isT3 = tier === 3;
    const freezeSec = isT3 ? CLASS_BALANCE.mageSuperFreezeSecT3 : CLASS_BALANCE.mageSuperFreezeSecT1;
    const rawDmg = isT3 ? CLASS_BALANCE.mageSuperRawT3 : CLASS_BALANCE.mageSuperRawT1;
    const ccWord = MAGE_STATUS.immobilized[team];
    const casterHex = offsetToAxial(1, 6);
    const centerHex = stepHex(casterHex, DIR_SE, 3);
    const built = assembleFormations(
      [
        makeDemoUnitAxial(demoId, team, classId, tier, casterHex, {
          energy: stats.energyCost,
          allowMove: false,
          allowBasicAttack: false,
          allowSuper: true,
          initialActionCooldownTicks: 1,
        }),
        makeDummyAxial(
          'demo_dummy_center',
          dummySide,
          centerHex,
          'stationary',
          { maxHp: 240, def: 2 },
          'Cluster Center'
        ),
        makeDummyAxial('demo_dummy_sw', dummySide, stepHex(centerHex, DIR_SW, 1), 'stationary', {
          maxHp: 240,
          def: 2,
        }),
        makeDummyAxial('demo_dummy_se', dummySide, stepHex(centerHex, DIR_SE, 1), 'stationary', {
          maxHp: 240,
          def: 2,
        }),
        makeDummyAxial('demo_dummy_e', dummySide, stepHex(centerHex, DIR_E, 1), 'stationary', {
          maxHp: 240,
          def: 2,
        }),
      ],
      isT3 ? 90 : 52
    );
    return {
      id: `${team}_${classId}_t${tier}_${abilityId}`,
      team,
      classId,
      tier,
      abilityId,
      abilityName,
      title: `${unitName} · ${abilityName}`,
      summary: isT3
        ? `7-hex blast (${rawDmg} raw), ${freezeSec}s ${ccWord}, ${CLASS_BALANCE.mageSuperShatterBonus} raw ${MAGE_STATUS.secondaryHit[team]} at thaw, plus ${CLASS_BALANCE.mageFrostFieldSec}s ${MAGE_STATUS.field[team]} slow.`
        : `7-hex blast dealing ${rawDmg} raw damage and leaving targets ${ccWord.toLowerCase()} for ${freezeSec}s.`,
      setupNote: `Starts at full ${team === 'player' ? 'Mana' : 'Energy'} (${stats.energyCost}).`,
      bounds: { minCol: 1, maxCol: 4, minRow: 2, maxRow: 6 },
      demonstratedUnitId: demoId,
      ...built,
      playerWeights: weights,
      aiWeights: weights,
      seed,
      resetDelayMs: 1400,
      safetyTimeoutMs: isT3 ? 6500 : 5000,
      completionCheck: (res) => {
        const u = res.telemetry?.units.find((x) => x.id === demoId);
        const sawFrozen = res.snapshots?.some((s) =>
          s.units.some((x) => x.team === dummySide && x.freezeTicks > 0)
        );
        const sawShatter = res.snapshots?.some((s) =>
          s.effects.some((e) => e.type === 'shatter')
        );
        const sawFieldSlow = res.snapshots?.some((s) =>
          s.units.some((x) => x.team === dummySide && (x.atkSlowTicks > 0 || x.moveSlowTicks > 0))
        );
        return {
          completed:
            (u?.supersCast ?? 0) >= 1 &&
            Boolean(sawFrozen) &&
            (!isT3 || (Boolean(sawShatter) && Boolean(sawFieldSlow))),
          ticksToShow: Math.min(res.ticks, isT3 ? 86 : 48),
          summaryMetric: isT3
            ? `${freezeSec}s ${ccWord} → ${MAGE_STATUS.secondaryHit[team]} + ${MAGE_STATUS.field[team]}`
            : `4 targets ${ccWord.toLowerCase()} (${freezeSec}s) · ${rawDmg} raw`,
        };
      },
    };
  },
};

export function runAbilityDemoScenario(scenario: AbilityDemoScenario, controllers: CombatControllers = CAMPAIGN_CONTROLLERS): AbilityDemoRunResult {
  const result = runBattleSimulation({
    controllers,
    playerFormation: scenario.playerFormation,
    aiFormation: scenario.aiFormation,
    playerWeights: scenario.playerWeights,
    aiWeights: scenario.aiWeights,
    seed: scenario.seed,
    isOverclock: false,
    recordSnapshots: true,
    recordLogs: true,
    recordTelemetry: true,
    trainingDemo: scenario.trainingDemo,
  });

  const check = scenario.completionCheck(result);
  const snapshots = result.snapshots ?? [];
  let end = Math.min(snapshots.length, Math.max(1, check.ticksToShow + 1));
  while (end < snapshots.length && snapshots[end - 1].retaliationProjectiles?.some((projectile) => projectile.status === 'traveling')) {
    end += 1;
  }
  const playbackSnapshots = snapshots.slice(0, end);

  return {
    scenario,
    result,
    playbackSnapshots,
    completed: check.completed,
    summaryMetric: check.summaryMetric,
  };
}
