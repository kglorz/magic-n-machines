import { UNIT_CLASS_IDS, type SynergyTag } from '../classes';
import { deploymentDepth, hexDistance } from '../hex';
import { computeSynergyCounts, getSynergyLevel } from '../synergyOrder';
import type {
  BattleResult,
  BattleTelemetrySummary,
  PlacedUnit,
  Team,
  UnitClassId,
  YearLog,
} from '../types';
import { clamp01 } from './ObservationEvidenceEvaluator';
import type {
  BattleObservationReport,
  BattleOutcomeMargin,
  ClassPerformanceStats,
  EvidenceAvailability,
  HimNarrativeInput,
} from './types';

function emptyClassStats(): ClassPerformanceStats {
  return {
    count: 0,
    maxTier: 1,
    avgTier: 1,
    survivors: 0,
    damageDealt: 0,
    damageTaken: 0,
    healingDone: 0,
    shieldAbsorbed: 0,
    allyProtectionValue: 0,
    tauntedHitsIntercepted: 0,
    kills: 0,
    supersCast: 0,
    passiveActivations: 0,
    ccInflictedMs: 0,
    overkillDealt: 0,
    vanguardHpLost: 0,
    vanguardManaGained: 0,
    vanguardSuperCasts: 0,
    tauntActivations: 0,
    tauntAffectedEnemies: 0,
    tauntTotalDurationMs: 0,
    tauntRedirects: 0,
    openingStealthMs: 0,
    killStealthActivations: 0,
    invisibleHexesMoved: 0,
    accessedBacklineCount: 0,
    damageTakenBeforeEngagement: 0,
    superDamageDealt: 0,
    superKills: 0,
    cloneKills: 0,
    superRelocations: 0,
    postKillMoves: 0,
    eligibleRangedAttacksAbsorbed: 0,
    eligibleShieldAbsorbed: 0,
    reflectionDamageBudget: 0,
    retaliationProjectilesLaunched: 0,
    retaliationImpacts: 0,
    retaliationCancelled: 0,
    reflectedDamageAbsorbedByShields: 0,
    reflectedHpDamageDealt: 0,
    reflectedKills: 0,
  };
}

function createEmptyByClass(): Record<UnitClassId, ClassPerformanceStats> {
  return {
    knight: emptyClassStats(),
    barbarian: emptyClassStats(),
    assassin: emptyClassStats(),
    archer: emptyClassStats(),
    mage: emptyClassStats(),
  };
}

export function buildCompositionSignature(formation: readonly PlacedUnit[]): string {
  return [...formation]
    .map((u) => `${u.classId}:${u.tier}`)
    .sort()
    .join(',');
}

function buildClassMultisetSignature(formation: readonly PlacedUnit[]): string {
  return [...formation]
    .map((u) => u.classId)
    .sort()
    .join(',');
}

function buildPlacementSignature(formation: readonly PlacedUnit[]): string {
  return [...formation]
    .sort((a, b) => a.q - b.q || a.r - b.r || a.classId.localeCompare(b.classId) || a.tier - b.tier)
    .map((u) => `${u.classId}:${u.tier}:${u.q},${u.r}`)
    .join('|');
}

function countClusterPairs(formation: readonly PlacedUnit[]): number {
  let pairs = 0;
  for (let i = 0; i < formation.length; i++) {
    for (let j = i + 1; j < formation.length; j++) {
      if (hexDistance(formation[i], formation[j]) <= 1) {
        pairs += 1;
      }
    }
  }
  return pairs;
}

function countExposedBackline(formation: readonly PlacedUnit[], team: Team): number {
  let frontliners = 0;
  let exposed = 0;
  for (const u of formation) {
    if (u.classId === 'knight' || u.classId === 'barbarian') {
      frontliners += 1;
    }
  }
  for (const u of formation) {
    if (u.classId === 'archer' || u.classId === 'mage') {
      const depth = deploymentDepth(team, u);
      if (depth === 0 || (frontliners === 0 && formation.length >= 2)) {
        exposed += 1;
      }
    }
  }
  return exposed;
}

function analyzeTeamFormation(formation: readonly PlacedUnit[], team: Team) {
  const counts: Record<UnitClassId, number> = {
    knight: 0,
    barbarian: 0,
    assassin: 0,
    archer: 0,
    mage: 0,
  };
  let tierSum = 0;
  let tier2PlusCount = 0;
  let tier3Count = 0;
  let frontlineCount = 0;
  let backlineCount = 0;

  for (const u of formation) {
    counts[u.classId] += 1;
    tierSum += u.tier;
    if (u.tier >= 2) tier2PlusCount += 1;
    if (u.tier === 3) tier3Count += 1;
    if (u.classId === 'knight' || u.classId === 'barbarian') {
      frontlineCount += 1;
    } else if (u.classId === 'archer' || u.classId === 'mage') {
      backlineCount += 1;
    }
  }

  const distinctClasses = UNIT_CLASS_IDS.filter((c) => counts[c] > 0).length;
  const primaryClass =
    UNIT_CLASS_IDS.filter((c) => counts[c] > 0).sort(
      (a, b) => counts[b] - counts[a] || a.localeCompare(b)
    )[0] ?? null;

  const synergyCounts = computeSynergyCounts(formation);
  const activeSynergies: Array<{ tag: SynergyTag; count: number; level: 1 | 2 }> = [];
  for (const tag of Object.keys(synergyCounts) as SynergyTag[]) {
    const level = getSynergyLevel(synergyCounts[tag]);
    if (level === 1 || level === 2) {
      activeSynergies.push({ tag, count: synergyCounts[tag], level });
    }
  }
  activeSynergies.sort((a, b) => b.level - a.level || b.count - a.count || a.tag.localeCompare(b.tag));

  return {
    counts,
    distinctClasses,
    primaryClass,
    avgTier: formation.length > 0 ? tierSum / formation.length : 1,
    tier2PlusCount,
    tier3Count,
    frontlineCount,
    backlineCount,
    exposedBacklineCount: countExposedBackline(formation, team),
    clusteredPairs: countClusterPairs(formation),
    synergyCounts,
    activeSynergies,
    strongestSynergy: activeSynergies[0] ?? null,
    signature: buildCompositionSignature(formation),
    hasMagic: counts.mage > 0,
  };
}

function populateClassStats(
  byClass: Record<UnitClassId, ClassPerformanceStats>,
  formation: readonly PlacedUnit[],
  telemetry: BattleTelemetrySummary | null | undefined,
  battleResult: BattleResult | null | undefined,
  team: Team
) {
  const tierSums: Record<UnitClassId, number> = {
    knight: 0,
    barbarian: 0,
    assassin: 0,
    archer: 0,
    mage: 0,
  };

  for (const u of formation) {
    const entry = byClass[u.classId];
    entry.count += 1;
    entry.maxTier = Math.max(entry.maxTier, u.tier);
    tierSums[u.classId] += u.tier;
  }
  for (const cls of UNIT_CLASS_IDS) {
    if (byClass[cls].count > 0) {
      byClass[cls].avgTier = tierSums[cls] / byClass[cls].count;
    }
  }

  if (telemetry) {
    for (const ut of telemetry.units) {
      if (ut.team !== team) continue;
      const entry = byClass[ut.classId];
      if (entry.count === 0) {
        entry.count += 1;
        entry.maxTier = Math.max(entry.maxTier, ut.tier);
      }
      if (ut.survived) entry.survivors += 1;
      entry.damageDealt += ut.actualDamageDealt;
      entry.damageTaken += ut.actualDamageTaken;
      entry.healingDone += ut.healingDone;
      entry.shieldAbsorbed += ut.shieldAbsorbed;
      entry.allyProtectionValue += ut.allyProtectionValue;
      entry.tauntedHitsIntercepted += ut.tauntedHitsIntercepted;
      entry.kills += ut.kills;
      entry.supersCast += ut.supersCast;
      entry.passiveActivations += ut.passiveActivations;
      entry.ccInflictedMs += ut.ccInflictedMs;
      entry.overkillDealt += ut.overkillDealt;
      entry.vanguardHpLost += ut.vanguardHpLost ?? 0;
      entry.vanguardManaGained += ut.vanguardManaGained ?? 0;
      entry.vanguardSuperCasts += ut.vanguardSuperCasts ?? 0;
      entry.tauntActivations += ut.tauntActivations ?? 0;
      entry.tauntAffectedEnemies += ut.tauntAffectedEnemies ?? 0;
      entry.tauntTotalDurationMs += ut.tauntTotalDurationMs ?? 0;
      entry.tauntRedirects += ut.tauntRedirects ?? 0;
      entry.openingStealthMs += ut.openingStealthMs ?? 0;
      entry.killStealthActivations += ut.killStealthActivations ?? 0;
      entry.invisibleHexesMoved += ut.invisibleHexesMoved ?? 0;
      if (ut.accessedBackline) entry.accessedBacklineCount += 1;
      entry.damageTakenBeforeEngagement += ut.damageTakenBeforeEngagement ?? 0;
      entry.superDamageDealt += ut.superDamageDealt ?? 0;
      entry.superKills += ut.superKills ?? 0;
      entry.cloneKills += ut.cloneKills ?? 0;
      entry.superRelocations += ut.superRelocations ?? 0;
      entry.postKillMoves += ut.postKillMoves ?? 0;
      entry.eligibleRangedAttacksAbsorbed += ut.eligibleRangedAttacksAbsorbed ?? 0;
      entry.eligibleShieldAbsorbed += ut.eligibleShieldAbsorbed ?? 0;
      entry.reflectionDamageBudget += ut.reflectionDamageBudget ?? 0;
      entry.retaliationProjectilesLaunched += ut.retaliationProjectilesLaunched ?? 0;
      entry.retaliationImpacts += ut.retaliationImpacts ?? 0;
      entry.retaliationCancelled += ut.retaliationCancelled ?? 0;
      entry.reflectedDamageAbsorbedByShields += ut.reflectedDamageAbsorbedByShields ?? 0;
      entry.reflectedHpDamageDealt += ut.reflectedHpDamageDealt ?? 0;
      entry.reflectedKills += ut.reflectedKills ?? 0;
    }
  } else if (battleResult) {
    for (const fu of battleResult.finalUnits) {
      if (fu.team !== team) continue;
      const entry = byClass[fu.classId];
      if (fu.alive) entry.survivors += 1;
      entry.damageDealt += fu.damageDealt;
      entry.damageTaken += fu.damageTaken;
      entry.kills += fu.kills;
    }
  }
}

function classifyMargin(params: {
  winner: Team;
  playerRemainingHpPct: number;
  aiRemainingHpPct: number;
  playerSurvivors: number;
  aiSurvivors: number;
  playerUnitCount: number;
  aiUnitCount: number;
  enteredSuddenDeath: boolean;
  isDraw: boolean;
}): BattleOutcomeMargin {
  if (params.isDraw || params.enteredSuddenDeath) return 'narrow';
  const winHp = params.winner === 'player' ? params.playerRemainingHpPct : params.aiRemainingHpPct;
  const winSurvivors = params.winner === 'player' ? params.playerSurvivors : params.aiSurvivors;
  const winTotal = Math.max(1, params.winner === 'player' ? params.playerUnitCount : params.aiUnitCount);
  const survivorRatio = winSurvivors / winTotal;

  if (winHp >= 0.52 || (survivorRatio >= 0.75 && winHp >= 0.38)) {
    return 'decisive';
  }
  if (winHp <= 0.24 || (winSurvivors === 1 && winHp <= 0.32)) {
    return 'narrow';
  }
  return 'clear';
}

export function analyzeBattleObservations(input: HimNarrativeInput): BattleObservationReport {
  const {
    epoch,
    year,
    seed,
    winner,
    playerFormation,
    aiFormation,
    currentEpochLogs,
    trainingHistory,
    ablations,
    battleResult,
    gaStats,
    psoStats,
    narrativeHistory,
  } = input;

  const telemetry = input.telemetry ?? battleResult?.telemetry ?? null;
  const battleResultAvail: EvidenceAvailability = battleResult ? 'available' : 'unavailable';
  const telemetryAvail: EvidenceAvailability = telemetry ? 'available' : 'unavailable';
  const tacticalAvail: EvidenceAvailability = telemetry?.tactical ? 'available' : 'unavailable';
  const ablationAvail: EvidenceAvailability = ablations.length > 0 ? 'available' : 'unavailable';
  const gaAvail: EvidenceAvailability = gaStats ? 'available' : 'partial';
  const psoAvail: EvidenceAvailability =
    psoStats && psoStats.battlesSimulated > 0
      ? 'available'
      : psoStats
        ? 'partial'
        : 'unavailable';

  const priorLogs: YearLog[] = [...trainingHistory, ...currentEpochLogs];
  const historyAvail: EvidenceAvailability = priorLogs.length > 0 ? 'available' : 'unavailable';

  const enteredSuddenDeath = Boolean(
    telemetry?.enteredSuddenDeath ?? (battleResult ? battleResult.durationMs > 30000 : false)
  );
  const durationMs = telemetry
    ? telemetry.normalDurationMs + telemetry.suddenDeathDurationMs
    : battleResult?.durationMs ?? 0;
  const normalDurationMs = telemetry
    ? telemetry.normalDurationMs
    : Math.min(30000, durationMs);
  const suddenDeathDurationMs = telemetry
    ? telemetry.suddenDeathDurationMs
    : Math.max(0, durationMs - 30000);

  const playerRemainingHpPct =
    telemetry?.teams.player.remainingHpPct ?? battleResult?.playerRemainingHpPct ?? (winner === 'player' ? 0.5 : 0);
  const aiRemainingHpPct =
    telemetry?.teams.ai.remainingHpPct ?? battleResult?.aiRemainingHpPct ?? (winner === 'ai' ? 0.5 : 0);
  const playerSurvivors =
    telemetry?.teams.player.survivingUnits ??
    battleResult?.playerSurvivors ??
    (winner === 'player' ? Math.max(1, playerFormation.length) : 0);
  const aiSurvivors =
    telemetry?.teams.ai.survivingUnits ??
    battleResult?.aiSurvivors ??
    (winner === 'ai' ? Math.max(1, aiFormation.length) : 0);

  const isDraw = Boolean(
    battleResult &&
      battleResult.playerSurvivors === battleResult.aiSurvivors &&
      Math.abs(battleResult.playerRemainingHpPct - battleResult.aiRemainingHpPct) <= 1e-6
  );

  const playerComposition = analyzeTeamFormation(playerFormation, 'player');
  const aiComposition = analyzeTeamFormation(aiFormation, 'ai');

  const currentClassSig = buildClassMultisetSignature(playerFormation);
  const currentPlaceSig = buildPlacementSignature(playerFormation);

  const lastLog = priorLogs[priorLogs.length - 1];
  const lastCompSig = lastLog ? buildCompositionSignature(lastLog.playerFormation) : narrativeHistory?.lastPlayerSignature ?? null;
  const lastClassSig = lastLog ? buildClassMultisetSignature(lastLog.playerFormation) : null;
  const lastPlaceSig = lastLog ? buildPlacementSignature(lastLog.playerFormation) : null;

  const sameCompositionAsLast =
    Boolean(lastCompSig && lastCompSig === playerComposition.signature) ||
    Boolean(lastClassSig && lastClassSig === currentClassSig);
  const samePlacementAsLast = Boolean(lastPlaceSig && lastPlaceSig === currentPlaceSig);

  const repeatedSignatureCount =
    priorLogs.filter((l) => buildClassMultisetSignature(l.playerFormation) === currentClassSig).length +
    (narrativeHistory?.observedFormationSignatures.includes(playerComposition.signature) && priorLogs.length === 0 ? 1 : 0);

  const isRepeatedStrategy =
    priorLogs.length > 0 && (sameCompositionAsLast || repeatedSignatureCount >= 2);

  let isMajorStrategyShift = false;
  if (lastLog) {
    const prevSet = new Set(lastLog.playerFormation.map((u) => u.classId));
    const currSet = new Set(playerFormation.map((u) => u.classId));
    const intersection = Array.from(currSet).filter((c) => prevSet.has(c)).length;
    const union = new Set([...prevSet, ...currSet]).size || 1;
    const jaccard = intersection / union;
    isMajorStrategyShift = !sameCompositionAsLast && (jaccard < 0.6 || Math.abs(playerFormation.length - lastLog.playerFormation.length) >= 2 && jaccard < 0.75);
  }

  const playerPriorWins = priorLogs.filter((l) => l.winner === 'player').length;
  const aiPriorWins = priorLogs.filter((l) => l.winner === 'ai').length;
  let consecutivePlayerWins = 0;
  for (let i = priorLogs.length - 1; i >= 0 && priorLogs[i].winner === 'player'; i--) {
    consecutivePlayerWins += 1;
  }
  let consecutiveAiWins = 0;
  for (let i = priorLogs.length - 1; i >= 0 && priorLogs[i].winner === 'ai'; i--) {
    consecutiveAiWins += 1;
  }

  let dominantHistoricalClass: UnitClassId | null = null;
  let dominantHistoricalRate = 0;
  if (priorLogs.length > 0) {
    for (const cls of UNIT_CLASS_IDS) {
      const rate =
        priorLogs.filter((l) => l.playerFormation.some((u) => u.classId === cls)).length /
        priorLogs.length;
      if (rate > dominantHistoricalRate) {
        dominantHistoricalRate = rate;
        dominantHistoricalClass = cls;
      }
    }
  }

  const playerByClass = createEmptyByClass();
  const aiByClass = createEmptyByClass();
  populateClassStats(playerByClass, playerFormation, telemetry, battleResult, 'player');
  populateClassStats(aiByClass, aiFormation, telemetry, battleResult, 'ai');

  const sortedAblations = [...ablations].sort((a, b) => b.deltaWinRate - a.deltaWinRate || b.count - a.count || a.classId.localeCompare(b.classId));
  const topAblation = sortedAblations[0] ?? null;

  const psoRan = Boolean(psoStats && psoStats.battlesSimulated > 0);
  const aiWeightChanges = [...(input.aiWeightChanges ?? [])];
  const playerWeightChanges = [...(input.playerWeightChanges ?? [])];

  return {
    battleKey: `e${epoch}_y${year}_s${seed}`,
    epoch,
    year,
    winner,
    playerWon: winner === 'player',
    aiWon: winner === 'ai',
    isDraw,
    isFirstEncounter: epoch === 1 && year === 1 && priorLogs.length === 0,
    isEpochFinished: Boolean(input.isEpochFinished),
    difficulty: input.difficulty ?? 'normal',
    margin: classifyMargin({
      winner,
      playerRemainingHpPct,
      aiRemainingHpPct,
      playerSurvivors,
      aiSurvivors,
      playerUnitCount: playerFormation.length,
      aiUnitCount: aiFormation.length,
      enteredSuddenDeath,
      isDraw,
    }),
    enteredSuddenDeath,
    normalDurationMs,
    suddenDeathDurationMs,
    durationMs,

    playerRemainingHpPct: clamp01(playerRemainingHpPct),
    aiRemainingHpPct: clamp01(aiRemainingHpPct),
    playerSurvivors,
    aiSurvivors,
    playerUnitCount: playerFormation.length,
    aiUnitCount: aiFormation.length,

    availability: {
      battleResult: battleResultAvail,
      telemetry: telemetryAvail,
      tactical: tacticalAvail,
      ablation: ablationAvail,
      ga: gaAvail,
      pso: psoAvail,
      history: historyAvail,
    },

    playerComposition,
    aiComposition,

    historyContext: {
      priorMatches: priorLogs.length,
      playerPriorWins,
      aiPriorWins,
      consecutivePlayerWins,
      consecutiveAiWins,
      sameCompositionAsLast,
      samePlacementAsLast,
      isRepeatedStrategy,
      isMajorStrategyShift,
      repeatedSignatureCount,
      dominantHistoricalClass,
      dominantHistoricalRate,
    },

    playerCombat: {
      damageDealt: telemetry?.teams.player.actualDamageDealt ?? battleResult?.playerTotalDamage ?? 0,
      damageTaken: telemetry?.teams.player.actualDamageTaken ?? 0,
      healingDone: telemetry?.teams.player.healingDone ?? 0,
      shieldAbsorbed: telemetry?.teams.player.shieldAbsorbed ?? 0,
      allyProtectionValue: telemetry?.teams.player.allyProtectionValue ?? 0,
      kills: telemetry?.teams.player.kills ?? 0,
      supersCast: telemetry?.teams.player.supersCast ?? 0,
      ccInflictedMs: telemetry?.teams.player.ccInflictedMs ?? 0,
      byClass: playerByClass,
    },

    aiCombat: {
      damageDealt: telemetry?.teams.ai.actualDamageDealt ?? battleResult?.aiTotalDamage ?? 0,
      damageTaken: telemetry?.teams.ai.actualDamageTaken ?? 0,
      healingDone: telemetry?.teams.ai.healingDone ?? 0,
      shieldAbsorbed: telemetry?.teams.ai.shieldAbsorbed ?? 0,
      allyProtectionValue: telemetry?.teams.ai.allyProtectionValue ?? 0,
      kills: telemetry?.teams.ai.kills ?? 0,
      supersCast: telemetry?.teams.ai.supersCast ?? 0,
      ccInflictedMs: telemetry?.teams.ai.ccInflictedMs ?? 0,
      byClass: aiByClass,
      tactical: telemetry?.tactical?.byTeam.ai ?? null,
      playerTactical: telemetry?.tactical?.byTeam.player ?? null,
    },

    gaContext: {
      ran: Boolean(gaStats),
      usedHistory: Boolean(gaStats && priorLogs.length > 0),
      ablations: sortedAblations,
      topAblation,
    },

    psoContext: {
      ran: psoRan,
      aiValidated: Boolean(psoStats?.aiValidated),
      aiWeights: input.aiWeights,
      previousAiWeights: input.previousAiWeights,
      aiWeightChanges,
      playerWeightChanges,
    },
  };
}
