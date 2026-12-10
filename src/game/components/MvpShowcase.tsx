import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { assetManager, gameAssetAdapter } from '../../shared/assets';
import { getSpriteSuiteUnitDef } from '../../engine/hexArenaBoard';
import { resolveTeamAssetFaction, resolveTeamClassSide } from '../engine/factions';
import type { MvpAward } from '../engine/mvp';
import type { PlayerFaction } from '../engine/types';
import { TierRankIcon } from './ApprovedAssetIcons';

interface MvpShowcaseProps {
  mvp: MvpAward;
  playerFaction?: PlayerFaction;
  compact?: boolean;
}

const CROWN_SVG = (
  <svg
    width="22"
    height="15"
    viewBox="0 0 20 14"
    fill="none"
    aria-hidden="true"
    className="mvp-crown-svg"
    style={{ shapeRendering: 'crispEdges' }}
  >
    <rect x="2" y="10" width="16" height="3" fill="#9A7440" />
    <rect x="3" y="10" width="14" height="2" fill="#E4BC78" />
    <rect x="2" y="4" width="3" height="6" fill="#E4BC78" />
    <rect x="8" y="2" width="4" height="8" fill="#F6D88C" />
    <rect x="15" y="4" width="3" height="6" fill="#E4BC78" />
    <rect x="5" y="7" width="3" height="3" fill="#C99B53" />
    <rect x="12" y="7" width="3" height="3" fill="#C99B53" />
    <rect x="2" y="2" width="3" height="2" fill="#FFF1BA" />
    <rect x="9" y="0" width="2" height="2" fill="#FFF1BA" />
    <rect x="15" y="2" width="3" height="2" fill="#FFF1BA" />
    <rect x="9" y="5" width="2" height="2" fill="#DA454B" />
    <rect x="4" y="10" width="2" height="1" fill="#64BFC5" />
    <rect x="14" y="10" width="2" height="1" fill="#64BFC5" />
  </svg>
);

const PixelPedestal: React.FC<{ team: 'player' | 'ai' }> = ({ team }) => {
  const isHumanity = team === 'player';
  return (
    <svg
      width="124"
      height="26"
      viewBox="0 0 108 26"
      fill="none"
      aria-hidden="true"
      className="block shrink-0"
      style={{ shapeRendering: 'crispEdges' }}
    >
      {/* Shadow base */}
      <rect x="6" y="22" width="96" height="4" fill="#0A0C10" fillOpacity="0.85" />
      {/* Lower plinth */}
      <rect x="10" y="14" width="88" height="9" fill={isHumanity ? '#26242A' : '#182128'} />
      <rect x="12" y="14" width="84" height="2" fill={isHumanity ? '#4A433B' : '#2E434B'} />
      <rect x="10" y="21" width="88" height="2" fill="#0F1317" />
      {/* Mid beveled trim */}
      <rect x="16" y="8" width="76" height="6" fill={isHumanity ? '#3B342D' : '#1F2C33'} />
      <rect x="16" y="8" width="76" height="2" fill={isHumanity ? '#B18A50' : '#3E7B84'} />
      {/* Top surface */}
      <rect x="22" y="4" width="64" height="4" fill={isHumanity ? '#544736' : '#253942'} />
      <rect x="24" y="4" width="60" height="2" fill={isHumanity ? '#E4BC78' : '#64BFC5'} fillOpacity="0.72" />
      {/* Center emblem accent */}
      <rect x="49" y="10" width="10" height="3" fill={isHumanity ? '#E4BC78' : '#64BFC5'} />
      <rect x="52" y="15" width="4" height="4" fill={isHumanity ? '#B18A50' : '#30646C'} />
    </svg>
  );
};

const PIXEL_MOTES = [
  { left: '22%', bottom: '30%', size: 3, delay: '0s', duration: '2.7s' },
  { left: '76%', bottom: '34%', size: 2, delay: '0.5s', duration: '2.4s' },
  { left: '30%', bottom: '56%', size: 2, delay: '1.1s', duration: '3.0s' },
  { left: '70%', bottom: '58%', size: 3, delay: '1.6s', duration: '2.6s' },
  { left: '18%', bottom: '44%', size: 2, delay: '2.0s', duration: '2.9s' },
  { left: '82%', bottom: '46%', size: 2, delay: '0.9s', duration: '2.5s' },
] as const;

export const MvpShowcase: React.FC<MvpShowcaseProps> = ({ mvp, playerFaction = 'magic', compact = false }) => {
  const mvpSide = resolveTeamClassSide(mvp.team, playerFaction);
  const mvpAssetFaction = resolveTeamAssetFaction(mvp.team, playerFaction);
  const isHumanity = mvpAssetFaction === 'humanity';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const headingSlotRef = useRef<HTMLDivElement | null>(null);
  const fullHeadingMeasureRef = useRef<HTMLSpanElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const infoBtnRef = useRef<HTMLButtonElement | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [assetRev, setAssetRev] = useState(0);
  const [showFullHeading, setShowFullHeading] = useState(true);

  useEffect(() => {
    setInfoOpen(false);
  }, [mvp.unitId]);

  useEffect(() => {
    if (!infoOpen || typeof document === 'undefined') return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target) || infoBtnRef.current?.contains(target)) {
        return;
      }
      setInfoOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInfoOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [infoOpen]);

  useEffect(() => assetManager.subscribe(() => setAssetRev((v) => v + 1)), []);

  useEffect(() => {
    const victoryAsset = assetManager.resolveUnitSprite(mvpAssetFaction, mvp.classId, 'victory');
    const idleAsset = assetManager.resolveUnitSprite(mvpAssetFaction, mvp.classId, 'idle');
    if (victoryAsset) void assetManager.loadImage(victoryAsset);
    if (idleAsset) void assetManager.loadImage(idleAsset);
  }, [mvpAssetFaction, mvp.classId, assetRev]);

  useLayoutEffect(() => {
    const slot = headingSlotRef.current;
    const measure = fullHeadingMeasureRef.current;
    if (!slot || !measure) return;

    const updateHeadingFit = () => {
      const available = slot.clientWidth;
      const needed = measure.scrollWidth;
      setShowFullHeading(available <= 0 ? true : needed <= available - 2);
    };

    updateHeadingFit();
    let disposed = false;
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.ready.then(() => {
      if (!disposed) updateHeadingFit();
    });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateHeadingFit);
      ro.observe(slot);
    }
    window.addEventListener('resize', updateHeadingFit);
    return () => {
      disposed = true;
      ro?.disconnect();
      window.removeEventListener('resize', updateHeadingFit);
    };
  }, [compact]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resolvedVictory = assetManager.resolveUnitSprite(mvpAssetFaction, mvp.classId, 'victory');
    const animToPlay = resolvedVictory && !resolvedVictory.usedFallback ? 'victory' : 'idle';
    const spec = gameAssetAdapter.getUnitAnimationSpec(mvpAssetFaction, mvp.classId, animToPlay);
    const frameCount = Math.max(1, spec.frameCount || 8);
    const fps = Math.max(1, spec.fps || 8);
    const frameDurationMs = 1000 / fps;

    let rafId = 0;
    let disposed = false;
    const startTime = performance.now();
    let lastRenderedFrame = -1;

    const drawFrame = (frameIndex: number) => {
      if (disposed) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;

      const slice = gameAssetAdapter.resolveAndGetUnitFrameSync(
        mvpAssetFaction,
        mvp.classId,
        animToPlay,
        (3 * Math.PI) / 4, // Facing SE cleanly toward viewer
        frameIndex,
        true
      );

      if (slice) {
        const anchorX =
          slice.metadata.anchor?.x !== undefined
            ? slice.metadata.anchor.x > 1
              ? slice.metadata.anchor.x / Math.max(1, slice.sw)
              : slice.metadata.anchor.x
            : 0.5;
        const anchorY =
          slice.metadata.anchor?.y !== undefined
            ? slice.metadata.anchor.y > 1
              ? slice.metadata.anchor.y / Math.max(1, slice.sh)
              : slice.metadata.anchor.y
            : 0.85;

        const targetExtent = Math.min(canvas.width, canvas.height) * 0.95;
        const scale = targetExtent / Math.max(1, slice.sw, slice.sh);
        const dw = Math.round(slice.sw * scale);
        const dh = Math.round(slice.sh * scale);
        const dx = Math.round(canvas.width * 0.5 - dw * anchorX);
        const dy = Math.round(canvas.height * 0.91 - dh * anchorY);

        ctx.drawImage(slice.image, slice.sx, slice.sy, slice.sw, slice.sh, dx, dy, dw, dh);
        return;
      }

      const fallbackDef = getSpriteSuiteUnitDef(mvpAssetFaction, mvp.classId);
      if (fallbackDef) {
        const sprite = fallbackDef.drawFn('SE', animToPlay, frameIndex);
        const targetExtent = Math.min(canvas.width, canvas.height) * 0.95;
        const scale = targetExtent / Math.max(1, sprite.width, sprite.height);
        const dw = Math.round(sprite.width * scale);
        const dh = Math.round(sprite.height * scale);
        const dx = Math.round(canvas.width * 0.5 - dw * 0.5);
        const dy = Math.round(canvas.height * 0.91 - dh * 0.85);
        ctx.drawImage(sprite, dx, dy, dw, dh);
      }
    };

    if (reducedMotion) {
      drawFrame(0);
      return () => {
        disposed = true;
      };
    }

    const tick = (now: number) => {
      if (disposed) return;
      const elapsed = Math.max(0, now - startTime);
      const nextFrame = Math.floor(elapsed / frameDurationMs) % frameCount;
      if (nextFrame !== lastRenderedFrame) {
        lastRenderedFrame = nextFrame;
        drawFrame(nextFrame);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    drawFrame(0);
    lastRenderedFrame = 0;
    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [mvpAssetFaction, mvp.classId, mvp.unitId, assetRev]);

  const stageSize = compact ? 84 : 132;
  const weightEntries = useMemo(
    () => [
      { label: 'Offense', score: mvp.categories.offense, weight: mvp.activeWeights.offense },
      {
        label: 'Heal & Shield',
        score: mvp.categories.healPrevention,
        weight: mvp.activeWeights.healPrevention,
      },
      {
        label: 'CC & Guard',
        score: mvp.categories.controlProtection,
        weight: mvp.activeWeights.controlProtection,
      },
      {
        label: 'Eliminations',
        score: mvp.categories.eliminations,
        weight: mvp.activeWeights.eliminations,
      },
      { label: 'Survival', score: mvp.categories.survival, weight: mvp.activeWeights.survival },
    ],
    [mvp.categories, mvp.activeWeights]
  );

  return (
    <section
      aria-label="Most Valuable Piece Showcase"
      className={`mvp-showcase-card relative flex flex-col justify-between gap-1.5 p-2.5 sm:p-3 min-w-0 ${compact ? 'is-compact' : ''} ${
        isHumanity ? 'panel-humanity' : 'panel-machines'
      }`}
    >
      {/* Top Heading & Info Trigger (no truncation: falls back cleanly to BATTLE MVP) */}
      <div className="mvp-showcase-heading flex items-center justify-between gap-2 shrink-0">
        <div ref={headingSlotRef} className="relative flex-1 min-w-0 overflow-hidden">
          <span
            ref={fullHeadingMeasureRef}
            aria-hidden="true"
            className="invisible pointer-events-none absolute left-0 top-0 whitespace-nowrap font-mono uppercase tracking-[0.09em] text-[10px] sm:text-[11px] font-bold"
          >
            Most Valuable Piece
          </span>
          <h3 className="font-mono uppercase tracking-[0.09em] text-[10px] sm:text-[11px] font-bold text-[var(--fi-human-gold-bright)] whitespace-nowrap">
            {showFullHeading ? 'Most Valuable Piece' : 'BATTLE MVP'}
          </h3>
        </div>
        <button
          ref={infoBtnRef}
          type="button"
          onClick={() => setInfoOpen((open) => !open)}
          aria-expanded={infoOpen}
          aria-label="Explain Most Valuable Piece selection"
          title="How MVP is calculated"
          className="btn-icon w-6 h-6 text-[9px] font-mono font-bold shrink-0"
        >
          i
        </button>
      </div>

      {/* Bounded Explanation Popover (points-first hierarchy, no close button) */}
      {infoOpen && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="MVP Scoring Explanation"
          data-team={mvpSide}
          className="mvp-info-popover p-2.5 text-sm leading-snug max-h-[calc(100%-3rem)] overflow-y-auto"
        >
          {/* Tier 1: Total MVP Points Hero Readout */}
          <div className="flex items-baseline justify-between gap-2 pb-1.5 border-b border-[var(--fi-border-standard)]/60">
            <span className="font-mono text-xs uppercase tracking-wider text-[var(--fi-text-muted)] font-semibold">
              MVP Breakdown
            </span>
            <div className="flex items-baseline gap-1 tabular-nums">
              <strong
                className="font-display text-[20px] leading-none font-bold"
                style={{
                  color: isHumanity ? 'var(--fi-human-gold-bright)' : 'var(--fi-machine-cyan)',
                  textShadow: '0 2px 0 #080A0C',
                }}
              >
                {Math.round(mvp.totalScore * 100)}
              </strong>
              <span
                className="font-mono text-xs uppercase tracking-wider font-bold"
                style={{
                  color: isHumanity ? 'var(--fi-human-gold-antique)' : 'var(--fi-machine-teal)',
                }}
              >
                PTS
              </span>
            </div>
          </div>

          {/* Tier 2: Concise Role Context */}
          <p className="text-sm leading-[1.35] text-[var(--fi-text-secondary)] py-1.5 border-b border-[var(--fi-border-standard)]/40">
            {mvp.explanationText}
          </p>

          {/* Tier 3: Weighted Category Points Contribution */}
          <div className="space-y-1.5 pt-1.5 tabular-nums">
            {weightEntries.map((item) => {
              const active = item.weight > 0;
              const maxPts = Math.round(item.weight * 100);
              const earnedPts = active ? Math.round(item.score * item.weight * 100) : 0;
              const fillPct = active ? Math.max(0, Math.min(100, Math.round(item.score * 100))) : 0;
              return (
                <div
                  key={item.label}
                  className={`space-y-0.5 ${active ? '' : 'opacity-45'}`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-1 min-w-0 flex-1">
                      <span
                        className="text-sm font-sans font-medium text-[var(--fi-text-primary)] min-w-0"
                      >
                        {item.label}
                      </span>
                      <span className="font-mono text-xs text-[var(--fi-text-muted)] shrink-0">
                        ({maxPts}%)
                      </span>
                    </div>
                    {active ? (
                      <div className="font-mono text-sm shrink-0 flex items-baseline gap-0.5">
                        <strong
                          className="font-bold"
                          style={{
                            color: isHumanity
                              ? 'var(--fi-human-gold-bright)'
                              : 'var(--fi-machine-cyan)',
                          }}
                        >
                          {earnedPts}
                        </strong>
                        <span className="text-xs text-[var(--fi-text-muted)]">
                          /{maxPts} pts
                        </span>
                      </div>
                    ) : (
                      <span className="font-mono text-xs text-[var(--fi-text-muted)] shrink-0">
                        N/A
                      </span>
                    )}
                  </div>
                  {active && (
                    <div className="h-[3px] w-full bg-[#090B0E] border border-[#252C34] overflow-hidden">
                      <div
                        className="h-full"
                        style={{
                          width: `${fillPct}%`,
                          background: isHumanity
                            ? 'linear-gradient(90deg, #B18A50 0%, #E4BC78 100%)'
                            : 'linear-gradient(90deg, #30646C 0%, #64BFC5 100%)',
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Spotlight + Particles + Sprite + Pedestal Stage (no rectangular box) */}
      <div
        className="mvp-pedestal-stage flex-1 min-h-[140px] flex flex-col items-center justify-center py-2 px-2 relative overflow-visible"
        data-team={mvpSide}
      >
        <div className="mvp-spotlight" data-team={mvpSide} aria-hidden="true" />
        <div className="mvp-particle-layer" data-team={mvpSide} aria-hidden="true">
          {PIXEL_MOTES.map((mote, idx) => (
            <span
              key={idx}
              className="mvp-pixel-mote"
              style={
                {
                  left: mote.left,
                  bottom: mote.bottom,
                  width: mote.size,
                  height: mote.size,
                  animationDelay: mote.delay,
                  animationDuration: mote.duration,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        <div className="mvp-crown-anchor mb-[-18px] z-20">{CROWN_SVG}</div>
        <div
          className="relative flex items-end justify-center z-10"
          style={{ width: stageSize, height: stageSize }}
        >
          <canvas
            ref={canvasRef}
            width={144}
            height={144}
            aria-label={`${mvp.displayName} victory animation`}
            style={{ width: stageSize, height: stageSize, imageRendering: 'pixelated' }}
            className="block select-none"
          />
        </div>
        <div className="mt-[-16px] z-0 max-w-full">
          <PixelPedestal team={mvpSide} />
        </div>
      </div>

      {/* Unit Identity & Prominent Dynamic Title */}
      <div className="mvp-unit-identity text-center space-y-1 shrink-0 min-w-0">
        <div className="flex items-center justify-center gap-1.5 flex-wrap">
          <span
            className="font-display font-bold text-sm sm:text-[15px] leading-tight max-w-full drop-shadow-[0_2px_0_rgba(8,10,12,0.9)]"
            style={{
              color: isHumanity ? 'var(--fi-human-gold-bright)' : 'var(--fi-machine-cyan)',
            }}
          >
            {mvp.displayName}
          </span>
          <span className="inline-flex items-center gap-1.5 text-sm font-mono text-[var(--fi-text-secondary)] shrink-0">
            <TierRankIcon faction={isHumanity ? 'humanity' : 'machines'} tier={mvp.tier} size={20} />
            <span>{mvp.tierLabel}</span>
          </span>
        </div>

        <div className="flex flex-col items-center gap-0.5">
          <div
            className="font-display font-bold text-[10px] sm:text-[11px] uppercase tracking-[0.06em]"
            style={{
              color: isHumanity ? '#FFE9A8' : '#A6F4F8',
              textShadow: '0 1px 0 #080A0C',
            }}
          >
            {mvp.title}
          </div>
          <span
            className="text-xs font-mono uppercase tracking-wider"
            style={{
              color: isHumanity ? 'var(--fi-human-gold-dim)' : 'var(--fi-machine-cyan)',
            }}
          >
            {mvp.factionLabel}
          </span>
        </div>
      </div>

      {/* 2-3 Performance Highlight Chips */}
      <div
        className={`mvp-performance grid gap-1 shrink-0 ${
          mvp.highlights.length === 1
            ? 'grid-cols-1'
            : mvp.highlights.length === 2
              ? 'grid-cols-2'
              : 'grid-cols-3'
        }`}
      >
        {mvp.highlights.map((metric) => (
          <div key={metric.key} className="mvp-stat-chip px-1 py-1 text-center tabular-nums min-w-0">
            <div
              className="text-xs font-mono uppercase text-[var(--fi-text-muted)] min-w-0"
            >
              {metric.label}
            </div>
            <div
              className="text-sm font-mono font-bold text-[var(--fi-text-primary)] mt-0.5 min-w-0"
            >
              {metric.value}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
