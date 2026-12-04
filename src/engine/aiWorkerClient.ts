import type { AIWorkerRequest, AIWorkerResponse } from '../workers/ai.worker';
import { GARunOptions, runGeneticAlgorithm } from './ga';
import { DualPSOOptions, runDualPSO } from './pso';
import { GAProgress, GAResultPayload, PSOProgress, PSOResultPayload } from './types';

let workerInstance: Worker | null = null;
let reqCounter = 0;

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    workerInstance = new Worker(new URL('../workers/ai.worker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return workerInstance;
}

export function runGAInWorker(
  options: Omit<GARunOptions, 'onProgress'>,
  onProgress: (p: GAProgress) => void
): Promise<GAResultPayload> {
  const worker = getWorker();
  if (!worker) {
    return Promise.resolve(runGeneticAlgorithm({ ...options, onProgress }));
  }

  const requestId = `ga_${++reqCounter}`;
  return new Promise((resolve, reject) => {
    const handler = (ev: MessageEvent<AIWorkerResponse>) => {
      const msg = ev.data;
      if (msg.requestId !== requestId) return;
      if (msg.type === 'GA_PROGRESS') {
        onProgress(msg.progress);
      } else if (msg.type === 'GA_DONE') {
        worker.removeEventListener('message', handler);
        resolve(msg.result);
      } else if (msg.type === 'ERROR') {
        worker.removeEventListener('message', handler);
        reject(new Error(msg.message));
      }
    };
    worker.addEventListener('message', handler);
    const req: AIWorkerRequest = {
      type: 'RUN_GA',
      requestId,
      payload: options,
    };
    worker.postMessage(req);
  });
}

export function runPSOInWorker(
  options: Omit<DualPSOOptions, 'onProgress'>,
  onProgress: (p: PSOProgress) => void
): Promise<PSOResultPayload> {
  const worker = getWorker();
  if (!worker) {
    return Promise.resolve(runDualPSO({ ...options, onProgress }));
  }

  const requestId = `pso_${++reqCounter}`;
  return new Promise((resolve, reject) => {
    const handler = (ev: MessageEvent<AIWorkerResponse>) => {
      const msg = ev.data;
      if (msg.requestId !== requestId) return;
      if (msg.type === 'PSO_PROGRESS') {
        onProgress(msg.progress);
      } else if (msg.type === 'PSO_DONE') {
        worker.removeEventListener('message', handler);
        resolve(msg.result);
      } else if (msg.type === 'ERROR') {
        worker.removeEventListener('message', handler);
        reject(new Error(msg.message));
      }
    };
    worker.addEventListener('message', handler);
    const req: AIWorkerRequest = {
      type: 'RUN_PSO',
      requestId,
      payload: options,
    };
    worker.postMessage(req);
  });
}
