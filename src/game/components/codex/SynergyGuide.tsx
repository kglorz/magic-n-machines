import { SYNERGY_TOOLTIP_META } from '../synergyPresentation';
import React, { useState } from 'react';
import type { CodexNavigationTarget } from '../../codex/codexData';
import { CLASS_BALANCE, CLASS_DEFS, type SynergyTag } from '../../engine/classes';
import { DEFAULT_SYNERGY_ORDER } from '../../engine/synergyOrder';
import type { UnitClassId } from '../../engine/types';
import { ApprovedSynergyIcon } from '../ApprovedAssetIcons';
import { UnitPortrait } from '../UnitPortrait';

interface SynergyGuideProps {
  onNavigate: (target: CodexNavigationTarget) => void;
}

const SYNERGY_CONTRIBUTORS: Record<SynergyTag, [UnitClassId, UnitClassId]> = {
  vanguard: ['knight', 'barbarian'],
  skirmisher: ['barbarian', 'assassin'],
  precision: ['assassin', 'archer'],
  artillery: ['archer', 'mage'],
  dominion: ['mage', 'knight'],
};

const RING_NODES: ReadonlyArray<{
  classId: UnitClassId;
  x: number;
  y: number;
}> = [
  { classId: 'knight', x: 180, y: 36 },
  { classId: 'barbarian', x: 302, y: 112 },
  { classId: 'assassin', x: 258, y: 234 },
  { classId: 'archer', x: 102, y: 234 },
  { classId: 'mage', x: 58, y: 112 },
];

const RING_EDGES: ReadonlyArray<{
  synergy: SynergyTag;
  a: number;
  b: number;
}> = [
  { synergy: 'vanguard', a: 0, b: 1 },
  { synergy: 'skirmisher', a: 1, b: 2 },
  { synergy: 'precision', a: 2, b: 3 },
  { synergy: 'artillery', a: 3, b: 4 },
  { synergy: 'dominion', a: 4, b: 0 },
];

export const SynergyGuide: React.FC<SynergyGuideProps> = ({ onNavigate }) => {
  const [activeSynergy, setActiveSynergy] = useState<SynergyTag>('vanguard');
  const activeMeta = SYNERGY_TOOLTIP_META[activeSynergy];
  const pair = SYNERGY_CONTRIBUTORS[activeSynergy];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-[360px_1fr] gap-4 items-start">
        {/* Interactive 5-Synergy Class Ring */}
        <div className="war-subpanel p-3 space-y-2">
          <div className="codex-section-kicker">Interactive Synergy Ring</div>
          <div className="codex-bevel-box overflow-hidden">
            <svg
              viewBox="0 0 360 274"
              className="w-full h-auto bg-[#121018] block"
              role="img"
              aria-label="Five-class synergy network diagram"
            >
            {RING_EDGES.map((edge) => {
              const na = RING_NODES[edge.a];
              const nb = RING_NODES[edge.b];
              const isSelected = activeSynergy === edge.synergy;
              const mx = (na.x + nb.x) / 2;
              const my = (na.y + nb.y) / 2;
              return (
                <g
                  key={edge.synergy}
                  onClick={() => setActiveSynergy(edge.synergy)}
                  className="cursor-pointer"
                >
                  <line
                    x1={na.x}
                    y1={na.y}
                    x2={nb.x}
                    y2={nb.y}
                    stroke={isSelected ? '#E4BC78' : '#3B4652'}
                    strokeWidth={isSelected ? 3.5 : 1.5}
                  />
                  <rect
                    x={mx - 38}
                    y={my - 10}
                    width={76}
                    height={20}
                    fill={isSelected ? '#2C2314' : '#181E24'}
                    stroke={isSelected ? '#E4BC78' : '#46515A'}
                    strokeWidth={1}
                  />
                  <text
                    x={mx}
                    y={my + 3}
                    textAnchor="middle"
                    fill={isSelected ? '#E4BC78' : '#B7C0CC'}
                    fontSize="9"
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    {SYNERGY_TOOLTIP_META[edge.synergy].name}
                  </text>
                </g>
              );
            })}

            {RING_NODES.map((node) => {
              const inPair = pair.includes(node.classId);
              const def = CLASS_DEFS[node.classId];
              return (
                <g
                  key={node.classId}
                  onClick={() =>
                    onNavigate({ tab: 'units', team: 'player', classId: node.classId })
                  }
                  className="cursor-pointer"
                >
                  <rect
                    x={node.x - 42}
                    y={node.y - 18}
                    width={84}
                    height={36}
                    fill={inPair ? '#24303B' : '#171C22'}
                    stroke={inPair ? '#64BFC5' : '#46515A'}
                    strokeWidth={inPair ? 2 : 1}
                  />
                  <text
                    x={node.x}
                    y={node.y - 1}
                    textAnchor="middle"
                    fill={inPair ? '#EADCC0' : '#A0ABB8'}
                    fontSize="10"
                    fontWeight="bold"
                  >
                    {def.playerName}
                  </text>
                  <text
                    x={node.x}
                    y={node.y + 11}
                    textAnchor="middle"
                    fill={inPair ? '#64BFC5' : '#73808E'}
                    fontSize="8"
                    fontFamily="monospace"
                  >
                    {def.aiName}
                  </text>
                </g>
              );
            })}
            </svg>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            Click any synergy link to inspect eligible classes, or click a class node to open its full unit dossier.
          </p>
        </div>

        {/* Selected Synergy Detail + All 5 Cards */}
        <div className="space-y-2.5">
          <div className="war-panel p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ApprovedSynergyIcon faction="humanity" synergyId={activeSynergy} tier="lv2" size={22} />
                <ApprovedSynergyIcon faction="machines" synergyId={activeSynergy} tier="lv2" size={22} />
                <div>
                  <h3 className="font-display text-base font-bold text-[#F5C26B]">
                    {activeMeta.name}
                  </h3>
                  <div className="text-[10px] font-mono text-[var(--text-muted)]">
                    Eligible Classes Only: {activeMeta.contributors}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {pair.map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => onNavigate({ tab: 'units', team: 'player', classId: cls })}
                    className="codex-ctrl-btn px-2 py-1 text-[10px] whitespace-nowrap"
                  >
                    <UnitPortrait classId={cls} team="player" variant="icon" size={14} />
                    <span>
                      {CLASS_DEFS[cls].playerName} / {CLASS_DEFS[cls].aiName}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="codex-bevel-box is-tier-human p-2.5">
                <div className="text-[10px] font-mono uppercase text-[#F5C26B] mb-1">
                  Level 1 (2+ Tag Count)
                </div>
                <div className="text-[#EDE3CE]">{activeMeta.lv1Effect}</div>
              </div>
              <div className="codex-bevel-box is-tier-machines p-2.5">
                <div className="text-[10px] font-mono uppercase text-[#38F2FF] mb-1">
                  Level 2 (3+ Tag Count)
                </div>
                <div className="text-[#EDE3CE]">{activeMeta.lv2Effect}</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-1.5">
            {DEFAULT_SYNERGY_ORDER.map((id) => {
              const m = SYNERGY_TOOLTIP_META[id];
              const isSelected = activeSynergy === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setActiveSynergy(id)}
                  className={`codex-cat-btn flex flex-col items-start gap-1 p-2 text-left ${
                    isSelected ? 'is-active' : ''
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <ApprovedSynergyIcon
                      faction="humanity"
                      synergyId={id}
                      tier={isSelected ? 'lv2' : 'lv1'}
                      size={16}
                    />
                    <span className="font-semibold text-[11px]">{m.name}</span>
                  </div>
                  <span className="text-[9px] font-mono text-[var(--text-muted)]">
                    {m.contributors}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Authoritative Rules Callouts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
        <div className="war-subpanel p-3 space-y-1">
          <div className="font-semibold text-[var(--fi-human-gold-bright)]">
            Duplicates Count Normally
          </div>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Deploying two Knights activates Vanguard Lv1 (2+) and Dominion Lv1 (2+); deploying three Knights activates both Lv2 (3+). Every placed unit adds +1 to both of its two tags.
          </p>
        </div>
        <div className="war-subpanel p-3 space-y-1">
          <div className="font-semibold text-[var(--fi-machine-cyan)]">
            Strict Class-Tag Scope
          </div>
          <p className="text-[#EDE3CE] leading-relaxed">
            Synergy bonuses apply <strong>only</strong> to units carrying that tag. For example, Precision boosts Assassins and Archers only—never Mages or Knights.
          </p>
        </div>
        <div className="war-subpanel p-3 space-y-1">
          <div className="font-semibold text-[var(--fi-him-red)]">
            Dominion &amp; 2.5s Hard Cap
          </div>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Dominion extends Knight taunt and Mage freeze or paralysis, up to {CLASS_BALANCE.maxHardCcSec}s. Tier III Barbarian / rzr cleave stun keeps its {CLASS_BALANCE.barbarianStunSec}s duration.
          </p>
        </div>
      </div>
    </div>
  );
};
