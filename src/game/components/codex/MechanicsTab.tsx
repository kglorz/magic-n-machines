import React, { useMemo, useState } from 'react';
import {
  ENGINE_ABILITY_CAST_ROWS,
  ENGINE_MVP_WEIGHTS,
  ENGINE_TIER_BONUSES,
  ENGINE_YEAR_SCHEDULE,
  MECHANICS_CHAPTERS,
  getUpgradeStepCosts,
  type CodexNavigationTarget,
  type MechanicsChapterId,
} from '../../codex/codexData';
import { CLASS_BALANCE, CLASS_DEFS } from '../../engine/classes';
import {
  BATTLEFIELD_CONFIG,
  CENTER_ROW,
  axialToUnitXY,
  deploymentDepth,
  getZoneForHex,
  hexKey,
  offsetToAxial,
} from '../../engine/hex';
import type { AxialCoord } from '../../engine/types';
import { ChipsIcon, TierRankIcon, ValorIcon } from '../ApprovedAssetIcons';
import { AlgorithmGuide } from './AlgorithmGuide';
import { SynergyGuide } from './SynergyGuide';

interface MechanicsTabProps {
  activeChapter: MechanicsChapterId;
  onSelectChapter: (chapter: MechanicsChapterId) => void;
  onNavigate: (target: CodexNavigationTarget) => void;
}

const BattlefieldZoneInteractiveDiagram: React.FC = () => {
  const [selectedHex, setSelectedHex] = useState<{
    col: number;
    row: number;
    axial: AxialCoord;
  }>(() => ({
    col: 2,
    row: CENTER_ROW,
    axial: offsetToAxial(2, CENTER_ROW),
  }));

  const hexCells = useMemo(() => {
    const out: Array<{ col: number; row: number; axial: AxialCoord }> = [];
    for (let row = 0; row < BATTLEFIELD_CONFIG.rows; row++) {
      for (let col = 0; col < BATTLEFIELD_CONFIG.columns; col++) {
        out.push({ col, row, axial: offsetToAxial(col, row) });
      }
    }
    return out;
  }, []);

  const radius = 18;
  const ox = 28;
  const oy = 198;
  const toSvg = (hex: AxialCoord) => {
    const { x, y } = axialToUnitXY(hex.q, hex.r);
    return { cx: ox + x * radius, cy: oy + y * radius };
  };
  const hexPoints = (cx: number, cy: number, r: number) => {
    const pts: string[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 180) * (60 * i - 30);
      pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  const selectedZone = getZoneForHex(selectedHex.axial.q, selectedHex.axial.r);
  const selectedDepth =
    selectedZone !== null ? deploymentDepth(selectedZone, selectedHex.axial) : null;

  return (
    <div className="war-subpanel p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="codex-section-kicker">
          Interactive {BATTLEFIELD_CONFIG.rows}×{BATTLEFIELD_CONFIG.columns} Hex Grid ({BATTLEFIELD_CONFIG.rows * BATTLEFIELD_CONFIG.columns} Hexes)
        </div>
        <div className="text-[11px] font-mono text-[var(--fi-text-primary)] tabular-nums">
          Selected: col {selectedHex.col}, row {selectedHex.row} · Axial ({selectedHex.axial.q},{' '}
          {selectedHex.axial.r}) ·{' '}
          {selectedZone === 'player'
            ? `Humanity Zone (depth ${selectedDepth})`
            : selectedZone === 'ai'
              ? `Machines Zone (depth ${selectedDepth})`
              : 'Neutral No-Man’s-Land'}
        </div>
      </div>

      <div className="codex-bevel-box overflow-hidden">
        <svg
          viewBox="0 0 385 224"
          className="w-full h-auto bg-[#121018] block"
          role="img"
          aria-label="Interactive 7 by 10 hex battlefield diagram"
        >
          {hexCells.map((cell) => {
            const { cx, cy } = toSvg(cell.axial);
            const zone = getZoneForHex(cell.axial.q, cell.axial.r);
            const isSel =
              cell.col === selectedHex.col && cell.row === selectedHex.row;
            let fill = '#1B2229';
            let stroke = '#38434F';
            if (zone === 'player') {
              fill = '#2E2416';
              stroke = '#9A7844';
            } else if (zone === 'ai') {
              fill = '#152C31';
              stroke = '#30646C';
            }
            if (isSel) {
              stroke = zone === 'ai' ? '#38F2FF' : '#F5C26B';
            }
            return (
              <polygon
                key={hexKey(cell.axial.q, cell.axial.r)}
                points={hexPoints(cx, cy, radius - 1.2)}
                fill={fill}
                stroke={stroke}
                strokeWidth={isSel ? 2.2 : 1}
                className="cursor-pointer"
                onClick={() => setSelectedHex(cell)}
              />
            );
          })}
        </svg>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-[#EDE3CE]">
        <div className="codex-bevel-box is-tier-human p-2">
          <strong className="text-[#F5C26B]">Columns 0–2 (21 Hexes):</strong>{' '}
          Humanity deployment zone.
        </div>
        <div className="codex-bevel-box p-2">
          <strong className="text-[#EDE3CE]">Columns 3–6 (28 Hexes):</strong>{' '}
          Neutral central combat zone (opens on start).
        </div>
        <div className="codex-bevel-box is-tier-machines p-2">
          <strong className="text-[#38F2FF]">Columns 7–9 (21 Hexes):</strong>{' '}
          Machines deployment zone.
        </div>
      </div>
    </div>
  );
};

const CombatTimingInteractiveWidget: React.FC = () => {
  const [sec, setSec] = useState(32);
  const tick = Math.round((sec * 1000) / CLASS_BALANCE.tickMs);
  const maxNormalTicks = Math.round((CLASS_BALANCE.maxBattleSec * 1000) / CLASS_BALANCE.tickMs);
  const isSuddenDeath = tick > maxNormalTicks;
  const sdTicks = Math.max(0, tick - maxNormalTicks);
  const totalDrain = sdTicks * CLASS_BALANCE.suddenDeathDamagePerTick;
  const overclockTicks = Math.floor(Math.min(sec, CLASS_BALANCE.maxBattleSec) / CLASS_BALANCE.overclockIntervalSec);

  return (
    <div className="war-subpanel p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="codex-section-kicker">Interactive Combat Clock Explorer</div>
        <span className="font-mono text-xs tabular-nums text-[var(--fi-human-gold-bright)]">
          {sec.toFixed(1)}s (Tick #{tick})
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={40}
        step={0.5}
        value={sec}
        onChange={(e) => setSec(parseFloat(e.target.value))}
        aria-label="Simulate combat elapsed seconds"
        className="war-slider w-full"
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
        <div className="codex-bevel-box p-2.5">
          <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Phase</div>
          <div
            className="font-semibold mt-0.5"
            style={{ color: isSuddenDeath ? '#FF3B30' : '#7AE582' }}
          >
            {isSuddenDeath ? 'Sudden Death Attrition' : 'Normal Combat'}
          </div>
        </div>
        <div className="codex-bevel-box p-2.5">
          <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">
            Cumulative SD Drain
          </div>
          <div className="font-semibold mt-0.5 tabular-nums text-[#EDE3CE]">
            {totalDrain} HP / living unit
          </div>
        </div>
        <div className="codex-bevel-box p-2.5">
          <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">
            Year 5 Overclock Pulses
          </div>
          <div className="font-semibold mt-0.5 tabular-nums text-[#38F2FF]">
            +{overclockTicks} Mana / Energy
          </div>
        </div>
      </div>
    </div>
  );
};

export const MechanicsTab: React.FC<MechanicsTabProps> = ({
  activeChapter,
  onSelectChapter,
  onNavigate,
}) => {
  const chapterIndex = Math.max(
    0,
    MECHANICS_CHAPTERS.findIndex((c) => c.id === activeChapter)
  );
  const currentMeta = MECHANICS_CHAPTERS[chapterIndex] ?? MECHANICS_CHAPTERS[0];
  const upgradeCosts = getUpgradeStepCosts();

  const renderChapterBody = () => {
    switch (activeChapter) {
      case 'battlefield_deployment':
        return (
          <div className="space-y-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <p>
              Battles unfold across a <strong className="text-[var(--fi-text-primary)]">{BATTLEFIELD_CONFIG.rows}×{BATTLEFIELD_CONFIG.columns} flat-topped hex grid</strong> ({BATTLEFIELD_CONFIG.rows * BATTLEFIELD_CONFIG.columns} total hexes). Humanity deploys only within the left three columns (`0–2`) and Machines deploy within the right three columns (`7–9`).
            </p>
            <BattlefieldZoneInteractiveDiagram />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[var(--fi-text-primary)]">
                  Deployment Swap &amp; Recall
                </div>
                <p>
                  Dragging an already deployed unit onto an occupied friendly hex cleanly swaps their positions. Dragging back onto the Bench, pressing `R`/`Delete`, or right-clicking recalls the unit immediately.
                </p>
              </div>
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[var(--fi-text-primary)]">
                  No Neutral Placement During Prep
                </div>
                <p>
                  Columns `3–6` remain locked during Planning. Once battle starts, all 70 hexes become passable for movement, Assassin blinks, and ranged trajectories.
                </p>
              </div>
            </div>
          </div>
        );

      case 'army_building':
        return (
          <div className="space-y-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <p>
              Both factions share 5 balanced archetypes. Every unit occupies <strong className="text-[var(--fi-text-primary)]">1 Army Space</strong> regardless of Tier or class, and duplicate classes are allowed freely within your Year’s cap.
            </p>
            <div className="codex-table-wrap p-1">
              <table className="codex-table">
                <thead>
                  <tr>
                    <th>Humanity / Machines</th>
                    <th>Role</th>
                    <th>Space</th>
                    <th>HP</th>
                    <th>ATK</th>
                    <th>DEF</th>
                    <th>Range</th>
                    <th>Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.values(CLASS_DEFS).map((def) => (
                    <tr key={def.id}>
                      <td>
                        <button
                          type="button"
                          onClick={() => onNavigate({ tab: 'units', team: 'player', classId: def.id })}
                          className="codex-inline-link font-semibold"
                        >
                          {def.playerName} / {def.aiName}
                        </button>
                      </td>
                      <td>{def.role}</td>
                      <td className="tabular-nums">{def.space}</td>
                      <td className="tabular-nums">{def.hp}</td>
                      <td className="tabular-nums">{def.atk}</td>
                      <td className="tabular-nums">{def.def}</td>
                      <td className="tabular-nums">{def.range}</td>
                      <td className="tabular-nums">{def.energyCost}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[var(--fi-text-primary)]">
                  Target Selection &amp; BFS Pathfinding
                </div>
                <p>
                  Every movement/action cycle scores visible foes using each class’s PSO weights, checks Taunt overrides, and walks shortest BFS hex paths around allies.
                </p>
              </div>
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[var(--fi-text-primary)]">
                  Ranged Kiting Geometry
                </div>
                <p>
                  Archers and Mages evaluate adjacent open hexes to preserve preferred standoff distance (Kite Range) rather than standing in melee range when escape lanes exist.
                </p>
              </div>
            </div>
          </div>
        );

      case 'valor_upgrades':
        return (
          <div className="space-y-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <div className="flex flex-wrap items-center gap-3 p-3 war-subpanel">
              <div className="flex items-center gap-2">
                <ValorIcon size={18} />
                <span>Humanity invests <strong className="text-[var(--fi-human-gold-bright)]">Valor</strong></span>
              </div>
              <span>·</span>
              <div className="flex items-center gap-2">
                <ChipsIcon size={18} />
                <span>Machines invest <strong className="text-[var(--fi-machine-cyan)]">Chips</strong></span>
              </div>
              <span>·</span>
              <span>Both follow identical scaling and 100% refund rules.</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {([1, 2, 3] as const).map((tier) => {
                const info = ENGINE_TIER_BONUSES[tier];
                const stepCost =
                  tier === 1
                    ? 0
                    : tier === 2
                      ? upgradeCosts.toTier2
                      : upgradeCosts.toTier3;
                return (
                  <div key={tier} className="war-subpanel p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <TierRankIcon faction="humanity" tier={tier} size={20} />
                        <span className="font-display text-sm font-bold text-[var(--fi-human-gold-bright)]">
                          {info.label.player}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <TierRankIcon faction="machines" tier={tier} size={20} />
                        <span className="font-mono text-xs text-[var(--fi-machine-cyan)]">
                          {info.label.ai}
                        </span>
                      </div>
                    </div>
                    <div className="text-xs font-mono text-[var(--fi-text-primary)] tabular-nums">
                      Multiplier: ×{info.multiplier} HP / ATK / DEF
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      Step Cost: {stepCost} · Cumulative Total: {info.valorTotal}
                    </div>
                    <div className="text-[11px]">
                      {tier === 1 && 'Base abilities active at baseline power.'}
                      {tier === 2 && 'Unlocks enhanced Passive tier scaling across all classes.'}
                      {tier === 3 && 'Unlocks peak Super enhancements (targeted ally bubble, knockback stun, 3-clone blink, 5-ray volley, Shatter + Field).'}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="war-subpanel p-3 space-y-1">
              <div className="font-semibold text-[var(--fi-success)]">
                100% Free Rebuild Guarantee
              </div>
              <p>
                Recalling any upgraded unit—individually or via Clear Board—refunds 100% of its invested Valor/Chips back into your pool immediately so you can pivot formations cleanly every Year.
              </p>
            </div>
          </div>
        );

      case 'combat_fundamentals':
        return (
          <div className="space-y-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[#F5C26B]">
                  Damage &amp; Crit Formula
                </div>
                <code className="codex-bevel-box block p-2 font-mono text-[11px] text-[#EDE3CE]">
                  raw = isCrit ? Math.ceil(baseRaw * 1.5) : baseRaw
                  <br />
                  effective = Math.max(1, raw - Math.max(0, def - ignoreDef))
                </code>
                <p>Minimum 1 damage always applies on valid attacks/abilities.</p>
              </div>
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[var(--fi-him-red)]">
                  No Directional Defense Reduction
                </div>
                <p>
                  Every unit—including Knight and E-403—applies full `DEF` uniformly from every hex angle. Facing affects visual orientation, Mage splash vectors, and Assassin preferred rear landing hexes, never front/back damage reduction.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[var(--fi-text-primary)]">
                  Shield Absorption
                </div>
                <p>
                  Shields absorb normal damage before HP loss for {CLASS_BALANCE.knightShieldDurationSec}s. Shielded hits do NOT grant Vanguard Mana/Energy (only actual HP lost counts).
                </p>
              </div>
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[var(--fi-text-primary)]">
                  Mana / Energy Gain
                </div>
                <p>
                  +1 per basic attack, +1 per takedown, Vanguard actual-HP thresholds, Assassin T3 kill refund (+1 total), and Year 5 Overclock (+1 every {CLASS_BALANCE.overclockIntervalSec}s).
                </p>
              </div>
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[var(--fi-text-primary)]">
                  Healing Cap
                </div>
                <p>
                  Barbarian / rzr self-repairs (5% max HP every 3 basic attacks) are strictly capped at `maxHp`; overhealing is never banked.
                </p>
              </div>
            </div>
          </div>
        );

      case 'abilities_casting':
        return (
          <div className="space-y-4 text-xs leading-relaxed text-[#EDE3CE]">
            <p>
              Ability casts advance through <strong className="text-[#F5C26B]">Windup -&gt; Release -&gt; Recovery</strong> phases. While movement lock is active, the caster plants firmly on its current hex until the cast sequence completes.
            </p>
            <div className="codex-table-wrap p-1">
              <table className="codex-table">
                <thead>
                  <tr>
                    <th>Class</th>
                    <th>Kind</th>
                    <th>Ability Names</th>
                    <th>Locks Move</th>
                    <th>Locks Basic</th>
                    <th>Windup / Rel / Rec</th>
                    <th>Total Lock</th>
                  </tr>
                </thead>
                <tbody>
                  {ENGINE_ABILITY_CAST_ROWS.map((row) => (
                    <tr key={row.id}>
                      <td className="capitalize font-semibold">{row.classId}</td>
                      <td className="uppercase font-mono text-[10px]">{row.kind}</td>
                      <td>
                        {row.humanityName} / {row.machinesName}
                      </td>
                      <td>{row.locksMovement ? 'Yes' : 'No'}</td>
                      <td>{row.locksBasicAttack ? 'Yes' : 'No'}</td>
                      <td className="tabular-nums font-mono text-[11px]">
                        {row.windupMs} / {row.releaseMs} / {row.recoveryMs}ms
                      </td>
                      <td className="tabular-nums font-mono text-[11px]">
                        {row.movementLockDurationMs}ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[#F5C26B]">
                  Cast Lock ≠ Enemy CC
                </div>
                <p>
                  A stationary cast lock only commits the caster’s own animation sequence—it is not enemy crowd control, never inflates enemy CC telemetry, and cannot be extended by Dominion.
                </p>
              </div>
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[#38F2FF]">
                  Assassin / .exe Exemption
                </div>
                <p>
                  Both Shadow Veil / Cloak Protocol and Shadow Slash / Phantom Execution are fully mobile casts, permitting instant stealth transitions and multi-hex blinks.
                </p>
              </div>
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[#EDE3CE]">
                  Knockback Preserves Casts
                </div>
                <p>
                  If Barbarian / rzr T3 knocks back an enemy mid-cast, the caster’s anchor updates cleanly to the displaced hex without canceling the active cast sequence.
                </p>
              </div>
            </div>
          </div>
        );

      case 'synergies':
        return <SynergyGuide onNavigate={onNavigate} />;

      case 'combat_timing':
        return (
          <div className="space-y-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <p>
              Simulation runs at a fixed <strong className="text-[var(--fi-text-primary)]">{CLASS_BALANCE.tickMs}ms tick</strong> (`20 ticks/s`). Normal combat lasts up to <strong className="text-[var(--fi-text-primary)]">{CLASS_BALANCE.maxBattleSec.toFixed(1)}s</strong> (600 ticks).
            </p>
            <CombatTimingInteractiveWidget />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[var(--fi-him-red)]">
                  Sudden Death (&gt;{CLASS_BALANCE.maxBattleSec}s)
                </div>
                <p>
                  Normal attacks, movement, and casting halt immediately, invisibility clears, and all survivors take {CLASS_BALANCE.suddenDeathDamagePerTick} HP drain per tick ({1000 * CLASS_BALANCE.suddenDeathDamagePerTick / CLASS_BALANCE.tickMs} HP/s) bypassing DEF and shields.
                </p>
              </div>
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[var(--fi-machine-cyan)]">
                  Year 5 Singularity Overclock
                </div>
                <p>
                  Throughout Year 5 normal combat, every living unit gains +1 Mana / Energy every {CLASS_BALANCE.overclockIntervalSec} seconds.
                </p>
              </div>
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[var(--fi-text-primary)]">
                  Tie-Breaking Priority
                </div>
                <p>
                  Simultaneous elimination resolves cleanly by: (1) higher remaining team HP%, (2) higher survivor count, (3) Humanity tie-break fallback.
                </p>
              </div>
            </div>
          </div>
        );

      case 'strategic_adaptation':
        return <AlgorithmGuide mode="ga" />;

      case 'tactical_recalibration':
        return <AlgorithmGuide mode="shared_pso" />;

      case 'humanity_countermeasures':
        return <AlgorithmGuide mode="tactical_application" />;

      case 'battle_debrief_mvp':
        return (
          <div className="space-y-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <div className="war-subpanel p-3.5 space-y-2">
              <div className="codex-section-kicker">
                Most Valuable Piece (MVP) Normalized Scoring Weights
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                {[
                  { label: 'Offense', w: ENGINE_MVP_WEIGHTS.offense, note: 'Actual HP dealt (no overkill / SD)' },
                  { label: 'Heal & Prevent', w: ENGINE_MVP_WEIGHTS.healPrevention, note: 'Effective heal + self shield absorbed' },
                  { label: 'Control & Protect', w: ENGINE_MVP_WEIGHTS.controlProtection, note: 'Realized CC ms + ally shields/taunt intercepts' },
                  { label: 'Eliminations', w: ENGINE_MVP_WEIGHTS.eliminations, note: 'Direct combat takedowns' },
                  { label: 'Survival', w: ENGINE_MVP_WEIGHTS.survival, note: '65% time alive + 35% end standing' },
                ].map((cat) => (
                  <div key={cat.label} className="codex-bevel-box p-2.5">
                    <div className="font-mono text-sm font-bold text-[#F5C26B] tabular-nums">
                      {Math.round(cat.w * 100)}%
                    </div>
                    <div className="font-semibold text-[#EDE3CE] mt-0.5">{cat.label}</div>
                    <div className="text-[10px] text-[var(--text-muted)] mt-1">{cat.note}</div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Raw damage taken is intentionally unrewarded so suicidal frontline feeding never inflates scores. Only the winning squad is eligible, dynamic titles reflect standout categories (e.g. The Protector, Master of Control, The Executioner), and the award is <strong>strictly cosmetic</strong>.
              </p>
            </div>

            <div className="war-subpanel p-3.5 space-y-2">
              <div className="codex-section-kicker">4-Card Post-Battle H.I.M. Intel Report</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="codex-bevel-box p-2.5">
                  <strong className="text-[#FF3B30]">1. Strategic Evolution (GA)</strong>
                  <p className="mt-1">Tracks recurring Humanity staples, runs 8-seed class-ablation counterfactuals, and states H.I.M.’s next squad goal.</p>
                </div>
                <div className="codex-bevel-box p-2.5">
                  <strong className="text-[#B388FF]">2. Shared Tactical Search</strong>
                  <p className="mt-1">Shows whether mirrored trials selected a match profile or retained the incumbent.</p>
                </div>
                <div className="codex-bevel-box p-2.5">
                  <strong className="text-[#60A5FA]">3. Army Tactical Application</strong>
                  <p className="mt-1">Reports whether your army used the shared profile or fixed combat control.</p>
                </div>
                <div className="codex-bevel-box p-2.5">
                  <strong className="text-[#F5C26B]">4. Match Telemetry Summary</strong>
                  <p className="mt-1">Summarizes realized damage, Super casts, shields absorbed, CC duration, eliminations, and Overclock drain.</p>
                </div>
              </div>
            </div>
          </div>
        );

      case 'campaign_progression':
        return (
          <div className="space-y-4 text-xs leading-relaxed text-[#EDE3CE]">
            <p>
              Each Epoch runs a <strong className="text-[#F5C26B]">Best-of-5 Years</strong> campaign: the first faction to reach 3 Year victories claims the Epoch early, or Year 5 concludes it.
            </p>
            <div className="codex-table-wrap p-1">
              <table className="codex-table">
                <thead>
                  <tr>
                    <th>Year</th>
                    <th>Army Size Cap</th>
                    <th>Win Cumulative Valor/Chips</th>
                    <th>Loss Cumulative Valor/Chips</th>
                    <th>Special Rule</th>
                  </tr>
                </thead>
                <tbody>
                  {ENGINE_YEAR_SCHEDULE.map((row) => (
                    <tr key={row.year}>
                      <td className="font-semibold">Year {row.year}</td>
                      <td className="tabular-nums">{row.spaceCap} units</td>
                      <td className="tabular-nums">{row.winValorTotal}</td>
                      <td className="tabular-nums">{row.lossValorTotal}</td>
                      <td className={row.isOverclock ? 'text-[#38F2FF] font-semibold' : ''}>
                        {row.isOverclock ? 'Singularity Overclock (+1 Mana/2s)' : 'Standard Rules'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[#F5C26B]">Retry Year</div>
                <p>
                  Rewinds back to Prep for the current Year, discarding that Year’s outcome and Valor gain cleanly.
                </p>
              </div>
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[#F5C26B]">Retry Epoch</div>
                <p>
                  Restarts the current Epoch at Year 1 without committing the unaccepted logs into H.I.M.’s permanent training archive.
                </p>
              </div>
              <div className="war-subpanel p-3 space-y-1">
                <div className="font-semibold text-[#F5C26B]">Commit &amp; Next Epoch</div>
                <p>
                  Win the current Epoch to unlock the next one. Advancing adds the Epoch’s battle logs to H.I.M.’s permanent training archive.
                </p>
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="codex-mechanics-layout">
      {/* Chapter Sidebar */}
      <aside className="codex-mechanics-sidebar war-panel p-2.5">
        <div className="codex-section-kicker px-1.5 pb-1.5">
          12 Mechanics Chapters
        </div>
        <nav aria-label="Mechanics chapters" className="flex flex-col gap-1">
          {MECHANICS_CHAPTERS.map((chap) => {
            const active = chap.id === activeChapter;
            return (
              <button
                key={chap.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectChapter(chap.id)}
                className={`codex-chapter-btn ${active ? 'is-active' : ''}`}
              >
                <span className="codex-chapter-num tabular-nums">
                  {String(chap.number).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="block text-xs font-semibold truncate">{chap.title}</span>
                  <span className="block text-[10px] text-[var(--text-muted)] truncate">
                    {chap.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Active Chapter Reader */}
      <section className="codex-mechanics-reader war-panel p-4 flex flex-col min-h-0">
        <div className="codex-divider-b pb-3 mb-3 shrink-0">
          <div className="text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)]">
            Chapter {String(currentMeta.number).padStart(2, '0')} of {MECHANICS_CHAPTERS.length}
          </div>
          <h2 className="font-display text-xl font-bold text-[#F5C26B] mt-0.5">
            {currentMeta.title}
          </h2>
          <p className="text-xs text-[#EDE3CE] opacity-90 mt-0.5">{currentMeta.subtitle}</p>
        </div>

        <div className="codex-scroll-region flex-1 pr-1">{renderChapterBody()}</div>

        <div className="flex items-center justify-between gap-2 pt-3 mt-3 codex-divider-t shrink-0">
          <button
            type="button"
            disabled={chapterIndex === 0}
            onClick={() => onSelectChapter(MECHANICS_CHAPTERS[chapterIndex - 1].id)}
            className="codex-ctrl-btn px-3 py-1.5 text-[10px] whitespace-nowrap"
          >
            ← Previous Chapter
          </button>
          <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
            {chapterIndex + 1} / {MECHANICS_CHAPTERS.length}
          </span>
          <button
            type="button"
            disabled={chapterIndex >= MECHANICS_CHAPTERS.length - 1}
            onClick={() => onSelectChapter(MECHANICS_CHAPTERS[chapterIndex + 1].id)}
            className="codex-ctrl-btn px-3 py-1.5 text-[10px] whitespace-nowrap"
          >
            Next Chapter →
          </button>
        </div>
      </section>
    </div>
  );
};
