import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChipsIcon, ValorIcon } from './ApprovedAssetIcons';

export type CurrencyTokenKind = 'valor' | 'chips';

export interface CurrencyFlightBurst {
  id: number;
  kind: CurrencyTokenKind;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  count: number;
}

interface ValorRefundOverlayProps {
  bursts: CurrencyFlightBurst[];
  onTokenArrive?: (kind: CurrencyTokenKind) => void;
  onBurstComplete: (id: number) => void;
}

function easeOutBack(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

interface SingleBurstProps {
  burst: CurrencyFlightBurst;
  onTokenArrive?: (kind: CurrencyTokenKind) => void;
  onBurstComplete: (id: number) => void;
}

const SingleBurstFlight: React.FC<SingleBurstProps> = ({
  burst,
  onTokenArrive,
  onBurstComplete,
}) => {
  const tokenRefs = useRef<Array<HTMLDivElement | null>>([]);
  const onArriveRef = useRef(onTokenArrive);
  const onCompleteRef = useRef(onBurstComplete);
  onArriveRef.current = onTokenArrive;
  onCompleteRef.current = onBurstComplete;

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      onArriveRef.current?.(burst.kind);
      const timer = window.setTimeout(() => onCompleteRef.current(burst.id), 140);
      return () => window.clearTimeout(timer);
    }

    const tokenCount = Math.max(1, burst.count);
    const popMs = 170;
    const flyMs = 460;
    const staggerMs = 55;

    const specs = Array.from({ length: tokenCount }, (_, idx) => {
      const spreadAngle =
        -Math.PI / 2 + (idx - (tokenCount - 1) / 2) * 0.44;
      const spreadDist = 26 + (idx % 2) * 10;
      const popX = burst.startX + Math.cos(spreadAngle) * spreadDist;
      const popY = burst.startY + Math.sin(spreadAngle) * spreadDist;
      const ctrlX = popX + (burst.targetX - popX) * 0.42;
      const ctrlY = Math.min(popY, burst.targetY) - (42 + (idx % 3) * 14);
      return {
        delay: idx * staggerMs,
        popX,
        popY,
        ctrlX,
        ctrlY,
        arrived: false,
      };
    });

    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTs;
      let allDone = true;

      for (let i = 0; i < specs.length; i += 1) {
        const spec = specs[i];
        const el = tokenRefs.current[i];
        if (spec.arrived) {
          if (el) el.style.opacity = '0';
          continue;
        }

        const localT = elapsed - spec.delay;
        if (localT < 0) {
          allDone = false;
          if (el) el.style.opacity = '0';
          continue;
        }

        if (localT < popMs) {
          allDone = false;
          const p = easeOutBack(localT / popMs);
          const x = burst.startX + (spec.popX - burst.startX) * p;
          const y = burst.startY + (spec.popY - burst.startY) * p;
          const scale = 0.45 + 0.8 * Math.min(1.15, p);
          if (el) {
            el.style.opacity = '1';
            el.style.transform = `translate3d(${x - 10}px, ${y - 10}px, 0) scale(${scale.toFixed(3)})`;
          }
          continue;
        }

        const flyElapsed = localT - popMs;
        if (flyElapsed < flyMs) {
          allDone = false;
          const u = easeInOutQuad(flyElapsed / flyMs);
          const oneMinusU = 1 - u;
          const x =
            oneMinusU * oneMinusU * spec.popX +
            2 * oneMinusU * u * spec.ctrlX +
            u * u * burst.targetX;
          const y =
            oneMinusU * oneMinusU * spec.popY +
            2 * oneMinusU * u * spec.ctrlY +
            u * u * burst.targetY;
          const scale = 1.2 - 0.35 * u;
          if (el) {
            el.style.opacity = u > 0.88 ? `${Math.max(0.25, (1 - u) * 8)}` : '1';
            el.style.transform = `translate3d(${x - 10}px, ${y - 10}px, 0) scale(${scale.toFixed(3)})`;
          }
          continue;
        }

        spec.arrived = true;
        if (el) el.style.opacity = '0';
        onArriveRef.current?.(burst.kind);
      }

      if (allDone) {
        onCompleteRef.current(burst.id);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [burst]);

  return (
    <>
      {Array.from({ length: Math.max(1, burst.count) }, (_, idx) => (
        <div
          key={`${burst.id}-${idx}`}
          ref={(node) => {
            tokenRefs.current[idx] = node;
          }}
          aria-hidden="true"
          className="fixed top-0 left-0 pointer-events-none select-none"
          style={{
            zIndex: 95,
            opacity: 0,
            willChange: 'transform, opacity',
            filter:
              burst.kind === 'valor'
                ? 'drop-shadow(0 0 6px rgba(246, 202, 78, 0.72)) drop-shadow(0 2px 3px rgba(8, 10, 12, 0.9))'
                : 'drop-shadow(0 0 6px rgba(46, 230, 208, 0.72)) drop-shadow(0 2px 3px rgba(8, 10, 12, 0.9))',
          }}
        >
          {burst.kind === 'valor' ? (
            <ValorIcon size={20} />
          ) : (
            <ChipsIcon size={20} />
          )}
        </div>
      ))}
    </>
  );
};

export const ValorRefundOverlay: React.FC<ValorRefundOverlayProps> = ({
  bursts,
  onTokenArrive,
  onBurstComplete,
}) => {
  if (bursts.length === 0 || typeof document === 'undefined') return null;

  return createPortal(
    <>
      {bursts.map((burst) => (
        <SingleBurstFlight
          key={burst.id}
          burst={burst}
          onTokenArrive={onTokenArrive}
          onBurstComplete={onBurstComplete}
        />
      ))}
    </>,
    document.body
  );
};
