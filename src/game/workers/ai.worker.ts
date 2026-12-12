import type { GARunOptions } from '../engine/ga';
import type { EpochEvaluationOptions } from '../engine/optimization/epochValidation';
import type { IntelligenceUpdate } from '../engine/optimization/intelligenceTypes';
import type { SharedPSOOptions } from '../engine/optimization/sharedPso';
import type { SimulationOptions } from '../engine/combat/state';
import type { GAProgress, GAResultPayload, PSOProgress, PSOResultPayload } from '../engine/types';
import {
  describeFrameworkError, FRAMEWORK_ABI, initializeFramework, orderedOptions, runtimeDiagnostics,
  type FrameBatch, type FrameworkDiagnostics, type IntelligencePacket, type NativeBattleSession, type RawBattle,
} from '../engine/framework/runtime';

export type WorkerPayload =
  | { type: 'INIT' }
  | { type: 'RUN_GA'; payload: Omit<GARunOptions, 'onProgress'> }
  | { type: 'RUN_PSO'; payload: Omit<SharedPSOOptions, 'onProgress' | 'shouldCancel'> }
  | { type: 'VALIDATE_EPOCH'; payload: EpochEvaluationOptions }
  | { type: 'SIMULATE'; payload: SimulationOptions }
  | { type: 'BATCH'; payload: SimulationOptions[] }
  | { type: 'LIVE_OPEN'; payload: SimulationOptions }
  | { type: 'LIVE_STEP'; ticks: number }
  | { type: 'LIVE_EVENTS'; cursor: number }
  | { type: 'LIVE_RESULT' }
  | { type: 'LIVE_CANCEL' }
  | { type: 'IMPORT_INTELLIGENCE' | 'EXPORT_INTELLIGENCE'; payload: IntelligencePacket };

export type AIWorkerRequest = WorkerPayload & { abi: typeof FRAMEWORK_ABI; requestId: string };

type WorkerOutput =
  | { type: 'READY' | 'LIVE_OPENED' | 'LIVE_CANCELLED' }
  | { type: 'GA_PROGRESS'; progress: GAProgress }
  | { type: 'GA_DONE'; result: GAResultPayload }
  | { type: 'PSO_PROGRESS'; progress: PSOProgress }
  | { type: 'PSO_DONE'; result: PSOResultPayload }
  | { type: 'EPOCH_DONE'; result: IntelligenceUpdate }
  | { type: 'COMBAT_DONE' | 'LIVE_DONE'; result: RawBattle }
  | { type: 'BATCH_DONE'; result: RawBattle[] }
  | { type: 'LIVE_FRAMES'; result: FrameBatch }
  | { type: 'LIVE_EVENT_BATCH'; result: Float64Array }
  | { type: 'INTELLIGENCE'; result: IntelligencePacket }
  | { type: 'ERROR'; message: string };

export type AIWorkerResponse = WorkerOutput & {
  abi: typeof FRAMEWORK_ABI;
  requestId: string;
  diagnostics?: FrameworkDiagnostics;
};

let live: NativeBattleSession | undefined;
let queue = Promise.resolve();

async function handle(msg: AIWorkerRequest) {
  const send = (value: WorkerOutput, transfers: Transferable[] = [], diagnostic = false) => {
    const out: AIWorkerResponse = { ...value, abi: FRAMEWORK_ABI, requestId: msg.requestId,
      ...(diagnostic ? { diagnostics: runtimeDiagnostics() } : {}) };
    self.postMessage(out, { transfer: transfers });
  };
  function combat(type: 'COMBAT_DONE' | 'LIVE_DONE', result: RawBattle) {
    const transfers = [result.finalFrame.buffer as ArrayBuffer];
    if (result.frames) transfers.push(result.frames.buffer as ArrayBuffer);
    if (result.events) transfers.push(result.events.buffer as ArrayBuffer);
    send({ type, result }, transfers, true);
  }
  try {
    if (msg.abi !== FRAMEWORK_ABI) throw new Error(`Unsupported worker ABI ${msg.abi}`);
    const native = await initializeFramework(true);
    switch (msg.type) {
      case 'INIT':
        send({ type: 'READY' }, [], true);
        break;
      case 'RUN_GA':
        send({ type: 'GA_DONE', result: native.runGA(msg.payload, progress => send({ type: 'GA_PROGRESS', progress })) }, [], true);
        break;
      case 'RUN_PSO':
        send({ type: 'PSO_DONE', result: native.runPSO(msg.payload, progress => send({ type: 'PSO_PROGRESS', progress })) }, [], true);
        break;
      case 'VALIDATE_EPOCH':
        send({ type: 'EPOCH_DONE', result: native.reviewEpoch(msg.payload) }, [], true);
        break;
      case 'SIMULATE':
        combat('COMBAT_DONE', native.simulate(orderedOptions(msg.payload)));
        break;
      case 'BATCH': {
        const result = native.simulateBatch(msg.payload.map(orderedOptions));
        send({ type: 'BATCH_DONE', result }, result.map(battle => battle.finalFrame.buffer as ArrayBuffer), true);
        break;
      }
      case 'LIVE_OPEN':
        live?.delete();
        live = new native.LiveBattle({ ...orderedOptions(msg.payload), recordSnapshots: true });
        send({ type: 'LIVE_OPENED' }, [], true);
        break;
      case 'LIVE_STEP': {
        if (!live) throw new Error('No live battle session');
        const result = live.advance(msg.ticks);
        send({ type: 'LIVE_FRAMES', result }, [result.frames.buffer as ArrayBuffer]);
        break;
      }
      case 'LIVE_EVENTS': {
        if (!live) throw new Error('No live battle session');
        const result = live.events(msg.cursor);
        send({ type: 'LIVE_EVENT_BATCH', result }, [result.buffer as ArrayBuffer]);
        break;
      }
      case 'LIVE_RESULT':
        if (!live) throw new Error('No live battle session');
        combat('LIVE_DONE', live.result());
        live.delete();
        live = undefined;
        break;
      case 'LIVE_CANCEL':
        live?.cancel();
        live?.delete();
        live = undefined;
        send({ type: 'LIVE_CANCELLED' });
        break;
      case 'IMPORT_INTELLIGENCE':
      case 'EXPORT_INTELLIGENCE':
        send({ type: 'INTELLIGENCE', result: msg.type === 'IMPORT_INTELLIGENCE'
          ? native.importIntelligence(msg.payload) : native.exportIntelligence(msg.payload) });
        break;
    }
  } catch (error) {
    send({ type: 'ERROR', message: describeFrameworkError(error) });
  }
}

self.onmessage = (event: MessageEvent<AIWorkerRequest>) => {
  queue = queue.then(() => handle(event.data));
};
