import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { approveJob } from './export/approve';
import { recoverBrowserArchive } from './export/recoverBrowser';
import { preparePrompt } from './prompt';
import { decodeImage, encodeImage, extractFrame, imageFormat } from './processing/sheet';
import { PROJECT_ROOT, WORKSPACE } from './request';
import { createJob, processJob, readRequest, storeOriginals, validateJob } from './workspace';

const usage = `M&M Asset Forge
  prompt <request.json>
  generate <request.json>
  import <request.json> <original.png|jpg>
  process <job-folder>
  validate <job-folder>
  frame <job-folder> <row> <column> <destination.png>
  approve <job-folder> [--replace]
  recover-browser <legacy-archive.json>
  bake <new-folder>
  procedural-zip <png|svg> <destination.zip>`;

async function main() {
  const { positionals: [command, ...args], values } = parseArgs({
    allowPositionals: true,
    options: { replace: { type: 'boolean' }, help: { type: 'boolean' } },
  });
  if (!command || values.help) return console.log(usage);
  const counts: Record<string, number> = { prompt: 1, generate: 1, import: 2, process: 1, validate: 1, frame: 4,
    approve: 1, 'recover-browser': 1, bake: 1, 'procedural-zip': 2 };
  if (args.length !== counts[command]) throw new Error(usage);
  if (values.replace && command !== 'approve') throw new Error('--replace is only for approve.');
  const [input, second, third, fourth] = args;

  switch (command) {
    case 'prompt':
    case 'generate':
    case 'import': {
      const request = await readRequest(input);
      const prepared = await preparePrompt(request);
      if (command === 'prompt') {
        console.log(prepared.prompt);
        console.log('\nReference files');
        for (const reference of prepared.references) console.log(reference.file);
        return;
      }
      if (command === 'import') {
        const original = await readFile(second);
        imageFormat(original);
        const job = await createJob(request, prepared);
        await storeOriginals(job, [original]);
        console.log(job);
        return;
      }
      const environment = path.join(PROJECT_ROOT, '.env.local');
      if (existsSync(environment)) process.loadEnvFile(environment);
      const { geminiGeneration, requestGeminiImage } = await import('./providers/gemini');
      const generate = geminiGeneration();
      const job = await createJob(request, prepared);
      console.log(job);
      const images = await requestGeminiImage(request, prepared, generate);
      await storeOriginals(job, images);
      return;
    }
    case 'process':
      console.log(await processJob(input));
      return;
    case 'validate':
      console.log((await validateJob(input)).metadata);
      return;
    case 'frame': {
      const { request, bytes } = await validateJob(input);
      const frame = extractFrame(decodeImage(bytes), request.layout, Number(second), Number(third));
      await writeFile(fourth, encodeImage(frame), { flag: 'wx' });
      return;
    }
    case 'approve':
      console.log(await approveJob(input, { replace: values.replace }));
      return;
    case 'recover-browser':
      console.log(await recoverBrowserArchive(input, WORKSPACE));
      return;
    case 'bake': {
      const result = spawnSync(process.execPath, ['--import', 'tsx', path.join(PROJECT_ROOT, 'scripts/bake-approved-assets.ts'), path.resolve(input)],
        { cwd: PROJECT_ROOT, stdio: 'inherit' });
      if (result.error) throw result.error;
      if (result.status !== 0) throw new Error('Procedural bake failed.');
      return;
    }
    case 'procedural-zip': {
      if (input !== 'png' && input !== 'svg') throw new Error('Expected png or svg.');
      const { exportProceduralSuite } = await import('./export/proceduralSuite');
      await exportProceduralSuite(input, second);
      return;
    }
  }
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
