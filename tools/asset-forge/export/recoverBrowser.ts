import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { StoredAssetRecord } from '../../../src/shared/assets/types';

interface LegacyRow {
  id: string;
  record?: StoredAssetRecord;
  dataUri: string | null;
}

export async function recoverBrowserArchive(archiveFile: string, workspace: string) {
  const archive = JSON.parse(await readFile(archiveFile, 'utf8')) as {
    version: number;
    index: string | null;
    assets: LegacyRow[];
  };
  if (archive.version !== 1 || !Array.isArray(archive.assets)) throw new Error('Unrecognized browser archive.');
  await mkdir(workspace, { recursive: true });
  const staging = await mkdtemp(path.join(workspace, 'browser-recovery-'));
  await copyFile(archiveFile, path.join(staging, 'archive.json'));

  const written = new Set<string>();
  const skipped: string[] = [];
  for (const row of archive.assets) {
    const relative = row.record?.relativePath ?? row.id;
    const data = row.dataUri?.match(/^data:[^,]*;base64,([A-Za-z0-9+/=]*)$/)?.[1];
    const safe = typeof relative === 'string' && relative.split('/').every(
      (part) => /^\.?[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(part) && !part.endsWith('.'),
    );
    if (!safe || !data || written.has(relative.toLowerCase())) {
      skipped.push(relative);
      continue;
    }
    const destination = path.join(staging, 'files', relative);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, Buffer.from(data, 'base64'), { flag: 'wx' });
    written.add(relative.toLowerCase());
  }

  let index: StoredAssetRecord[] = [];
  if (archive.index) {
    try {
      const parsed: unknown = JSON.parse(archive.index);
      if (Array.isArray(parsed)) index = parsed;
    } catch {
      // The raw index remains available in archive.json.
    }
  }
  const indexOnly = index.filter((record) => !written.has(record?.relativePath?.toLowerCase())).map((record) => record?.relativePath);
  const report = { recovered: written.size, skipped, indexOnly };
  await writeFile(path.join(staging, 'recovery-report.json'), JSON.stringify(report, null, 2) + '\n');
  return { staging, ...report };
}
