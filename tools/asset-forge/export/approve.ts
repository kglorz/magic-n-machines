import { mkdtemp, open, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { UNIT_ASSET_FOLDERS } from '../../../src/shared/assets/types';
import { assertSafeId, PROJECT_ROOT, type ForgeRequest } from '../request';
import { validateJob, writeJson } from '../workspace';

function destination(request: ForgeRequest) {
  const unit = request.faction && request.classId && UNIT_ASSET_FOLDERS[request.faction][request.classId];
  if (unit && request.animation) {
    return { manifest: `${unit.relativeDir}/manifest.json`, group: 'animations', key: request.animation, file: `sprites/${request.animation}.png` };
  }
  if (unit && request.target && 'portrait' in request.target) {
    const { portrait } = request.target;
    return { manifest: `${unit.relativeDir}/manifest.json`, group: 'portraits', key: portrait, file: `portraits/${portrait}.png` };
  }
  if (request.target && 'manifest' in request.target) {
    const supported = {
      'combat/effects/manifest.json': { category: 'effect', group: 'effects' },
      'battlefield/manifest.json': { category: 'environment', group: 'assets' },
      'ui/manifest.json': { category: 'interface', group: 'assets' },
    } as const;
    const { manifest, key } = request.target;
    const config = Object.hasOwn(supported, manifest) ? supported[manifest as keyof typeof supported] : undefined;
    if (!config || config.category !== request.category) throw new Error('Destination manifest does not support this asset category.');
    assertSafeId(key, 'Registry key');
    return { manifest, group: config.group, key, file: `${key}.png` };
  }
  throw new Error('This staged asset has no game destination. Set a supported target or register the new class in the game first.');
}

function isWithin(root: string, file: string): boolean {
  const relative = path.relative(root, file);
  return !!relative && !path.isAbsolute(relative) && relative.split(path.sep)[0] !== '..';
}

async function readIfPresent(file: string): Promise<Buffer | null> {
  try {
    return await readFile(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

async function replaceFile(file: string, contents: Buffer): Promise<void> {
  const temp = path.join(path.dirname(file), `.asset-forge-${randomUUID()}.tmp`);
  try {
    await writeFile(temp, contents, { flag: 'wx' });
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
  }
}

export async function approveJob(job: string, options: { replace?: boolean; root?: string } = {}) {
  const { request, bytes, metadata } = await validateJob(job);
  const spec = destination(request);
  const assetRoot = await realpath(path.join(options.root ?? PROJECT_ROOT, 'src/assets'));
  const manifestPath = await realpath(path.join(assetRoot, spec.manifest));
  if (!isWithin(assetRoot, manifestPath)) throw new Error('Registry path points outside the approved assets directory.');
  const lock = manifestPath + '.asset-forge.lock';
  const handle = await open(lock, 'wx');
  try {
    const before = await readFile(manifestPath);
    const manifest = JSON.parse(before.toString('utf8'));
    const group = manifest[spec.group] ??= {};
    const previous = Object.hasOwn(group, spec.key) ? group[spec.key] : undefined;
    const assetFile = previous?.file ?? spec.file;
    if (typeof assetFile !== 'string' || !/^(?:[\w.-]+\/)*[\w.-]+\.png$/i.test(assetFile)
      || assetFile.split('/').some((part: string) => part === '.' || part === '..')) {
      throw new Error('The registered image path is invalid.');
    }
    const targetPath = path.join(path.dirname(manifestPath), assetFile);
    const targetDir = await realpath(path.dirname(targetPath));
    if (targetDir !== assetRoot && !isWithin(assetRoot, targetDir)) throw new Error('Image path points outside the approved assets directory.');
    const previousImage = await readIfPresent(targetPath);
    if ((previous || previousImage) && !options.replace) {
      throw new Error(`Asset ${spec.key} already exists. Add --replace to approve a replacement with a backup.`);
    }
    if (previous?.atlas && (previous.width !== metadata.width || previous.height !== metadata.height)) {
      throw new Error('The registered atlas dimensions must be preserved for placement metadata.');
    }
    const { blankFrames, ...sheetMetadata } = metadata;
    const dimensions = { width: metadata.width, height: metadata.height };
    const updates = spec.group === 'effects' ? { ...sheetMetadata, id: previous?.id ?? spec.key }
      : spec.group === 'animations' ? sheetMetadata
      : spec.group === 'portraits' ? dimensions
      : { ...dimensions, rows: metadata.rows, columns: metadata.columns };
    const entry = { ...previous, ...updates, file: assetFile };
    if (spec.group === 'animations' || spec.group === 'effects') delete entry.frameRects;
    group[spec.key] = entry;

    const backup = await mkdtemp(path.join(job, 'approval-backup-'));
    await writeFile(path.join(backup, 'manifest.json'), before, { flag: 'wx' });
    if (previousImage) await writeFile(path.join(backup, 'previous.png'), previousImage, { flag: 'wx' });
    await writeJson(path.join(backup, 'target.json'), { manifest: spec.manifest, file: path.relative(assetRoot, targetPath).replaceAll(path.sep, '/'), replacedImage: !!previousImage });
    await replaceFile(targetPath, bytes);
    try {
      await replaceFile(manifestPath, Buffer.from(JSON.stringify(manifest, null, 2) + '\n'));
    } catch (error) {
      if (previousImage) await replaceFile(targetPath, previousImage);
      else await rm(targetPath);
      throw error;
    }
    return { asset: targetPath, manifest: manifestPath, backup };
  } finally {
    await handle.close();
    await rm(lock);
  }
}
