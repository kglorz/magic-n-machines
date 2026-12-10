import type {
  NarrativeHistoryEntrySummary,
  NarrativeHistoryPatternStatus,
  NarrativeHistoryState,
  UnitClassId,
} from '../types';

const MAX_RECENT_IDS = 12;
const MAX_SIGNATURES = 24;
const MAX_RECENT_BATTLES = 20;

export function createEmptyNarrativeHistory(): NarrativeHistoryState {
  return {
    schemaVersion: 1,
    recentQuoteIds: [],
    recentStrategicIds: [],
    recentTacticalIds: [],
    observedFormationSignatures: [],
    lastPlayerSignature: null,
    establishedThreatClasses: [],
    resolvedThreatClasses: [],
    recentBattles: [],
  };
}

export function normalizeNarrativeHistory(
  raw?: NarrativeHistoryState | null
): NarrativeHistoryState {
  if (!raw || typeof raw !== 'object') {
    return createEmptyNarrativeHistory();
  }
  return {
    schemaVersion: 1,
    recentQuoteIds: Array.isArray(raw.recentQuoteIds) ? raw.recentQuoteIds.slice(-MAX_RECENT_IDS) : [],
    recentStrategicIds: Array.isArray(raw.recentStrategicIds)
      ? raw.recentStrategicIds.slice(-MAX_RECENT_IDS)
      : [],
    recentTacticalIds: Array.isArray(raw.recentTacticalIds)
      ? raw.recentTacticalIds.slice(-MAX_RECENT_IDS)
      : [],
    observedFormationSignatures: Array.isArray(raw.observedFormationSignatures)
      ? raw.observedFormationSignatures.slice(-MAX_SIGNATURES)
      : [],
    lastPlayerSignature:
      typeof raw.lastPlayerSignature === 'string' ? raw.lastPlayerSignature : null,
    establishedThreatClasses: Array.isArray(raw.establishedThreatClasses)
      ? [...raw.establishedThreatClasses]
      : [],
    resolvedThreatClasses: Array.isArray(raw.resolvedThreatClasses)
      ? [...raw.resolvedThreatClasses]
      : [],
    recentBattles: Array.isArray(raw.recentBattles)
      ? raw.recentBattles.slice(-MAX_RECENT_BATTLES)
      : [],
  };
}

export function computeNoveltyScore(
  observationId: string,
  recentIds: readonly string[]
): number {
  if (recentIds.length === 0) return 1.0;
  const lastIndex = recentIds.lastIndexOf(observationId);
  if (lastIndex === -1) return 1.0;
  const recencyFromEnd = recentIds.length - 1 - lastIndex;
  // Immediate repeat = 0.15 novelty; 1 battle ago = 0.45; 2+ ago = 0.70+
  if (recencyFromEnd === 0) return 0.15;
  if (recencyFromEnd === 1) return 0.45;
  if (recencyFromEnd === 2) return 0.7;
  return 0.85;
}

export function evaluateThreatContinuity(
  currentThreatClasses: readonly UnitClassId[],
  history: NarrativeHistoryState
): {
  persistentThreats: UnitClassId[];
  newThreats: UnitClassId[];
  resolvedThreats: UnitClassId[];
  statusForClass: (cls?: UnitClassId) => NarrativeHistoryPatternStatus | 'none';
} {
  const prevSet = new Set(history.establishedThreatClasses);
  const currSet = new Set(currentThreatClasses);

  const persistentThreats = currentThreatClasses.filter((cls) => prevSet.has(cls));
  const newThreats = currentThreatClasses.filter((cls) => !prevSet.has(cls));
  const resolvedThreats = history.establishedThreatClasses.filter((cls) => !currSet.has(cls));

  return {
    persistentThreats,
    newThreats,
    resolvedThreats,
    statusForClass(cls) {
      if (!cls) return 'none';
      if (persistentThreats.includes(cls)) return 'persistent';
      if (newThreats.includes(cls)) return 'new';
      return 'none';
    },
  };
}

export function recordNarrativeHistoryEntry(
  prevRaw: NarrativeHistoryState | null | undefined,
  entry: NarrativeHistoryEntrySummary
): NarrativeHistoryState {
  const prev = normalizeNarrativeHistory(prevRaw);
  // Idempotent by battleKey: watching replays or re-evaluating the same battle must never duplicate history
  if (prev.recentBattles.some((b) => b.battleKey === entry.battleKey)) {
    return prev;
  }

  const prevThreatSet = new Set(prev.establishedThreatClasses);
  const currThreatSet = new Set(entry.threatClasses);
  const resolved = prev.establishedThreatClasses.filter((c) => !currThreatSet.has(c));
  const mergedEstablished = Array.from(
    new Set([...prev.establishedThreatClasses.filter((c) => currThreatSet.has(c) || prevThreatSet.has(c)), ...entry.threatClasses])
  ).slice(-5);

  const nextSignatures = prev.observedFormationSignatures.includes(entry.playerSignature)
    ? [...prev.observedFormationSignatures]
    : [...prev.observedFormationSignatures, entry.playerSignature].slice(-MAX_SIGNATURES);

  return {
    schemaVersion: 1,
    recentQuoteIds: [...prev.recentQuoteIds, entry.quoteId].slice(-MAX_RECENT_IDS),
    recentStrategicIds: [...prev.recentStrategicIds, entry.strategicId].slice(-MAX_RECENT_IDS),
    recentTacticalIds: [...prev.recentTacticalIds, entry.tacticalId].slice(-MAX_RECENT_IDS),
    observedFormationSignatures: nextSignatures,
    lastPlayerSignature: entry.playerSignature,
    establishedThreatClasses: mergedEstablished,
    resolvedThreatClasses: resolved,
    recentBattles: [...prev.recentBattles, entry].slice(-MAX_RECENT_BATTLES),
  };
}
