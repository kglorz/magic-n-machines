import { computeBattleMvp } from './mvp';
import { getHimQuote } from './narrative/HIMQuoteGenerator';
import type { BattleExplanation, BattleResult, NarrativeHistoryState, Team, YearChronicleTelemetry, YearLog } from './types';

export function getEpochWinner(playerWins: number, aiWins: number): Team | null {
  if (playerWins === aiWins) return null;
  return playerWins > aiWins ? 'player' : 'ai';
}

export function recordYearChronicle(result: BattleResult): YearChronicleTelemetry | undefined {
  if (!result.telemetry?.units.length) return undefined;
  const mvp = computeBattleMvp(result, result.telemetry, result.playerFaction);
  return {
    enteredSuddenDeath: result.telemetry.enteredSuddenDeath,
    mvp: mvp ? {
      unitId: mvp.unitId,
      title: mvp.title,
      score: mvp.totalScore,
      highlights: mvp.highlights.slice(0, 2).map(({ label, value }) => ({ label, value })),
    } : undefined,
  };
}

export function getEpochDistinction(years: readonly YearLog[], winner: Team | null) {
  const won = (log: YearLog) => log.winner === winner;
  if (winner && years.length === 3 && years.every((log, i) => log.year === i + 1 && won(log))) {
    return { title: 'Clean Sweep', description: 'Three victories in the first three Years secured the Epoch.' };
  }
  if (winner && years.length === 5 && years.every((log, i) => log.year === i + 1)) {
    if (years.slice(0, 2).every((log) => !won(log)) && years.slice(2).every(won)) {
      return { title: 'Reverse Sweep', description: 'Three straight victories overturned a two-battle deficit.' };
    }
    if (years.slice(0, 4).filter(won).length === 2 && won(years[4])) {
      return { title: 'Overclock Decider', description: 'The sides entered Year 05 level. The final battle decided the Epoch.' };
    }
  }
  if (winner && years.length === 4 && years[0].year === 1 && !won(years[0]) && years.slice(1).every((log, i) => log.year === i + 2 && won(log))) {
    return { title: 'Rally to Victory', description: 'After losing the opening battle, the victors took the next three.' };
  }
  return {
    title: winner ? 'Standard Secured' : 'Campaign Recorded',
    description: winner ? 'The winning faction secured the field in the Ashen Clearing.' : 'The Chronicle preserves the recorded Year results.',
  };
}

export function getEpochChampion(years: readonly YearLog[], winner: Team | null) {
  if (!winner) return null;
  const candidates = years.flatMap((log) => {
    const award = log.chronicle?.mvp;
    if (log.winner !== winner || !award || !Number.isFinite(award.score)) return [];
    const formation = winner === 'player' ? log.playerFormation : log.aiFormation;
    const unit = formation.find(({ id }) => id === award.unitId);
    return unit ? [{ award, unit, team: winner, year: log.year }] : [];
  });
  return candidates.sort((a, b) => b.award.score - a.award.score || b.year - a.year)[0] ?? null;
}

export function getChronicleYears(
  yearLogs: readonly YearLog[],
  closingResult: BattleResult | null,
): YearLog[] {
  const years = [...yearLogs].sort((a, b) => a.year - b.year);
  const closing = years.at(-1);
  if (closing && !closing.chronicle && closingResult?.seed === closing.seed && closingResult.winner === closing.winner) {
    const chronicle = recordYearChronicle(closingResult);
    if (chronicle) years[years.length - 1] = { ...closing, chronicle };
  }
  return years;
}

export function getEpochTransmission(
  closingYear: YearLog | undefined,
  explanation: BattleExplanation | null,
  history: NarrativeHistoryState | undefined,
  winner: Team | null,
): string {
  const battleKey = closingYear && `e${closingYear.epoch}_y${closingYear.year}_s${closingYear.seed}`;
  const previous = history?.recentBattles.find((entry) => entry.battleKey === battleKey);
  const fallbackId = winner === 'player' ? 'quote_epoch_player_win_observer' : winner === 'ai' ? 'quote_epoch_ai_win_master' : undefined;
  return explanation?.himQuote || explanation?.himQuoteCompact
    || getHimQuote(previous?.quoteId)?.quote
    || getHimQuote(fallbackId)?.quote
    || 'The battle records are in my archive.';
}
