import { CLASS_DEFS } from './classes';
import { getClassNameForSide, getFactionForceLabel, resolveTeamAssetFaction, resolveTeamClassSide } from './factions';
import { generateHimNarrative } from './narrative';
import { makeSeedList } from './rng';
import { runHeadlessBattleBatch } from './framework/combat';
import { runBattleBatchInWorker } from './aiWorkerClient';
import {
  AblationImpact,
  BattleExplanation,
  BattleResult,
  BattleTelemetrySummary,
  ClassPSOProfile,
  Difficulty,
  GAResultPayload,
  HimIntelBlock,
  NarrativeHistoryState,
  PlacedUnit,
  PlayerFaction,
  PSOResultPayload,
  PSOWeights,
  PsoWeightChange,
  Team,
  UnitClassId,
  YearLog,
} from './types';

const PSO_PARAM_META: Record<
  UnitClassId,
  Array<{ key: keyof PSOWeights; label: string }>
> = {
  knight: [
    { key: 'w_allyProtection', label: 'Ally Protection' },
    { key: 'w_engagement', label: 'Frontline' },
    { key: 'p_shield', label: 'Shield Hold' },
  ],
  barbarian: [
    { key: 'w_cluster', label: 'Cluster Focus' },
    { key: 'w_nearest', label: 'Close Focus' },
    { key: 'p_cleave', label: 'Cleave Hold' },
    { key: 'w_assistance', label: 'Backline Assistance' },
  ],
  assassin: [
    { key: 'w_execute', label: 'Execute' },
    { key: 'w_backline', label: 'Backline Dive' },
    { key: 'p_shadowSlash', label: 'Shadow Slash' },
    { key: 'w_assistance', label: 'Backline Assistance' },
  ],
  archer: [
    { key: 'w_effectiveDamage', label: 'Target DPS' },
    { key: 'd_kite', label: 'Kite Range' },
    { key: 'p_volley', label: 'Volley Hold' },
    { key: 'w_assistance', label: 'Backline Assistance' },
  ],
  mage: [
    { key: 'w_splash', label: 'Splash Focus' },
    { key: 'd_kite', label: 'Kite Range' },
    { key: 'p_freeze', label: 'Freeze Hold' },
    { key: 'w_assistance', label: 'Backline Assistance' },
  ],
};

function computePsoWeightChanges(
  deployedClasses: UnitClassId[],
  previousWeights: ClassPSOProfile | undefined,
  currentWeights: ClassPSOProfile,
): PsoWeightChange[] {
  if (!previousWeights) return [];
  const changes: PsoWeightChange[] = [];
  for (const cls of deployedClasses) {
    const prevUnit = previousWeights[cls];
    const currUnit = currentWeights[cls];
    if (!prevUnit || !currUnit) continue;
    for (const { key, label } of PSO_PARAM_META[cls]) {
      const prevVal = prevUnit[key] ?? 0.5;
      const currVal = currUnit[key] ?? 0.5;
      const delta = +(currVal - prevVal).toFixed(3);
      if (Math.abs(delta) >= 0.015) {
        changes.push({
          classId: cls,
          unitName: CLASS_DEFS[cls].playerName,
          paramKey: key,
          label,
          previous: +prevVal.toFixed(2),
          current: +currVal.toFixed(2),
          delta,
        });
      }
    }
  }
  changes.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.unitName.localeCompare(b.unitName));
  return changes;
}

function summarizeClasses(formation: readonly PlacedUnit[], side: Team): string {
  const counts = new Map<UnitClassId, number>();
  for (const u of formation) {
    counts.set(u.classId, (counts.get(u.classId) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([cls, n]) => `${n}x ${side === 'ai' ? CLASS_DEFS[cls].aiName : CLASS_DEFS[cls].playerName}`)
    .join(', ');
}

type ExplanationInputs = {
  epoch: number;
  year: number;
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  playerWeights: ClassPSOProfile;
  aiWeights: ClassPSOProfile;
  incumbentProfile?: ClassPSOProfile;
  incumbentRevision?: number;
  currentEpochLogs: readonly YearLog[];
  trainingHistory: readonly YearLog[];
  isOverclock: boolean;
  seed: number;
  gaStats?: GAResultPayload | null;
  psoStats?: PSOResultPayload | null;
  telemetry?: BattleTelemetrySummary | null;
  battleResult?: BattleResult | null;
  difficulty?: Difficulty;
  narrativeHistory?: NarrativeHistoryState | null;
  winner?: Team;
  isEpochFinished?: boolean;
  playerFaction?: PlayerFaction;
};

function explanationTrials(params: ExplanationInputs, playerFormation: readonly PlacedUnit[]) {
  return makeSeedList(params.seed + 331, 8).map(seed => ({
    playerFormation, aiFormation: params.aiFormation, playerWeights: params.playerWeights, aiWeights: params.aiWeights,
    seed, isOverclock: params.isOverclock, playerFaction: params.playerFaction ?? params.battleResult?.playerFaction,
    recordSnapshots: false, recordLogs: false, recordTelemetry: false,
  }));
}

export async function buildBattleExplanationInWorker(params: ExplanationInputs): Promise<BattleExplanation> {
  const formations = [params.playerFormation, ...Array.from(new Set(params.playerFormation.map(unit => unit.classId)), classId =>
    params.playerFormation.filter(unit => unit.classId !== classId))].filter(formation => formation.length > 0);
  const groups = formations.map(formation => explanationTrials(params, formation));
  const results = groups.length ? await runBattleBatchInWorker(groups.flat()) : [];
  const rates = new Map<string, number>();
  let offset = 0;
  for (const [index, trials] of groups.entries()) {
    const wins = results.slice(offset, offset + trials.length).filter(result => result.winner === 'ai').length;
    rates.set(JSON.stringify(formations[index].map(unit => unit.id)), wins / trials.length);
    offset += trials.length;
  }
  return buildBattleExplanation(params, formation => rates.get(JSON.stringify(formation.map(unit => unit.id))) ?? 1);
}

export function buildBattleExplanation(params: ExplanationInputs,
  measured?: (formation: readonly PlacedUnit[]) => number): BattleExplanation {
  const {
    playerFormation,
    aiFormation,
    playerWeights,
    aiWeights,
    incumbentProfile,
    currentEpochLogs,
    trainingHistory,
    gaStats,
    psoStats,
    telemetry,
    battleResult,
    difficulty,
    narrativeHistory,
    winner,
    isEpochFinished,
  } = params;
  const pf: PlayerFaction = params.playerFaction ?? battleResult?.playerFaction ?? 'magic';
  const aiSide = resolveTeamClassSide('ai', pf);
  const aiForceLabel = getFactionForceLabel(resolveTeamAssetFaction('ai', pf));
  const playerForceLabel = getFactionForceLabel(resolveTeamAssetFaction('player', pf));

  const evalWinRate = (pForm: readonly PlacedUnit[]): number => {
    if (pForm.length === 0) return 1.0;
    if (measured) return measured(pForm);
    const results = runHeadlessBattleBatch(explanationTrials(params, pForm));
    return results.filter(result => result.winner === 'ai').length / results.length;
  };

  const baseAiWinRate = evalWinRate(playerFormation);
  const classCounts = new Map<UnitClassId, number>();
  for (const u of playerFormation) {
    classCounts.set(u.classId, (classCounts.get(u.classId) ?? 0) + 1);
  }

  const ablations: AblationImpact[] = [];
  for (const [cls, count] of classCounts.entries()) {
    const ablated = playerFormation.filter((u) => u.classId !== cls);
    const ablatedAiWinRate = ablated.length === 0 ? 1.0 : evalWinRate(ablated);
    ablations.push({
      classId: cls,
      count,
      baseAiWinRate,
      ablatedAiWinRate,
      deltaWinRate: +(ablatedAiWinRate - baseAiWinRate).toFixed(3),
    });
  }
  ablations.sort((a, b) => b.deltaWinRate - a.deltaWinRate);

  const history = [...trainingHistory, ...currentEpochLogs];
  const aiSummary = summarizeClasses(aiFormation, aiSide);

  const psoRan = psoStats ? psoStats.battlesSimulated > 0 : false;
  const shared = psoStats?.shared;
  const migrated = shared?.profileSource === 'migrated' && shared.migrationValidation?.status === 'accepted';
  const sharedAccepted = shared?.termination !== 'cancelled' &&
    (migrated || (shared?.profileSource === 'searched' && shared.matchValidation?.status === 'accepted'));
  const sharedReport = sharedAccepted && migrated
    ? 'The archive recovered a prior class profile through trials from both sides.'
    : sharedAccepted ? 'Matched trials from both sides selected shared tactical preferences for this engagement.'
      : shared?.termination === 'disabled' ? 'Both armies use their assigned fixed controllers.'
        : shared && !shared.advancedSwarmIterations && shared.initialEvaluations
          ? 'Only the opening trials finished. The shared incumbent remains in use.'
        : shared ? 'The shared search retained the incumbent profile.' : 'Units used their assigned combat controllers.';
  const weightChanges = sharedAccepted && psoStats
    ? computePsoWeightChanges(psoStats.shared.activeClasses, incumbentProfile, psoStats.sharedProfile)
    : [];
  const selectionStage = gaStats?.diagnostics?.selectionStage ?? (gaStats?.candidateCount ? 'finalist' : 'fallback');
  const applicationNote = shared?.application.enabled && shared.application.applyTo.player
    ? 'Your army used the shared class profile.'
    : battleResult?.combatPolicy?.controllers.player === 'basic'
      ? 'Your army used fixed combat control.' : undefined;

  const postBattleObservations: string[] = [];

  if (telemetry) {
    const aiTeam = telemetry.teams.ai;
    const plTeam = telemetry.teams.player;
    postBattleObservations.push(
      `${aiForceLabel} cast ${aiTeam.supersCast} super${aiTeam.supersCast === 1 ? '' : 's'} and dealt ${Math.round(aiTeam.actualDamageDealt)} HP damage vs ${playerForceLabel}'s ${Math.round(plTeam.actualDamageDealt)}.`
    );
    if (aiTeam.ccInflictedMs > 0 || aiTeam.shieldAbsorbed > 0) {
      const parts: string[] = [];
      if (aiTeam.shieldAbsorbed > 0) parts.push(`${Math.round(aiTeam.shieldAbsorbed)} shield absorbed`);
      if (aiTeam.ccInflictedMs > 0) parts.push(`${(aiTeam.ccInflictedMs / 1000).toFixed(1)}s CC applied`);
      postBattleObservations.push(`Observed AI defensive/control output: ${parts.join(', ')}.`);
    }
    if (telemetry.enteredSuddenDeath) {
      postBattleObservations.push(
        `Match entered Sudden Death for ${(telemetry.suddenDeathDurationMs / 1000).toFixed(1)}s (${Math.round(aiTeam.suddenDeathDamageTaken + plTeam.suddenDeathDamageTaken)} Overclock HP drained).`
      );
    }
  }

  const pendingNote = shared?.termination === 'cancelled' ? 'Search cancelled. No tactical changes were saved.'
    : shared?.persistentValidation?.status === 'accepted'
    ? 'The new shared incumbent passed validation across multiple matchups.'
    : shared?.contextualProfileAccepted ? 'A specialist passed paired trials for similar deployments. The general profile stays in use.'
    : shared?.migrationValidation?.status === 'accepted' ? 'A previous shared profile passed migration trials.'
    : shared?.persistentValidation?.status === 'retained' ? 'The challenger failed cross-matchup validation. The shared incumbent stays in use.'
    : shared?.persistentValidation?.status === 'deadline' ? 'Cross-matchup testing stopped before a decision.'
    : shared?.matchValidation?.status === 'retained' ? 'The tactical challenger failed the battle comparison.'
    : sharedAccepted ? 'The battle profile passed its match trials. No new general profile was retained.'
    : 'This battle produced no new validated tactical profile.';
  const tacticalReasons = [sharedReport, pendingNote];
  if (params.incumbentRevision && shared?.initialEvaluations) {
    tacticalReasons.push(`The swarm started from validated shared profile ${params.incumbentRevision}.`);
  }
  if (shared?.warmAlternatives) tacticalReasons.push('The swarm tested a saved tactical alternative for a similar deployment.');
  const tacticalSummary = tacticalReasons.join(' ');
  if (applicationNote) tacticalReasons.push(applicationNote);

  const totalLogs = history.length;
  let bestHistClass: UnitClassId | null = null;
  let bestPct = 0;
  if (totalLogs > 0) {
    for (const cls of ['knight', 'archer', 'mage', 'barbarian', 'assassin'] as UnitClassId[]) {
      const yearsWith = history.filter((l) => l.playerFormation.some((u) => u.classId === cls)).length;
      const pct = Math.round((yearsWith / totalLogs) * 100);
      if (pct > bestPct) {
        bestPct = pct;
        bestHistClass = cls;
      }
    }
  }

  const resolvedWinner: Team = winner ?? battleResult?.winner ?? 'ai';
  const narrativeOut = generateHimNarrative({
    epoch: params.epoch,
    year: params.year,
    seed: params.seed,
    difficulty,
    winner: resolvedWinner,
    isEpochFinished,
    playerFormation,
    aiFormation,
    playerWeights,
    aiWeights,
    currentEpochLogs,
    trainingHistory,
    ablations,
    battleResult,
    telemetry: telemetry ?? battleResult?.telemetry ?? null,
    gaStats,
    psoStats,
    narrativeHistory,
  });

  const himQuote = narrativeOut.quote;
  const himQuoteCompact = narrativeOut.compactQuote;
  const himPersonalityStage = narrativeOut.personality.stage;
  const himQuoteId = narrativeOut.quoteId;

  const trials = gaStats?.intelligence;
  const observed = trials && (trials.historicalOpponents || trials.predictedOpponents)
    ? `Tested ${trials.historicalOpponents} observed deployments and ${trials.predictedOpponents} projections.`
    : gaStats?.battlesSimulated ? 'Formation trials used synthetic opponents.'
      : 'No completed opponent trials on record.';
  const gaBlock: HimIntelBlock = {
    narrative: narrativeOut.strategic.statement,
    compactNarrative: narrativeOut.strategic.compactStatement,
    primaryLabel: narrativeOut.strategic.observationLabel,
    primaryValue: narrativeOut.strategic.observationTitle,
    secondaryLabel: narrativeOut.strategic.objectiveLabel,
    secondaryValue: narrativeOut.strategic.nextObjective,
    observationId: narrativeOut.strategic.id,
    templateId: narrativeOut.strategic.templateId,
    responseStatus: narrativeOut.strategic.responseStatus,
    relatedClass: narrativeOut.strategic.primaryClass,
    confidence: narrativeOut.strategic.confidence,
    observed,
    optimized: gaStats?.diagnostics?.historicalStarts
      ? `Tested ${gaStats.diagnostics.historicalStarts} archive starts and deployed ${aiSummary}.`
      : `Deployed ${aiSummary}.`,
    next: narrativeOut.strategic.nextObjective,
  };

  const sharedPsoBlock: HimIntelBlock = {
    narrative: narrativeOut.tactical.statement,
    compactNarrative: narrativeOut.tactical.compactStatement,
    primaryLabel: narrativeOut.tactical.observationLabel,
    primaryValue: narrativeOut.tactical.observationTitle,
    secondaryLabel: narrativeOut.tactical.adjustmentLabel,
    secondaryValue: narrativeOut.tactical.candidateAdjustment,
    observationId: narrativeOut.tactical.id,
    templateId: narrativeOut.tactical.templateId,
    responseStatus: narrativeOut.tactical.responseStatus,
    relatedClass: narrativeOut.tactical.relevantClass,
    relatedParams: narrativeOut.tactical.relatedParams,
    confidence: narrativeOut.tactical.confidence,
    observed: narrativeOut.tactical.observationTitle,
    optimized: tacticalSummary,
    next: narrativeOut.tactical.candidateAdjustment,
    changes: weightChanges.slice(0, 2),
  };

  const telemetryBlock: HimIntelBlock = telemetry
    ? {
        observed: `${aiForceLabel} dealt ${Math.round(telemetry.teams.ai.actualDamageDealt)} dmg, cast ${telemetry.teams.ai.supersCast} super${telemetry.teams.ai.supersCast === 1 ? '' : 's'}, ${telemetry.teams.ai.survivingUnits}/${telemetry.teams.ai.unitCount} survived.`,
        optimized:
          telemetry.teams.ai.shieldAbsorbed > 0 || telemetry.teams.ai.ccInflictedMs > 0
            ? `Absorbed ${Math.round(telemetry.teams.ai.shieldAbsorbed)} via shields; ${(telemetry.teams.ai.ccInflictedMs / 1000).toFixed(1)}s control applied.`
            : telemetry.enteredSuddenDeath
              ? `Sustained ${(telemetry.suddenDeathDurationMs / 1000).toFixed(1)}s inside Overclock attrition.`
              : `Secured ${telemetry.teams.ai.kills} clean combat elimination${telemetry.teams.ai.kills === 1 ? '' : 's'}.`,
        next: telemetry.enteredSuddenDeath
          ? 'Evaluating higher burst finishers to prevent Overclock stalls.'
          : `Weighing ${aiForceLabel} survival margin against raw damage next Year.`,
      }
    : {
        observed: `${aiFormation.length} ${aiForceLabel} unit${aiFormation.length === 1 ? '' : 's'} deployed in this clash.`,
        optimized: 'Archived combat outcome telemetry recorded.',
        next: 'Full combat telemetry updates on live engagements.',
      };

  const himReport = {
    ga: gaBlock,
    sharedPso: sharedPsoBlock,
    telemetry: telemetryBlock,
  };

  if (history.length === 0) {
    const headline = `Epoch ${params.epoch}, Year ${params.year}: H.I.M. compiled ${aiSummary} for its opening squad.`;
    const compositionReasons = [
      selectionStage === 'fallback' ? `H.I.M. deployed a starting formation of ${aiSummary}.`
        : `H.I.M. selected ${aiSummary} after scoring it against synthetic opponents.`,
      'This battle adds an observation for future searches.',
    ];

    return {
      headline,
      compositionReasons,
      tacticalReasons,
      ablations,
      himQuote,
      himQuoteCompact,
      himPersonalityStage,
      himQuoteId,
      updatedNarrativeHistory: narrativeOut.updatedHistory,
      gaInsights: {
        summary: `H.I.M. fielded ${aiSummary} without prior player match history.`,
        findings: compositionReasons,
      },
      psoInsights: {
        ran: psoRan,
        validated: sharedAccepted,
        summary: tacticalReasons[0],
        weightChanges,
        postBattleObservations,
        pendingNote,
      },
      himReport,
    };
  }

  const compositionReasons: string[] = [];
  const safeTotalLogs = Math.max(1, totalLogs);

  const learning = gaStats?.intelligence;
  if (learning && gaStats) {
    const source = learning.source === 'elite' ? 'reused a validated archive formation'
      : learning.source === 'pattern' ? 'adapted a validated deployment pattern'
        : 'selected a formation from the current search';
    if (gaStats.diagnostics?.historicalStarts) {
      compositionReasons.push(`H.I.M. tested ${gaStats.diagnostics.historicalStarts} starting deployments from strategic memory.`);
    }
    if (learning.observedClass && (learning.historicalOpponents || learning.predictedOpponents)) {
      const name = getClassNameForSide(learning.observedClass, 'player', pf);
      compositionReasons.push(`${playerForceLabel} favored ${name} in the observations. H.I.M. tested ${learning.historicalOpponents} observed and ${learning.predictedOpponents} projected deployments.`);
    }
    if (gaStats.diagnostics?.tacticsChanged) {
      compositionReasons.push('Deployment trials used the prior shared profile. Tactical changes came after deployment.');
    }
    compositionReasons.push(selectionStage === 'finalist' ? `H.I.M. ${source} after finalist trials.`
      : selectionStage === 'fallback' ? 'H.I.M. used a legal starting formation.'
        : `H.I.M. selected the strongest scored candidate from its ${selectionStage === 'screen' ? 'opening screen' : 'refinement trials'}.`);
  } else if (bestHistClass) {
    compositionReasons.push(
      `Across ${safeTotalLogs} recorded match${safeTotalLogs === 1 ? '' : 'es'}, you fielded ${getClassNameForSide(bestHistClass, 'player', pf)} in ${bestPct}% of logs.`
    );
  } else {
    compositionReasons.push(`H.I.M. deployed ${aiSummary}.`);
  }

  if (ablations.length > 0) {
    const topThreat = ablations[0];
    const threatName = getClassNameForSide(topThreat.classId, 'player', pf);
    const deltaPp = Math.round(topThreat.deltaWinRate * 100);
    if (deltaPp > 0) {
      compositionReasons.push(
        `Counterfactual sim (8 seeds): removing your ${threatName} shifts simulated AI win rate by +${deltaPp} pp.`
      );
    } else if (deltaPp < 0) {
      compositionReasons.push(
        `Counterfactual sim (8 seeds): removing your ${threatName} shifts simulated AI win rate by ${deltaPp} pp.`
      );
    } else {
      compositionReasons.push(
        `Counterfactual sim (8 seeds): your ${threatName} showed neutral 0 pp win-rate swing on these seeds.`
      );
    }
  }


  const gaSummary = gaStats
    ? `Searched ${gaStats.uniqueFormationsEvaluated} distinct formations over ${gaStats.generationsRun} completed generations.`
    : `Deployed ${aiSummary}.`;


  return {
    headline: `H.I.M. fielded ${aiSummary}`,
    compositionReasons,
    tacticalReasons,
    ablations,
    himQuote,
    himQuoteCompact,
    himPersonalityStage,
    himQuoteId,
    updatedNarrativeHistory: narrativeOut.updatedHistory,
    gaInsights: {
      summary: gaSummary,
      findings: compositionReasons,
    },
    psoInsights: {
      ran: psoRan,
      validated: sharedAccepted,
      summary: sharedReport,
      weightChanges,
      postBattleObservations,
      pendingNote,
    },
    himReport,
  };
}
