import { DIR_ANGLES_RAD } from '../engine/hex';
import type { Team, UnitClassId } from '../engine/types';

export type SpriteAnimation = 'idle' | 'hop' | 'attack' | 'super' | 'hit';

const GRID_SIZE = 8;
const assets = import.meta.glob<string>('../assets/units/**/*.{png,webp}', {
  eager: true, query: '?url', import: 'default',
});
const sheets = new Map<string, HTMLImageElement>();
let loading: Promise<void> | undefined;

export function loadUnitSprites(): Promise<void> {
  loading ??= Promise.all(Object.entries(assets).map(([path, url]) =>
    new Promise<void>((resolve) => {
      const image = new Image();
      image.onload = () => {
        if (image.naturalWidth >= GRID_SIZE && image.naturalHeight >= GRID_SIZE &&
            image.naturalWidth % GRID_SIZE === 0 && image.naturalHeight % GRID_SIZE === 0) {
          sheets.set(path, image);
        }
        resolve();
      };
      image.onerror = () => resolve();
      image.src = url;
    })
  )).then(() => undefined);
  return loading;
}

export function getSpriteFrame(facingDir: number, animationFrame: number) {
  const angle = DIR_ANGLES_RAD[facingDir] ?? 0;
  const row = (Math.round(angle / (Math.PI / 4)) + 2 + GRID_SIZE) % GRID_SIZE;
  const column = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(animationFrame)));
  return { row, column };
}

export function drawUnitSprite(
  ctx: CanvasRenderingContext2D, team: Team, classId: UnitClassId, animation: SpriteAnimation,
  facingDir: number, frame: number, x: number, y: number, radius: number
): boolean {
  const base = `../assets/units/${team}/${classId}/`;
  const sprite = sheets.get(`${base}${animation}.png`) ?? sheets.get(`${base}${animation}.webp`);
  const image = sprite ?? sheets.get(`${base}idle.png`) ?? sheets.get(`${base}idle.webp`);
  if (!image) return false;

  const { row, column } = getSpriteFrame(facingDir, sprite ? frame : 0);
  const width = image.naturalWidth / GRID_SIZE;
  const height = image.naturalHeight / GRID_SIZE;
  const scale = (2.5 * radius) / Math.max(width, height);
  ctx.drawImage(image, column * width, row * height, width, height,
    x - width * scale / 2, y + radius * 0.85 - height * scale, width * scale, height * scale);
  return true;
}
