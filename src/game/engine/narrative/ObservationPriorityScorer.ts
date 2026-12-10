import { DEFAULT_MIN_CONFIDENCE, clamp01 } from './ObservationEvidenceEvaluator';
import type {
  PriorityWeights,
  StrategicObservationCandidate,
  TacticalObservationCandidate,
} from './types';

export const DEFAULT_PRIORITY_WEIGHTS: PriorityWeights = {
  impact: 0.4,
  confidence: 0.3,
  relevance: 0.2,
  novelty: 0.1,
};

export function computeObservationPriority(
  candidate: { impact: number; confidence: number; relevance: number; novelty: number },
  weights: PriorityWeights = DEFAULT_PRIORITY_WEIGHTS
): number {
  const impact = clamp01(candidate.impact);
  const confidence = clamp01(candidate.confidence);
  const relevance = clamp01(candidate.relevance);
  const novelty = clamp01(candidate.novelty);
  const weightSum =
    weights.impact + weights.confidence + weights.relevance + weights.novelty || 1;
  const raw =
    (impact * weights.impact +
      confidence * weights.confidence +
      relevance * weights.relevance +
      novelty * weights.novelty) /
    weightSum;
  return +raw.toFixed(6);
}

export function scoreAndFilterCandidates<
  T extends {
    id: string;
    impact: number;
    confidence: number;
    relevance: number;
    novelty: number;
    priority?: number;
  },
>(
  candidates: readonly T[],
  minConfidence = DEFAULT_MIN_CONFIDENCE,
  weights: PriorityWeights = DEFAULT_PRIORITY_WEIGHTS
): Array<T & { priority: number }> {
  const eligible: Array<T & { priority: number }> = [];
  for (const c of candidates) {
    if (!Number.isFinite(c.confidence) || c.confidence < minConfidence) {
      continue;
    }
    eligible.push({
      ...c,
      priority: computeObservationPriority(c, weights),
    });
  }
  eligible.sort((a, b) => {
    if (Math.abs(b.priority - a.priority) > 1e-6) return b.priority - a.priority;
    if (Math.abs(b.confidence - a.confidence) > 1e-6) return b.confidence - a.confidence;
    if (Math.abs(b.impact - a.impact) > 1e-6) return b.impact - a.impact;
    return a.id.localeCompare(b.id);
  });
  return eligible;
}

/**
 * Selects the highest-priority Strategic (army-level GA) and Tactical (combat-behavior PSO)
 * observations while preventing redundant or substantially identical insights.
 */
export function selectDistinctStrategicAndTactical(
  strategicCandidates: readonly StrategicObservationCandidate[],
  tacticalCandidates: readonly TacticalObservationCandidate[],
  fallbackStrategic: StrategicObservationCandidate,
  fallbackTactical: TacticalObservationCandidate,
  minConfidence = DEFAULT_MIN_CONFIDENCE,
  weights: PriorityWeights = DEFAULT_PRIORITY_WEIGHTS
): {
  strategic: StrategicObservationCandidate & { priority: number };
  tactical: TacticalObservationCandidate & { priority: number };
  rankedStrategic: Array<StrategicObservationCandidate & { priority: number }>;
  rankedTactical: Array<TacticalObservationCandidate & { priority: number }>;
} {
  const rankedStrategic = scoreAndFilterCandidates(strategicCandidates, minConfidence, weights);
  const rankedTactical = scoreAndFilterCandidates(tacticalCandidates, minConfidence, weights);

  const selectedStrategic = rankedStrategic[0] ?? {
    ...fallbackStrategic,
    priority: computeObservationPriority(fallbackStrategic, weights),
  };

  let selectedTactical = rankedTactical[0];
  if (selectedTactical && selectedStrategic.conceptKey === selectedTactical.conceptKey) {
    // Avoid picking a tactical report that merely restates the strategic observation
    // when an alternative high-confidence tactical insight is available.
    const alternative = rankedTactical.find(
      (cand) =>
        cand.conceptKey !== selectedStrategic.conceptKey &&
        cand.priority >= selectedTactical.priority - 0.14
    );
    if (alternative) {
      selectedTactical = alternative;
    }
  }

  if (!selectedTactical) {
    selectedTactical = {
      ...fallbackTactical,
      priority: computeObservationPriority(fallbackTactical, weights),
    };
  }

  return {
    strategic: selectedStrategic,
    tactical: selectedTactical,
    rankedStrategic,
    rankedTactical,
  };
}
