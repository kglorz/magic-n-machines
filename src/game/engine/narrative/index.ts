export { analyzeBattleObservations, buildCompositionSignature } from './BattleObservationAnalyzer';
export { determineHimPersonality } from './HIMPersonalityEngine';
export { generateOverallQuotation } from './HIMQuoteGenerator';
export { containsRawDiagnostics, generateHimNarrative } from './HIMNarrativeEngine';
export {
  computeNoveltyScore,
  createEmptyNarrativeHistory,
  evaluateThreatContinuity,
  normalizeNarrativeHistory,
  recordNarrativeHistoryEntry,
} from './NarrativeHistory';
export {
  DEFAULT_MIN_CONFIDENCE,
  clamp01,
  isAblationAvailable,
  isTacticalTelemetryAvailable,
  isTelemetryAvailable,
  makeEvidenceRef,
  meetsConfidenceGate,
} from './ObservationEvidenceEvaluator';
export {
  DEFAULT_PRIORITY_WEIGHTS,
  computeObservationPriority,
  scoreAndFilterCandidates,
  selectDistinctStrategicAndTactical,
} from './ObservationPriorityScorer';
export { STRATEGIC_TEMPLATES, pickStrategicTemplate } from './StrategicNarrativeTemplates';
export {
  buildStrategicFallbackCandidate,
  evaluateStrategicObservations,
} from './StrategicObservationEngine';
export { TACTICAL_TEMPLATES, pickTacticalTemplate } from './TacticalNarrativeTemplates';
export {
  buildTacticalFallbackCandidate,
  evaluateTacticalObservations,
} from './TacticalObservationEngine';
export type * from './types';
