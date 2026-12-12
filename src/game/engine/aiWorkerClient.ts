import type { AIWorkerRequest, AIWorkerResponse } from '../workers/ai.worker';
import type { GARunOptions } from './ga';
import type { EpochEvaluationOptions } from './optimization/epochValidation';
import type { IntelligenceUpdate } from './optimization/intelligenceTypes';
import type { SharedPSOOptions } from './optimization/sharedPso';
import type { GAProgress, GAResultPayload, PSOProgress, PSOResultPayload } from './types';

function callWorker<Result>(
  request: AIWorkerRequest, read: (response: AIWorkerResponse) => Result | undefined, signal?: AbortSignal,
): Promise<Result> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const worker = new Worker(new URL('../workers/ai.worker.ts', import.meta.url), { type: 'module' });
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
      if (data.requestId !== request.requestId) return;
      if (data.type === 'ERROR') {
        fail(new Error(data.message));
        return;
      }
      const result = read(data);
      if (result !== undefined) {
        cleanup();
        resolve(result);
      }
    };
    try {
      worker.postMessage(request);
    } catch (error) {
      fail(error);
    }
  });
}

export function runGAInWorker(
  options: Omit<GARunOptions, 'onProgress'>, onProgress: (p: GAProgress) => void, signal?: AbortSignal,
): Promise<GAResultPayload> {
  if (typeof Worker === 'undefined') {
    return import('./ga').then(({ runGeneticAlgorithm }) => {
      signal?.throwIfAborted();
      return runGeneticAlgorithm({ ...options, onProgress });
    });
  }
  return callWorker({ type: 'RUN_GA', requestId: 'ga', payload: options }, (msg) => {
    if (msg.type === 'GA_PROGRESS') onProgress(msg.progress);
    if (msg.type === 'GA_DONE') return msg.result;
  }, signal);
}

export function runPSOInWorker(
  options: Omit<SharedPSOOptions, 'onProgress' | 'shouldCancel'>, onProgress: (p: PSOProgress) => void, signal?: AbortSignal,
): Promise<PSOResultPayload> {
  if (typeof Worker === 'undefined') {
    return import('./optimization/sharedPso').then(({ runSharedPSO }) => {
      signal?.throwIfAborted();
      return runSharedPSO({ ...options, onProgress, shouldCancel: () => signal?.aborted ?? false });
    });
  }
  return callWorker({ type: 'RUN_PSO', requestId: 'pso', payload: options }, (msg) => {
    if (msg.type === 'PSO_PROGRESS') onProgress(msg.progress);
    if (msg.type === 'PSO_DONE') return msg.result;
  }, signal);
}

export function validateEpochInWorker(options: EpochEvaluationOptions, signal?: AbortSignal): Promise<IntelligenceUpdate> {
  return callWorker({ type: 'VALIDATE_EPOCH', requestId: 'epoch', payload: options },
    (msg) => msg.type === 'EPOCH_DONE' ? msg.result : undefined, signal);
}
