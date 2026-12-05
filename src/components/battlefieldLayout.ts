import { GRID_COLS, GRID_ROWS } from '../engine/hex';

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
