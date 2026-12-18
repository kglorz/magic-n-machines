import type { AbilityCastId, SynergyTag } from '../classes';
import type { TargetOption, TacticalDecision } from './tacticalController';
import type { MageChain } from './mageChain';
import type { SeededRNG } from '../rng';
import type { CombatControllers } from './controllerPolicy';
import type {
  AxialCoord, BattleTacticalTelemetry, BattleUnitState, BattleUnitTelemetry, ClassPSOProfile,
  CombatLogEntry, PlacedUnit, PlayerFaction, RetaliationProjectileState, Team, VisualEffect,
} from '../types';

export interface TrainingDemoUnitOverride {
  maxHp?: number;
  hp?: number;
  energy?: number;
  atk?: number;
  def?: number;
  attackCount?: number;
  incomingAttackCount?: number;
  atkSpeedStacks?: number;
  initialVanishTicks?: number;
  facingDir?: number;
  allowMove?: boolean;
  allowBasicAttack?: boolean;
  allowSuper?: boolean;
  basicAttackIntervalTicks?: number;
  initialActionCooldownTicks?: number;
}

export interface TrainingDemoConfig {
  unitOverrides?: Record<string, TrainingDemoUnitOverride>;
  maxTicks?: number;
  tailTicksAfterTeamWipe?: number;
}

export interface BalanceOverrides {
  vanguardThresholds?: readonly [number, number];
  knightProvocationRadiusT1?: number;
  assassinOpenStealthSec?: readonly [number, number];
  assassinKillStealthSec?: readonly [number, number];
  assassinStealthMovePct?: readonly [number, number];
  assassinSuperRaw?: readonly [number, number];
  assassinSuperMissingHpPct?: number;
}

export type TacticalStage = 'original' | 'ability' | 'cost' | 'coordinated' | 'mana';

export interface SimulationOptions {
  tacticalStage?: TacticalStage;
  onMachineDecisionMs?: (elapsed:number)=>void;
  controllers?: CombatControllers;
  recordTacticalDecisions?: boolean;
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  playerWeights?: ClassPSOProfile;
  aiWeights?: ClassPSOProfile;
  seed: number;
  isOverclock: boolean;
  recordSnapshots?: boolean;
  recordLogs?: boolean;
  recordTelemetry?: boolean;
  recordResearch?: boolean;
  assassinExperiment?: 'opening-stealth' | 'teleport-reach' | 'opening-mobility';
  balanceOverrides?: BalanceOverrides;
  trainingDemo?: TrainingDemoConfig;
  playerFaction?: PlayerFaction;
}

export interface SimContext {
  controllers?: CombatControllers;
  targetOptions?: TargetOption[];
  comparison?: TacticalDecision['comparison'];
  tacticalStage?: TacticalStage;
  tick: number;
  units: BattleUnitState[];
  playerWeights: ClassPSOProfile;
  aiWeights: ClassPSOProfile;
  rng: SeededRNG;
  isOverclock: boolean;
  assassinExperiment?: SimulationOptions['assassinExperiment'];
  balanceOverrides?: BalanceOverrides;
  trainingDemo?: TrainingDemoConfig;
  recordSnapshots: boolean;
  recordLogs: boolean;
  recordTelemetry: boolean;
  recordResearch?: boolean;
  playerFaction: PlayerFaction;
  logs: CombatLogEntry[];
  effects: VisualEffect[];
  effectSeq: number;
  retaliationProjectiles: RetaliationProjectileState[];
  projectileSeq: number;
  mageChains: MageChain[];
  chainSeq: number;
  initialPlayerMaxHp: number;
  initialAiMaxHp: number;
  synergyRanks: Record<Team, Partial<Record<SynergyTag, 2 | 3>>>;
  frostFields: { team: Team; hexes: AxialCoord[]; ticks: number }[];
  telemetryMap: Map<string, BattleUnitTelemetry>;
  shieldSourceByUnitId: Map<string, string>;
  allyShieldCredits: Map<string, { sourceId: string; amount: number }[]>;
  stunSourceByUnitId: Map<string, string>;
  freezeSourceByUnitId: Map<string, string>;
  shatterSourceByUnitId: Map<string, string>;
  diedAtTickByUnitId: Map<string, number>;
  unitLastKillTick: Map<string, number>;
  moveLockUntilTickByUnitId: Map<string, number>;
  pendingPassiveLockByUnitId: Map<string, { abilityId: AbilityCastId; startedTick: number; durationTicks: number }>;
  suddenDeathDamage: Record<Team, number>;
  suddenDeathDeaths: Record<Team, number>;
  tactical: BattleTacticalTelemetry;
}

export type TargetingContext = Pick<SimContext, 'units' | 'synergyRanks' | 'tacticalStage' | 'targetOptions'> & {
  assassinExperiment?: SimulationOptions['assassinExperiment'];
  balanceOverrides?: BalanceOverrides;
};

export function isUnitInvisible(unit: BattleUnitState): boolean {
  return unit.classId === 'assassin' && (unit.initialVanishTicks > 0 || unit.killVanishTicks > 0);
}
