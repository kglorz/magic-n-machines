import { clonePSOProfile, COMBAT_RULES_VERSION, computeTeamSynergyRanks } from '../engine/classes';
import { cloneFormation, getBattleValorReward, getInvestedValor, getSpaceCapForYear, FINAL_CAMPAIGN_YEAR } from '../engine/economy';
import { getEpochWinner, recordYearChronicle } from '../engine/epochChronicle';
import { BATTLEFIELD_CONFIG } from '../engine/hex';
import { campaignPolicy, commitIntelligence, isCurrentPolicy } from '../engine/optimization/intelligencePolicy';
import type { IntelligenceUpdate } from '../engine/optimization/intelligenceTypes';
import { battleIdentity, legalDeployment, uniqueBattleRecords } from '../engine/optimization/strategy';
import { createEmptyNarrativeHistory, recordNarrativeHistoryEntry } from '../engine/narrative/NarrativeHistory';
import type { BalanceStats, BattleExplanation, BattleResult, CampaignState, Difficulty, Tier, UnitClassId, YearLog } from '../engine/types';

const EPOCH_WINS_REQUIRED = 3;

export function isEpochComplete(year: number, playerWins: number, aiWins: number): boolean {
  return playerWins >= EPOCH_WINS_REQUIRED || aiWins >= EPOCH_WINS_REQUIRED || year >= FINAL_CAMPAIGN_YEAR;
}

export function canAdvanceEpoch({ phase, year, playerWins, aiWins }: CampaignState): boolean {
  return phase === 'RESULT' && isEpochComplete(year, playerWins, aiWins) && getEpochWinner(playerWins, aiWins) === 'player';
}

export function createYearLog(currentState: CampaignState, res: BattleResult): YearLog {
  return {
    battleId: `epoch-${currentState.epoch}-year-${currentState.year}`,
    combatPolicy: res.combatPolicy,
    tacticalSearch: currentState.lastPsoStats?.shared,
    ...(currentState.lastPsoStats?.sharedMemory && (
      currentState.lastPsoStats.sharedMemory.revision !== currentState.sharedTactics?.revision ||
      currentState.lastPsoStats.sharedMemory.reviewedEpoch !== currentState.sharedTactics?.reviewedEpoch ||
      currentState.lastPsoStats.sharedMemory.migrationCandidates.length !== currentState.sharedTactics?.migrationCandidates.length ||
      currentState.lastPsoStats.shared?.warmAlternatives ||
      currentState.lastPsoStats.shared?.contextualProfileAccepted
    ) ? {
      sharedTacticsBefore: currentState.sharedTactics,
      sharedTacticsAfter: currentState.lastPsoStats.sharedMemory,
    } : {}),
    playerFaction: currentState.playerFaction ?? 'magic',
    recordedAt: Date.now(),
    budget: { armyCapacity: getSpaceCapForYear(currentState.year), playerValor: currentState.playerValorEarned, aiChips: currentState.aiValorEarned },
    activeSynergies: {
      player: computeTeamSynergyRanks(currentState.playerFormation),
      ai: computeTeamSynergyRanks(currentState.aiFormation),
    },
    telemetry: res.telemetry && { teams: res.telemetry.teams, tactical: res.telemetry.tactical, enteredSuddenDeath: res.telemetry.enteredSuddenDeath },
    optimizerStats: currentState.lastGaStats ? {
      candidates: currentState.lastGaStats.candidateCount, classAppearances: currentState.lastGaStats.classAppearances,
    } : undefined,
    epoch: currentState.epoch,
    year: currentState.year,
    playerFormation: cloneFormation(currentState.playerFormation),
    aiFormation: cloneFormation(currentState.aiFormation),
    playerWeights: clonePSOProfile(currentState.playerWeights),
    aiWeights: clonePSOProfile(currentState.aiWeights),
    winner: res.winner,
    seed: res.seed,
    durationMs: res.durationMs,
    playerRemainingHpPct: res.playerRemainingHpPct,
    aiRemainingHpPct: res.aiRemainingHpPct,
    playerSurvivors: res.playerSurvivors,
    aiSurvivors: res.aiSurvivors,
    unitDamage: res.finalUnits
      .map((u) => ({
        id: u.id,
        team: u.team,
        classId: u.classId,
        tier: u.tier,
        damageDealt: u.damageDealt,
      }))
      .sort((a, b) => b.damageDealt - a.damageDealt || a.id.localeCompare(b.id)),
    chronicle: recordYearChronicle(res),
    rulesVersion: res.rulesVersion ?? COMBAT_RULES_VERSION,
    battlefieldVersion: BATTLEFIELD_CONFIG.version,
    formationBattlefieldVersion: BATTLEFIELD_CONFIG.version,
  };
}

function countBattle(stats: BalanceStats, log: YearLog, direction: 1 | -1): BalanceStats {
  const next = {
    ...stats, classTopAppearanceCounts: { ...stats.classTopAppearanceCounts },
    classWins: { ...stats.classWins }, classMatches: { ...stats.classMatches },
    classTierSum: { ...stats.classTierSum }, classDeployCount: { ...stats.classDeployCount },
  };
  for (const team of ['ai', 'player'] as const) {
    for (const { classId, tier } of team === 'ai' ? log.aiFormation : log.playerFormation) {
      next.classMatches[classId] = Math.max(0, next.classMatches[classId] + direction);
      if (log.winner === team) next.classWins[classId] = Math.max(0, next.classWins[classId] + direction);
      next.classTierSum[classId] = Math.max(0, next.classTierSum[classId] + direction * tier);
      next.classDeployCount[classId] = Math.max(0, next.classDeployCount[classId] + direction);
    }
  }
  if (log.optimizerStats) {
    next.totalAiCandidatesEvaluated = Math.max(0, next.totalAiCandidatesEvaluated + direction * log.optimizerStats.candidates);
    for (const cls of Object.keys(next.classTopAppearanceCounts) as UnitClassId[]) {
      next.classTopAppearanceCounts[cls] = Math.max(0, next.classTopAppearanceCounts[cls] + direction * log.optimizerStats.classAppearances[cls]);
    }
  }
  return next;
}

function rollbackNarrative(prev: CampaignState, retained: readonly YearLog[]) {
  const removed = new Set(prev.currentEpochLogs.filter((log) => !retained.includes(log))
    .map((log) => `e${log.epoch}_y${log.year}_s${log.seed}`));
  if (!prev.narrativeHistory?.recentBattles.some((entry) => removed.has(entry.battleKey))) return prev.narrativeHistory;
  return prev.narrativeHistory.recentBattles.filter((entry) => !removed.has(entry.battleKey))
    .reduce(recordNarrativeHistoryEntry, createEmptyNarrativeHistory());
}

export function applyBattleOutcome(
  prev: CampaignState,
  yearLog: YearLog,
  res: BattleResult,
  explanation: BattleExplanation,
): CampaignState {
  if (yearLog.epoch !== prev.epoch || yearLog.year !== prev.year || yearLog.seed !== prev.battleSeed || res.seed !== yearLog.seed
    || prev.currentEpochLogs.some((log) => log.year === prev.year)
    || prev.trainingHistory.some((log) => log.epoch === prev.epoch && log.year === prev.year)) return prev;
  if (yearLog.sharedTacticsAfter && (yearLog.tacticalSearch?.termination === 'cancelled' ||
      yearLog.sharedTacticsBefore?.revision !== prev.sharedTactics?.revision ||
      yearLog.sharedTacticsAfter.revision < (prev.sharedTactics?.revision ?? 0))) return prev;
  if (yearLog.budget && (!legalDeployment(yearLog.playerFormation, 'player', yearLog.budget.armyCapacity, yearLog.budget.playerValor)
    || !legalDeployment(yearLog.aiFormation, 'ai', yearLog.budget.armyCapacity, yearLog.budget.aiChips))) return prev;
  const playerWon = res.winner === 'player';
  const nextBalance = countBattle(prev.balanceStats, yearLog, 1);

  const nextConsecutiveLosses = playerWon ? 0 : prev.consecutiveLosses + 1;
  const dropNext = nextConsecutiveLosses >= 3;

  return {
    ...prev,
    phase: 'RESULT',
    sharedTactics: yearLog.sharedTacticsAfter ?? prev.sharedTactics,
    playerWins: prev.playerWins + Number(playerWon),
    aiWins: prev.aiWins + Number(!playerWon),
    playerValorEarned: prev.playerValorEarned + getBattleValorReward(yearLog.year, playerWon),
    aiValorEarned: prev.aiValorEarned + getBattleValorReward(yearLog.year, !playerWon),
    consecutiveLosses: nextConsecutiveLosses,
    effectiveDifficultyDrop: dropNext,
    lastKnownAiFormation: cloneFormation(prev.aiFormation),
    currentEpochLogs: [...prev.currentEpochLogs, yearLog],
    lastBattleResult: res,
    lastExplanation: explanation,
    narrativeHistory: explanation.updatedNarrativeHistory ?? prev.narrativeHistory,
    balanceStats: nextBalance,
  };
}

export function advanceYear(prev: CampaignState): CampaignState {
  if (prev.phase !== 'RESULT' || isEpochComplete(prev.year, prev.playerWins, prev.aiWins)) return prev;
  return {
    ...prev,
    year: prev.year + 1,
    phase: 'PLAN',
    battleSeed: prev.battleSeed + 1013,
    lastBattleResult: null,
    lastExplanation: null,
  };
}

export function retryYear(prev: CampaignState): CampaignState {
  // 1. Keep only completed logs from earlier years in this epoch (invalidating current year's match)
  const priorLogs = prev.currentEpochLogs.filter((l) => l.year < prev.year);

  // 2. Recompute prior player & AI wins strictly from previous completed years in this epoch
  const priorPlayerWins = priorLogs.filter((l) => l.winner === 'player').length;
  const priorAiWins = priorLogs.filter((l) => l.winner === 'ai').length;

  // 3. Recompute prior player & AI valor earned strictly from previous completed years in this epoch
  const priorPlayerValor = priorLogs.reduce(
    (sum, log) => sum + getBattleValorReward(log.year, log.winner === 'player'),
    0
  );
  const priorAiValor = priorLogs.reduce(
    (sum, log) => sum + getBattleValorReward(log.year, log.winner === 'ai'),
    0
  );

  // 4. Revert balance stats if this match was recorded
  const nextBalance = prev.currentEpochLogs.filter((log) => log.year >= prev.year)
    .reduce((stats, log) => countBattle(stats, log, -1), prev.balanceStats);

  // 5. Recompute consecutive losses from prior logs in current epoch
  const priorConsecutiveLosses = priorLogs.reduce(
    (acc, l) => (l.winner === 'player' ? 0 : acc + 1),
    0
  );

  // 6. Ensure player's board formation does not exceed priorPlayerValor
  const sanitizedFormation = cloneFormation(prev.playerFormation);
  while (getInvestedValor(sanitizedFormation) > priorPlayerValor) {
    const upgraded = sanitizedFormation.filter((u) => u.tier > 1);
    if (upgraded.length === 0) break;
    const target = upgraded[upgraded.length - 1];
    target.tier = (target.tier - 1) as Tier;
  }

  const lastCompletedLog = priorLogs[priorLogs.length - 1] ?? null;

  return {
    ...prev,
    phase: 'PLAN',
    sharedTactics: prev.currentEpochLogs.find((log) => log.year === prev.year)?.sharedTacticsBefore ?? prev.sharedTactics,
    playerWins: priorPlayerWins,
    aiWins: priorAiWins,
    playerValorEarned: priorPlayerValor,
    aiValorEarned: priorAiValor,
    consecutiveLosses: priorConsecutiveLosses,
    effectiveDifficultyDrop: priorConsecutiveLosses >= 3,
    playerFormation: sanitizedFormation,
    lastYearPlayerFormation: lastCompletedLog ? cloneFormation(lastCompletedLog.playerFormation) : [],
    aiFormation: [],
    lastKnownAiFormation: lastCompletedLog ? cloneFormation(lastCompletedLog.aiFormation) : [],
    currentEpochLogs: priorLogs,
    battleSeed: prev.battleSeed + 1013,
    lastBattleResult: null,
    lastGaStats: null,
    lastPsoStats: null,
    lastExplanation: null,
    balanceStats: nextBalance,
    narrativeHistory: rollbackNarrative(prev, priorLogs),
  };
}

function resetEpochBoard(prev: CampaignState, seedOffset: number): CampaignState {
  return {
    ...prev,
    screen: 'GAME',
    year: 1,
    phase: 'PLAN',
    playerWins: 0,
    aiWins: 0,
    playerValorEarned: 0,
    aiValorEarned: 0,
    playerFormation: [],
    lastYearPlayerFormation: [],
    aiFormation: [],
    lastKnownAiFormation: [],
    currentEpochLogs: [],
    battleSeed: prev.battleSeed + seedOffset,
    lastBattleResult: null,
    lastExplanation: null,
  };
}

function matchesReview(state: CampaignState, logs: YearLog[], update: IntelligenceUpdate) {
  const revision = campaignPolicy(state, update.policy.difficulty).revision;
  return isCurrentPolicy(update.policy) && logs.length > 0 && logs.length === update.sourceBattleIds.length &&
    logs.every((log, i) => battleIdentity(log) === update.sourceBattleIds[i] &&
      log.epoch === update.sourceEpoch && log.seed === update.sourceSeeds?.[i]) &&
    update.baseRevision === revision &&
    update.policy.revision === revision + Number(update.decision.status === 'accepted') &&
    (state.intelligence?.lastUpdate?.sourceEpoch ?? 0) < update.sourceEpoch;
}

export function advanceEpoch(prev: CampaignState, update?: IntelligenceUpdate, pendingDifficulty?: Difficulty): CampaignState {
  if (!canAdvanceEpoch(prev)) return prev;
  const reviewed = update?.sourceEpoch === prev.epoch && matchesReview(prev, prev.currentEpochLogs, update);
  const intelligence = reviewed ? commitIntelligence(prev, update) : prev.intelligence;

  return {
    ...resetEpochBoard(prev, 7919),
    epoch: prev.epoch + 1,
    // Undo snapshots only apply inside the active Epoch.
    trainingHistory: uniqueBattleRecords([...prev.trainingHistory, ...prev.currentEpochLogs])
      .map(({ sharedTacticsBefore, sharedTacticsAfter, ...record }) => record),
    intelligence,
    pendingIntelligenceEpoch: !reviewed && pendingDifficulty ? { epoch: prev.epoch, difficulty: pendingDifficulty } : undefined,
    lastGaStats: null,
    lastPsoStats: null,
  };
}

export function finishIntelligenceReview(prev: CampaignState, update: IntelligenceUpdate): CampaignState {
  const pending = prev.pendingIntelligenceEpoch;
  if (prev.screen === 'TITLE' || pending?.epoch !== update.sourceEpoch || prev.epoch !== update.sourceEpoch + 1) return prev;
  const reviewedLogs = prev.trainingHistory.filter((log) => log.epoch === update.sourceEpoch);
  if (!matchesReview(prev, reviewedLogs, update)) return prev;
  // An in-flight battle already owns its deployment. Future searches read the new policy.
  return { ...prev, intelligence: commitIntelligence(prev, update), pendingIntelligenceEpoch: undefined };
}

export function retryEpoch(prev: CampaignState): CampaignState {
  return {
    ...resetEpochBoard(prev, 3571),
    sharedTactics: prev.currentEpochLogs.find((log) => log.sharedTacticsBefore)?.sharedTacticsBefore ?? prev.sharedTactics,
    balanceStats: prev.currentEpochLogs.reduce((stats, log) => countBattle(stats, log, -1), prev.balanceStats),
    narrativeHistory: rollbackNarrative(prev, []),
    lastGaStats: null,
    lastPsoStats: null,
  };
}
