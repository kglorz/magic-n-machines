import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MainMenuMasthead } from '../components/MainMenuMasthead';
import { PixelUiIcon } from '../components/PixelUiIcons';
import { PrologueAudioController } from './prologueAudio';
import { PrologueRenderer } from './prologueRenderer';
import {
  getPrologueSceneOffsets,
  PROLOGUE_LOGICAL_H,
  PROLOGUE_LOGICAL_W,
  PROLOGUE_SCENES,
  PROLOGUE_TOTAL_DURATION_MS,
  resolveProloguePlaybackPosition,
} from './prologueScript';

interface ProloguePlayerProps {
  initialSoundEnabled: boolean;
  onToggleSoundSetting?: (enabled: boolean) => void;
  onComplete: () => void;
}

export const ProloguePlayer: React.FC<ProloguePlayerProps> = ({
  initialSoundEnabled,
  onToggleSoundSetting,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<PrologueRenderer | null>(null);
  const audioRef = useRef<PrologueAudioController | null>(null);
  const completedRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const elapsedMsRef = useRef(0);
  const lastSceneIdxRef = useRef(-1);

  const [elapsedMs, setElapsedMs] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(!initialSoundEnabled);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  const sceneOffsets = useMemo(() => getPrologueSceneOffsets(), []);
  const playback = useMemo(() => resolveProloguePlaybackPosition(elapsedMs), [elapsedMs]);

  const finishIdempotently = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    audioRef.current?.dispose();
    audioRef.current = null;
    rendererRef.current?.disposeAll();
    rendererRef.current = null;
    onComplete();
  }, [onComplete]);

  // Respect system prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  const initialMutedRef = useRef(!initialSoundEnabled);

  // Initialize renderer + audio controller & preload Scene I + II
  useEffect(() => {
    completedRef.current = false;
    const renderer = new PrologueRenderer();
    renderer.preloadScene(0);
    renderer.preloadScene(1);
    rendererRef.current = renderer;

    const audio = new PrologueAudioController(initialMutedRef.current);
    audioRef.current = audio;

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      audio.dispose();
      audioRef.current = null;
      renderer.disposeAll();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    audioRef.current?.setPaused(paused);
  }, [paused]);

  // Auto-pause when tab loses visibility
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        setPaused(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Keyboard shortcuts: Escape toggles pause, Space toggles pause, M mutes, C toggles subtitles
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        setPaused((prev) => !prev);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setMuted((prev) => {
          const next = !prev;
          onToggleSoundSetting?.(!next);
          return next;
        });
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        setShowSubtitles((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onToggleSoundSetting]);

  // Main animation loop
  useEffect(() => {
    const drawAt = (ms: number) => {
      const canvas = canvasRef.current;
      const renderer = rendererRef.current;
      if (!canvas || !renderer || canvas.width <= 0 || canvas.height <= 0) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const state = resolveProloguePlaybackPosition(ms);
      if (state.sceneIndex !== lastSceneIdxRef.current) {
        lastSceneIdxRef.current = state.sceneIndex;
        renderer.preloadScene(state.sceneIndex);
        if (state.sceneIndex + 1 < PROLOGUE_SCENES.length) {
          renderer.preloadScene(state.sceneIndex + 1);
        }
        if (state.sceneIndex >= 2) {
          renderer.disposeScene(state.sceneIndex - 2);
        }
      }

      renderer.renderFrame(ctx, state.sceneIndex, state.sceneLocalMs, reducedMotion);
      audioRef.current?.update(state.sceneIndex, state.scene.id, state.sceneLocalMs);
    };

    if (paused) {
      lastFrameTimeRef.current = null;
      drawAt(elapsedMsRef.current);
      return;
    }

    let active = true;
    const step = (now: number) => {
      if (!active || completedRef.current) return;
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = now;
      }
      const rawDt = now - lastFrameTimeRef.current;
      lastFrameTimeRef.current = now;
      const clampedDt = Math.max(0, Math.min(64, rawDt));

      const nextMs = Math.min(PROLOGUE_TOTAL_DURATION_MS, elapsedMsRef.current + clampedDt);
      elapsedMsRef.current = nextMs;
      setElapsedMs(nextMs);
      drawAt(nextMs);

      if (nextMs >= PROLOGUE_TOTAL_DURATION_MS) {
        finishIdempotently();
        return;
      }
      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
    return () => {
      active = false;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [paused, reducedMotion, finishIdempotently]);

  const handleJumpScene = (sceneIdx: number) => {
    const targetMs = sceneOffsets[sceneIdx] ?? 0;
    elapsedMsRef.current = targetMs;
    lastFrameTimeRef.current = null;
    audioRef.current?.resetMarkers();
    setElapsedMs(targetMs);
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    if (canvas && renderer) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        renderer.preloadScene(sceneIdx);
        renderer.renderFrame(ctx, sceneIdx, 0, reducedMotion);
      }
    }
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      onToggleSoundSetting?.(!next);
      return next;
    });
  };

  const subtitleToneClass =
    playback.activeSubtitle?.tone === 'heroic'
      ? 'text-[#F5C26B]'
      : playback.activeSubtitle?.tone === 'ominous'
      ? 'text-[#F6D5CE]'
      : 'text-[#EADCC0]';

  return (
    <div
      className="prologue-overlay fixed inset-0 bg-[#05070B] flex flex-col justify-between overflow-hidden select-none"
      style={{ zIndex: 'calc(var(--z-modal) + 20)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Magic and Machines Prologue Cinematic"
    >
      {/* Minimal Top Bar */}
      <header className="prologue-topbar relative z-20 flex items-center justify-between gap-4 px-4 sm:px-6 py-3 bg-gradient-to-b from-[#05070B]/95 via-[#05070B]/70 to-transparent">
        <div className="min-w-0 flex items-baseline gap-2.5 text-xs">
          <span className="font-mono uppercase tracking-widest text-[var(--fi-human-gold-bright)] whitespace-nowrap">
            Chapter {playback.scene.chapterRoman}
          </span>
          <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
          <span className="font-display text-xs sm:text-sm text-[var(--text-primary)] truncate">
            {playback.scene.title}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Resume prologue (Escape)' : 'Pause prologue (Escape)'}
            className="btn-secondary game-action px-3 py-1.5 text-[10px] whitespace-nowrap"
          >
            <PixelUiIcon name={paused ? 'play' : 'pause'} size={11} />
            <span>{paused ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-pressed={!muted}
            aria-label={muted ? 'Unmute prologue audio (M)' : 'Mute prologue audio (M)'}
            className="btn-secondary game-action px-3 py-1.5 text-[10px] whitespace-nowrap"
          >
            <svg
              width={12}
              height={12}
              viewBox="0 0 12 12"
              fill="none"
              aria-hidden="true"
              shapeRendering="crispEdges"
              className="inline-block shrink-0"
            >
              <rect x="1" y="4" width="3" height="4" fill="currentColor" />
              <rect x="4" y="3" width="2" height="6" fill="currentColor" />
              <rect x="6" y="2" width="1" height="8" fill="currentColor" />
              {muted ? (
                <>
                  <rect x="8" y="4" width="1" height="1" fill="#DA454B" />
                  <rect x="10" y="4" width="1" height="1" fill="#DA454B" />
                  <rect x="9" y="5" width="1" height="2" fill="#DA454B" />
                  <rect x="8" y="7" width="1" height="1" fill="#DA454B" />
                  <rect x="10" y="7" width="1" height="1" fill="#DA454B" />
                </>
              ) : (
                <>
                  <rect x="8" y="4" width="1" height="4" fill="currentColor" />
                  <rect x="10" y="3" width="1" height="6" fill="currentColor" />
                </>
              )}
            </svg>
            <span>{muted ? 'Unmute' : 'Mute'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSubtitles((s) => !s)}
            aria-pressed={showSubtitles}
            aria-label={showSubtitles ? 'Hide subtitles (C)' : 'Show subtitles (C)'}
            className="btn-secondary game-action px-3 py-1.5 text-[10px] whitespace-nowrap"
          >
            <span>{showSubtitles ? 'Subtitles On' : 'Subtitles Off'}</span>
          </button>

          <button
            type="button"
            onClick={finishIdempotently}
            className="btn-primary game-action px-3.5 py-1.5 text-[10px] whitespace-nowrap"
          >
            <span>Skip Intro</span>
            <PixelUiIcon name="arrowRight" size={11} />
          </button>
        </div>
      </header>

      {/* Main 16:9 Pixel-Art Motion Comic Stage */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center px-3 sm:px-6">
        <div className="prologue-stage relative w-full max-w-[1160px] aspect-video border-2 border-[#232A36] bg-[#05070B] shadow-[0_18px_48px_rgba(0,0,0,0.85)] overflow-hidden">
          <canvas
            ref={canvasRef}
            width={PROLOGUE_LOGICAL_W * 2}
            height={PROLOGUE_LOGICAL_H * 2}
            style={{ imageRendering: 'pixelated' }}
            className="w-full h-full block"
          />

          {/* Main Menu Masthead reveal at Scene 8 ending (5.1s -> 8.0s) */}
          {playback.scene.id === 'scene-08-finale' && playback.sceneLocalMs >= 5100 && (() => {
            const reveal = Math.max(0, Math.min(1, (playback.sceneLocalMs - 5100) / 1000));
            const subReveal = Math.max(0, Math.min(1, (reveal - 0.35) / 0.55));
            const shiftY = reducedMotion ? 0 : Math.round((1 - reveal) * 14);
            return (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center px-4 pb-6"
                style={{ opacity: reveal, transform: `translateY(${shiftY}px)` }}
              >
                <MainMenuMasthead
                  className="block w-[min(64vw,460px)] h-auto overflow-visible drop-shadow-[0_10px_28px_rgba(0,0,0,0.85)]"
                  measureActive={!paused}
                />
                <div
                  className="mt-3 sm:mt-4 font-display text-center text-xs sm:text-base tracking-[0.22em] text-[#E4BC78] drop-shadow-[0_2px_0_#090B0F]"
                  style={{ opacity: subReveal }}
                >
                  THE WAR ACROSS TIME BEGINS
                </div>
              </div>
            );
          })()}

          {/* Subtle Paused Overlay (keeps Skip Intro available in header and here) */}
          {paused && (
            <div className="absolute inset-0 bg-[#05070B]/70 flex flex-col items-center justify-center gap-4 z-10">
              <div className="font-display text-lg sm:text-xl tracking-widest uppercase text-[#E4BC78]">
                Paused
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPaused(false)}
                  className="btn-primary game-action px-4 py-2 text-xs whitespace-nowrap"
                >
                  <PixelUiIcon name="play" size={12} />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  onClick={finishIdempotently}
                  className="btn-secondary game-action px-4 py-2 text-xs whitespace-nowrap"
                >
                  <span>Skip Intro</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Synchronized Subtitles + Chapter Timeline */}
      <footer className="relative z-20 px-4 sm:px-6 pb-3 pt-2 flex flex-col items-center gap-2.5 bg-gradient-to-t from-[#05070B] via-[#05070B]/85 to-transparent">
        <div className="min-h-[54px] flex items-center justify-center w-full max-w-[820px]">
          {showSubtitles && playback.activeSubtitle && (
            <div
              key={playback.activeSubtitle.id}
              aria-live="polite"
              className="prologue-subtitle-box px-4 py-2 text-center bg-[#07090E]/88 border border-[#2C3340]/80"
            >
              {playback.activeSubtitle.lines.map((line, idx) => (
                <p
                  key={idx}
                  className={`text-sm sm:text-base leading-snug tracking-wide ${subtitleToneClass}`}
                >
                  {line}
                </p>
              ))}
            </div>
          )}
        </div>

        {/* Minimal 8-Chapter Segmented Progress Bar */}
        <div
          className="w-full max-w-[820px] grid grid-cols-8 gap-1.5"
          role="group"
          aria-label="Prologue chapters"
        >
          {PROLOGUE_SCENES.map((scene, idx) => {
            const start = sceneOffsets[idx] ?? 0;
            const end = start + scene.durationMs;
            const fillPct =
              elapsedMs >= end
                ? 100
                : elapsedMs <= start
                ? 0
                : Math.round(((elapsedMs - start) / scene.durationMs) * 100);
            const active = idx === playback.sceneIndex;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => handleJumpScene(idx)}
                title={`Chapter ${scene.chapterRoman}: ${scene.title}`}
                aria-label={`Jump to Chapter ${scene.chapterRoman}: ${scene.title}`}
                aria-current={active ? 'step' : undefined}
                className="group py-1.5 cursor-pointer"
              >
                <div className="h-1.5 w-full bg-[#1C222C] border border-[#303947] overflow-hidden">
                  <div
                    className={`h-full transition-[width] duration-75 ${
                      active ? 'bg-[#E4BC78]' : 'bg-[#64BFC5]'
                    }`}
                    style={{ width: `${fillPct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </footer>
    </div>
  );
};
