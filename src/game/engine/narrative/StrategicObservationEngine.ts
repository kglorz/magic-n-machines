import { computeNoveltyScore, evaluateThreatContinuity } from './NarrativeHistory';
import {
  clamp01,
  isAblationAvailable,
  isTelemetryAvailable,
  makeEvidenceRef,
  meetsConfidenceGate,
} from './ObservationEvidenceEvaluator';
import { pickStrategicTemplate } from './StrategicNarrativeTemplates';
import type {
  BattleObservationReport,
  EvidenceRef,
  PersonalityProfile,
  StrategicObservationCandidate,
  StrategicObservationId,
} from './types';
import type { NarrativeHistoryState, UnitClassId } from '../types';

export function buildStrategicFallbackCandidate(
  report: BattleObservationReport,
  personality: PersonalityProfile
): StrategicObservationCandidate {
  const tmpl = pickStrategicTemplate({
    category: 'strategic_baseline_record',
    stage: personality.stage,
    winner: report.winner,
    evidenceKeys: new Set(['formation_recorded']),
    seed: report.year + report.epoch,
  });
  return {
    id: 'strategic_baseline_record',
    ruleId: 'STRAT_RULE_BASELINE_FALLBACK',
    conceptKey: 'baseline_record',
    requiredEvidence: ['playerComposition'],
    evidenceRefs: [
      makeEvidenceRef(
        'formation_recorded',
        'formation',
        `Recorded ${report.playerUnitCount} player units against ${report.aiUnitCount} Machine units.`,
        report.playerUnitCount > 0 ? 'available' : 'partial'
      ),
    ],
    confidence: 0.6,
    impact: 0.35,
    relevance: 0.4,
    novelty: 0.5,
    observationLabel: tmpl.observationLabel,
    observationTitle: tmpl.observationTitle,
    objectiveLabel: 'Next objective',
    nextObjective: report.isEpochFinished
      ? 'Archive matchup for next Epoch'
      : tmpl.proposedResponse,
    responseStatus: tmpl.responseStatus,
    patternStatus: 'none',
    templateId: tmpl.templateId,
    statement: tmpl.statement,
    compactStatement: tmpl.compactStatement,
  };
}

export function evaluateStrategicObservations(
  report: BattleObservationReport,
  history: NarrativeHistoryState,
  personality: PersonalityProfile
): StrategicObservationCandidate[] {
  const candidates: StrategicObservationCandidate[] = [];
  const telAvail = isTelemetryAvailable(report);
  const ablAvail = isAblationAvailable(report);
  const totalPlDamage = Math.max(1, report.playerCombat.damageDealt);
  const totalPlTaken = Math.max(1, report.playerCombat.damageTaken);

  const ablationMap = new Map<UnitClassId, number>();
  for (const ab of report.gaContext.ablations) {
    ablationMap.set(ab.classId, ab.deltaWinRate);
  }

  const deployedThreatClasses = (
    Object.keys(report.playerComposition.counts) as UnitClassId[]
  ).filter((c) => report.playerComposition.counts[c] > 0);
  const continuity = evaluateThreatContinuity(deployedThreatClasses, history);

  const finalizeCandidate = (
    id: StrategicObservationId,
    ruleId: string,
    conceptKey: string,
    requiredEvidence: string[],
    evidenceRefs: EvidenceRef[],
    rawConfidence: number,
    rawImpact: number,
    rawRelevance: number,
    opts: {
      primaryClass?: UnitClassId;
      evidenceKeys: string[];
      overrideObjective?: string;
    }
  ) => {
    const confidence = clamp01(rawConfidence);
    if (!meetsConfidenceGate(confidence, evidenceRefs)) return;

    const patternStatus = opts.primaryClass
      ? continuity.statusForClass(opts.primaryClass)
      : continuity.resolvedThreats.length > 0 && report.historyContext.isMajorStrategyShift
        ? 'resolved'
        : 'none';

    const keys = new Set(opts.evidenceKeys);
    if (patternStatus === 'persistent') keys.add('persistent_threat');
    if (patternStatus === 'resolved') keys.add('resolved_threat');

    const tmpl = pickStrategicTemplate({
      category: id,
      stage: personality.stage,
      winner: report.winner,
      patternStatus:
        patternStatus === 'persistent'
          ? 'persistent'
          : patternStatus === 'resolved'
            ? 'resolved'
            : undefined,
      evidenceKeys: keys,
      seed: report.epoch * 31 + report.year * 7 + id.length,
    });

    const nextObjective = report.isEpochFinished
      ? 'Archive matchup for next Epoch'
      : opts.overrideObjective ?? tmpl.proposedResponse;

    candidates.push({
      id,
      ruleId,
      conceptKey,
      requiredEvidence,
      evidenceRefs,
      confidence,
      impact: clamp01(rawImpact),
      relevance: clamp01(rawRelevance),
      novelty: computeNoveltyScore(id, history.recentStrategicIds),
      primaryClass: opts.primaryClass,
      observationLabel: tmpl.observationLabel,
      observationTitle: tmpl.observationTitle,
      objectiveLabel: 'Next objective',
      nextObjective,
      responseStatus: tmpl.responseStatus,
      patternStatus,
      templateId: tmpl.templateId,
      statement: tmpl.statement,
      compactStatement: tmpl.compactStatement,
    });
  };

  // 1. frontline_durability
  if (report.playerComposition.counts.knight > 0) {
    const knightStats = report.playerCombat.byClass.knight;
    const knightAbl = ablationMap.get('knight') ?? 0;
    const takenShare = knightStats.damageTaken / totalPlTaken;
    const strongAbsorption =
      telAvail &&
      (knightStats.shieldAbsorbed >= 30 ||
        knightStats.allyProtectionValue >= 20 ||
        takenShare >= 0.32);
    const strongControl =
      telAvail &&
      (knightStats.tauntAffectedEnemies >= 2 ||
        knightStats.tauntRedirects >= 2 ||
        (knightStats.tauntActivations >= 1 && knightStats.allyProtectionValue >= 15));
    const strongReflection =
      telAvail &&
      knightStats.retaliationImpacts >= 1 &&
      (knightStats.reflectedHpDamageDealt >= 15 || knightStats.reflectedKills >= 1) &&
      (report.aiComposition.counts.archer > 0 || report.aiComposition.counts.mage > 0);
    const strongAbl = ablAvail && knightAbl >= 0.08;
    const knightCount = report.playerComposition.counts.knight;

    if (
      strongAbsorption ||
      strongControl ||
      strongReflection ||
      strongAbl ||
      (knightCount >= 2 && knightStats.survivors > 0) ||
      (report.playerWon && knightStats.survivors > 0 && takenShare >= 0.25)
    ) {
      const refs: EvidenceRef[] = [
        makeEvidenceRef('knight_count', 'formation', `${knightCount} Knights deployed`, 'available'),
      ];
      if (telAvail) {
        refs.push(
          makeEvidenceRef(
            strongReflection ? 'knight_reflection' : 'knight_defense',
            'combat_telemetry',
            strongReflection
              ? 'Knight reactive shields reflected Machine ranged fire onto attacking units'
              : strongControl
                ? 'Expanded Knight taunt control and frontline protection recorded'
                : 'Shield absorbed / damage absorbed / protection recorded',
            'available'
          )
        );
      }
      if (strongAbl) {
        refs.push(
          makeEvidenceRef('knight_ablation', 'ga_ablation', `Knight removal shifts simulated AI outcome`, 'available')
        );
      }
      const conf =
        0.58 +
        (strongAbsorption ? 0.18 : 0) +
        (strongControl ? 0.16 : 0) +
        (strongReflection ? 0.2 : 0) +
        (strongAbl ? 0.14 : 0) +
        (knightCount >= 2 ? 0.08 : 0);
      const imp =
        0.5 +
        (report.playerWon ? 0.2 : 0.05) +
        Math.min(
          0.25,
          Math.max(takenShare * 0.4, knightAbl, strongControl ? 0.16 : 0, strongReflection ? 0.22 : 0)
        );
      const evidenceKeys = ['knight_core'];
      if (strongControl) evidenceKeys.push('knight_control');
      if (strongReflection) evidenceKeys.push('knight_reflection');
      finalizeCandidate(
        'frontline_durability',
        strongReflection ? 'STRAT_RULE_REACTIVE_FRONTLINE' : 'STRAT_RULE_FRONTLINE_DURABILITY',
        'frontline_defense',
        ['playerFormation.knight', 'combat_or_ablation_defense'],
        refs,
        conf,
        imp,
        report.playerWon ? 0.88 : 0.68,
        { primaryClass: 'knight', evidenceKeys }
      );
    }
  }

  // 2. backline_dominance
  if (report.playerComposition.counts.archer > 0) {
    const arch = report.playerCombat.byClass.archer;
    const archAbl = ablationMap.get('archer') ?? 0;
    const dmgShare = arch.damageDealt / totalPlDamage;
    const strongDps = dmgShare >= 0.34 || arch.kills >= 2;
    const strongAbl = ablAvail && archAbl >= 0.08;
    if (strongDps || strongAbl) {
      const refs: EvidenceRef[] = [
        makeEvidenceRef('archer_count', 'formation', `${arch.count} Archers deployed`, 'available'),
        makeEvidenceRef(
          'archer_damage',
          telAvail ? 'combat_telemetry' : 'battle_result',
          `Archer damage share & eliminations`,
          report.availability.battleResult === 'available' || telAvail ? 'available' : 'partial'
        ),
      ];
      if (strongAbl) {
        refs.push(makeEvidenceRef('archer_ablation', 'ga_ablation', 'Archer ablation impact', 'available'));
      }
      finalizeCandidate(
        'backline_dominance',
        'STRAT_RULE_BACKLINE_DOMINANCE',
        'ranged_firepower',
        ['playerFormation.archer', 'damageShare_or_ablation'],
        refs,
        0.6 + (strongDps ? 0.2 : 0) + (strongAbl ? 0.15 : 0),
        0.54 + Math.min(0.28, dmgShare * 0.45) + (report.playerWon ? 0.16 : 0),
        report.playerWon ? 0.86 : 0.72,
        { primaryClass: 'archer', evidenceKeys: ['archer_core'] }
      );
    }
  }

  // 3. assassin_threats
  if (report.playerComposition.counts.assassin > 0) {
    const assn = report.playerCombat.byClass.assassin;
    const assnAbl = ablationMap.get('assassin') ?? 0;
    const dmgShare = assn.damageDealt / totalPlDamage;
    const backlineInfiltration =
      telAvail &&
      (assn.accessedBacklineCount >= 1 ||
        assn.superKills >= 1 ||
        (assn.invisibleHexesMoved >= 2 && assn.kills >= 1));
    const chainStealth =
      telAvail && assn.killStealthActivations >= 1 && assn.kills >= 2;
    const backlineDisruption =
      assn.kills >= 1 ||
      dmgShare >= 0.28 ||
      backlineInfiltration ||
      (ablAvail && assnAbl >= 0.08);
    if (backlineDisruption) {
      const refs: EvidenceRef[] = [
        makeEvidenceRef('assassin_count', 'formation', `${assn.count} Assassins deployed`, 'available'),
        makeEvidenceRef(
          'assassin_impact',
          telAvail ? 'combat_telemetry' : 'battle_result',
          backlineInfiltration
            ? 'Assassin stealth infiltration and weakened-target execution recorded'
            : 'Assassin eliminations or burst share',
          telAvail || report.availability.battleResult === 'available' ? 'available' : 'partial'
        ),
      ];
      if (ablAvail && assnAbl > 0.02) {
        refs.push(makeEvidenceRef('assassin_ablation', 'ga_ablation', 'Assassin counterfactual threat', 'available'));
      }
      const evidenceKeys = ['assassin_core'];
      if (backlineInfiltration) evidenceKeys.push('assassin_infiltration');
      if (chainStealth) evidenceKeys.push('assassin_chain_stealth');
      finalizeCandidate(
        'assassin_threats',
        'STRAT_RULE_ASSASSIN_THREATS',
        'backline_infiltration',
        ['playerFormation.assassin', 'kills_or_damage_or_ablation'],
        refs,
        0.6 +
          (assn.kills >= 2 ? 0.2 : 0.1) +
          (backlineInfiltration ? 0.1 : 0) +
          (assnAbl >= 0.08 ? 0.12 : 0),
        0.52 +
          Math.min(0.28, assn.kills * 0.08 + dmgShare * 0.28 + (chainStealth ? 0.08 : 0)) +
          (report.playerWon ? 0.15 : 0),
        0.82,
        { primaryClass: 'assassin', evidenceKeys }
      );
    }
  }

  // 4. sustained_melee_pressure
  if (report.playerComposition.counts.barbarian > 0) {
    const barb = report.playerCombat.byClass.barbarian;
    const barbAbl = ablationMap.get('barbarian') ?? 0;
    const dmgShare = barb.damageDealt / totalPlDamage;
    const pressure =
      dmgShare >= 0.3 ||
      (telAvail && barb.healingDone >= 20) ||
      (ablAvail && barbAbl >= 0.08) ||
      (barb.count >= 2 && report.playerWon);
    if (pressure) {
      const refs: EvidenceRef[] = [
        makeEvidenceRef('barbarian_count', 'formation', `${barb.count} Barbarians deployed`, 'available'),
        makeEvidenceRef(
          'barbarian_brawl',
          telAvail ? 'combat_telemetry' : 'battle_result',
          'Melee damage & self-sustain output',
          telAvail || report.availability.battleResult === 'available' ? 'available' : 'partial'
        ),
      ];
      finalizeCandidate(
        'sustained_melee_pressure',
        'STRAT_RULE_SUSTAINED_MELEE',
        'melee_brawl',
        ['playerFormation.barbarian', 'melee_output_or_sustain'],
        refs,
        0.58 + (dmgShare >= 0.32 ? 0.2 : 0.08) + (barb.healingDone >= 20 ? 0.12 : 0),
        0.5 + Math.min(0.25, dmgShare * 0.4) + (report.playerWon ? 0.15 : 0),
        0.74,
        { primaryClass: 'barbarian', evidenceKeys: ['barbarian_core'] }
      );
    }
  }

  // 5. magical_area_damage
  if (report.playerComposition.hasMagic) {
    const mage = report.playerCombat.byClass.mage;
    const mageAbl = ablationMap.get('mage') ?? 0;
    const dmgShare = mage.damageDealt / totalPlDamage;
    const hasMagicImpact =
      dmgShare >= 0.25 ||
      (telAvail && (mage.ccInflictedMs >= 1000 || mage.supersCast >= 1)) ||
      (ablAvail && mageAbl >= 0.08);
    if (hasMagicImpact) {
      const refs: EvidenceRef[] = [
        makeEvidenceRef('mage_count', 'formation', `${mage.count} Mages deployed`, 'available'),
        makeEvidenceRef(
          'mage_output',
          telAvail ? 'combat_telemetry' : 'battle_result',
          'Arcane damage & control output',
          telAvail || report.availability.battleResult === 'available' ? 'available' : 'partial'
        ),
      ];
      finalizeCandidate(
        'magical_area_damage',
        'STRAT_RULE_MAGICAL_AOE',
        'arcane_area_control',
        ['playerFormation.mage', 'arcane_damage_or_cc'],
        refs,
        0.6 + (mage.ccInflictedMs >= 1500 ? 0.2 : 0.08) + (mageAbl >= 0.08 ? 0.14 : 0),
        0.54 + Math.min(0.24, dmgShare * 0.35 + (mage.ccInflictedMs / 6000) * 0.15) + (report.playerWon ? 0.16 : 0),
        0.84,
        { primaryClass: 'mage', evidenceKeys: ['mage_core'] }
      );
    }
  }

  // 6. synergy_dependency
  if (report.playerComposition.activeSynergies.length > 0) {
    const topSyn = report.playerComposition.strongestSynergy!;
    const lv2Count = report.playerComposition.activeSynergies.filter((s) => s.level === 2).length;
    if (lv2Count >= 1 || report.playerComposition.activeSynergies.length >= 2) {
      finalizeCandidate(
        'synergy_dependency',
        'STRAT_RULE_SYNERGY_DEPENDENCY',
        'synergy_structure',
        ['playerFormation.activeSynergies'],
        [
          makeEvidenceRef('active_synergy', 'formation', `Active synergy tiers (${topSyn.tag})`, 'available'),
        ],
        0.62 + (lv2Count >= 1 ? 0.18 : 0.08) + (report.playerComposition.activeSynergies.length >= 2 ? 0.1 : 0),
        0.48 + (report.playerWon ? 0.2 : 0.06) + lv2Count * 0.1,
        0.7,
        { evidenceKeys: ['active_synergy'] }
      );
    }
  }

  // 7. formation_predictability
  if (report.historyContext.isRepeatedStrategy && report.historyContext.priorMatches >= 1) {
    finalizeCandidate(
      'formation_predictability',
      'STRAT_RULE_PREDICTABILITY',
      'formation_repetition',
      ['history.repeatedSignature'],
      [
        makeEvidenceRef('repeated_formation', 'history', 'Repeated player composition across recorded matches', 'available'),
      ],
      0.7 + (report.historyContext.samePlacementAsLast ? 0.18 : 0.1),
      0.52 + (report.aiWon ? 0.18 : 0.12),
      0.76,
      { evidenceKeys: ['repeated_formation'] }
    );
  }

  // 8. formation_diversity
  if (report.playerComposition.distinctClasses >= 3 && report.playerUnitCount >= 3) {
    const diversityBonus = report.playerComposition.distinctClasses >= 4 ? 0.22 : 0.1;
    finalizeCandidate(
      'formation_diversity',
      'STRAT_RULE_DIVERSITY',
      'balanced_diversity',
      ['playerFormation.distinctClasses'],
      [
        makeEvidenceRef(
          'diverse_roster',
          'formation',
          `${report.playerComposition.distinctClasses} distinct player classes`,
          'available'
        ),
      ],
      0.58 + diversityBonus,
      0.44 + (report.playerWon ? 0.18 : 0.05) + (report.playerComposition.distinctClasses >= 4 ? 0.12 : 0),
      0.64,
      { evidenceKeys: ['diverse_roster'] }
    );
  }

  // 9. tier_concentration
  if (report.playerComposition.tier3Count >= 1 || (report.playerComposition.tier2PlusCount >= 2 && report.playerComposition.avgTier >= 1.6)) {
    finalizeCandidate(
      'tier_concentration',
      'STRAT_RULE_TIER_CONCENTRATION',
      'tier_investment',
      ['playerFormation.tiers'],
      [
        makeEvidenceRef('high_tier_core', 'formation', 'Concentrated Valor promotions', 'available'),
      ],
      0.64 + report.playerComposition.tier3Count * 0.18,
      0.5 + (report.playerWon ? 0.16 : 0.06) + report.playerComposition.tier3Count * 0.12,
      0.68,
      { evidenceKeys: ['high_tier_core'] }
    );
  }

  // 10. deployment_vulnerability
  if (report.playerComposition.exposedBacklineCount > 0) {
    finalizeCandidate(
      'deployment_vulnerability',
      'STRAT_RULE_DEPLOYMENT_VULNERABILITY',
      'exposed_deployment',
      ['playerFormation.positions'],
      [
        makeEvidenceRef('exposed_backline', 'formation', 'Ranged units deployed in vulnerable front lanes or unscreened', 'available'),
      ],
      0.68 + Math.min(0.22, report.playerComposition.exposedBacklineCount * 0.12),
      0.5 + (report.aiWon ? 0.2 : 0.05),
      0.72,
      { evidenceKeys: ['exposed_backline'] }
    );
  }

  // 11. strategic_adaptation
  if (report.historyContext.isMajorStrategyShift && report.historyContext.priorMatches >= 1) {
    const refs: EvidenceRef[] = [
      makeEvidenceRef('strategy_shift', 'history', 'Major composition change relative to prior clash', 'available'),
    ];
    if (continuity.resolvedThreats.length > 0) {
      refs.push(makeEvidenceRef('resolved_threat', 'history', 'Previous primary threat unit replaced', 'available'));
    }
    finalizeCandidate(
      'strategic_adaptation',
      'STRAT_RULE_ADAPTATION',
      'roster_adaptation',
      ['history.formationDelta'],
      refs,
      0.74 + (continuity.resolvedThreats.length > 0 ? 0.14 : 0),
      0.56 + (report.playerWon ? 0.18 : 0.08),
      0.82,
      { evidenceKeys: ['strategy_shift'] }
    );
  }

  // 12. endurance_advantage
  if (report.enteredSuddenDeath || (telAvail && report.normalDurationMs >= 24000)) {
    const refs: EvidenceRef[] = [
      makeEvidenceRef(
        'endurance_battle',
        telAvail ? 'combat_telemetry' : 'battle_result',
        report.enteredSuddenDeath ? 'Match reached Sudden Death attrition' : 'Extended normal combat duration',
        'available'
      ),
    ];
    finalizeCandidate(
      'endurance_advantage',
      'STRAT_RULE_ENDURANCE',
      'attrition_endurance',
      ['duration.suddenDeath_or_prolonged'],
      refs,
      report.enteredSuddenDeath ? 0.88 : 0.68,
      report.enteredSuddenDeath ? 0.72 : 0.54,
      0.78,
      { evidenceKeys: ['endurance_battle'] }
    );
  }

  // 13. effective_machine_composition
  if (report.aiWon && (report.margin === 'decisive' || report.margin === 'clear')) {
    finalizeCandidate(
      'effective_machine_composition',
      'STRAT_RULE_MACHINE_COMPOSITION',
      'machine_composition_win',
      ['battleResult.aiWin'],
      [
        makeEvidenceRef('ai_victory_margin', 'battle_result', `Machines secured ${report.margin} victory`, 'available'),
      ],
      report.margin === 'decisive' ? 0.82 : 0.66,
      report.margin === 'decisive' ? 0.68 : 0.5,
      0.66,
      { evidenceKeys: ['ai_victory_margin'] }
    );
  }

  return candidates;
}
