import { arenaPixelToGameAxial } from '../../engine/hexArenaBoard';
import { GRID_COLS, GRID_ROWS } from '../engine/hex';

export function getArenaCanvasPoint(canvas: HTMLCanvasElement, clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: ((clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
    py: ((clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
  };
}

export function getArenaHexAtPointer(
  clientX: number,
  clientY: number,
  layout: 'castle_west' | 'machines_west' = 'castle_west'
) {
  const hit = document.elementFromPoint(clientX, clientY);
  if (!(hit instanceof HTMLCanvasElement) || !hit.closest('[data-tutorial-target="board-canvas"]')) {
    return null;
  }
  const { px, py } = getArenaCanvasPoint(hit, clientX, clientY);
  return arenaPixelToGameAxial(px, py, layout);
}

export function computeBoardLayout(width: number, height: number) {
  const hexWidth = Math.sqrt(3);
  const spanWidth = (GRID_COLS + 0.5) * hexWidth;
  const spanHeight = 1.5 * (GRID_ROWS - 1) + 2;
  const padX = Math.min(24, width * 0.07);
  const padY = Math.min(34, height * 0.15);
  const radius = Math.min((width - 2 * padX) / spanWidth, (height - 2 * padY) / spanHeight);
  const originX = (width - spanWidth * radius) / 2 + (hexWidth * radius) / 2;
  const originY = (height + spanHeight * radius) / 2 - radius;
  return { width, height, radius, originX, originY };
}
