import React from 'react';
import {
  WORLD_REGIONS,
  type CodexNavigationTarget,
  type WorldRegionId,
} from '../../codex/codexData';
import { CLASS_DEFS } from '../../engine/classes';
import { FactionEmblemIcon } from '../ApprovedAssetIcons';
import { PixelUiIcon } from '../PixelUiIcons';
import { UnitPortrait } from '../UnitPortrait';

interface RegionDetailsProps {
  regionId: WorldRegionId;
  onNavigate: (target: CodexNavigationTarget) => void;
}

export const RegionDetails: React.FC<RegionDetailsProps> = ({
  regionId,
  onNavigate,
}) => {
  const region =
    WORLD_REGIONS.find((r) => r.id === regionId) ?? WORLD_REGIONS[0];

  const homelandDef = region.homelandClass
    ? CLASS_DEFS[region.homelandClass]
    : null;

  return (
    <aside className="war-panel p-4 flex min-w-0 flex-col gap-3 break-words">
      <div className="flex items-start justify-between gap-2 codex-divider-b pb-2.5">
        <div className="min-w-0">
          <div className="codex-section-kicker" style={{ color: region.accentColor }}>
            {region.biome}
          </div>
          <h3 className="font-display text-base font-bold text-[#F5C26B] mt-0.5">
            {region.name}
          </h3>
          <div className="text-[11px] font-mono text-[#EDE3CE] opacity-85">
            {region.subtitle}
          </div>
        </div>
        <span className="codex-bevel-box p-2 shrink-0">
          <PixelUiIcon name={region.iconName} size={16} />
        </span>
      </div>

      <p className="text-xs text-[#EDE3CE] leading-relaxed">
        {region.summary}
      </p>

      <div className="war-subpanel p-3 space-y-1.5">
        <div className="codex-section-kicker">Cartographer’s Field Notes</div>
        <ul className="space-y-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
          {region.loreNotes.map((note, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span
                className="inline-block w-1.5 h-1.5 mt-1.5 shrink-0"
                style={{ backgroundColor: region.accentColor }}
              />
              <span>{note}</span>
            </li>
          ))}
        </ul>
      </div>

      {region.homelandClass && homelandDef && (
        <div className="panel-humanity p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <UnitPortrait
                team="player"
                classId={region.homelandClass}
                variant="icon"
                size={36}
              />
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase text-[var(--fi-human-gold-bright)]">
                  Homeland Vanguard
                </div>
                <div className="font-display text-sm font-bold text-[var(--fi-text-primary)]">
                  {homelandDef.playerName}
                </div>
                <div className="text-[10px] font-mono text-[var(--text-muted)]">
                  {homelandDef.role}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate({
                  tab: 'units',
                  team: 'player',
                  classId: region.homelandClass,
                })
              }
              className="btn-primary px-3 py-1.5 text-[10px] whitespace-nowrap"
            >
              Inspect Unit →
            </button>
          </div>
        </div>
      )}

      {region.id === 'crash_site' && (
        <div className="panel-machines p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FactionEmblemIcon faction="machines" variant="badge_32" size={24} />
              <div>
                <div className="text-[10px] font-mono uppercase text-[var(--fi-machine-cyan)]">
                  Origin of the Time Portal
                </div>
                <div className="text-xs font-semibold text-[var(--fi-text-primary)]">
                  E-403 · rzr · .exe · ==&gt; · Z4P
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate({
                  tab: 'units',
                  team: 'ai',
                  classId: 'knight',
                })
              }
              className="btn-secondary px-3 py-1.5 text-[10px] whitespace-nowrap"
            >
              View Machines →
            </button>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            H.I.M.’s adaptive Genetic Algorithm &amp; PSO engines operate directly out of this wrecked temporal landing zone.
          </p>
          <button
            type="button"
            onClick={() =>
              onNavigate({
                tab: 'mechanics',
                chapterId: 'strategic_adaptation',
              })
            }
            className="btn-secondary max-w-full px-2.5 py-1 text-left text-[10px] whitespace-normal"
          >
            Read H.I.M. Adaptation Guide →
          </button>
        </div>
      )}

      {(region.id === 'southern_desert' || region.id === 'crash_site') && (
        <div className="codex-bevel-box p-2.5 text-[11px] text-[#EDE3CE]">
          <strong className="text-[#F5C26B]">Geographical Note:</strong> The{' '}
          <span className="text-[#D97706]">Southern Desert</span> (Assassins’ Guild) is an indigenous arid frontier distinct from the{' '}
          <span className="text-[#38F2FF]">Cybernetic Infection</span> spreading strictly along the extreme southern Machine Crash Site coastline.
        </div>
      )}
    </aside>
  );
};
