import React, { useState } from 'react';
import {
  WORLD_CHRONICLE,
  WORLD_REGIONS,
  type CodexNavigationTarget,
  type WorldRegionId,
} from '../../codex/codexData';
import { HimCrestIcon } from '../ApprovedAssetIcons';
import { PixelUiIcon } from '../PixelUiIcons';
import { RegionDetails } from './RegionDetails';
import { WorldMapViewer } from './WorldMapViewer';

interface WorldMapTabProps {
  selectedRegionId: WorldRegionId;
  onSelectRegion: (id: WorldRegionId) => void;
  onNavigate: (target: CodexNavigationTarget) => void;
  onWatchPrologue?: () => void;
}

export const WorldMapTab: React.FC<WorldMapTabProps> = ({
  selectedRegionId,
  onSelectRegion,
  onNavigate,
  onWatchPrologue,
}) => {
  const [showChronicle, setShowChronicle] = useState(true);

  return (
    <div className="codex-scroll-region">
      <div className="space-y-4 pb-3">
        {/* Region Quick-Jump Strip */}
        <div className="war-panel p-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {WORLD_REGIONS.map((region, idx) => {
              const active = region.id === selectedRegionId;
              return (
                <button
                  key={region.id}
                  type="button"
                  onClick={() => onSelectRegion(region.id)}
                  aria-pressed={active}
                  className={`${
                    active ? 'btn-primary' : 'btn-secondary'
                  } max-w-full px-2.5 py-1 text-left text-[10px] whitespace-normal`}
                >
                  <span className="font-mono opacity-80">{idx + 1}.</span>
                  <span className="min-w-0 break-words">{region.name}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowChronicle((v) => !v)}
            className="btn-secondary px-2.5 py-1 text-[10px] whitespace-nowrap"
          >
            <PixelUiIcon name="history" size={11} />
            <span>{showChronicle ? 'Hide Chronicle' : 'Show Chronicle'}</span>
          </button>
        </div>

        {/* Main Atlas + Selected Region Dossier */}
        <div className="codex-world-grid">
          <WorldMapViewer
            selectedRegionId={selectedRegionId}
            onSelectRegion={onSelectRegion}
          />
          <RegionDetails regionId={selectedRegionId} onNavigate={onNavigate} />
        </div>

        {/* World History Chronicle */}
        {showChronicle && (
          <section className="war-panel p-4 space-y-3" aria-label="World history chronicle">
            <div className="flex flex-wrap items-center justify-between gap-2 codex-divider-b pb-2">
              <div className="flex items-center gap-2">
                <HimCrestIcon variant="mini_16" size={16} decorative />
                <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[#F5C26B]">
                  Historical Chronicle · How H.I.M. Reached the Continent
                </h2>
              </div>

              {onWatchPrologue && (
                <button
                  type="button"
                  onClick={onWatchPrologue}
                  className="btn-icon w-8 h-8 text-[#F5C26B]"
                  title="Replay Storyline Prologue"
                  aria-label="Replay Storyline Prologue"
                >
                  <PixelUiIcon name="play" size={13} />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {WORLD_CHRONICLE.map((ev) => {
                const toneColor =
                  ev.tone === 'him'
                    ? '#FF3B30'
                    : ev.tone === 'machines'
                      ? '#38F2FF'
                      : '#F5C26B';
                return (
                  <article
                    key={ev.era}
                    className="codex-bevel-box p-3 space-y-1.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="inline-block w-2.5 h-2.5 shrink-0 border-2 border-[#0D0B10]"
                        style={{ backgroundColor: toneColor }}
                        aria-hidden="true"
                      />
                      <span
                        className="text-[10px] font-mono font-bold uppercase tracking-wider"
                        style={{ color: toneColor }}
                      >
                        {ev.era}
                      </span>
                    </div>
                    <h3 className="font-display text-xs font-bold text-[#F5C26B]">
                      {ev.title}
                    </h3>
                    <p className="text-[11px] text-[#EDE3CE] leading-relaxed">
                      {ev.detail}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
