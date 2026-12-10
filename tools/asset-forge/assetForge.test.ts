import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DEFAULT_DIRECTION_ORDER, UNIT_ASSET_FOLDERS, type UnitManifestJson } from '../../src/shared/assets/types';
import { approveJob } from './export/approve';
import { recoverBrowserArchive } from './export/recoverBrowser';
import { preparePrompt } from './prompt';
import { decodeImage, encodeImage, extractFrame, processImage, validateImage } from './processing/sheet';
import { requestGeminiImage } from './providers/gemini';
import { parseRequest, PROJECT_ROOT } from './request';
import { createJob, processJob, storeOriginals, validateJob } from './workspace';

const assetFile = (file: string) => readFile(path.join(PROJECT_ROOT, 'src/assets', file));
const knightMove = {
  id: 'knight-hop',
  category: 'animation',
  faction: 'humanity',
  classId: 'knight',
  animation: 'move',
  appearance: 'Approved armored Knight with shield.',
};

test('bundled game portraits and each approved animation agree with their unit manifests', async () => {
  const directories = Object.values(UNIT_ASSET_FOLDERS).flatMap((faction) => Object.values(faction).map(({ relativeDir }) => relativeDir));
  directories.push('world/npcs/lex', 'units/neutral/target_dummy');
  let images = 0;
  for (const dir of directories) {
    const manifest = JSON.parse(await assetFile(dir + '/manifest.json').then((b) => b.toString())) as UnitManifestJson;
    for (const [animation, meta] of Object.entries(manifest.animations)) {
      const img = decodeImage(await assetFile(dir + '/' + meta.file));
      assert.deepEqual([img.width, img.height], [meta.width, meta.height], dir + ' / ' + animation);
      assert.ok((meta.framesPerDirection ?? meta.columns) > 0);
      assert.ok(meta.frameWidth > 0 && meta.frameHeight > 0 && meta.fps > 0);
      if (meta.anchor) assert.ok(meta.anchor.x >= 0 && meta.anchor.y >= 0 && meta.anchor.x <= 1 && meta.anchor.y <= 1);
      if (meta.rows === 8) assert.deepEqual(meta.directionOrder ?? meta.directions, DEFAULT_DIRECTION_ORDER);
      if (!meta.frameRects?.length) {
        assert.equal(meta.width, meta.columns * meta.frameWidth + 2 * (meta.padding ?? 0) + Math.max(0, meta.columns - 1) * (meta.spacing ?? 0));
        assert.equal(meta.height, meta.rows * meta.frameHeight + 2 * (meta.padding ?? 0) + Math.max(0, meta.rows - 1) * (meta.spacing ?? 0));
      }
      images++;
    }
    for (const meta of Object.values(manifest.portraits ?? {})) {
      const img = decodeImage(await assetFile(dir + '/' + meta.file));
      assert.deepEqual([img.width, img.height], [meta.width, meta.height], dir + ' / ' + meta.file);
      images++;
    }
  }
  assert.ok(images >= 140);
});

test('automatic character references, style and hop prompt reach the Gemini adapter with no network', async () => {
  const request = parseRequest(knightMove);
  const prepared = await preparePrompt(request);
  assert.deepEqual(prepared.references.map(({ id }) => id), ['master:mage', 'humanity:knight:idle', 'humanity:knight:attack']);
  assert.match(prepared.prompt, /wolf-head hood/i);
  assert.match(prepared.prompt, /single hop between hexes/);
  assert.match(prepared.prompt, /N, NE, E, SE, S, SW, W, NW/);
  const returned = prepared.references[0].bytes;
  const images = await requestGeminiImage(request, prepared, async (params) => {
    assert.equal(params.model, request.provider.model);
    assert.deepEqual(params.config?.responseModalities, ['IMAGE']);
    assert.ok(Array.isArray(params.contents));
    const [prompt, , idle] = params.contents;
    assert.ok(typeof prompt === 'object' && 'text' in prompt);
    assert.ok(typeof idle === 'object' && 'inlineData' in idle && idle.inlineData?.data);
    assert.equal(prompt.text, prepared.prompt);
    assert.deepEqual(Buffer.from(idle.inlineData.data, 'base64'), prepared.references[1].bytes);
    return { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: returned.toString('base64') } }] } }] };
  });
  assert.deepEqual(images, [returned]);
  await assert.rejects(requestGeminiImage(request, prepared, async () => ({ candidates: [] })), /no image/);
  const effect = await preparePrompt(parseRequest({ id: 'ice', category: 'effect', references: ['effect:glacier-nova'] }));
  assert.deepEqual(effect.references.map(({ id }) => id), ['effect:glacier-nova']);
  assert.doesNotMatch(effect.prompt, /Direction rows top to bottom/);
  assert.doesNotMatch(effect.prompt, /oversized heads|wolf-head hood/);
});

test('processing reverses source rows, keeps binary alpha 128 and extracts exact frames', () => {
  const reversed = [...DEFAULT_DIRECTION_ORDER].reverse();
  const request = parseRequest({ ...knightMove, layout: { columns: 1, frameWidth: 2, frameHeight: 1 },
    processing: { sourceDirectionOrder: reversed, resize: 'majority' } });
  const source = { width: 4, height: 8, data: Buffer.alloc(4 * 8 * 4) };
  for (let row = 0; row < 8; row++) {
    source.data.set([row, 0, 0, 128, row, 0, 0, 128, 99, 0, 0, 127, 99, 0, 0, 127], row * 16);
  }
  const out = processImage(source, request);
  assert.deepEqual([...extractFrame(out, request.layout, 0, 0).data], [7, 0, 0, 255, 0, 0, 0, 0]);
  const decoded = decodeImage(encodeImage(out));
  assert.equal(validateImage(decoded, request).framesPerDirection, 1);
  assert.deepEqual(decoded.data, out.data);
});

test('edge chroma removal preserves enclosed matching pixels and rejects clipped alignment', () => {
  const request = parseRequest({ id: 'sample', category: 'character', appearance: 'A pixel-art test shape.',
    layout: { frameWidth: 5, frameHeight: 5 }, processing: { background: { color: '#FF00FF' } } });
  const sample = { width: 5, height: 5, data: Buffer.alloc(100) };
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
    const solid = x >= 1 && x <= 3 && y >= 1 && y <= 3 && (x !== 2 || y !== 2);
    sample.data.set(solid ? [0, 0, 0, 255] : [255, 0, 255, 255], (y * 5 + x) * 4);
  }
  const out = processImage(sample, request);
  assert.equal(out.data[3], 0);
  assert.deepEqual([...out.data.subarray(48, 52)], [255, 0, 255, 255]);
  assert.throws(() => processImage(sample, { ...request, layout: { ...request.layout, anchor: { x: 0, y: 0 } },
    processing: { ...request.processing, alignFeet: true } }), /clip/);
});

test('approval writes to the registered Machine folder and backs up explicit replacements', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'forge-approval-'));
  try {
    const relative = UNIT_ASSET_FOLDERS.machines.assassin.relativeDir;
    const target = path.join(root, 'src/assets', relative);
    await mkdir(path.join(target, 'sprites'), { recursive: true });
    const manifestPath = path.join(target, 'manifest.json');
    await writeFile(manifestPath, '{"schemaVersion":1,"animations":{}}');
    const input = parseRequest({ ...knightMove, id: 'machine-hop', faction: 'machines', classId: 'assassin' });
    const job = await createJob(input, await preparePrompt(input), root);
    const asset = await assetFile(relative + '/sprites/move.png');
    await storeOriginals(job, [asset]);
    await processJob(job);
    const registered = await approveJob(job, { root });
    const existing = (await validateJob(job)).bytes;
    assert.deepEqual(await readFile(registered.asset), existing);
    assert.deepEqual(JSON.parse(await readFile(manifestPath, 'utf8')).animations.move.directionOrder, DEFAULT_DIRECTION_ORDER);
    await assert.rejects(approveJob(job, { root }), /--replace/);
    const replacement = await approveJob(job, { replace: true, root });
    assert.deepEqual(await readFile(path.join(replacement.backup, 'previous.png')), existing);
  } finally {
    await rm(root, { recursive: true });
  }
});

test('legacy recovery retains original bytes and flags metadata-only records', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'forge-legacy-'));
  try {
    const bytes = await assetFile('units/humanity/mage/portraits/icon.png');
    const name = 'units/humanity/mage/portraits/icon.png';
    const old = 'units/humanity/mage/sprites/unsaved.png';
    const archive = path.join(root, 'browser.json');
    await writeFile(archive, JSON.stringify({ version: 1, index: JSON.stringify([{ relativePath: old }]), assets: [
      { id: name, record: { relativePath: name }, dataUri: 'data:image/png;base64,' + bytes.toString('base64') },
      { id: '../unsafe.png', dataUri: 'data:image/png;base64,' + bytes.toString('base64') },
    ] }));
    const result = await recoverBrowserArchive(archive, root);
    assert.equal(result.recovered, 1);
    assert.deepEqual(result.indexOnly, [old]);
    assert.deepEqual(result.skipped, ['../unsafe.png']);
    assert.deepEqual(await readFile(path.join(result.staging, 'files', name)), bytes);
    assert.deepEqual(await readFile(path.join(result.staging, 'archive.json')), await readFile(archive));
  } finally {
    await rm(root, { recursive: true });
  }
});
