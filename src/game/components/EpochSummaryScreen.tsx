import { useMemo, useState } from 'react';
import { canAdvanceEpoch } from '../campaign/progression';
import { getChronicleYears, getEpochChampion, getEpochDistinction, getEpochTransmission, getEpochWinner } from '../engine/epochChronicle';
import { CLASS_DEFS } from '../engine/classes';
import { axialToOffset, BATTLEFIELD_CONFIG } from '../engine/hex';
import { intelligenceStage, isCurrentPolicy } from '../engine/optimization/intelligencePolicy';
import type { IntelligenceUpdate } from '../engine/optimization/intelligenceTypes';
import { formatSec, formatWholeNumber, getUnitDisplayName, getUnitTierLabel } from '../engine/telemetry';
import type { CampaignState, PlacedUnit, Team, YearLog } from '../engine/types';
import { FactionEmblemIcon, SplitLogoIcon } from './ApprovedAssetIcons';
import { canReplayBattle } from './battlePlayback';
import { CAMPAIGN_FACTIONS as FACTIONS, CampaignDialog, CampaignOutcomeBanner, CampaignTransmission } from './CampaignSummary';
import { PixelUiIcon } from './PixelUiIcons';
import { UnitPortrait } from './UnitPortrait';

interface EpochSummaryScreenProps {
  campaign: CampaignState;
  colorBlindMode: boolean;
  reveal: boolean;
  initialYear?: number;
  onHome: () => void;
  onReplayYearLog: (log: YearLog) => void;
  onCommitAndAdvance: () => void;
  intelligenceUpdate?: IntelligenceUpdate;
  intelligencePending: boolean;
  onRetryEpoch: () => void;
}

const YEARS = [1, 2, 3, 4, 5];

const formatYear = (year: number) => String(year).padStart(2, '0');
const formatPercent = (value: number) => Number.isFinite(value) ? `${Math.round(value * 100)}%` : '—';

function YearTrack({ years, selectedYear, onSelect }: {
  years: readonly YearLog[];
  selectedYear: number | undefined;
  onSelect: (year: number) => void;
}) {
  return (
    <div className="epoch-chronicle-track" role="group" aria-label="Battle years">
      {YEARS.map((year) => {
        const log = years.find((entry) => entry.year === year);
        const faction = log ? FACTIONS[log.winner] : undefined;
        return (
          <button
            key={year}
            type="button"
            disabled={!log}
            aria-pressed={year === selectedYear}
            onClick={() => onSelect(year)}
            className={`epoch-chronicle-year is-${faction?.emblem ?? 'unplayed'}`}
          >
            <span className="epoch-chronicle-year-emblem" aria-hidden="true">
              {faction ? <FactionEmblemIcon faction={faction.emblem} size={24} /> : <span />}
            </span>
            <span>
              <span className="epoch-chronicle-year-number">Year {formatYear(year)}</span>
              <span className="epoch-chronicle-year-status">{faction?.name ?? 'Unplayed'}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function FormationRecord({ team, formation, survivors, remainingHp, colorBlindMode }: {
  team: Team;
  formation: readonly PlacedUnit[];
  survivors: number;
  remainingHp: number;
  colorBlindMode: boolean;
}) {
  const faction = FACTIONS[team];
  return (
    <section className={`epoch-chronicle-formation is-${faction.emblem}`}>
      <h3><FactionEmblemIcon faction={faction.emblem} size={25} /> {faction.name}</h3>
      <ul className="epoch-chronicle-lineup" aria-label={`${faction.name} deployment`}>
        {formation.map((unit) => {
          const { col, row } = axialToOffset(unit.q, unit.r);
          return (
            <li key={unit.id}>
              <UnitPortrait classId={unit.classId} tier={unit.tier} team={team} variant="icon" size={27} colorBlindMode={colorBlindMode} alt="" />
              <span>{getUnitDisplayName(team, unit.classId)} <small>{getUnitTierLabel(team, unit.tier)}</small></span>
              <small className="epoch-chronicle-position">Row {row + 1} · Col {col + 1}</small>
            </li>
          );
        })}
      </ul>
      {formation.length === 0 && <p>No deployment recorded.</p>}
      <dl className="epoch-chronicle-record-stats">
        <div><dt>Survivors</dt><dd>{survivors} / {formation.length}</dd></div>
        <div><dt>Remaining health</dt><dd>{formatPercent(remainingHp)}</dd></div>
      </dl>
    </section>
  );
}

function BattleReview({ log, onReplay, colorBlindMode }: {
  log: YearLog;
  onReplay: (log: YearLog) => void;
  colorBlindMode: boolean;
}) {
  const faction = FACTIONS[log.winner];
  const replayable = canReplayBattle(log) && log.formationBattlefieldVersion === BATTLEFIELD_CONFIG.version;
  const archive = log.originalDeployment;
  return (
    <>
      <div className="epoch-chronicle-review-heading">
        <h3 className={`is-${faction.emblem}`}>Year {formatYear(log.year)} · {faction.name} victory</h3>
        <p>{formatSec(log.durationMs)}{log.year === 5 && ' · Overclock'}{log.chronicle?.enteredSuddenDeath && ' · Sudden Death'}</p>
      </div>
      <div className="epoch-chronicle-formations">
        <FormationRecord team="player" formation={archive?.playerFormation ?? log.playerFormation} survivors={log.playerSurvivors} remainingHp={log.playerRemainingHpPct} colorBlindMode={colorBlindMode} />
        <FormationRecord team="ai" formation={archive?.aiFormation ?? log.aiFormation} survivors={log.aiSurvivors} remainingHp={log.aiRemainingHpPct} colorBlindMode={colorBlindMode} />
      </div>
      <div className="epoch-chronicle-review-action">
        {replayable ? (
          <button type="button" className="btn-primary game-action" onClick={() => onReplay(log)}>
            <PixelUiIcon name="play" size={14} /> Replay Year {formatYear(log.year)}
          </button>
        ) : <p>This battle was recorded under an earlier battlefield or ruleset. Its results and formations are archived above.</p>}
      </div>
    </>
  );
}

function EpochStatistics({ campaign, years }: {
  campaign: CampaignState;
  years: readonly YearLog[];
}) {
  const { playerWins, aiWins, trainingHistory, lastGaStats, lastPsoStats, lastExplanation } = campaign;
  const hasYears = years.length > 0;
  const hasDamage = hasYears && years.every((log) => log.unitDamage);
  const allDamage = hasDamage ? years.flatMap((log) => log.unitDamage ?? []) : [];
  const totalDuration = years.reduce((sum, log) => sum + log.durationMs, 0);
  const suddenDeathCount = years.filter((log) => log.chronicle?.enteredSuddenDeath).length;
  const teamDamage = (team: Team) => formatWholeNumber(allDamage.reduce((sum, unit) => sum + (unit.team === team ? unit.damageDealt : 0), 0));

  return (
    <>
      <table className="epoch-chronicle-stats">
        <thead><tr><th scope="col">Battle record</th><th scope="col" className="is-humanity">Heroes</th><th scope="col" className="is-machines">Machines</th></tr></thead>
        <tbody>
          <tr><th scope="row">Victories</th><td>{playerWins}</td><td>{aiWins}</td></tr>
          {hasYears && <tr><th scope="row">Total survivors</th><td>{years.reduce((sum, log) => sum + log.playerSurvivors, 0)}</td><td>{years.reduce((sum, log) => sum + log.aiSurvivors, 0)}</td></tr>}
          {hasDamage && <tr><th scope="row">Total damage dealt</th><td>{teamDamage('player')}</td><td>{teamDamage('ai')}</td></tr>}
        </tbody>
      </table>
      <dl className="epoch-chronicle-stat-totals">
        <div><dt>Years recorded</dt><dd>{years.length}</dd></div>
        {hasYears && <div><dt>Average battle</dt><dd>{formatSec(totalDuration / years.length)}</dd></div>}
        {years.some((log) => log.chronicle) && <div><dt>Recorded Sudden Deaths</dt><dd>{suddenDeathCount}</dd></div>}
      </dl>
      <details className="epoch-chronicle-memory">
        <summary>H.I.M. training memory</summary>
        <dl className="epoch-chronicle-record-stats">
          <div><dt>Previously saved battles</dt><dd>{trainingHistory.length}</dd></div>
          <div><dt>Battles added when you advance</dt><dd>{years.length}</dd></div>
          {lastGaStats && <div><dt>Final Year formation candidates</dt><dd>{formatWholeNumber(lastGaStats.candidateCount)}</dd></div>}
          {lastPsoStats && <div><dt>Final Year Machine tuning</dt><dd>{lastPsoStats.aiCampaignValidated ? 'Campaign update validated' : 'Existing campaign weights kept'}</dd></div>}
        </dl>
        {lastExplanation?.gaInsights?.summary && <p>{lastExplanation.gaInsights.summary}</p>}
        {lastExplanation?.psoInsights?.summary && <p>{lastExplanation.psoInsights.summary}</p>}
      </details>
    </>
  );
}

function IntelligenceReport({ campaign, update, pending }: {
  campaign: CampaignState; update?: IntelligenceUpdate; pending: boolean;
}) {
  const saved = campaign.intelligence;
  const active = saved?.policy && isCurrentPolicy(saved.policy) ? saved.policy : undefined;
  const last = saved?.lastUpdate;
  const promoted = update?.decision.status === 'accepted';
  const status = pending ? 'Validation pending' : update?.decision.status === 'accepted' ? 'Policy validated for the next Epoch'
    : update?.decision.status === 'retained' ? 'Existing policy retained'
      : update?.decision.status === 'deadline' || update?.decision.status === 'unavailable' ? 'Validation unavailable'
        : update?.decision.status === 'insufficient' || !campaign.currentEpochLogs.length ? 'Insufficient evidence' : 'Observations recorded';
  const behavior = update?.policy.behavior ?? active?.behavior;
  const primary = behavior && behavior.confidence >= 0.55 && behavior.compositionChangeRate <= 0.6
    ? (Object.keys(behavior.proportions) as (keyof typeof behavior.proportions)[]).find((cls) =>
        behavior.appearances[cls] >= 0.65 && behavior.proportions[cls] >= 0.4)
    : undefined;
  const benchmark = promoted ? update?.decision : last?.decision.status === 'accepted' ? last.decision : undefined;
  const profiles = saved?.tacticalRevisions ?? [];
  const outstanding = campaign.currentEpochLogs.length;
  return (
    <section className="epoch-chronicle-honor" aria-labelledby="epoch-chronicle-intelligence">
      <div className="epoch-chronicle-honor-heading">
        <PixelUiIcon name="chart" size={15} />
        <h2 id="epoch-chronicle-intelligence">H.I.M. Intelligence Report</h2>
      </div>
      <strong>{intelligenceStage(campaign.epoch)} · Policy revision {active?.revision ?? 0}</strong>
      <p>{campaign.trainingHistory.length} committed battle records · {active?.archive.length ?? 0} validated strategies · Tactical revision {active?.tacticalProfileId ? profiles[0]?.revision ?? 0 : 0}</p>
      <p aria-live="polite">{status}{outstanding > 0 && ` · ${outstanding} ${outstanding === 1 ? 'record awaits' : 'records await'} commit`}</p>
      {promoted && <p>Next Epoch · Policy revision {update.policy.revision} · {update.policy.archive.length} validated strategies
        {update.policy.tacticalProfileId !== active?.tacticalProfileId && ' · New tactical profile validated'}</p>}
      {benchmark?.incumbent && benchmark.challenger && <p>Paired benchmark win rate {formatPercent(benchmark.incumbent.winRate)} → {formatPercent(benchmark.challenger.winRate)} across {benchmark.challenger.samples} trials</p>}
      {primary && <p>Next objective · Test deployments against recurring {CLASS_DEFS[primary].playerName} formations.</p>}
    </section>
  );
}

export function EpochSummaryScreen({ campaign, colorBlindMode, reveal, initialYear, onHome, onReplayYearLog, onCommitAndAdvance, onRetryEpoch,
  intelligenceUpdate, intelligencePending }: EpochSummaryScreenProps) {
  const { epoch, playerWins, aiWins, currentEpochLogs, lastBattleResult, lastExplanation, narrativeHistory } = campaign;
  const years = useMemo(() => getChronicleYears(currentEpochLogs, lastBattleResult), [currentEpochLogs, lastBattleResult]);
  const closingYear = years.at(-1);
  const [selectedYear, setSelectedYear] = useState(initialYear ?? closingYear?.year);
  const [dialog, setDialog] = useState<'battles' | 'statistics' | null>(null);
  const selected = years.find((log) => log.year === selectedYear) ?? closingYear;
  const winner = getEpochWinner(playerWins, aiWins);
  const advanceUnlocked = canAdvanceEpoch(campaign);
  const faction = winner ? FACTIONS[winner] : undefined;
  const distinction = getEpochDistinction(years, winner);
  const champion = getEpochChampion(years, winner);
  const transmission = getEpochTransmission(closingYear, lastExplanation, narrativeHistory, winner);
  const survivors = selected && selected.playerSurvivors + selected.aiSurvivors;

  return (
    <div className={`epoch-chronicle campaign-summary is-${faction?.emblem ?? 'neutral'}${reveal ? ' reveal-chronicle' : ''}`}>
      <header className="epoch-chronicle-topbar">
        <div className="epoch-chronicle-topbar-inner">
          <div><SplitLogoIcon variant="icon_32" size={25} /> <span>Epoch Chronicle</span></div>
          <button type="button" className="btn-secondary game-action epoch-chronicle-home" onClick={onHome}>
            <PixelUiIcon name="home" size={14} /> Title Screen
          </button>
        </div>
      </header>
      <main className="epoch-chronicle-main">
        <CampaignOutcomeBanner
          winner={winner}
          identity={`Epoch ${formatYear(epoch)}`}
          title={winner === 'player' ? 'Humanity Triumphs' : winner === 'ai' ? 'Machines Ascendant' : 'Epoch Recorded'}
          detail={winner === 'player' ? 'Humanity claims the Ashen Clearing.' : winner === 'ai' ? 'H.I.M.’s forces hold the Ashen Clearing.' : 'Battle records from the Ashen Clearing.'}
          playerWins={playerWins}
          aiWins={aiWins}
          scoreLabel="Final score"
        />

        <section className="epoch-chronicle-chronology" aria-labelledby="epoch-chronicle-years">
          <h2 id="epoch-chronicle-years">Year Chronology</h2>
          <YearTrack years={years} selectedYear={selected?.year} onSelect={setSelectedYear} />
          {selected && (
            <div className="epoch-chronicle-selection">
              <p aria-live="polite">
                <strong>Year {formatYear(selected.year)}</strong>
                <span>{formatSec(selected.durationMs)}</span>
                <span>{survivors} {survivors === 1 ? 'survivor' : 'survivors'}</span>
                {selected.year === 5 && <span>Overclock</span>}
              </p>
              <button type="button" className="epoch-chronicle-text-action" onClick={() => setDialog('battles')}>
                Battle Details <PixelUiIcon name="arrowRight" size={12} />
              </button>
            </div>
          )}
        </section>

        <div className="epoch-chronicle-honors">
          <section className="epoch-chronicle-honor epoch-chronicle-distinction" aria-labelledby="epoch-chronicle-distinction">
            <div className="epoch-chronicle-honor-heading">
              <PixelUiIcon name="shield" size={15} />
              <h2 id="epoch-chronicle-distinction">Epoch Distinction</h2>
            </div>
            <strong>{distinction.title}</strong>
            <p>{distinction.description}</p>
          </section>
          {champion && (
            <section className="epoch-chronicle-honor epoch-chronicle-champion" aria-labelledby="epoch-chronicle-champion">
              <div className="epoch-chronicle-honor-heading">
                <PixelUiIcon name="sparkles" size={15} />
                <h2 id="epoch-chronicle-champion">Epoch Champion</h2>
              </div>
              <div className="epoch-chronicle-champion-unit">
                <UnitPortrait classId={champion.unit.classId} team={champion.team} tier={champion.unit.tier} variant="icon" size={39} colorBlindMode={colorBlindMode} alt="" />
                <div>
                  <strong>{getUnitDisplayName(champion.team, champion.unit.classId)}</strong>
                  <p>{champion.award.title} · Year {formatYear(champion.year)}</p>
                </div>
              </div>
              {champion.award.highlights.length > 0 && (
                <p className="epoch-chronicle-champion-metrics">
                  {champion.award.highlights.map(({ label, value }) => <span key={label}>{value} {label.toLowerCase()}</span>)}
                </p>
              )}
            </section>
          )}
        </div>
        <CampaignTransmission quote={transmission} />
        <IntelligenceReport campaign={campaign} update={intelligenceUpdate} pending={intelligencePending} />

        <footer className="epoch-chronicle-actions">
          <div>
            <button type="button" className="btn-secondary game-action" onClick={() => setDialog('battles')}>
              <PixelUiIcon name="history" size={14} /> Review Battles
            </button>
            <button type="button" className="btn-secondary game-action" onClick={() => setDialog('statistics')}>
              <PixelUiIcon name="chart" size={14} /> Epoch Statistics
            </button>
          </div>
          <div>
            {!advanceUnlocked && <p className="epoch-chronicle-lock">Win this Epoch to unlock the next.</p>}
            <button type="button" className={`${advanceUnlocked ? 'btn-secondary' : 'btn-primary'} game-action`} onClick={onRetryEpoch}>
              <PixelUiIcon name="restart" size={14} /> Retry Epoch {epoch}
            </button>
            {advanceUnlocked && (
              <button type="button" className="btn-primary game-action epoch-chronicle-advance" onClick={onCommitAndAdvance}>
                Begin Next Epoch <PixelUiIcon name="arrowRight" size={14} />
              </button>
            )}
          </div>
        </footer>
      </main>
      {dialog === 'battles' && (
        <CampaignDialog title="Battle Review" onClose={() => setDialog(null)}>
          <YearTrack years={years} selectedYear={selected?.year} onSelect={setSelectedYear} />
          {selected ? <BattleReview log={selected} onReplay={onReplayYearLog} colorBlindMode={colorBlindMode} /> : <p>No battles were recorded for this Epoch.</p>}
        </CampaignDialog>
      )}
      {dialog === 'statistics' && (
        <CampaignDialog title="Epoch Statistics" onClose={() => setDialog(null)}>
          <EpochStatistics campaign={campaign} years={years} />
        </CampaignDialog>
      )}
    </div>
  );
}
