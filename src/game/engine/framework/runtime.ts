import type { BattleFitnessScore } from '../fitness';
import type { GARunOptions } from '../ga';
import type { EpochEvaluationOptions } from '../optimization/epochValidation';
import type { CampaignIntelligence, IntelligenceUpdate } from '../optimization/intelligenceTypes';
import type { SharedPSOOptions } from '../optimization/sharedPso';
import type { SharedTacticalMemory } from '../optimization/sharedTacticalMemory';
import type { SimulationOptions } from '../combat/state';
import type {
  AxialCoord, BattleResult, BattleUnitState, ClassPSOProfile, GAProgress, GAResultPayload, PSOProgress, PSOResultPayload, Team,
} from '../types';

export const FRAMEWORK_ABI = 1;
export const FRAMEWORK_DIAGNOSTICS_EVENT = 'mnm-framework-diagnostics';
export const FRAMEWORK_ERROR_EVENT = 'mnm-framework-error';

export interface FrameworkDiagnostics {
  abi: number;
  rulesVersion: number;
  battlefieldVersion: number;
  mode: 'threads' | 'single';
  backends: Record<'ga' | 'pso' | 'combat' | 'fitness' | 'epoch', 'cpp-wasm' | 'ts-fallback'>;
  calls: Record<string, number>;
  compatibilityReason?: string;
}

export type UnitIdentity = Pick<BattleUnitState,
  'id' | 'team' | 'classId' | 'tier' | 'maxHp' | 'atk' | 'def' | 'baseAtkSpeed' | 'moveSpeed' | 'range' | 'critRate' | 'maxEnergy'>;

export interface RawBattle extends Omit<BattleResult, 'logs' | 'snapshots' | 'finalUnits'> {
  roster: UnitIdentity[];
  overclock: boolean;
  unitStride: number;
  projectileStride: number;
  eventStride: number;
  finalFrame: Float64Array;
  frames?: Float64Array;
  events?: Float64Array;
  nativeFitness: Record<Team, BattleFitnessScore>;
  tsProjected?: BattleResult & { nativeFitness: Record<Team, BattleFitnessScore> };
}

export interface FrameBatch {
  roster?: UnitIdentity[];
  frames: Float64Array;
  tick: number;
  done: boolean;
  eventCount: number;
}

export interface IntelligencePacket {
  abi: typeof FRAMEWORK_ABI;
  tactical?: SharedTacticalMemory;
  strategic?: CampaignIntelligence;
}

export interface NativeBattleSession {
  advance(ticks: number): FrameBatch;
  events(cursor: number): Float64Array;
  result(): RawBattle;
  cancel(): void;
  delete(): void;
}

export interface NativeFramework {
  diagnostics(): FrameworkDiagnostics;
  runGA(options: Omit<GARunOptions, 'onProgress'>, progress: ((update: GAProgress) => void) | undefined): GAResultPayload;
  runPSO(options: Omit<SharedPSOOptions, 'onProgress' | 'shouldCancel'>, progress: ((update: PSOProgress) => void) | undefined): PSOResultPayload;
  reviewEpoch(options: EpochEvaluationOptions): IntelligenceUpdate;
  simulate(options: SimulationOptions): RawBattle;
  simulateBatch(options: SimulationOptions[]): RawBattle[];
  preview(options: SimulationOptions, actor: string, barrage: boolean, snapshot?: BattleUnitState[]):
    (AxialCoord & Pick<BattleUnitState, 'id' | 'team' | 'classId' | 'tier'>) |
    { origin: AxialCoord; rays: { angle: number; length: number; hexes: AxialCoord[] }[] } | null;
  LiveBattle: new (options: SimulationOptions) => NativeBattleSession;
  importIntelligence(input: IntelligencePacket): IntelligencePacket;
  exportIntelligence(input: IntelligencePacket): IntelligencePacket;
  tacticalProfile(memory: SharedTacticalMemory | undefined): ClassPSOProfile;
  getExceptionMessage?(error: unknown): [string, string];
}

type Factory = (options: { locateFile(file: string): string; mainScriptUrlOrBlob: string }) => Promise<NativeFramework>;
let initialization: Promise<NativeFramework> | undefined;
let engine: NativeFramework | undefined;
let compatibilityReason: string | undefined;
let workerDiagnostics: FrameworkDiagnostics | undefined;

export class FrameworkError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'FrameworkError';
  }
}

function threadedEnvironment() {
  return globalThis.crossOriginIsolated === true && typeof SharedArrayBuffer === 'function' &&
    typeof Atomics === 'object' && (globalThis.navigator?.hardwareConcurrency ?? 2) > 1;
}

function moduleBase(mode: FrameworkDiagnostics['mode'], root?: URL) {
  if (root) return new URL(`${mode}/`, root);
  const base = new URL(import.meta.env?.BASE_URL ?? '/', globalThis.location.href);
  return new URL(`framework/${mode}/`, base);
}

async function hasModuleEntry(entry: string): Promise<boolean> {
  if (entry.startsWith('file:')) return true;
  if (typeof fetch !== 'function') return true;
  try {
    const res = await fetch(entry, { method: 'HEAD' });
    const ct = res.headers.get('content-type') ?? '';
    return res.ok && !ct.includes('text/html');
  } catch {
    return false;
  }
}

async function load(mode: FrameworkDiagnostics['mode'], root?: URL): Promise<NativeFramework> {
  const base = moduleBase(mode, root);
  const entry = new URL('mnm_browser.mjs', base).href;
  if (!(await hasModuleEntry(entry))) {
    throw new FrameworkError(`WebAssembly module not present at ${entry}`);
  }
  const { default: factory } = await import(/* @vite-ignore */ entry) as { default: Factory };
  const loaded = await factory({ locateFile: file => new URL(file, base).href, mainScriptUrlOrBlob: entry });
  const info = loaded.diagnostics();
  if (info.abi !== FRAMEWORK_ABI || info.mode !== mode || Object.values(info.backends).some(backend => backend !== 'cpp-wasm')) {
    throw new FrameworkError(`Incompatible computational module at ${entry} (expected ABI ${FRAMEWORK_ABI})`);
  }
  return loaded;
}

export function initializeFramework(preferThreads = false, root?: URL): Promise<NativeFramework> {
  initialization ??= (async () => {
    if (preferThreads && threadedEnvironment()) {
      try {
        engine = await load('threads', root);
        return engine;
      } catch (error) {
        compatibilityReason = `Threaded WebAssembly could not initialize. ${describeFrameworkError(error)}`;
      }
    } else if (preferThreads) {
      compatibilityReason = 'This browser context does not expose cross-origin isolated shared memory.';
    }
    try {
      engine = await load('single', root);
      return engine;
    } catch (error) {
      const wasmNote = describeFrameworkError(error);
      compatibilityReason = compatibilityReason
        ? `${compatibilityReason} Using TypeScript engine fallback.`
        : `${wasmNote} Using TypeScript engine fallback.`;
      const { createTsFramework } = await import('./tsFramework');
      engine = createTsFramework();
      return engine;
    }
  })();
  return initialization;
}

export function framework(): NativeFramework {
  if (!engine) throw new FrameworkError('Magic & Machines WebAssembly has not initialized.');
  return engine;
}

export function describeFrameworkError(error: unknown, native = engine): string {
  if (error instanceof Error) return error.message;
  if (native?.getExceptionMessage) {
    try {
      const [, message] = native.getExceptionMessage(error);
      if (message) return message;
    } catch {
      // Non-native errors still have a usable string representation.
    }
  }
  return String(error);
}

export function runtimeDiagnostics(): FrameworkDiagnostics {
  return { ...framework().diagnostics(), ...(compatibilityReason ? { compatibilityReason } : {}) };
}

export function publishDiagnostics(remote?: FrameworkDiagnostics) {
  if (remote) workerDiagnostics = {
    ...remote, calls: { ...workerDiagnostics?.calls, ...remote.calls },
  };
  if (typeof window === 'undefined') return;
  const local = engine && runtimeDiagnostics();
  window.dispatchEvent(new CustomEvent(FRAMEWORK_DIAGNOSTICS_EVENT, { detail: { local, worker: workerDiagnostics } }));
}

export function reportFrameworkError(error: unknown) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(FRAMEWORK_ERROR_EVENT, { detail: describeFrameworkError(error) }));
  }
}

export function orderedOptions<T extends SimulationOptions>(options: T): T {
  const units = [...options.playerFormation, ...options.aiFormation].sort((a, b) => a.id.localeCompare(b.id));
  const ranks = new Map(units.map((unit, index) => [unit.id, index]));
  const encode = (formation: SimulationOptions['playerFormation']) => formation.map(unit => ({ ...unit, iterationOrder: ranks.get(unit.id) }));
  return { ...options, playerFormation: encode(options.playerFormation), aiFormation: encode(options.aiFormation) };
}
