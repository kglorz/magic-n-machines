import type { HimPersonalityStage } from '../types';
import type { BattleObservationReport, PersonalityProfile } from './types';

const STAGE_META: Record<HimPersonalityStage, Omit<PersonalityProfile, 'stage'>> = {
  conqueror: {
    title: 'The Conqueror',
    toneSummary: 'Calmly dismissive, supreme confidence in Machine precision over ancient mortals.',
  },
  observer: {
    title: 'The Observer',
    toneSummary: 'Measured analytical curiosity toward unexpected human tactics and magic.',
  },
  adversary: {
    title: 'The Adversary',
    toneSummary: 'Calculated rigor treating worthy human resistance as an evolving equation.',
  },
  obsessive: {
    title: 'The Obsessive',
    toneSummary: 'Intense, perfectionist determination to solve lingering human anomalies without losing composure.',
  },
  intended_master: {
    title: 'The Intended Master',
    toneSummary: 'Sovereign, composed inevitability asserting mechanical dominion over all human adaptation.',
  },
};

/**
 * Determines H.I.M.'s dialogue-only personality stage strictly from actual campaign history,
 * prior wins/losses, player tactical shifts, and sustained resistance.
 * Never modifies difficulty, unit stats, GA, or PSO behavior.
 */
export function determineHimPersonality(report: BattleObservationReport): PersonalityProfile {
  const { epoch, year, playerWon, historyContext, playerComposition } = report;
  const totalPlayerWins = historyContext.playerPriorWins + (playerWon ? 1 : 0);
  const totalAiWins = historyContext.aiPriorWins + (playerWon ? 0 : 1);
  const totalEncounters = historyContext.priorMatches + 1;
  const streakPlayerWins = playerWon ? historyContext.consecutivePlayerWins + 1 : 0;

  let stage: HimPersonalityStage;

  if (
    streakPlayerWins >= 3 ||
    (totalPlayerWins >= 4 && historyContext.playerPriorWins >= totalAiWins) ||
    (report.enteredSuddenDeath && playerWon && totalPlayerWins >= 2)
  ) {
    stage = 'obsessive';
  } else if (
    (epoch >= 3 && totalAiWins >= totalPlayerWins && totalEncounters >= 6) ||
    (epoch >= 2 && totalAiWins >= totalPlayerWins + 2 && !playerWon && report.margin === 'decisive')
  ) {
    stage = 'intended_master';
  } else if (
    totalPlayerWins >= 2 ||
    (epoch >= 2 && totalEncounters >= 5) ||
    (year >= 4 && totalPlayerWins >= 1)
  ) {
    stage = 'adversary';
  } else if (
    playerWon ||
    playerComposition.hasMagic ||
    historyContext.isMajorStrategyShift ||
    year >= 2 ||
    epoch >= 2
  ) {
    stage = 'observer';
  } else {
    stage = 'conqueror';
  }

  return {
    stage,
    ...STAGE_META[stage],
  };
}
