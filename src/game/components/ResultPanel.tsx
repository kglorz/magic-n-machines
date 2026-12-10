import React, { useEffect, useMemo, useState } from 'react';
import { CLASS_DEFS } from '../engine/classes';
import {
  getFactionCurrencyLabel,
  getFactionForceLabel,
  resolveTeamAssetFaction,
  resolveTeamClassSide,
} from '../engine/factions';
import { computeBattleMvp } from '../engine/mvp';
import { formatSec, formatWholeNumber, getBattleTelemetry } from '../engine/telemetry';
import {
  BattleExplanation,
  BattleResult,
  GAResultPayload,
  HimIntelBlock,
  PlayerFaction,
  PSOResultPayload,
  PsoWeightChange,
} from '../engine/types';
import { FactionEmblemIcon } from './ApprovedAssetIcons';
import { BattleReportTechnical } from './BattleReportTechnical';
import { CampaignDialog, CampaignOutcomeBanner, CampaignTransmission } from './CampaignSummary';
import { canReplayBattle } from './battlePlayback';
import { MvpShowcase } from './MvpShowcase';
import { PixelUiIcon } from './PixelUiIcons';

interface ResultPanelProps {
  epoch: number;
  year: number;
  playerFaction?: PlayerFaction;
  playerWins: number;
  aiWins: number;
  result: BattleResult;
  explanation: BattleExplanation | null;
  gaStats: GAResultPayload | null;
  psoStats: PSOResultPayload | null;
  isEpochFinished: boolean;
  onWatchAgain: () => void;
  onNextStep: () => void;
  onRetryYear: () => void;
}

interface ComparisonMetricRow {
  label: string;
  playerVal: number;
  aiVal: number;
  playerText: string;
  aiText: string;
}

function describeTacticalChange(change: PsoWeightChange, playerFaction: PlayerFaction = 'magic'): string {
  const higher = change.delta > 0;
  if (change.paramKey === 'd_kite') return `H.I.M. tuned ${change.unitName} to prefer ${higher ? 'longer' : 'shorter'} firing distance.`;
  if (change.paramKey.startsWith('p_')) {
    const aiSide = resolveTeamClassSide('ai', playerFaction);
    const ability = CLASS_DEFS[change.classId].superName[aiSide];
    return higher ? `H.I.M. tuned ${change.unitName} to wait for a better opening before using ${ability}.`
      : `H.I.M. tuned ${change.unitName} to use ${ability} in more situations.`;
  }
  const targetPreference: Partial<Record<PsoWeightChange['paramKey'], string>> = {
    w_allyProtection: 'enemies threatening allies',
    w_engagement: 'nearby enemies',
    w_nearest: 'nearby enemies',
    w_cluster: 'clustered enemies',
    w_execute: 'enemies it can finish quickly',
    w_backline: 'ranged enemies',
    w_effectiveDamage: 'enemies it can deal more effective damage to',
    w_splash: 'targets that expose nearby enemies to splash damage',
  };
  return `H.I.M. tuned ${change.unitName} to give ${higher ? 'more' : 'less'} priority to ${targetPreference[change.paramKey] ?? 'its preferred targets'}.`;
}

export const ResultPanel: React.FC<ResultPanelProps> = ({
  epoch,
  year,
  playerFaction = 'magic',
  playerWins,
  aiWins,
  result,
  explanation,
  gaStats,
  psoStats,
  isEpochFinished,
  onWatchAgain,
  onNextStep,
  onRetryYear,
}) => {
  const resolvedFaction = result.playerFaction ?? playerFaction;
  const [detailsOpen, setDetailsOpen] = useState(false);
  useEffect(() => setDetailsOpen(false), [result]);

  const telemetry = useMemo(() => getBattleTelemetry(result, resolvedFaction), [result, resolvedFaction]);
  const mvp = useMemo(() => computeBattleMvp(result, telemetry, resolvedFaction), [result, telemetry, resolvedFaction]);

  const leftAsset = resolveTeamAssetFaction('player', resolvedFaction);
  const rightAsset = resolveTeamAssetFaction('ai', resolvedFaction);
  const leftLabel = getFactionForceLabel(leftAsset);
  const rightLabel = getFactionForceLabel(rightAsset);
  const winnerAsset = resolveTeamAssetFaction(result.winner, resolvedFaction);
  const currencyLabel = getFactionCurrencyLabel(resolvedFaction);
  const playerWonMatch = result.winner === 'player';
  const playerTeam = telemetry.teams.player;
  const aiTeam = telemetry.teams.ai;

  const comparisonRows = useMemo<ComparisonMetricRow[]>(
    () => [
      {
        label: 'Damage Dealt',
        playerVal: playerTeam.actualDamageDealt,
        aiVal: aiTeam.actualDamageDealt,
        playerText: formatWholeNumber(playerTeam.actualDamageDealt),
        aiText: formatWholeNumber(aiTeam.actualDamageDealt),
      },
      {
        label: 'Damage Taken',
        playerVal: playerTeam.actualDamageTaken,
        aiVal: aiTeam.actualDamageTaken,
        playerText: formatWholeNumber(playerTeam.actualDamageTaken),
        aiText: formatWholeNumber(aiTeam.actualDamageTaken),
      },
      {
        label: 'Healing Done',
        playerVal: playerTeam.healingDone,
        aiVal: aiTeam.healingDone,
        playerText: formatWholeNumber(playerTeam.healingDone),
        aiText: formatWholeNumber(aiTeam.healingDone),
      },
      {
        label: 'Shield Absorbed',
        playerVal: playerTeam.shieldAbsorbed,
        aiVal: aiTeam.shieldAbsorbed,
        playerText: formatWholeNumber(playerTeam.shieldAbsorbed),
        aiText: formatWholeNumber(aiTeam.shieldAbsorbed),
      },
      {
        label: 'Eliminations',
        playerVal: playerTeam.kills,
        aiVal: aiTeam.kills,
        playerText: `${playerTeam.kills}`,
        aiText: `${aiTeam.kills}`,
      },
      {
        label: 'Supers Cast',
        playerVal: playerTeam.supersCast,
        aiVal: aiTeam.supersCast,
        playerText: `${playerTeam.supersCast}`,
        aiText: `${aiTeam.supersCast}`,
      },
    ],
    [playerTeam, aiTeam]
  );

  const psoChanges = explanation?.psoInsights?.weightChanges ?? [];

  // Fallback narrative blocks if older state lacked himReport fields (strictly non-numeric)
  const fallbackGaBlock: HimIntelBlock = {
    narrative: playerWonMatch
      ? 'Your forces proved more troublesome than anticipated. Their defensive alignment deserves further analysis.'
      : 'My evolved formation contained your front line, though your core synergies merit continued study.',
    primaryLabel: 'Observed threat',
    primaryValue: 'Frontline durability',
    secondaryLabel: 'Next objective',
    secondaryValue: isEpochFinished
      ? 'Archive matchup for next Epoch'
      : 'Evaluate anti-tank formations',
    observed: 'Reviewed your deployed formation patterns.',
    optimized: explanation?.headline ?? 'Compiled a counter-formation for this engagement.',
    next: isEpochFinished
      ? 'Archiving clash telemetry for the upcoming Epoch.'
      : 'May probe fresh squad synergies next Year.',
  };
  const fallbackEnemyPsoBlock: HimIntelBlock = {
    narrative: playerWonMatch
      ? 'My droids inflicted considerable damage but failed to secure the elimination of your remaining forces.'
      : 'My droids sustained targeting discipline across key exchanges to secure the field.',
    primaryLabel: 'Candidate adjustment',
    primaryValue: explanation?.psoInsights?.ran ? 'Target prioritization' : 'Baseline combat instincts',
    observed: explanation?.psoInsights?.ran
      ? 'Tested Machine targeting priorities in battle.'
      : 'Machine units held standard baseline instincts.',
    optimized:
      psoChanges.length > 0
        ? `Shifted ${psoChanges.length} tactical ${psoChanges.length === 1 ? 'instinct' : 'instincts'}:`
        : 'Retained current Machine combat discipline.',
    next: 'May evaluate tighter target focus before next Year.',
    changes: psoChanges.slice(0, 2),
  };

  const himGa = explanation?.himReport?.ga ?? fallbackGaBlock;
  const himPso = explanation?.himReport?.enemyPso ?? fallbackEnemyPsoBlock;

  const renderTeamStatsSection = () => (
    <section
      aria-label="Team Statistics"
      className="debrief-stats-card war-subpanel flex flex-col min-w-0"
    >
      <div className="debrief-mirrored-head grid items-center gap-2 pb-1 border-b border-[var(--fi-border-standard)]/60 font-mono uppercase tracking-wider shrink-0">
        <div
          className={`flex items-center gap-1.5 font-bold min-w-0 ${
            leftAsset === 'humanity' ? 'text-[var(--fi-human-gold-bright)]' : 'text-[var(--fi-machine-cyan)]'
          }`}
        >
          <FactionEmblemIcon faction={leftAsset} variant="badge_32" size={14} />
          <span>{leftLabel}</span>
        </div>
        <span className="text-center text-[var(--fi-text-secondary)] font-bold tracking-[0.08em]">
          Team Stats
        </span>
        <div
          className={`flex items-center justify-end gap-1.5 font-bold min-w-0 ${
            rightAsset === 'humanity' ? 'text-[var(--fi-human-gold-bright)]' : 'text-[var(--fi-machine-cyan)]'
          }`}
        >
          <span>{rightLabel}</span>
          <FactionEmblemIcon faction={rightAsset} variant="badge_32" size={14} />
        </div>
      </div>

      <div className="flex flex-col gap-1 pt-1">
        {comparisonRows.map((row) => {
          const rowMax = Math.max(row.playerVal, row.aiVal, 1);
          const pPct =
            row.playerVal <= 0
              ? 0
              : Math.max(4, Math.min(100, Math.round((row.playerVal / rowMax) * 100)));
          const aPct =
            row.aiVal <= 0
              ? 0
              : Math.max(4, Math.min(100, Math.round((row.aiVal / rowMax) * 100)));
          const pLeads = row.playerVal > row.aiVal;
          const aLeads = row.aiVal > row.playerVal;
          const leftLeadColor =
            leftAsset === 'humanity' ? 'text-[var(--fi-human-gold-bright)]' : 'text-[var(--fi-machine-cyan)]';
          const rightLeadColor =
            rightAsset === 'humanity' ? 'text-[var(--fi-human-gold-bright)]' : 'text-[var(--fi-machine-cyan)]';
          return (
            <div key={row.label} className="debrief-mirrored-row">
              <span
                className={`debrief-mirrored-val is-left font-mono font-bold tabular-nums whitespace-nowrap ${
                  row.playerVal <= 0
                    ? 'text-[var(--fi-text-muted)]'
                    : pLeads
                      ? leftLeadColor
                      : 'text-[var(--fi-text-primary)]'
                }`}
              >
                {row.playerText}
              </span>

              <div className="debrief-mirrored-track is-left" aria-hidden="true">
                {pPct > 0 && (
                  <div
                    className={`debrief-mirrored-fill is-${leftAsset}`}
                    style={{ width: `${pPct}%` }}
                  />
                )}
              </div>

              <span className="debrief-mirrored-label block w-full min-w-0 text-center font-sans font-medium text-[var(--fi-text-primary)]">
                {row.label}
              </span>

              <div className="debrief-mirrored-track is-right" aria-hidden="true">
                {aPct > 0 && (
                  <div
                    className={`debrief-mirrored-fill is-${rightAsset}`}
                    style={{ width: `${aPct}%` }}
                  />
                )}
              </div>

              <span
                className={`debrief-mirrored-val is-right font-mono font-bold tabular-nums whitespace-nowrap ${
                  row.aiVal <= 0
                    ? 'text-[var(--fi-text-muted)]'
                    : aLeads
                      ? rightLeadColor
                      : 'text-[var(--fi-text-primary)]'
                }`}
              >
                {row.aiText}
              </span>
            </div>
          );
        })}
      </div>

      {telemetry.enteredSuddenDeath && (
        <div className="mt-1 pt-1 border-t border-[var(--fi-border-standard)] flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono text-[var(--fi-text-secondary)] tabular-nums shrink-0">
          <span>Overclock Drain (excl. from unit DMG):</span>
          <span>
            {leftLabel} -{formatWholeNumber(playerTeam.suddenDeathDamageTaken)} · {rightLabel} -
            {formatWholeNumber(aiTeam.suddenDeathDamageTaken)}
          </span>
        </div>
      )}
    </section>
  );

  const renderObservationCard = (
    title: string,
    variant: 'ga' | 'enemy-pso',
    block: HimIntelBlock
  ) => {
    const narrativeText = block.narrative ?? block.compactNarrative ?? block.observed;
    const primaryLabel = block.primaryLabel ?? 'Observed';
    const primaryValue = block.primaryValue ?? block.optimized;
    const secondaryLabel = block.secondaryLabel;
    const secondaryValue = block.secondaryValue;
    const change = explanation?.psoInsights?.weightChanges[0];
    const details = variant === 'ga'
      ? explanation?.gaInsights?.findings[0]
      : psoStats?.aiValidated && change
        ? describeTacticalChange(change, resolvedFaction)
        : psoStats?.validationSeeds ? 'H.I.M. tested class tactics on paired battle seeds.' : undefined;

    return (
      <article
        className={`him-subcard him-intel-card is-${variant} px-2 py-1 min-w-0 flex flex-col justify-between gap-1`}
        title={details}
      >
        <div className="space-y-0.5">
          <h4 className="him-intel-title font-mono uppercase tracking-[0.08em] font-bold leading-tight">
            {title}
          </h4>
          <p className="italic leading-[1.4] text-[var(--fi-text-primary)]">
            “{narrativeText}”
          </p>
        </div>

        <div className="space-y-0.5 leading-[1.35] pt-1 border-t border-[var(--fi-border-standard)]/40">
          <div className="flex flex-col">
            <span className="him-intel-tag font-mono uppercase tracking-wider font-bold">
              {primaryLabel}
            </span>
            <span className="text-[var(--fi-text-primary)] font-medium">{primaryValue}</span>
          </div>

          {secondaryLabel && secondaryValue && (
            <div className="flex flex-col">
              <span className="him-intel-tag font-mono uppercase tracking-wider font-bold">
                {secondaryLabel}
              </span>
              <span className="text-[var(--fi-text-secondary)]">{secondaryValue}</span>
            </div>
          )}
        </div>
      </article>
    );
  };
  const transmission = explanation?.himQuote || explanation?.himQuoteCompact;
  const battleTime = `Battle time ${formatSec(result.durationMs)}`;
  const detail = telemetry.enteredSuddenDeath
    ? `${battleTime} · Sudden Death ${formatSec(telemetry.suddenDeathDurationMs)}`
    : battleTime;

  return (
    <aside aria-label="Battle Debrief" className={`result-panel year-result campaign-summary war-panel is-${winnerAsset}`}>
      <CampaignOutcomeBanner
        winner={result.winner}
        playerFaction={resolvedFaction}
        identity={`Epoch ${String(epoch).padStart(2, '0')} · Year ${String(year).padStart(2, '0')}`}
        title={winnerAsset === 'humanity' ? 'Humanity Victory' : 'Machine Victory'}
        detail={detail}
        playerWins={playerWins}
        aiWins={aiWins}
        scoreLabel="Epoch score"
      />

      <div className="year-result-recap">
        {mvp ? <MvpShowcase mvp={mvp} playerFaction={resolvedFaction} compact /> : (
          <section className="war-subpanel year-result-empty" aria-label="Battle MVP">No MVP recorded for this battle.</section>
        )}
        <CampaignTransmission quote={transmission} />
      </div>

      <footer className="year-result-actions">
        <div>
          <button type="button" className="btn-secondary game-action" onClick={() => setDetailsOpen(true)}>
            <PixelUiIcon name="chart" size={14} /> Battle Report
          </button>
          {canReplayBattle(result) ? (
            <button type="button" className="btn-secondary game-action" onClick={onWatchAgain}>
              <PixelUiIcon name="eye" size={14} /> Watch Again
            </button>
          ) : <span className="year-result-archive">Archived result</span>}
        </div>
        <div>
          <button type="button" className="btn-secondary game-action" onClick={onRetryYear}
            title={`Discard this Year's result, reset earned ${currencyLabel}, and plan again (R)`}>
            <PixelUiIcon name="restart" size={14} /> Retry Year
          </button>
          <button type="button" className="btn-primary game-action" onClick={onNextStep}>
            {isEpochFinished ? 'View Epoch Chronicle' : `Proceed to Year ${year + 1}`}
            <PixelUiIcon name="arrowRight" size={14} />
          </button>
        </div>
      </footer>

      {detailsOpen && (
        <CampaignDialog title="Battle Report" onClose={() => setDetailsOpen(false)}>
          <div className="year-report-overview">
            {renderTeamStatsSection()}
            <section className="him-panel year-report-intel" aria-label="H.I.M. Tactical Assessment">
              <h3>H.I.M. Tactical Assessment</h3>
              <div className="year-report-observations">
                {renderObservationCard('GA Strategic Adaptation', 'ga', himGa)}
                {renderObservationCard('PSO Tactical Recalibration', 'enemy-pso', himPso)}
              </div>
            </section>
          </div>
          <BattleReportTechnical explanation={explanation} gaStats={gaStats} psoStats={psoStats} />
        </CampaignDialog>
      )}
    </aside>
  );
};
