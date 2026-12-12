import { GARunOptions, runGeneticAlgorithm } from '../engine/ga';
import { runSharedPSO, type SharedPSOOptions } from '../engine/optimization/sharedPso';
import { evaluateEpochIntelligence, type EpochEvaluationOptions } from '../engine/optimization/epochValidation';
import type { IntelligenceUpdate } from '../engine/optimization/intelligenceTypes';
import { GAProgress, GAResultPayload, PSOProgress, PSOResultPayload } from '../engine/types';

export type AIWorkerRequest =
  | {
      type: 'RUN_GA';
      requestId: string;
      payload: Omit<GARunOptions, 'onProgress'>;
    }
  | {
      type: 'RUN_PSO';
      requestId: string;
      payload: Omit<SharedPSOOptions, 'onProgress' | 'shouldCancel'>;
    }
  | { type: 'VALIDATE_EPOCH'; requestId: string; payload: EpochEvaluationOptions };

export type AIWorkerResponse =
  | { type: 'GA_PROGRESS'; requestId: string; progress: GAProgress }
  | { type: 'GA_DONE'; requestId: string; result: GAResultPayload }
  | { type: 'PSO_PROGRESS'; requestId: string; progress: PSOProgress }
  | { type: 'PSO_DONE'; requestId: string; result: PSOResultPayload }
  | { type: 'EPOCH_DONE'; requestId: string; result: IntelligenceUpdate }
  | { type: 'ERROR'; requestId: string; message: string };

self.onmessage = (event: MessageEvent<AIWorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'RUN_GA') {
      const result = runGeneticAlgorithm({
        ...msg.payload,
        onProgress: (progress) => {
          const out: AIWorkerResponse = {
            type: 'GA_PROGRESS',
            requestId: msg.requestId,
            progress,
          };
          self.postMessage(out);
        },
      });
      const done: AIWorkerResponse = {
        type: 'GA_DONE',
        requestId: msg.requestId,
        result,
      };
      self.postMessage(done);
    } else if (msg.type === 'RUN_PSO') {
      const result = runSharedPSO({
        ...msg.payload,
        onProgress: (progress) => {
          const out: AIWorkerResponse = {
            type: 'PSO_PROGRESS',
            requestId: msg.requestId,
            progress,
          };
          self.postMessage(out);
        },
      });
      const done: AIWorkerResponse = {
        type: 'PSO_DONE',
        requestId: msg.requestId,
        result,
      };
      self.postMessage(done);
    } else if (msg.type === 'VALIDATE_EPOCH') {
      const done: AIWorkerResponse = { type: 'EPOCH_DONE', requestId: msg.requestId, result: evaluateEpochIntelligence(msg.payload) };
      self.postMessage(done);
    }
  } catch (err) {
    const out: AIWorkerResponse = {
      type: 'ERROR',
      requestId: msg.requestId,
      message: err instanceof Error ? err.message : 'Worker execution error',
    };
    self.postMessage(out);
  }
};
