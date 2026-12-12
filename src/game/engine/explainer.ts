import { CLASS_DEFS } from './classes';
import { getClassNameForSide, getFactionForceLabel, resolveTeamAssetFaction, resolveTeamClassSide } from './factions';
import { generateHimNarrative } from './narrative';
import { makeSeedList } from './rng';
import { runBattleSimulation } from './simulator';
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
  team: Team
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
          unitName: team === 'ai' ? CLASS_DEFS[cls].aiName : CLASS_DEFS[cls].playerName,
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

export function buildBattleExplanation(params: {
  epoch: number;
  year: number;
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  playerWeights: ClassPSOProfile;
  aiWeights: ClassPSOProfile;
  previousAiWeights?: ClassPSOProfile;
  previousPlayerWeights?: ClassPSOProfile;
  playerPsoEnabled?: boolean;
  currentEpochLogs: readonly YearLog[];
  trainingHistory: readonly YearLog[];
  isOverclock: boolean;
  seed: number;
  aiValidated: boolean;
  gaStats?: GAResultPayload | null;
  psoStats?: PSOResultPayload | null;
  telemetry?: BattleTelemetrySummary | null;
  battleResult?: BattleResult | null;
  difficulty?: Difficulty;
  narrativeHistory?: NarrativeHistoryState | null;
  winner?: Team;
  isEpochFinished?: boolean;
  playerFaction?: PlayerFaction;
}): BattleExplanation {
  const {
    playerFormation,
    aiFormation,
    playerWeights,
    aiWeights,
    previousAiWeights,
    previousPlayerWeights,
    playerPsoEnabled,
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
  const playerSide = resolveTeamClassSide('player', pf);
  const aiForceLabel = getFactionForceLabel(resolveTeamAssetFaction('ai', pf));
  const playerForceLabel = getFactionForceLabel(resolveTeamAssetFaction('player', pf));

  const evalWinRate = (pForm: readonly PlacedUnit[]): number => {
    if (pForm.length === 0) return 1.0;
    const seeds = makeSeedList(params.seed + 331, 8);
    let aiWins = 0;
    for (const s of seeds) {
      const res = runBattleSimulation({
        playerFormation: pForm,
        aiFormation,
        playerWeights,
        aiWeights,
        seed: s,
        isOverclock: params.isOverclock,
        playerFaction: pf,
        recordSnapshots: false,
        recordLogs: false,
        recordTelemetry: false,
      });
      if (res.winner === 'ai') aiWins++;
    }
    return aiWins / seeds.length;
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
  const aiCounts = new Map<UnitClassId, number>();
  for (const u of aiFormation) {
    aiCounts.set(u.classId, (aiCounts.get(u.classId) ?? 0) + 1);
  }
  const deployedAiClasses = Array.from(aiCounts.keys());
  const deployedPlayerClasses = Array.from(classCounts.keys());
  const aiSummary = summarizeClasses(aiFormation, aiSide);

  const psoRan = psoStats ? psoStats.battlesSimulated > 0 : false;
  const shared = psoStats?.shared;
  const sharedAccepted = shared?.profileSource === 'searched' || shared?.profileSource === 'migrated';
  const sharedReport = shared?.profileSource === 'migrated'
    ? 'The archive recovered a prior class profile through trials from both sides.'
    : sharedAccepted ? 'Matched trials from both sides selected shared tactical preferences for this engagement.'
      : shared?.termination === 'disabled' ? 'Both armies use their assigned fixed controllers.'
        : 'The shared search retained its established tactical profile.';
  const weightChanges = psoRan && (!shared || sharedAccepted)
    ? computePsoWeightChanges(deployedAiClasses, previousAiWeights, aiWeights, aiSide)
    : [];
  const validationSamples = psoStats?.diagnostics?.ai?.validationSamples ?? psoStats?.validationSeeds ?? 0;
  const psoApplied = shared ? sharedAccepted : params.aiValidated || (psoStats?.diagnostics?.ai?.fitnessImprovement ?? 0) > 0;
  const selectionStage = gaStats?.diagnostics?.selectionStage ?? (gaStats?.candidateCount ? 'finalist' : 'fallback');
  const playerAutoTuned = shared ? shared.application.enabled && shared.application.applyTo.player : Boolean(
    psoRan &&
      (playerPsoEnabled ||
        (psoStats &&
          (psoStats.playerValidated ||
            psoStats.playerTunedFitness > 0 ||
            psoStats.playerDefaultFitness > 0)))
  );
  const playerWeightChanges = playerAutoTuned && (!shared || sharedAccepted)
    ? computePsoWeightChanges(deployedPlayerClasses, previousPlayerWeights, playerWeights, playerSide)
    : [];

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

  const pendingNote = shared ? shared.persistentValidation?.status === 'accepted'
    ? 'The shared profile passed cross-matchup validation and was archived for future Epochs.'
    : 'Future Epochs retain the validated shared incumbent.'
    : psoStats?.aiCampaignValidated
    ? 'This tactical profile passed cross-matchup trials and is eligible for Epoch policy review.'
    : isEpochFinished ? 'Won Epochs can commit their records for future policy reviews.'
      : 'Match tactics apply to this Year. Campaign revisions are reviewed at the Epoch boundary.';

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
    previousAiWeights,
    previousPlayerWeights,
    aiWeightChanges: weightChanges,
    playerWeightChanges,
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
    observed:
      totalLogs === 0
        ? 'No prior battles on record. Formation search used synthetic opponents.'
        : bestHistClass && totalLogs >= 3 && bestPct >= 65
          ? `Recorded your ${getClassNameForSide(bestHistClass, 'player', pf)} deployments across ${totalLogs} prior clashes.`
          : `Reviewed ${totalLogs} prior engagements for formation patterns.`,
    optimized: `Deployed ${aiSummary}.`,
    next: narrativeOut.strategic.nextObjective,
  };

  const enemyPsoBlock: HimIntelBlock = {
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
    optimized: shared ? sharedReport : !psoRan
      ? `${aiForceLabel} fought using its existing tactical profile.`
      : weightChanges.length > 0
        ? `Shifted ${weightChanges.length} ${aiForceLabel} ${weightChanges.length === 1 ? 'instinct' : 'instincts'} for this duel:`
        : `Kept saved ${aiForceLabel} combat instincts intact after pre-battle trials.`,
    next: narrativeOut.tactical.candidateAdjustment,
    changes: weightChanges.slice(0, 2),
  };

  const humanityPsoBlock: HimIntelBlock = shared ? {
    observed: playerAutoTuned ? 'Your army reads the shared class archive.' : 'Your army is assigned fixed combat control.',
    optimized: playerAutoTuned ? sharedReport : 'Units follow fixed targeting, movement and casting rules.',
    next: pendingNote,
  } : !psoRan
    ? {
        observed: `${playerForceLabel} engaged with standard tactical instincts.`,
        optimized: 'No automated recalibration ran for this difficulty.',
        next: 'Countermeasures engage automatically on Normal and Hard.',
      }
    : !playerAutoTuned
      ? {
          observed: 'Squad Auto-Tune is toggled off in Prep.',
          optimized: 'Your squad relied on balanced baseline priorities.',
          next: 'Enable Auto-Tune in Prep to let your squad adapt countermeasures.',
        }
      : {
          observed:
            playerWeightChanges.length > 0
              ? `Spotted openings in ${aiForceLabel} positioning and cast cadence.`
              : `Measured your squad against the incoming ${aiForceLabel} formation.`,
          optimized:
            playerWeightChanges.length > 0
              ? `Adjusted ${playerWeightChanges.length} squad counter-${playerWeightChanges.length === 1 ? 'timing' : 'timings'}:`
              : `Kept squad combat instincts steady against this ${aiForceLabel} draft.`,
          next: 'Squad Auto-Tune runs again when the next matchup is revealed.',
          changes: playerWeightChanges.slice(0, 2),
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
    enemyPso: enemyPsoBlock,
    humanityPso: humanityPsoBlock,
    telemetry: telemetryBlock,
  };

  if (history.length === 0) {
    const headline = `Epoch ${params.epoch}, Year ${params.year}: H.I.M. compiled ${aiSummary} for its opening squad.`;
    const compositionReasons = [
      selectionStage === 'fallback' ? `H.I.M. deployed a starting formation of ${aiSummary}.`
        : `H.I.M. selected ${aiSummary} after scoring it against synthetic opponents.`,
      'This match has been logged and will inform counter-evolution from the next Year onward.',
    ];
    const tacticalReasons = shared ? [sharedReport, pendingNote] : psoRan
      ? psoApplied
        ? [`Pre-battle PSO selected match weights after a paired holdout of ${validationSamples} seeds.`]
        : ['Pre-battle PSO kept the existing tactical profile.']
      : ['Units used their existing tactical profiles for this battle.'];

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
        validated: Boolean(psoStats?.aiValidated ?? params.aiValidated),
        summary: tacticalReasons[0],
        weightChanges,
        playerWeightChanges,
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
    if (learning.observedClass && (learning.historicalOpponents || learning.predictedOpponents)) {
      const name = getClassNameForSide(learning.observedClass, 'player', pf);
      compositionReasons.push(`${playerForceLabel} repeatedly fielded ${name}. H.I.M. tested ${learning.historicalOpponents} observed and ${learning.predictedOpponents} projected deployments.`);
      if (learning.observedClass === 'barbarian') {
        compositionReasons.push('Next objective is to disrupt clustered engagements with area control and defensive spacing.');
      } else if (learning.observedClass === 'assassin') {
        compositionReasons.push('Next objective is to protect the backline and limit follow-up executions.');
      }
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

  const tacticalReasons: string[] = [];
  if (shared) {
    tacticalReasons.push(sharedReport, pendingNote);
  } else if (!psoRan) {
    tacticalReasons.push('Units used their existing tactical profiles for this battle.');
  } else if (!psoApplied) {
    tacticalReasons.push('Pre-battle PSO kept the existing tactical profile.');
  } else {
    for (const cls of deployedAiClasses) {
      const w = aiWeights[cls];
      const name = getClassNameForSide(cls, 'ai', pf);
      if (cls === 'archer' || cls === 'mage') {
        const kite = w.d_kite ?? 0.5;
        if (kite >= 0.65) {
          tacticalReasons.push(`${name} used a longer preferred ranged distance (d_kite ${kite.toFixed(2)}).`);
        } else if (kite <= 0.35) {
          tacticalReasons.push(`${name} used a shorter preferred ranged distance (d_kite ${kite.toFixed(2)}).`);
        }
      }
      const targeting = w.w_execute ?? w.w_effectiveDamage ?? w.w_splash ?? w.w_cluster ?? w.w_allyProtection ?? 0.5;
      if (targeting >= 0.68) {
        tacticalReasons.push(`${name} emphasized class targeting priority (${targeting.toFixed(2)}).`);
      }
      const cast = w.p_shield ?? w.p_cleave ?? w.p_shadowSlash ?? w.p_volley ?? w.p_freeze ?? 0.5;
      if (cast >= 0.68) {
        tacticalReasons.push(`${name} held ${CLASS_DEFS[cls].superName[aiSide]} for higher utility (${cast.toFixed(2)} threshold).`);
      }
    }
    if (tacticalReasons.length === 0) {
      tacticalReasons.push(`PSO selected the battle profile after a paired holdout of ${validationSamples} seeds.`);
    }
  }

  const gaSummary = gaStats
    ? `Searched ${gaStats.uniqueFormationsEvaluated} distinct formations over ${gaStats.generationsRun} completed generations.`
    : `Deployed ${aiSummary}.`;

  const psoSummary = shared ? sharedReport : !psoRan
    ? `${aiForceLabel} fought using its existing tactical profile.`
    : psoApplied
      ? `Selected match weights on ${validationSamples} matched seeds with ${weightChanges.length} parameter changes.`
      : `Evaluated ${psoStats?.battlesSimulated ?? 0} swarm trials and kept the existing tactical profile.`;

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
      validated: Boolean(psoStats?.aiValidated ?? params.aiValidated),
      summary: psoSummary,
      weightChanges,
      playerWeightChanges,
      postBattleObservations,
      pendingNote,
    },
    himReport,
  };
}
