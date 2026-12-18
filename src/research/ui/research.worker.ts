import { ExperimentRunnerController, type Part } from '../runner/experimentRunner';
import { journal, type Head } from '../core/storage';
import type {
  CustomOpponentStrategy,
  ExperimentCheckpoint,
  ExperimentConfig,
  LiveRunnerStats,
} from '../core/types';
import type { RunnerProgress } from '../runner/progress';

export type Preview = Pick<Part, 'record' | 'matches' | 'battles' | 'gaGenerations' | 'psoIterations'> & {
  checkpoint: { cursor: number };
};
export type Start = { config: ExperimentConfig; custom: CustomOpponentStrategy[]; resume?: ExperimentCheckpoint };
export type Update =
  | { type: 'live'; progress: RunnerProgress }
  | { type: 'saved'; preview: Preview; heads: Head[] }
  | { type: 'paused' }
  | { type: 'done'; stats: LiveRunnerStats }
  | { type: 'failed'; message: string };

const send = (update: Update) => self.postMessage(update);
const runner = new ExperimentRunnerController();
async function start({ config, custom, resume }: Start) {
  let db: Awaited<ReturnType<typeof journal>> | undefined;
  let paused = false;
  try {
    const result = await runner.run(
      config,
      custom,
      {
        onProgress: (progress) => send({ type: 'live', progress }),
        onStats: (stats) => {
          if (stats.status === 'paused' && !paused) send({ type: 'paused' });
          paused = stats.status === 'paused';
        },
        async commit(part) {
          db ??= await journal();
          await db.commit(part);
          // Only send the preview after the transaction publishes the ZIP and head together.
          // Keep the large trial ledger and optimizer state off the UI thread.
          const {
            record,
            checkpoint: { cursor },
            matches,
            battles,
            gaGenerations,
            psoIterations,
          } = part;
          send({
            type: 'saved',
            preview: { record, checkpoint: { cursor }, matches, battles, gaGenerations, psoIterations },
            heads: await db.list(),
          });
        },
      },
      resume,
    );
    send({ type: 'done', stats: result.record.stats });
  } catch (error) {
    send({ type: 'failed', message: String(error) });
  } finally {
    db?.close();
  }
}

self.onmessage = ({ data }: MessageEvent<Start | 'pause' | 'resume' | 'stop'>) => {
  if (typeof data === 'string') runner[data]();
  else void start(data);
};
