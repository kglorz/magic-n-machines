import React, { useEffect, useRef, useState } from 'react';
import {
  HOURGLASS_COUNTDOWN_STEP_MS,
  HOURGLASS_FRAME_COUNT,
  HOURGLASS_SHATTER_FRAME_COUNT,
  HOURGLASS_SHATTER_STEP_MS,
  HOURGLASS_SIZE,
  HOURGLASS_SUDDEN_DEATH_STEP_MS,
  getHourglassCountdownCanvas,
  getHourglassShatterCanvas,
  getHourglassSuddenDeathCanvas,
} from '../../engine/gameUiHourglass';

interface EpochHourglassProps {
  /** Remaining battle sand ratio (1.0 at start of 30s -> 0.0 at 0s). */
  sandRatio?: number;
  /** Enters 4-frame shatter flash then loops cracked 3x-fast crimson-orange Sudden Death. */
  isSuddenDeath?: boolean;
  /** Rendered size in CSS px (24 or 32 matches 1:1 native pixel grid). */
  size?: number;
  /** Native pixel grid size (defaults to 24 when size <= 24, otherwise 32). */
  nativeSize?: 24 | 32;
  /** Optional callback fired when glass-shatter flash frames start/end. */
  onShatterActiveChange?: (active: boolean) => void;
  className?: string;
}

export const EpochHourglass: React.FC<EpochHourglassProps> = ({
  sandRatio = 0.78,
  isSuddenDeath = false,
  size = HOURGLASS_SIZE,
  nativeSize,
  onShatterActiveChange,
  className = '',
}) => {
  const gridSize = nativeSize ?? (size <= 24 ? 24 : HOURGLASS_SIZE);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [frame, setFrame] = useState(0);
  const [shatterStep, setShatterStep] = useState<number | null>(null);
  const prevSuddenDeathRef = useRef(isSuddenDeath);

  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Detect 0s transition into Sudden Death -> trigger 4-frame glass-shatter flash
  useEffect(() => {
    const wasSd = prevSuddenDeathRef.current;
    prevSuddenDeathRef.current = isSuddenDeath;

    if (!isSuddenDeath) {
      setShatterStep(null);
      return;
    }

    if (!wasSd && !reducedMotion) {
      setShatterStep(0);
    }
  }, [isSuddenDeath, reducedMotion]);

  useEffect(() => {
    onShatterActiveChange?.(shatterStep !== null);
  }, [shatterStep, onShatterActiveChange]);

  // Step through the 4 shatter frames when triggered
  useEffect(() => {
    if (shatterStep === null) return;
    const timer = window.setTimeout(() => {
      if (shatterStep + 1 >= HOURGLASS_SHATTER_FRAME_COUNT) {
        setShatterStep(null);
        setFrame(0);
      } else {
        setShatterStep(shatterStep + 1);
      }
    }, HOURGLASS_SHATTER_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [shatterStep]);

  // Stepped 12-frame rotation timer (2s/rot normal, 3x faster in Sudden Death)
  useEffect(() => {
    if (reducedMotion || shatterStep !== null) return;
    const stepMs = isSuddenDeath
      ? HOURGLASS_SUDDEN_DEATH_STEP_MS
      : HOURGLASS_COUNTDOWN_STEP_MS;

    const interval = window.setInterval(() => {
      setFrame((prev) => (prev + 1) % HOURGLASS_FRAME_COUNT);
    }, stepMs);
    return () => window.clearInterval(interval);
  }, [isSuddenDeath, shatterStep, reducedMotion]);

  // Blit active native frame with zero smoothing
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const src =
      shatterStep !== null
        ? getHourglassShatterCanvas(shatterStep, gridSize)
        : isSuddenDeath
          ? getHourglassSuddenDeathCanvas(reducedMotion ? 0 : frame, gridSize)
          : getHourglassCountdownCanvas(reducedMotion ? 0 : frame, sandRatio, gridSize);

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, gridSize, gridSize);
    ctx.drawImage(src, 0, 0, gridSize, gridSize);
  }, [frame, shatterStep, isSuddenDeath, sandRatio, reducedMotion, gridSize]);

  return (
    <span
      className={`epoch-hourglass-slot ${isSuddenDeath ? 'is-sudden-death' : ''} ${
        shatterStep !== null ? 'is-shattering' : ''
      } ${className}`.trim()}
      data-sudden-death={isSuddenDeath}
      data-grid-size={gridSize}
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        width={gridSize}
        height={gridSize}
        style={{
          width: size,
          height: size,
          imageRendering: 'pixelated',
        }}
        className="epoch-hourglass-canvas"
      />
    </span>
  );
};
