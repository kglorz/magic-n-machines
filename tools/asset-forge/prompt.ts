import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PROJECT_ROOT, STYLE_GUIDE, type Category, type ForgeRequest } from './request';

interface ReferenceEntry {
  id: string;
  category: Category;
  faction?: 'humanity' | 'machines';
  classId?: string;
  animation?: string;
  file: string;
  metadata: string;
  purpose: string;
}

export async function getReferences(request: ForgeRequest, root = PROJECT_ROOT) {
  const library = JSON.parse(await readFile(new URL('./references/manifest.json', import.meta.url), 'utf8')) as ReferenceEntry[];
  const unitRequest = request.category === 'character' || request.category === 'animation';
  const subject = request.faction && request.classId ? `${request.faction}:${request.classId}` : undefined;
  const preferred = [
    ...(unitRequest ? ['master:mage'] : []),
    ...(unitRequest && subject ? [`${subject}:idle`] : []),
    ...(request.category === 'animation' && subject ? [`${subject}:attack`] : []),
    ...request.references,
  ];
  return Promise.all([...new Set(preferred)].map(async (id) => {
    const reference = library.find((item) => item.id === id);
    if (!reference) throw new Error(`Unknown approved reference: ${id}`);
    if (!unitRequest && reference.category !== request.category) throw new Error(`Reference ${id} is intended for ${reference.category} assets.`);
    if (unitRequest && reference.category !== 'character' && reference.category !== 'animation') {
      throw new Error(`Reference ${id} does not describe a character or animation.`);
    }
    const bytes = await readFile(path.join(root, reference.file));
    return { ...reference, bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
  }));
}

export async function preparePrompt(request: ForgeRequest, root = PROJECT_ROOT) {
  const references = await getReferences(request, root);
  const { layout, processing } = request;
  const [, art, characterArt, characterMotion, otherArt] = STYLE_GUIDE.trim().split(/^## /m);
  const character = request.category === 'character' || request.category === 'animation';
  const style = [art, character ? characterArt : otherArt, ...(request.category === 'animation' ? [characterMotion] : [])]
    .map((section) => `## ${section.trim()}`).join('\n\n');
  const directions = processing.sourceDirectionOrder ?? layout.directionOrder;
  const grid = `Deliver a tightly fitted grid of ${layout.columns} equal-width columns and ${layout.rows} equal-height rows with no captions or guide lines. The final native cell is ${layout.frameWidth} × ${layout.frameHeight} pixels. Use ${processing.sourcePadding}px outer margins and ${processing.sourceSpacing}px spacing if the source is rendered directly at the requested pixel size.`;
  const motion = request.animation === 'move' ? 'Depict a single hop between hexes. Show takeoff, travel in the air and landing.' : '';
  const heading = [request.category, request.faction, request.classId, request.animation].filter(Boolean).join(' / ');
  const prompt = [
    style,
    `Requested asset: ${request.id} (${heading}).`,
    request.appearance && `Appearance: ${request.appearance}`,
    request.instructions,
    motion,
    grid,
    directions.length && `Direction rows top to bottom: ${directions.join(', ')}. Within each row, show the complete animation from left to right.`,
    processing.background && `Use a flat ${processing.background.color} background for edge-connected chroma removal.`,
    references.length && `Attached references in order: ${references.map(({ id, purpose }) => `${id} (${purpose})`).join('; ')}.`,
  ].filter(Boolean).join('\n\n');
  return { prompt, references };
}
