import { useMemo, useState } from 'react';
import { canAdvanceEpoch } from '../campaign/progression';
import { getChronicleYears, getEpochChampion, getEpochDistinction, getEpochTransmission, getEpochWinner } from '../engine/epochChronicle';
import { getFactionBannerLabel, resolveTeamAssetFaction } from '../engine/factions';
import { axialToOffset, BATTLEFIELD_CONFIG } from '../engine/hex';
import { formatSec, formatWholeNumber, getUnitDisplayName, getUnitTierLabel } from '../engine/telemetry';
import type { CampaignState, PlacedUnit, PlayerFaction, Team, YearLog } from '../engine/types';
import { FactionEmblemIcon, SplitLogoIcon } from './ApprovedAssetIcons';
import { canReplayBattle } from './battlePlayback';
import { CampaignDialog, CampaignOutcomeBanner, CampaignTransmission } from './CampaignSummary';
import { PixelUiIcon } from './PixelUiIcons';
import { UnitPortrait } from './UnitPortrait';

interface EpochSummaryScreenProps {
  campaign: CampaignState;
  reviewStatus?: string;
  colorBlindMode: boolean;
  reveal: boolean;
  initialYear?: number;
  onHome: () => void;
  onReplayYearLog: (log: YearLog) => void;
  onCommitAndAdvance: () => void;
  onRetryEpoch: () => void;
}

const YEARS = [1, 2, 3, 4, 5];

const formatYear = (year: number) => String(year).padStart(2, '0');
const formatPercent = (value: number) => Number.isFinite(value) ? `${Math.round(value * 100)}%` : '—';

function YearTrack({ years, playerFaction, selectedYear, onSelect }: {
  years: readonly YearLog[];
  playerFaction: PlayerFaction;
  selectedYear: number | undefined;
  onSelect: (year: number) => void;
}) {
  return (
    <div className="epoch-chronicle-track" role="group" aria-label="Battle years">
      {YEARS.map((year) => {
        const log = years.find((entry) => entry.year === year);
        const winnerAsset = log ? resolveTeamAssetFaction(log.winner, log.playerFaction ?? playerFaction) : undefined;
        return (
          <button
            key={year}
            type="button"
            disabled={!log}
            aria-pressed={year === selectedYear}
            onClick={() => onSelect(year)}
            className={`epoch-chronicle-year is-${winnerAsset ?? 'unplayed'}`}
          >
            <span className="epoch-chronicle-year-emblem" aria-hidden="true">
              {winnerAsset ? <FactionEmblemIcon faction={winnerAsset} size={24} /> : <span />}
            </span>
            <span>
              <span className="epoch-chronicle-year-number">Year {formatYear(year)}</span>
              <span className="epoch-chronicle-year-status">{winnerAsset ? getFactionBannerLabel(winnerAsset) : 'Unplayed'}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function FormationRecord({ team, playerFaction, formation, survivors, remainingHp, colorBlindMode }: {
  team: Team;
  playerFaction: PlayerFaction;
  formation: readonly PlacedUnit[];
  survivors: number;
  remainingHp: number;
  colorBlindMode: boolean;
}) {
  const teamAsset = resolveTeamAssetFaction(team, playerFaction);
  const bannerLabel = getFactionBannerLabel(teamAsset);
  return (
    <section className={`epoch-chronicle-formation is-${teamAsset}`}>
      <h3><FactionEmblemIcon faction={teamAsset} size={25} /> {bannerLabel}</h3>
      <ul className="epoch-chronicle-lineup" aria-label={`${bannerLabel} deployment`}>
        {formation.map((unit) => {
          const { col, row } = axialToOffset(unit.q, unit.r);
          return (
            <li key={unit.id}>
              <UnitPortrait classId={unit.classId} tier={unit.tier} team={team} playerFaction={playerFaction} variant="icon" size={27} colorBlindMode={colorBlindMode} alt="" />
              <span>{getUnitDisplayName(team, unit.classId, playerFaction)} <small>{getUnitTierLabel(team, unit.tier, playerFaction)}</small></span>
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

function BattleReview({ log, playerFaction, onReplay, colorBlindMode }: {
  log: YearLog;
  playerFaction: PlayerFaction;
  onReplay: (log: YearLog) => void;
  colorBlindMode: boolean;
}) {
  const effectiveFaction = log.playerFaction ?? playerFaction;
  const winnerAsset = resolveTeamAssetFaction(log.winner, effectiveFaction);
  const replayable = canReplayBattle(log) && log.formationBattlefieldVersion === BATTLEFIELD_CONFIG.version;
  const archive = log.originalDeployment;
  return (
    <>
      <div className="epoch-chronicle-review-heading">
        <h3 className={`is-${winnerAsset}`}>Year {formatYear(log.year)} · {getFactionBannerLabel(winnerAsset)} victory</h3>
        <p>{formatSec(log.durationMs)}{log.year === 5 && ' · Overclock'}{log.chronicle?.enteredSuddenDeath && ' · Sudden Death'}</p>
      </div>
      <div className="epoch-chronicle-formations">
        <FormationRecord team="player" playerFaction={effectiveFaction} formation={archive?.playerFormation ?? log.playerFormation} survivors={log.playerSurvivors} remainingHp={log.playerRemainingHpPct} colorBlindMode={colorBlindMode} />
        <FormationRecord team="ai" playerFaction={effectiveFaction} formation={archive?.aiFormation ?? log.aiFormation} survivors={log.aiSurvivors} remainingHp={log.aiRemainingHpPct} colorBlindMode={colorBlindMode} />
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

function EpochStatistics({ campaign, playerFaction, years, reviewStatus }: {
  reviewStatus?: string;
  campaign: CampaignState;
  playerFaction: PlayerFaction;
  years: readonly YearLog[];
}) {
  const { playerWins, aiWins, trainingHistory, lastGaStats, lastPsoStats, lastExplanation } = campaign;
  const leftAsset = resolveTeamAssetFaction('player', playerFaction);
  const rightAsset = resolveTeamAssetFaction('ai', playerFaction);
  const hasYears = years.length > 0;
  const hasDamage = hasYears && years.every((log) => log.unitDamage);
  const allDamage = hasDamage ? years.flatMap((log) => log.unitDamage ?? []) : [];
  const totalDuration = years.reduce((sum, log) => sum + log.durationMs, 0);
  const suddenDeathCount = years.filter((log) => log.chronicle?.enteredSuddenDeath).length;
  const teamDamage = (team: Team) => formatWholeNumber(allDamage.reduce((sum, unit) => sum + (unit.team === team ? unit.damageDealt : 0), 0));

  return (
    <>
      <table className="epoch-chronicle-stats">
        <thead><tr><th scope="col">Battle record</th><th scope="col" className={`is-${leftAsset}`}>{getFactionBannerLabel(leftAsset)}</th><th scope="col" className={`is-${rightAsset}`}>{getFactionBannerLabel(rightAsset)}</th></tr></thead>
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
          {reviewStatus && <div><dt>Machine strategy review</dt><dd>{reviewStatus}</dd></div>}
          {campaign.intelligence?.lastUpdate && <div><dt>Epoch {campaign.intelligence.lastUpdate.sourceEpoch} strategy</dt>
            <dd>{campaign.intelligence.lastUpdate.decision.status === 'accepted' ? 'Adopted validated policy'
              : campaign.intelligence.lastUpdate.decision.status === 'retained' ? 'Challenger rejected' : 'Review incomplete'}</dd></div>}
          {lastPsoStats && <div><dt>Final Year shared tactics</dt><dd>{lastExplanation?.psoInsights?.pendingNote}</dd></div>}
        </dl>
        {lastExplanation?.gaInsights?.summary && <p>{lastExplanation.gaInsights.summary}</p>}
        {lastExplanation?.psoInsights?.summary && <p>{lastExplanation.psoInsights.summary}</p>}
      </details>
    </>
  );
}

export function EpochSummaryScreen({ campaign, reviewStatus, colorBlindMode, reveal, initialYear, onHome, onReplayYearLog, onCommitAndAdvance, onRetryEpoch }: EpochSummaryScreenProps) {
  const { epoch, playerWins, aiWins, currentEpochLogs, lastBattleResult, lastExplanation, narrativeHistory } = campaign;
  const playerFaction: PlayerFaction = campaign.playerFaction ?? 'magic';
  const years = useMemo(() => getChronicleYears(currentEpochLogs, lastBattleResult), [currentEpochLogs, lastBattleResult]);
  const closingYear = years.at(-1);
  const [selectedYear, setSelectedYear] = useState(initialYear ?? closingYear?.year);
  const [dialog, setDialog] = useState<'battles' | 'statistics' | null>(null);
  const selected = years.find((log) => log.year === selectedYear) ?? closingYear;
  const winner = getEpochWinner(playerWins, aiWins);
  const advanceUnlocked = canAdvanceEpoch(campaign);
  const winnerAsset = winner ? resolveTeamAssetFaction(winner, playerFaction) : undefined;
  const distinction = getEpochDistinction(years, winner);
  const champion = getEpochChampion(years, winner);
  const transmission = getEpochTransmission(closingYear, lastExplanation, narrativeHistory, winner);
  const survivors = selected && selected.playerSurvivors + selected.aiSurvivors;

  return (
    <div className={`epoch-chronicle campaign-summary is-${winnerAsset ?? 'neutral'}${reveal ? ' reveal-chronicle' : ''}`}>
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
          playerFaction={playerFaction}
          identity={`Epoch ${formatYear(epoch)}`}
          title={winnerAsset === 'humanity' ? 'Humanity Triumphs' : winnerAsset === 'machines' ? 'Machines Ascendant' : 'Epoch Recorded'}
          detail={
            winnerAsset === 'humanity'
              ? playerFaction === 'machine'
                ? 'Humanity’s forces hold the Ashen Clearing.'
                : 'Humanity claims the Ashen Clearing.'
              : winnerAsset === 'machines'
                ? playerFaction === 'machine'
                  ? 'Machines claim the Ashen Clearing.'
                  : 'H.I.M.’s forces hold the Ashen Clearing.'
                : 'Battle records from the Ashen Clearing.'
          }
          playerWins={playerWins}
          aiWins={aiWins}
          scoreLabel="Final score"
        />

        <section className="epoch-chronicle-chronology" aria-labelledby="epoch-chronicle-years">
          <h2 id="epoch-chronicle-years">Year Chronology</h2>
          <YearTrack years={years} playerFaction={playerFaction} selectedYear={selected?.year} onSelect={setSelectedYear} />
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
                <UnitPortrait classId={champion.unit.classId} team={champion.team} playerFaction={playerFaction} tier={champion.unit.tier} variant="icon" size={39} colorBlindMode={colorBlindMode} alt="" />
                <div>
                  <strong>{getUnitDisplayName(champion.team, champion.unit.classId, playerFaction)}</strong>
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
          <YearTrack years={years} playerFaction={playerFaction} selectedYear={selected?.year} onSelect={setSelectedYear} />
          {selected ? <BattleReview log={selected} playerFaction={playerFaction} onReplay={onReplayYearLog} colorBlindMode={colorBlindMode} /> : <p>No battles were recorded for this Epoch.</p>}
        </CampaignDialog>
      )}
      {dialog === 'statistics' && (
        <CampaignDialog title="Epoch Statistics" onClose={() => setDialog(null)}>
          <EpochStatistics campaign={campaign} reviewStatus={reviewStatus} playerFaction={playerFaction} years={years} />
        </CampaignDialog>
      )}
    </div>
  );
}
