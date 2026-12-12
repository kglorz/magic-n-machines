import type { AIWorkerRequest, AIWorkerResponse, WorkerPayload } from '../workers/ai.worker';
import type { SimulationOptions } from './combat/state';
import { projectBattle } from './framework/combatPresentation';
import { FRAMEWORK_ABI, FrameworkError, publishDiagnostics } from './framework/runtime';
import type { GARunOptions } from './ga';
import type { EpochEvaluationOptions } from './optimization/epochValidation';
import type { IntelligenceUpdate } from './optimization/intelligenceTypes';
import type { SharedPSOOptions } from './optimization/sharedPso';
import type { GAProgress, GAResultPayload, PSOProgress, PSOResultPayload } from './types';

function callWorker<Result>(
  request: WorkerPayload, read: (response: AIWorkerResponse) => Result | undefined, signal?: AbortSignal,
): Promise<Result> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const worker = createWorker();
    const requestId = request.type;
    const cleanup = () => {
      signal?.removeEventListener('abort', abort);
      worker.terminate();
    };
    const fail = (error: unknown) => {
      cleanup();
      reject(error);
    };
    const abort = () => fail(signal?.reason);
    signal?.addEventListener('abort', abort, { once: true });
    worker.onerror = (event) => fail(new Error(event.message || 'Optimization worker failed'));
    worker.onmessageerror = () => fail(new Error('Optimization worker response could not be read'));
    worker.onmessage = ({ data }: MessageEvent<AIWorkerResponse>) => {
      if (data.abi !== FRAMEWORK_ABI) {
        fail(new FrameworkError(`Incompatible WebAssembly worker ABI ${data.abi}`));
        return;
      }
      if (data.requestId !== requestId) return;
      if (data.diagnostics) publishDiagnostics(data.diagnostics);
      if (data.type === 'ERROR') {
        fail(new FrameworkError(data.message));
        return;
      }
      const result = read(data);
      if (result !== undefined) {
        cleanup();
        resolve(result);
      }
    };
    try {
      worker.postMessage({ ...request, abi: FRAMEWORK_ABI, requestId } satisfies AIWorkerRequest);
    } catch (error) {
      fail(error);
    }
  });
}

function createWorker() {
  if (typeof Worker === 'undefined') throw new FrameworkError('This browser does not support the WebAssembly computation worker.');
  return new Worker(new URL('../workers/ai.worker.ts', import.meta.url), { type: 'module' });
}

function deadline<T extends { deadline?: number }>(options: T): T & { deadlineMs?: number } {
  return { ...options, deadlineMs: options.deadline === undefined ? undefined : options.deadline - performance.now() };
}

export function runGAInWorker(
  options: Omit<GARunOptions, 'onProgress'>, onProgress: (p: GAProgress) => void, signal?: AbortSignal,
): Promise<GAResultPayload> {
  return callWorker({ type: 'RUN_GA', payload: deadline(options) }, (msg) => {
    if (msg.type === 'GA_PROGRESS') onProgress(msg.progress);
    if (msg.type === 'GA_DONE') return msg.result;
  }, signal);
}

export function runPSOInWorker(
  options: Omit<SharedPSOOptions, 'onProgress' | 'shouldCancel'>, onProgress: (p: PSOProgress) => void, signal?: AbortSignal,
): Promise<PSOResultPayload> {
  return callWorker({ type: 'RUN_PSO', payload: deadline(options) }, (msg) => {
    if (msg.type === 'PSO_PROGRESS') onProgress(msg.progress);
    if (msg.type === 'PSO_DONE') return msg.result;
  }, signal);
}

export function validateEpochInWorker(options: EpochEvaluationOptions, signal?: AbortSignal): Promise<IntelligenceUpdate> {
  return callWorker({ type: 'VALIDATE_EPOCH', payload: options },
    (msg) => msg.type === 'EPOCH_DONE' ? msg.result : undefined, signal);
}

export function runCombatInWorker(options: SimulationOptions, signal?: AbortSignal) {
  return callWorker({ type: 'SIMULATE', payload: options },
    msg => msg.type === 'COMBAT_DONE' ? msg.result : undefined, signal)
    .then(result => projectBattle(result, options.recordLogs === true));
}

export function runBattleBatchInWorker(options: SimulationOptions[], signal?: AbortSignal) {
  return callWorker({ type: 'BATCH', payload: options },
    msg => msg.type === 'BATCH_DONE' ? msg.result : undefined, signal)
    .then(results => results.map(result => projectBattle(result, false)));
}

export async function openIncrementalBattle(options: SimulationOptions, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const worker = createWorker();
  const pending = new Map<string, { resolve: (response: AIWorkerResponse) => void; reject: (reason: unknown) => void }>();
  const frames: Float64Array[] = [];
  let sequence = 0;
  let closed = false;
  const close = (reason = new FrameworkError('Live combat session closed.')) => {
    closed = true;
    worker.terminate();
    signal?.removeEventListener('abort', abort);
    for (const request of pending.values()) request.reject(reason);
    pending.clear();
  };
  const abort = () => close(signal?.reason);
  signal?.addEventListener('abort', abort, { once: true });
  worker.onerror = event => close(new FrameworkError(event.message || 'WebAssembly live combat worker failed.'));
  worker.onmessageerror = () => close(new FrameworkError('WebAssembly live combat returned an unreadable response.'));
  worker.onmessage = ({ data }: MessageEvent<AIWorkerResponse>) => {
    if (data.abi !== FRAMEWORK_ABI) {
      close(new FrameworkError(`Incompatible WebAssembly worker ABI ${data.abi}`));
      return;
    }
    const request = pending.get(data.requestId);
    if (!request) return;
    pending.delete(data.requestId);
    if (data.diagnostics) publishDiagnostics(data.diagnostics);
    if (data.type === 'ERROR') request.reject(new FrameworkError(data.message));
    else request.resolve(data);
  };
  function call(request: WorkerPayload) {
    return new Promise<AIWorkerResponse>((resolve, reject) => {
      if (closed) {
        reject(new FrameworkError('Live combat session is closed.'));
        return;
      }
      const requestId = `live-${sequence++}`;
      pending.set(requestId, { resolve, reject });
      try {
        worker.postMessage({ ...request, requestId, abi: FRAMEWORK_ABI } satisfies AIWorkerRequest);
      } catch (error) {
        pending.delete(requestId);
        reject(error);
      }
    });
  }
  try {
    await call({ type: 'LIVE_OPEN', payload: options });
  } catch (error) {
    close();
    throw error;
  }
  return {
    async advance(ticks: number) {
      const data = await call({ type: 'LIVE_STEP', ticks });
      if (data.type !== 'LIVE_FRAMES') throw new FrameworkError('Unexpected live combat response.');
      frames.push(data.result.frames);
      return data.result;
    },
    async events(cursor = 0) {
      const data = await call({ type: 'LIVE_EVENTS', cursor });
      if (data.type !== 'LIVE_EVENT_BATCH') throw new FrameworkError('Unexpected live combat event response.');
      return data.result;
    },
    async finish() {
      const data = await call({ type: 'LIVE_RESULT' });
      if (data.type !== 'LIVE_DONE') throw new FrameworkError('Unexpected live combat result.');
      close();
      const joined = new Float64Array(frames.reduce((total, shard) => total + shard.length, 0));
      let offset = 0;
      for (const shard of frames) {
        joined.set(shard, offset);
        offset += shard.length;
      }
      return projectBattle({ ...data.result, frames: joined }, options.recordLogs === true);
    },
    cancel() { close(new DOMException('Live combat cancelled', 'AbortError')); },
  };
}
