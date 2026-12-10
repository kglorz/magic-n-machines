import { SYNERGY_TOOLTIP_META } from '../synergyPresentation';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getSpriteSuiteUnitDef } from '../../../engine/hexArenaBoard';
import { assetManager, sliceSpriteFrame } from '../../../shared/assets';
import type { Direction8, UnitAnimationName } from '../../../shared/assets/types';
import {
  UNIT_CODEX_META,
  WORLD_REGIONS,
  getUnitAvailableAnimations,
  type CodexNavigationTarget,
} from '../../codex/codexData';
import { CLASS_DEFS, UNIT_CLASS_IDS } from '../../engine/classes';
import type { Team, UnitClassId } from '../../engine/types';
import { ApprovedSynergyIcon, FactionEmblemIcon } from '../ApprovedAssetIcons';
import { PixelUiIcon } from '../PixelUiIcons';

interface UnitShowcaseProps {
  team: Team;
  classId: UnitClassId;
  active: boolean;
  selectionSeq?: number;
  onNavigate: (target: CodexNavigationTarget) => void;
}

const DIRECTIONS_8: readonly Direction8[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export const UnitShowcase: React.FC<UnitShowcaseProps> = ({
  team,
  classId,
  active,
  selectionSeq = 0,
  onNavigate,
}) => {
  const faction = team === 'player' ? 'humanity' : 'machines';
  const def = CLASS_DEFS[classId];
  const meta = UNIT_CODEX_META[classId];
  const displayName = team === 'player' ? def.playerName : def.aiName;
  const homeland = WORLD_REGIONS.find((r) => r.id === meta.homelandRegionId);

  const availableAnims = useMemo(
    () => getUnitAvailableAnimations(team, classId),
    [team, classId]
  );

  const [selectedAnim, setSelectedAnim] = useState<UnitAnimationName>('victory');
  const [direction, setDirection] = useState<Direction8>('SE');
  const [frameIndex, setFrameIndex] = useState(0);
  const [assetRev, setAssetRev] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const currentSpec = useMemo(
    () =>
      availableAnims.find((a) => a.id === selectedAnim) ??
      availableAnims.find((a) => a.id === 'idle' || a.id === 'float') ??
      availableAnims[0],
    [availableAnims, selectedAnim]
  );

  // Preload idle + victory sprites for all 10 units as soon as the showcase is active
  useEffect(() => {
    if (!active) return;
    for (const t of ['player', 'ai'] as const) {
      for (const cls of UNIT_CLASS_IDS) {
        const idleAsset = assetManager.resolveUnitSprite(t, cls, 'idle');
        const victoryAsset = assetManager.resolveUnitSprite(t, cls, 'victory');
        if (idleAsset) void assetManager.loadImage(idleAsset);
        if (victoryAsset) void assetManager.loadImage(victoryAsset);
      }
    }
  }, [active]);

  // Play Victory once and default facing Southeast EVERY time the unit panel opens or a unit is selected
  useEffect(() => {
    if (!active) return;
    setDirection('SE');
    setFrameIndex(0);

    const hasVictory = availableAnims.some((a) => a.id === 'victory');
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!reducedMotion && hasVictory) {
      setSelectedAnim('victory');
    } else {
      setSelectedAnim('idle');
    }
  }, [active, team, classId, selectionSeq, availableAnims]);

  useEffect(() => assetManager.subscribe(() => setAssetRev((v) => v + 1)), []);

  // Animation playback ticker: waits for victory sheet load before advancing frames, pauses when Codex closes
  useEffect(() => {
    if (!active || !currentSpec) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      if (selectedAnim !== 'idle') setSelectedAnim('idle');
      setFrameIndex(0);
      return;
    }

    let cancelled = false;
    let timer: number | null = null;
    const total = Math.max(1, currentSpec.frameCount);
    const intervalMs = Math.max(45, Math.round(1000 / Math.max(1, currentSpec.fps)));

    const startTicker = () => {
      if (cancelled) return;
      let current = 0;
      setFrameIndex(0);

      timer = window.setInterval(() => {
        if (cancelled) return;
        const next = current + 1;
        if (next < total) {
          current = next;
          setFrameIndex(next);
          return;
        }
        if (currentSpec.id === 'victory') {
          if (timer !== null) {
            window.clearInterval(timer);
            timer = null;
          }
          setFrameIndex(0);
          setSelectedAnim('idle');
          return;
        }
        current = 0;
        setFrameIndex(0);
      }, intervalMs);
    };

    const resolved = assetManager.resolveUnitSprite(team, classId, currentSpec.id);
    if (resolved && !assetManager.getImageSync(resolved)) {
      void assetManager.loadImage(resolved).then(() => {
        if (!cancelled) startTicker();
      });
    } else {
      startTicker();
    }

    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
    };
  }, [active, team, classId, selectionSeq, currentSpec, selectedAnim]);

  // Nearest-neighbor canvas draw using true manifest metadata
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !currentSpec) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;

    const resolved = assetManager.resolveUnitSprite(team, classId, currentSpec.id);
    const img = resolved ? assetManager.getImageSync(resolved) : null;

    if (resolved && img && img.complete && img.naturalWidth > 0) {
      const metaSheet = assetManager.resolver.inferSheetMetadataFromImage(img, resolved.metadata);
      const effectiveFrame = resolved.usedFallback ? 0 : frameIndex;
      const slice = sliceSpriteFrame(img, metaSheet, direction, effectiveFrame);
      ctx.drawImage(
        slice.image,
        slice.sx,
        slice.sy,
        slice.sw,
        slice.sh,
        0,
        0,
        canvas.width,
        canvas.height
      );
      return;
    }

    const fallbackDef = getSpriteSuiteUnitDef(team, classId);
    if (fallbackDef) {
      const sprite = fallbackDef.drawFn(direction, currentSpec.id, frameIndex);
      ctx.drawImage(sprite, 0, 0, canvas.width, canvas.height);
    }
  }, [team, classId, currentSpec, direction, frameIndex, assetRev]);

  const availableDirs = currentSpec?.directionOrder?.length
    ? currentSpec.directionOrder
    : DIRECTIONS_8;

  const rotateDirection = (step: -1 | 1) => {
    const idx = Math.max(0, availableDirs.indexOf(direction));
    const nextIdx = (idx + step + availableDirs.length) % availableDirs.length;
    setDirection(availableDirs[nextIdx]);
  };

  return (
    <section
      className={`codex-unit-showcase codex-panel p-3 flex flex-col gap-2 min-h-0 min-w-0 overflow-hidden is-${faction}`}
    >
      {/* Top Unit Identity Header (keep Humanity / Machines label + crest) */}
      <div className="flex flex-wrap items-start justify-between gap-2 codex-divider-b pb-2 min-w-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <FactionEmblemIcon faction={faction} variant="badge_16" size={16} />
            <span
              className="text-[10px] font-mono uppercase tracking-widest truncate"
              style={{
                color: faction === 'humanity' ? '#F5C26B' : '#38F2FF',
              }}
            >
              {faction === 'humanity' ? 'Humanity' : 'Machines'}
            </span>
          </div>
          <h2 className="font-display text-xl font-bold tracking-wide text-[#F5C26B] mt-0.5 break-words">
            {displayName}
          </h2>
        </div>

        {/* Clickable Synergy Tags */}
        <div className="flex flex-wrap items-center gap-1 min-w-0 max-w-full">
          {def.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onNavigate({ tab: 'mechanics', chapterId: 'synergies' })}
              className="codex-synergy-link whitespace-nowrap max-w-full min-w-0"
              title={`Open Synergies Guide (${SYNERGY_TOOLTIP_META[tag].name})`}
            >
              <ApprovedSynergyIcon faction={faction} synergyId={tag} tier="lv1" size={13} />
              <span className="truncate">{SYNERGY_TOOLTIP_META[tag].name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Animated Nearest-Neighbor Sprite Stage */}
      <div className={`codex-sprite-stage is-${faction}`}>
        <div className="codex-sprite-stage-grid" aria-hidden="true" />
        <canvas
          ref={canvasRef}
          width={148}
          height={148}
          aria-label={`${displayName} animated sprite facing ${direction}`}
          className="codex-sprite-canvas"
        />
      </div>

      {/* Typical Button UI Rotation Controls (Left = Clockwise, Right = Counter-Clockwise) */}
      <div
        className="flex items-center justify-center gap-3"
        role="group"
        aria-label="Rotate facing direction"
      >
        <button
          type="button"
          onClick={() => rotateDirection(1)}
          className={`codex-ctrl-btn is-${faction} px-3 py-1`}
          aria-label="Rotate unit clockwise"
          title="Rotate Clockwise"
        >
          <svg width="16" height="14" viewBox="0 0 16 14" fill="none" aria-hidden="true">
            <path
              d="M14 7H3M3 7L7.5 2.5M3 7L7.5 11.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="square"
            />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => rotateDirection(-1)}
          className={`codex-ctrl-btn is-${faction} px-3 py-1`}
          aria-label="Rotate unit counter-clockwise"
          title="Rotate Counter-Clockwise"
        >
          <svg width="16" height="14" viewBox="0 0 16 14" fill="none" aria-hidden="true">
            <path
              d="M2 7H13M13 7L8.5 2.5M13 7L8.5 11.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="square"
            />
          </svg>
        </button>
      </div>

      {/* Place of Origin & Short Lore Description only */}
      <div className="codex-subpanel p-2.5 space-y-1.5 mt-auto min-w-0 overflow-hidden">
        {homeland && (
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="codex-section-kicker shrink-0">Origin</span>
            <button
              type="button"
              onClick={() =>
                onNavigate({
                  tab: 'world',
                  regionId: team === 'ai' ? 'crash_site' : homeland.id,
                })
              }
              className="codex-inline-link text-[10px] font-mono min-w-0 max-w-full overflow-hidden"
            >
              <PixelUiIcon name="compass" size={11} className="shrink-0" />
              <span className="truncate">
                {team === 'ai' ? 'Machine Crash Site' : homeland.name}
              </span>
            </button>
          </div>
        )}
        <p className="text-[11px] leading-snug text-[#EDE3CE] break-words">
          {team === 'player' ? meta.humanityLore : meta.machinesLore}
        </p>
      </div>
    </section>
  );
};
