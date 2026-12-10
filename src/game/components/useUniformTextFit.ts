import { useLayoutEffect, type RefObject } from 'react';

export interface UniformTextFitGroup {
  selector: string;
  maxPx: number;
  minPx: number;
  stepPx?: number;
  compactMaxPx?: number;
  compactBreakpoint?: number;
}

/**
 * Measures all elements matching `group.selector` inside `container` and applies
 * a single uniform font-size so the widest label never overflows or gets cut off,
 * while all sibling labels of the same type stay visually identical in size.
 */
export function applyUniformGroupFit(
  container: HTMLElement,
  group: UniformTextFitGroup
): void {
  const els = Array.from(container.querySelectorAll<HTMLElement>(group.selector));
  if (els.length === 0) return;

  const isCompact =
    typeof window !== 'undefined' &&
    group.compactBreakpoint !== undefined &&
    window.innerWidth < group.compactBreakpoint;
  const ceiling =
    isCompact && group.compactMaxPx !== undefined ? group.compactMaxPx : group.maxPx;
  const floor = Math.min(ceiling, group.minPx);
  const step = Math.max(0.25, group.stepPx ?? 0.25);

  const measurable = els.filter((el) => el.clientWidth > 4);
  if (measurable.length === 0) return;

  for (const el of els) {
    el.style.fontSize = `${ceiling}px`;
  }

  const fitsAll = () =>
    measurable.every((el) => el.scrollWidth <= el.clientWidth + 0.5);

  if (fitsAll()) return;

  let minRatio = 1;
  for (const el of measurable) {
    const sw = el.scrollWidth;
    const cw = el.clientWidth;
    if (sw > cw + 0.5) {
      minRatio = Math.min(minRatio, (cw - 0.5) / Math.max(1, sw));
    }
  }

  let candidate = Math.max(
    floor,
    Math.min(ceiling, Math.floor((ceiling * minRatio) / step) * step)
  );

  for (let iter = 0; iter < 14; iter++) {
    for (const el of els) {
      el.style.fontSize = `${candidate}px`;
    }
    if (fitsAll() || candidate <= floor) {
      break;
    }
    candidate = Math.max(floor, +(candidate - step).toFixed(2));
  }
}

export function useUniformTextFit(
  containerRef: RefObject<HTMLElement | null>,
  groups: readonly UniformTextFitGroup[],
  deps: readonly unknown[]
): void {
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const run = () => {
      for (const group of groups) {
        applyUniformGroupFit(container, group);
      }
    };

    run();

    let disposed = false;
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.ready.then(() => {
      if (!disposed) run();
    });
    const onFontsLoaded = () => {
      if (!disposed) run();
    };
    fonts?.addEventListener?.('loadingdone', onFontsLoaded);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(run);
      ro.observe(container);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', run);
    }

    return () => {
      disposed = true;
      ro?.disconnect();
      fonts?.removeEventListener?.('loadingdone', onFontsLoaded);
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', run);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
