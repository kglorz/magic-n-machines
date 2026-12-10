import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { preparePrompt } from './prompt';
import { parseRequest, WORKSPACE, type ForgeRequest } from './request';
import { decodeImage, encodeImage, imageFormat, processImage, validateImage } from './processing/sheet';

export async function writeJson(file: string, data: unknown, flag = 'wx'): Promise<void> {
  await writeFile(file, JSON.stringify(data, null, 2) + '\n', { flag });
}

export async function readRequest(file: string): Promise<ForgeRequest> {
  return parseRequest(JSON.parse(await readFile(file, 'utf8')));
}

export async function createJob(
  request: ForgeRequest,
  prepared: Awaited<ReturnType<typeof preparePrompt>>,
  workspace = WORKSPACE,
): Promise<string> {
  await mkdir(workspace, { recursive: true });
  const job = await mkdtemp(path.join(workspace, `${request.id}-`));
  await Promise.all([
    writeJson(path.join(job, 'request.json'), request),
    writeFile(path.join(job, 'prompt.txt'), prepared.prompt + '\n', { flag: 'wx' }),
    writeJson(path.join(job, 'references.json'), prepared.references.map(({ bytes, ...reference }) => reference)),
  ]);
  return job;
}

export async function storeOriginals(job: string, images: Buffer[]) {
  for (const [index, bytes] of images.entries()) {
    let extension: string;
    try {
      extension = imageFormat(bytes);
    } catch {
      // A provider can introduce new formats. Keep the source bytes for manual conversion.
      extension = 'bin';
    }
    const suffix = index === 0 ? '' : `-${index + 1}`;
    await writeFile(path.join(job, `original${suffix}.${extension}`), bytes, { flag: 'wx' });
  }
}

export async function processJob(job: string) {
  const request = await readRequest(path.join(job, 'request.json'));
  const source = (await readdir(job)).find((file) => /^original\.(png|jpg)$/.test(file));
  if (!source) throw new Error('The job has no PNG or JPEG original. Convert an unsupported original to PNG, then import it into a new job.');
  const output = processImage(decodeImage(await readFile(path.join(job, source))), request);
  const metadata = validateImage(output, request);
  await writeFile(path.join(job, 'processed.png'), encodeImage(output), { flag: 'wx' });
  await writeJson(path.join(job, 'metadata.json'), metadata);
  return metadata;
}

export async function validateJob(job: string) {
  const request = await readRequest(path.join(job, 'request.json'));
  const bytes = await readFile(path.join(job, 'processed.png'));
  if (imageFormat(bytes) !== 'png') throw new Error('The processed image must be PNG.');
  const metadata = validateImage(decodeImage(bytes), request);
  return { request, bytes, metadata };
}
