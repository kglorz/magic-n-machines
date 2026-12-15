import { COMBAT_RULES_VERSION } from '../classes';
import type { SimulationOptions } from '../combat/state';
import { scoreBattleForTeam } from '../fitness';
import { runGeneticAlgorithm, type GARunOptions } from '../ga';
import { BATTLEFIELD_CONFIG } from '../hex';
import { evaluateEpochIntelligence, type EpochEvaluationOptions } from '../optimization/epochValidation';
import { runSharedPSO, type SharedPSOOptions } from '../optimization/sharedPso';
import { recoverSharedTacticalMemory } from '../optimization/sharedTacticalMemory';
import {
  previewArcherBarrage,
  previewOpeningArcherBarrage,
  runBattleSimulation as runTsBattleSimulation,
  selectOpeningTarget,
} from '../simulator';
import type {
  BattleResult,
  BattleUnitState,
  GAProgress,
  PSOProgress,
} from '../types';
import {
  FRAMEWORK_ABI,
  type FrameBatch,
  type FrameworkDiagnostics,
  type IntelligencePacket,
  type NativeBattleSession,
  type NativeFramework,
  type RawBattle,
  type UnitIdentity,
} from './runtime';

function resolveDeadline(options: { deadline?: number; deadlineMs?: number }): number | undefined {
  if (typeof options.deadline === 'number') return options.deadline;
  if (typeof options.deadlineMs === 'number') return performance.now() + options.deadlineMs;
  return undefined;
}

function toRoster(units: readonly BattleUnitState[]): UnitIdentity[] {
  return units.map((u) => ({
    id: u.id,
    team: u.team,
    classId: u.classId,
    tier: u.tier,
    maxHp: u.maxHp,
    atk: u.atk,
    def: u.def,
    baseAtkSpeed: u.baseAtkSpeed,
    moveSpeed: u.moveSpeed,
    range: u.range,
    critRate: u.critRate,
    maxEnergy: u.maxEnergy,
  }));
}

function packRawBattle(result: BattleResult, isOverclock: boolean): RawBattle {
  const nativeFitness = {
    player: scoreBattleForTeam(result, 'player'),
    ai: scoreBattleForTeam(result, 'ai'),
  };
  const { logs: _logs, snapshots: _snapshots, finalUnits, ...rest } = result;
  return {
    ...rest,
    roster: toRoster(finalUnits),
    overclock: isOverclock,
    unitStride: 41,
    projectileStride: 12,
    eventStride: 13,
    finalFrame: new Float64Array(0),
    nativeFitness,
    tsProjected: {
      ...result,
      nativeFitness,
    },
  };
}

export function createTsFramework(): NativeFramework {
  const calls: Record<string, number> = {
    ga: 0,
    pso: 0,
    epoch: 0,
    combat: 0,
    fitness: 0,
  };

  class TsLiveBattle implements NativeBattleSession {
    private readonly battleResult: BattleResult;
    private readonly raw: RawBattle;
    private cursor = 0;

    constructor(options: SimulationOptions) {
      calls.combat += 1;
      calls.fitness += 1;
      this.battleResult = runTsBattleSimulation({
        ...options,
        recordSnapshots: true,
        recordLogs: true,
      });
      this.raw = packRawBattle(this.battleResult, options.isOverclock);
    }

    advance(ticks: number): FrameBatch {
      const snaps = this.battleResult.snapshots ?? [];
      const end = Math.min(snaps.length, this.cursor + Math.max(1, ticks));
      const slice = snaps.slice(this.cursor, end);
      this.cursor = end;
      const last = slice[slice.length - 1] ?? snaps[snaps.length - 1];
      return {
        roster: this.raw.roster,
        frames: new Float64Array(0),
        tick: last?.tick ?? Math.round(this.battleResult.durationMs / 50),
        done: this.cursor >= snaps.length,
        eventCount: 0,
      };
    }

    events(_cursor: number): Float64Array {
      return new Float64Array(0);
    }

    result(): RawBattle {
      return this.raw;
    }

    cancel(): void {}
    delete(): void {}
  }

  return {
    diagnostics(): FrameworkDiagnostics {
      return {
        abi: FRAMEWORK_ABI,
        rulesVersion: COMBAT_RULES_VERSION,
        battlefieldVersion: BATTLEFIELD_CONFIG.version,
        mode: 'single',
        backends: {
          ga: 'ts-fallback',
          pso: 'ts-fallback',
          combat: 'ts-fallback',
          fitness: 'ts-fallback',
          epoch: 'ts-fallback',
        },
        calls: { ...calls },
      };
    },

    runGA(
      options: Omit<GARunOptions, 'onProgress'> & { deadlineMs?: number },
      progress: ((update: GAProgress) => void) | undefined
    ) {
      calls.ga += 1;
      return runGeneticAlgorithm({
        ...options,
        deadline: resolveDeadline(options),
        onProgress: progress,
      });
    },

    runPSO(
      options: Omit<SharedPSOOptions, 'onProgress' | 'shouldCancel'> & { deadlineMs?: number },
      progress: ((update: PSOProgress) => void) | undefined
    ) {
      calls.pso += 1;
      return runSharedPSO({
        ...options,
        deadline: resolveDeadline(options),
        onProgress: progress,
      });
    },

    reviewEpoch(options: EpochEvaluationOptions) {
      calls.epoch += 1;
      calls.fitness += 1;
      return evaluateEpochIntelligence(options);
    },

    simulate(options: SimulationOptions): RawBattle {
      calls.combat += 1;
      calls.fitness += 1;
      const res = runTsBattleSimulation(options);
      return packRawBattle(res, options.isOverclock);
    },

    simulateBatch(optionsList: SimulationOptions[]): RawBattle[] {
      return optionsList.map((opts) => {
        calls.combat += 1;
        calls.fitness += 1;
        const res = runTsBattleSimulation(opts);
        return packRawBattle(res, opts.isOverclock);
      });
    },

    preview(options, actor, barrage, snapshot) {
      if (barrage) {
        const plan = snapshot
          ? (() => {
              const actorUnit = snapshot.find((u) => u.id === actor);
              return actorUnit
                ? previewArcherBarrage(
                    snapshot,
                    actorUnit,
                    options.playerWeights,
                    options.aiWeights,
                    options.controllers
                  )
                : null;
            })()
          : previewOpeningArcherBarrage(
              actor,
              options.playerFormation,
              options.aiFormation,
              options.playerWeights,
              options.aiWeights,
              options.controllers
            );
        if (!plan) return null;
        return {
          origin: plan.origin,
          rays: plan.rays.map((ray) => ({
            angle: ray.angle,
            length: ray.length,
            hexes: ray.hexes.map((h) => ({ ...h })),
          })),
        };
      }

      const target = selectOpeningTarget(
        actor,
        options.playerFormation,
        options.aiFormation,
        options.playerWeights!,
        options.aiWeights!,
        options.controllers
      );
      if (!target) return null;
      return {
        id: target.id,
        team: target.team,
        classId: target.classId,
        tier: target.tier,
        q: target.q,
        r: target.r,
      };
    },

    LiveBattle: TsLiveBattle,

    importIntelligence(input: IntelligencePacket): IntelligencePacket {
      if (input.abi !== FRAMEWORK_ABI) {
        throw new Error(`Unsupported intelligence state ABI ${input.abi}`);
      }
      return {
        abi: FRAMEWORK_ABI,
        tactical: recoverSharedTacticalMemory(input.tactical),
        ...(input.strategic ? { strategic: input.strategic } : {}),
      };
    },

    exportIntelligence(input: IntelligencePacket): IntelligencePacket {
      return this.importIntelligence(input);
    },

    tacticalProfile(memory) {
      return recoverSharedTacticalMemory(memory).incumbent;
    },
  };
}
