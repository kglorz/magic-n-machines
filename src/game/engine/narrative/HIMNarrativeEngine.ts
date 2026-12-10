import { UNIT_CLASS_IDS } from '../classes';
import { analyzeBattleObservations } from './BattleObservationAnalyzer';
import { determineHimPersonality } from './HIMPersonalityEngine';
import { generateOverallQuotation } from './HIMQuoteGenerator';
import { normalizeNarrativeHistory, recordNarrativeHistoryEntry } from './NarrativeHistory';
import { selectDistinctStrategicAndTactical } from './ObservationPriorityScorer';
import {
  buildStrategicFallbackCandidate,
  evaluateStrategicObservations,
} from './StrategicObservationEngine';
import {
  buildTacticalFallbackCandidate,
  evaluateTacticalObservations,
} from './TacticalObservationEngine';
import type { HimNarrativeInput, HimNarrativeOutput } from './types';

/**
 * Checks whether a default narrative string leaks raw telemetry statistics, percentages,
 * weight decimals, or technical optimization counts (ignoring Machine codenames E-403 and Z4P).
 */
export function containsRawDiagnostics(text: string): boolean {
  const scrubbed = text.replace(/\bE-403\b/g, 'UNIT_E').replace(/\bZ4P\b/g, 'UNIT_Z');
  return /\d/.test(scrubbed) || /%/.test(scrubbed) || /\bpp\b/i.test(scrubbed);
}

export function generateHimNarrative(input: HimNarrativeInput): HimNarrativeOutput {
  const history = normalizeNarrativeHistory(input.narrativeHistory);
  const analysis = analyzeBattleObservations(input);
  const personality = determineHimPersonality(analysis);

  const strategicCandidates = evaluateStrategicObservations(analysis, history, personality);
  const tacticalCandidates = evaluateTacticalObservations(analysis, history, personality);

  const fallbackStrategic = buildStrategicFallbackCandidate(analysis, personality);
  const fallbackTactical = buildTacticalFallbackCandidate(analysis, personality);

  const { strategic, tactical } = selectDistinctStrategicAndTactical(
    strategicCandidates,
    tacticalCandidates,
    fallbackStrategic,
    fallbackTactical
  );

  const { quoteId, quote, compactQuote } = generateOverallQuotation({
    report: analysis,
    personality,
    strategic,
    tactical,
    history,
  });

  const threatClasses = UNIT_CLASS_IDS.filter(
    (cls) => analysis.playerComposition.counts[cls] > 0
  );

  const updatedHistory = recordNarrativeHistoryEntry(history, {
    battleKey: analysis.battleKey,
    epoch: analysis.epoch,
    year: analysis.year,
    winner: analysis.winner,
    quoteId,
    strategicId: strategic.id,
    tacticalId: tactical.id,
    playerSignature: analysis.playerComposition.signature,
    threatClasses,
  });

  return {
    personality,
    analysis,
    quoteId,
    quote,
    compactQuote,
    strategic,
    tactical,
    updatedHistory,
  };
}
