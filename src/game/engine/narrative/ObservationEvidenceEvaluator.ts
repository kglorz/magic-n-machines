import type {
  BattleObservationReport,
  EvidenceAvailability,
  EvidenceRef,
} from './types';

export const DEFAULT_MIN_CONFIDENCE = 0.55;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function isTelemetryAvailable(report: BattleObservationReport): boolean {
  return report.availability.telemetry === 'available';
}

export function isTacticalTelemetryAvailable(report: BattleObservationReport): boolean {
  return report.availability.tactical === 'available';
}

export function isAblationAvailable(report: BattleObservationReport): boolean {
  return report.availability.ablation === 'available' && report.gaContext.ablations.length > 0;
}

export function makeEvidenceRef(
  key: string,
  source: EvidenceRef['source'],
  detail: string,
  availability: EvidenceAvailability = 'available'
): EvidenceRef {
  return { key, source, detail, availability };
}

export function meetsConfidenceGate(
  confidence: number,
  evidenceRefs: readonly EvidenceRef[],
  minConfidence = DEFAULT_MIN_CONFIDENCE
): boolean {
  if (!Number.isFinite(confidence) || confidence < minConfidence) return false;
  if (evidenceRefs.length === 0) return false;
  return evidenceRefs.some((ref) => ref.availability === 'available');
}
