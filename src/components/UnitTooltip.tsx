import React, { useLayoutEffect, useRef, useState } from 'react';
import { CLASS_DEFS, getUnitStatsForTier } from '../engine/classes';
import { getUpgradeCostToNextTier } from '../engine/economy';
import { getUnitLiveSkillStatus } from '../engine/skillIndicators';
import { HoverUnitInfo } from './HexBoardCanvas';

interface UnitTooltipProps {
  info: HoverUnitInfo | null;
}

export const UnitTooltip: React.FC<UnitTooltipProps> = ({ info }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: 16, top: 16 });

  useLayoutEffect(() => {
    if (!info) return;
    const el = cardRef.current;
    const cardW = el ? el.offsetWidth : 312;
    const cardH = el ? el.offsetHeight : 330;
    const pad = 12;

    let left = info.screenX + 16;
    if (left + cardW + pad > window.innerWidth) {
      left = Math.max(pad, info.screenX - cardW - 16);
    }
    let top = info.screenY - 24;
    if (top + cardH + pad > window.innerHeight) {
      top = Math.max(pad, window.innerHeight - cardH - pad);
    }
    if (top < pad) top = pad;

    setCoords({ left, top });
  }, [info]);

  if (!info) return null;

  const def = CLASS_DEFS[info.classId];
  const stats = getUnitStatsForTier(info.classId, info.tier);
  const name = info.team === 'player' ? def.playerName : def.aiName;
  const upgradeCost = getUpgradeCostToNextTier(info.tier);
  const liveStatus = info.liveUnit
    ? getUnitLiveSkillStatus(info.liveUnit, info.allLiveUnits)
    : null;

  return (
    <div
      ref={cardRef}
      style={{ left: coords.left, top: coords.top, zIndex: 'var(--z-tooltip)' }}
      className="fixed w-[312px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-24px)] overflow-hidden pointer-events-none bg-[var(--bg-elevated)] border border-[var(--border-luminous)] rounded-[var(--radius-md)] p-3 shadow-[var(--shadow-tooltip)] backdrop-blur-md text-xs text-[var(--text-primary)] space-y-2"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-1.5 gap-2">
        <div className="min-w-0 truncate">
          <span
            className="font-display font-bold text-sm tracking-wide uppercase"
            style={{
              color: info.team === 'player' ? 'var(--player-bright)' : 'var(--ai-bright)',
            }}
          >
            {name}
          </span>
          <span className="text-[var(--text-secondary)] ml-1.5">· {def.role}</span>
        </div>
        <span className="font-mono text-[11px] font-semibold text-[var(--gold)] shrink-0">
          Tier {info.tier} · {def.space} Slot
        </span>
      </div>

      {/* Live Battle HP/Energy */}
      {info.hp !== undefined && info.maxHp !== undefined && (
        <div className="font-mono text-[11px] text-[var(--player-bright)] tabular-nums flex items-center justify-between">
          <span>
            HP {info.hp}/{info.maxHp}
            {info.shield ? ` (+${info.shield} SHD)` : ''}
          </span>
          <span>
            {info.energy !== undefined ? `${info.energy}/${info.maxEnergy} Mana · ` : ''}
            ({info.q},{info.r})
          </span>
        </div>
      )}

      {/* Active Buffs / Debuffs */}
      {liveStatus && liveStatus.activeTags.length > 0 && (
        <div className="flex flex-wrap gap-1 font-mono text-[10px]">
          {liveStatus.activeTags.map((t, i) => (
            <span
              key={i}
              className="px-1.5 py-0.5 rounded-[3px] border border-[var(--border-subtle)] bg-[var(--bg-subpanel)]"
              style={{
                color:
                  t.tone === 'cyan'
                    ? '#67E8F9'
                    : t.tone === 'rose'
                      ? '#FDA4AF'
                      : t.tone === 'violet'
                        ? '#D8B4FE'
                        : t.tone === 'emerald'
                          ? '#6EE7B7'
                          : 'var(--ai-bright)',
              }}
            >
              {t.label}
            </span>
          ))}
        </div>
      )}

      {/* Stat Grid */}
      <div className="grid grid-cols-3 gap-1 font-mono text-[11px] tabular-nums war-subpanel p-2">
        <div>
          <span className="text-[var(--text-muted)]">HP </span>
          <span className="font-semibold">{stats.hp}</span>
        </div>
        <div>
          <span className="text-[var(--text-muted)]">ATK </span>
          <span className="font-semibold">{stats.atk}</span>
        </div>
        <div>
          <span className="text-[var(--text-muted)]">DEF </span>
          <span className="font-semibold">{stats.def}</span>
        </div>
        <div>
          <span className="text-[var(--text-muted)]">SPD </span>
          <span className="font-semibold">{stats.atkSpeed}/s</span>
        </div>
        <div>
          <span className="text-[var(--text-muted)]">RNG </span>
          <span className="font-semibold">{stats.range}</span>
        </div>
        <div>
          <span className="text-[var(--text-muted)]">CRIT </span>
          <span className="font-semibold">{Math.round(stats.critRate * 100)}%</span>
        </div>
      </div>

      {/* Passive & Super Breakdown */}
      <div className="space-y-1.5">
        <div className="war-subpanel p-2 space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[var(--player-bright)]">
              Passive · {info.team === 'player' ? def.passiveName.player : def.passiveName.ai}
            </span>
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              {info.tier >= 2 ? 'T2 Active' : 'T1 Base'}
            </span>
          </div>
          {liveStatus && (
            <div
              className="font-mono text-[10px]"
              style={{
                color: liveStatus.passiveActiveHighlight
                  ? 'var(--status-ok)'
                  : 'var(--text-secondary)',
              }}
            >
              {liveStatus.passiveStatus}
            </div>
          )}
          <div className="text-[11px] text-[var(--text-secondary)] leading-snug">{def.passiveTier1}</div>
          <div
            className="text-[11px] leading-snug"
            style={{ color: info.tier >= 2 ? 'var(--gold)' : 'var(--text-muted)' }}
          >
            {info.tier >= 2 ? 'Tier 2 Active: ' : 'Tier 2 (+2 Valor): '}
            {def.passiveTier2}
          </div>
        </div>

        <div className="war-subpanel p-2 space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[var(--gold)]">
              Super · {info.team === 'player' ? def.superName.player : def.superName.ai}
            </span>
            <span
              className="font-mono text-[10px]"
              style={{
                color: liveStatus?.superReady ? 'var(--gold)' : 'var(--text-muted)',
                fontWeight: liveStatus?.superReady ? 700 : 500,
              }}
            >
              {liveStatus ? liveStatus.superStatus : `${def.energyCost} Mana`}
            </span>
          </div>
          {(info.classId !== 'assassin' || info.tier < 3) && (
            <div className="text-[11px] text-[var(--text-secondary)] leading-snug">{def.superTier1}</div>
          )}
          <div
            className="text-[11px] leading-snug"
            style={{ color: info.tier >= 3 ? 'var(--gold)' : 'var(--text-muted)' }}
          >
            {info.tier >= 3 ? 'Tier 3 Active: ' : 'Tier 3 (5 Valor total): '}
            {def.superTier3}
          </div>
        </div>
      </div>

      {info.team === 'player' && upgradeCost > 0 && (
        <div className="pt-1 border-t border-[var(--border-subtle)] text-[11px] font-mono text-[var(--gold)]">
          Next Upgrade: +{upgradeCost} Valor (+6 HP, +1 ATK{info.tier === 2 ? ', +1 DEF' : ''})
        </div>
      )}
    </div>
  );
};
