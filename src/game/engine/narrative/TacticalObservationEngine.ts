import { computeNoveltyScore } from './NarrativeHistory';
import {
  clamp01,
  isTacticalTelemetryAvailable,
  isTelemetryAvailable,
  makeEvidenceRef,
  meetsConfidenceGate,
} from './ObservationEvidenceEvaluator';
import { pickTacticalTemplate } from './TacticalNarrativeTemplates';
import type {
  BattleObservationReport,
  EvidenceRef,
  PersonalityProfile,
  ResponseStatus,
  TacticalObservationCandidate,
  TacticalObservationId,
} from './types';
import type { NarrativeHistoryState, PSOWeights, UnitClassId } from '../types';

export function buildTacticalFallbackCandidate(
  report: BattleObservationReport,
  personality: PersonalityProfile
): TacticalObservationCandidate {
  const tmpl = pickTacticalTemplate({
    category: 'tactical_insufficient_evidence',
    stage: personality.stage,
    winner: report.winner,
    evidenceKeys: new Set(['limited_tactical_data']),
    seed: report.year + report.epoch,
  });

  return {
    id: 'tactical_insufficient_evidence',
    ruleId: 'TAC_RULE_BASELINE_FALLBACK',
    conceptKey: 'insufficient_tactical_evidence',
    requiredTelemetry: ['battleResult'],
    evidenceRefs: [
      makeEvidenceRef(
        'limited_tactical_data',
        report.availability.telemetry === 'available' ? 'combat_telemetry' : 'battle_result',
        'Detailed micro-tactical telemetry is limited or inconclusive for this duel.',
        'available'
      ),
    ],
    confidence: 0.6,
    impact: 0.35,
    relevance: 0.4,
    novelty: 0.5,
    relatedParams: [],
    isSuccessObservation: false,
    observationLabel: tmpl.observationLabel,
    observationTitle: tmpl.observationTitle,
    adjustmentLabel: 'Pending investigation',
    candidateAdjustment: tmpl.proposedResponse,
    responseStatus: 'investigate',
    templateId: tmpl.templateId,
    statement: tmpl.statement,
    compactStatement: tmpl.compactStatement,
  };
}

export function evaluateTacticalObservations(
  report: BattleObservationReport,
  history: NarrativeHistoryState,
  personality: PersonalityProfile
): TacticalObservationCandidate[] {
  const candidates: TacticalObservationCandidate[] = [];
  const telAvail = isTelemetryAvailable(report);
  const tacAvail = isTacticalTelemetryAvailable(report);
  const aiTac = report.aiCombat.tactical;
  const aiClasses = report.aiCombat.byClass;
  const aiCounts = report.aiComposition.counts;

  const isTauntDominant =
    Boolean(aiTac && aiTac.attacksForcedByTaunt > aiTac.freeTargetAttacks);

  const finalizeCandidate = (
    id: TacticalObservationId,
    ruleId: string,
    conceptKey: string,
    requiredTelemetry: string[],
    evidenceRefs: EvidenceRef[],
    rawConfidence: number,
    rawImpact: number,
    rawRelevance: number,
    opts: {
      relevantClass?: UnitClassId;
      relatedParams: (keyof PSOWeights)[];
      isSuccessObservation: boolean;
      evidenceKeys: string[];
      overrideResponseStatus?: ResponseStatus;
      overrideAdjustment?: string;
    }
  ) => {
    const confidence = clamp01(rawConfidence);
    if (!meetsConfidenceGate(confidence, evidenceRefs)) return;

    const tmpl = pickTacticalTemplate({
      category: id,
      stage: personality.stage,
      winner: report.winner,
      relevantClass: opts.relevantClass,
      evidenceKeys: new Set(opts.evidenceKeys),
      seed: report.epoch * 29 + report.year * 11 + id.length,
    });

    // If PSO does not run (e.g. Easy difficulty) or no implemented PSO parameter maps here,
    // never pretend a PSO parameter weight adjustment was tuned.
    let responseStatus = opts.overrideResponseStatus ?? tmpl.responseStatus;
    let candidateAdjustment = opts.overrideAdjustment ?? tmpl.proposedResponse;
    if (opts.relatedParams.length === 0 && responseStatus === 'candidate') {
      responseStatus = 'investigate';
      candidateAdjustment = 'Pending tactical investigation';
    } else if (!report.psoContext.ran && responseStatus === 'candidate') {
      responseStatus = 'investigate';
      candidateAdjustment = `Investigate ${candidateAdjustment.toLowerCase()}`;
    }

    const adjustmentLabel =
      responseStatus === 'retain'
        ? 'Recommended behavior'
        : responseStatus === 'investigate'
          ? 'Pending investigation'
          : 'Candidate adjustment';

    candidates.push({
      id,
      ruleId,
      conceptKey,
      requiredTelemetry,
      evidenceRefs,
      confidence,
      impact: clamp01(rawImpact),
      relevance: clamp01(rawRelevance),
      novelty: computeNoveltyScore(id, history.recentTacticalIds),
      relevantClass: opts.relevantClass,
      relatedParams: report.psoContext.ran ? opts.relatedParams : [],
      isSuccessObservation: opts.isSuccessObservation,
      observationLabel: tmpl.observationLabel,
      observationTitle: tmpl.observationTitle,
      adjustmentLabel,
      candidateAdjustment,
      responseStatus,
      templateId: tmpl.templateId,
      statement: tmpl.statement,
      compactStatement: tmpl.compactStatement,
    });
  };

  // 1. missed_execution (.exe had reachable non-taunted lethal basic target and picked another)
  if (tacAvail && aiTac && aiCounts.assassin > 0 && aiTac.missedExecutions > 0 && !isTauntDominant) {
    finalizeCandidate(
      'missed_execution',
      'TAC_RULE_MISSED_EXECUTION',
      'assassin_execution_missed',
      ['tactical.missedExecutions', 'tactical.freeTargetAttacks'],
      [
        makeEvidenceRef(
          'exe_missed_kill',
          'tactical_telemetry',
          '.exe missed lethal visible in-range target without taunt forcing its action',
          'available'
        ),
      ],
      0.72 + Math.min(0.22, aiTac.missedExecutions * 0.1),
      0.66 + (report.playerWon ? 0.2 : 0.05),
      0.9,
      {
        relevantClass: 'assassin',
        relatedParams: ['w_execute'],
        isSuccessObservation: false,
        evidenceKeys: ['exe_missed_kill'],
      }
    );
  }

  // 2. failed_backline_engagement (.exe hit frontline exclusively while backline existed & not taunt-forced)
  if (
    tacAvail &&
    aiTac &&
    aiCounts.assassin > 0 &&
    report.playerComposition.backlineCount > 0 &&
    aiTac.assassinBacklineAttacks === 0 &&
    aiTac.assassinFrontlineAttacks >= 2 &&
    !isTauntDominant
  ) {
    finalizeCandidate(
      'failed_backline_engagement',
      'TAC_RULE_FAILED_BACKLINE',
      'assassin_backline_dive',
      ['tactical.assassinBacklineAttacks', 'playerFormation.backline'],
      [
        makeEvidenceRef(
          'exe_frontline_stuck',
          'tactical_telemetry',
          '.exe remained on frontline foes while human backline fired uninterrupted',
          'available'
        ),
      ],
      0.68 + (aiTac.assassinFrontlineAttacks >= 4 ? 0.16 : 0.06),
      0.62 + (report.playerWon ? 0.18 : 0.06),
      0.85,
      {
        relevantClass: 'assassin',
        relatedParams: ['w_backline'],
        isSuccessObservation: false,
        evidenceKeys: ['exe_frontline_stuck'],
      }
    );
  }

  // 3. incomplete_eliminations (significant AI damage dealt on loss while enemy survivors lived)
  if (
    telAvail &&
    report.playerWon &&
    report.playerSurvivors >= 1 &&
    report.aiCombat.damageDealt >= 140 &&
    report.aiCombat.kills <= Math.max(1, report.playerUnitCount - 2)
  ) {
    const hasArcher = aiCounts.archer > 0;
    const refs: EvidenceRef[] = [
      makeEvidenceRef(
        'high_damage_no_finish',
        'combat_telemetry',
        'High Machine damage failed to convert into full eliminations',
        'available'
      ),
    ];
    if (hasArcher) {
      refs.push(makeEvidenceRef('archer_present', 'formation', '==> present on AI side', 'available'));
    }
    finalizeCandidate(
      'incomplete_eliminations',
      'TAC_RULE_INCOMPLETE_ELIMINATIONS',
      'focus_fire_finishing',
      ['combat.actualDamageDealt', 'combat.kills', 'playerSurvivors'],
      refs,
      0.7 + (report.playerSurvivors >= 2 ? 0.16 : 0.06),
      0.66 + (report.margin === 'narrow' ? 0.18 : 0.1),
      0.82,
      {
        relevantClass: hasArcher ? 'archer' : undefined,
        relatedParams: hasArcher ? ['w_effectiveDamage'] : ['w_execute', 'w_effectiveDamage'],
        isSuccessObservation: false,
        evidenceKeys: hasArcher ? ['high_damage_no_finish', 'archer_present'] : ['high_damage_no_finish'],
      }
    );
  }

  // 4. inefficient_targeting (only when NOT forced by taunt and overkill/free attacks or retaliation exposure show waste)
  if (
    tacAvail &&
    telAvail &&
    aiTac &&
    aiTac.freeTargetAttacks >= 2 &&
    !isTauntDominant
  ) {
    const playerKnight = report.playerCombat.byClass.knight;
    const aiRangedCount = aiCounts.archer + aiCounts.mage;
    const retaliationExposure =
      report.playerComposition.counts.knight > 0 &&
      aiRangedCount > 0 &&
      report.playerUnitCount >= 2 &&
      aiTac.attacksForcedByTaunt === 0 &&
      playerKnight.eligibleRangedAttacksAbsorbed >= 2 &&
      (playerKnight.retaliationImpacts >= 2 || playerKnight.reflectedHpDamageDealt >= 12);

    const aiOverkill = Object.values(aiClasses).reduce((s, c) => s + c.overkillDealt, 0);
    const highWaste =
      aiTac.freeTargetAttacks >= 4 &&
      aiTac.attacksForcedByTaunt <= 1 &&
      (aiOverkill >= 35 || (report.playerWon && report.aiCombat.kills === 0 && report.aiCombat.damageDealt >= 100));

    if (retaliationExposure) {
      const preferArcher = aiCounts.archer > 0;
      finalizeCandidate(
        'inefficient_targeting',
        'TAC_RULE_RETALIATION_EXPOSURE',
        'suboptimal_target_selection',
        ['tactical.freeTargetAttacks', 'tactical.attacksForcedByTaunt', 'combat.knight.retaliationImpacts'],
        [
          makeEvidenceRef(
            'retaliation_exposure',
            'tactical_telemetry',
            'Ranged Machine units freely targeted active Knight barriers despite feasible alternative targets and zero taunt lock',
            'available'
          ),
        ],
        0.74 + Math.min(0.18, playerKnight.retaliationImpacts * 0.04),
        0.64 + (report.playerWon ? 0.18 : 0.06),
        0.82,
        {
          relevantClass: preferArcher ? 'archer' : 'mage',
          relatedParams: preferArcher ? ['w_effectiveDamage'] : ['w_splash'],
          isSuccessObservation: false,
          evidenceKeys: ['retaliation_exposure'],
        }
      );
    } else if (highWaste) {
      finalizeCandidate(
        'inefficient_targeting',
        'TAC_RULE_INEFFICIENT_TARGETING',
        'suboptimal_target_selection',
        ['tactical.freeTargetAttacks', 'tactical.attacksForcedByTaunt', 'combat.overkill'],
        [
          makeEvidenceRef(
            'free_targeting_inefficiency',
            'tactical_telemetry',
            'Free target selection produced wasted overkill or zero eliminations without taunt locks',
            'available'
          ),
        ],
        0.64 + (report.aiCombat.kills === 0 ? 0.14 : 0.06),
        0.58 + (report.playerWon ? 0.18 : 0.05),
        0.74,
        {
          relevantClass: aiCounts.archer > 0 ? 'archer' : undefined,
          relatedParams: aiCounts.archer > 0 ? ['w_effectiveDamage'] : ['w_execute'],
          isSuccessObservation: false,
          evidenceKeys: ['free_targeting_inefficiency'],
        }
      );
    }
  }

  // 5. poor_kiting (==> / Z4P had open kite space at dist<=1 and failed to disengage)
  if (
    tacAvail &&
    aiTac &&
    aiTac.rangedKiteOpportunitiesMissed >= 2 &&
    (aiCounts.archer > 0 || aiCounts.mage > 0)
  ) {
    const preferArcher = aiCounts.archer > 0;
    const relClass: UnitClassId = preferArcher ? 'archer' : 'mage';
    finalizeCandidate(
      'poor_kiting',
      'TAC_RULE_POOR_KITING',
      'ranged_kiting_failure',
      ['tactical.rangedKiteOpportunitiesMissed'],
      [
        makeEvidenceRef(
          'ranged_missed_kite',
          'tactical_telemetry',
          'Ranged Machine units stayed in melee range when open disengagement hexes existed',
          'available'
        ),
      ],
      0.7 + Math.min(0.22, aiTac.rangedKiteOpportunitiesMissed * 0.06),
      0.6 + (report.playerWon ? 0.18 : 0.06),
      0.84,
      {
        relevantClass: relClass,
        relatedParams: ['d_kite'],
        isSuccessObservation: false,
        evidenceKeys: ['ranged_missed_kite', preferArcher ? 'archer_present' : 'mage_present'],
      }
    );
  }

  // 6. ineffective_positioning (blocked from kiting against wall/units -> pending spatial investigation)
  if (tacAvail && aiTac && aiTac.rangedKiteBlocked >= 3 && aiTac.rangedKiteMoves === 0) {
    finalizeCandidate(
      'ineffective_positioning',
      'TAC_RULE_BLOCKED_POSITIONING',
      'ranged_lane_blocking',
      ['tactical.rangedKiteBlocked'],
      [
        makeEvidenceRef(
          'kite_lane_blocked',
          'tactical_telemetry',
          'Ranged units were pinned without legal retreat hexes',
          'available'
        ),
      ],
      0.68 + Math.min(0.18, aiTac.rangedKiteBlocked * 0.04),
      0.56 + (report.playerWon ? 0.16 : 0.05),
      0.72,
      {
        relatedParams: [],
        isSuccessObservation: false,
        evidenceKeys: ['kite_lane_blocked'],
        overrideResponseStatus: 'investigate',
        overrideAdjustment: 'Pending spacing investigation',
      }
    );
  }

  // 7. excessive_clustering (player AoE punished grouped AI units -> no direct PSO param!)
  if (
    tacAvail &&
    aiTac &&
    aiTac.aoeMultiHitsTaken >= 2 &&
    (report.playerComposition.counts.mage > 0 || report.playerComposition.counts.archer > 0)
  ) {
    finalizeCandidate(
      'excessive_clustering',
      'TAC_RULE_EXCESSIVE_CLUSTERING',
      'machine_unit_clustering',
      ['tactical.aoeMultiHitsTaken'],
      [
        makeEvidenceRef(
          'machine_cluster_aoe',
          'tactical_telemetry',
          'Multiple Machine units took simultaneous AoE hits from tight grouping',
          'available'
        ),
      ],
      0.7 + Math.min(0.2, aiTac.aoeMultiHitsTaken * 0.08),
      0.6 + (report.playerWon ? 0.18 : 0.06),
      0.78,
      {
        relatedParams: [],
        isSuccessObservation: false,
        evidenceKeys: ['machine_cluster_aoe'],
        overrideResponseStatus: 'investigate',
        overrideAdjustment: 'Pending spacing investigation',
      }
    );
  }

  // 8. ineffective_super_timing (opportunity-aware: unused E-403 shield or low-efficiency Rail Barrage)
  if (tacAvail && telAvail && aiTac) {
    const knightStats = aiClasses.knight;
    if (
      aiCounts.knight > 0 &&
      knightStats.supersCast >= 1 &&
      aiTac.unusedShieldExpired >= 30 &&
      knightStats.shieldAbsorbed <= aiTac.unusedShieldExpired * 0.5
    ) {
      finalizeCandidate(
        'ineffective_super_timing',
        'TAC_RULE_SHIELD_TIMING',
        'knight_shield_timing',
        ['tactical.unusedShieldExpired', 'combat.knight.supersCast'],
        [
          makeEvidenceRef(
            'unused_shield_waste',
            'tactical_telemetry',
            'Code: Block shield expired largely unabsorbed',
            'available'
          ),
        ],
        0.72,
        0.58 + (report.playerWon ? 0.16 : 0.06),
        0.8,
        {
          relevantClass: 'knight',
          relatedParams: ['p_shield'],
          isSuccessObservation: false,
          evidenceKeys: ['unused_shield_waste'],
        }
      );
    } else if (
      aiCounts.archer > 0 &&
      aiTac.barrageCasts >= 1 &&
      aiTac.barragePotentialHits >= 2 &&
      aiTac.barrageTotalHits <= aiTac.barrageCasts &&
      report.playerUnitCount >= 2
    ) {
      finalizeCandidate(
        'ineffective_super_timing',
        'TAC_RULE_BARRAGE_TIMING',
        'archer_barrage_timing',
        ['tactical.barrageCasts', 'tactical.barrageTotalHits', 'tactical.barragePotentialHits'],
        [
          makeEvidenceRef(
            'barrage_low_efficiency',
            'tactical_telemetry',
            'Rail Barrage hit sparse alignments across casts',
            'available'
          ),
        ],
        0.68,
        0.56 + (report.playerWon ? 0.16 : 0.04),
        0.76,
        {
          relevantClass: 'archer',
          relatedParams: ['p_volley'],
          isSuccessObservation: false,
          evidenceKeys: ['barrage_low_efficiency'],
        }
      );
    } else if (
      aiCounts.assassin > 0 &&
      aiClasses.assassin.supersCast >= 1 &&
      aiClasses.assassin.superKills === 0 &&
      aiTac.missedExecutions > 0 &&
      !isTauntDominant
    ) {
      finalizeCandidate(
        'ineffective_super_timing',
        'TAC_RULE_PHANTOM_TIMING',
        'assassin_super_timing',
        ['combat.assassin.supersCast', 'combat.assassin.superKills', 'tactical.missedExecutions'],
        [
          makeEvidenceRef(
            'phantom_premature_cast',
            'tactical_telemetry',
            'Phantom Execution fired without securing an available execution',
            'available'
          ),
        ],
        0.67,
        0.56 + (report.playerWon ? 0.16 : 0.04),
        0.78,
        {
          relevantClass: 'assassin',
          relatedParams: ['p_shadowSlash'],
          isSuccessObservation: false,
          evidenceKeys: ['phantom_premature_cast'],
        }
      );
    }
  }

  // 9. ineffective_area_targeting (Z4P missed better cluster or rzr single-target cleaved when clusters existed)
  if (tacAvail && aiTac) {
    if (
      aiCounts.mage > 0 &&
      aiTac.pillarCasts >= 1 &&
      aiTac.pillarMaxClusterAvailable >= aiTac.pillarTotalTargetsHit + 1
    ) {
      finalizeCandidate(
        'ineffective_area_targeting',
        'TAC_RULE_Z4P_AREA_TARGETING',
        'mage_pillar_cluster',
        ['tactical.pillarTotalTargetsHit', 'tactical.pillarMaxClusterAvailable'],
        [
          makeEvidenceRef(
            'z4p_missed_cluster',
            'tactical_telemetry',
            'Thunder Pillar hit fewer foes than the densest available cluster at cast tick',
            'available'
          ),
        ],
        0.74,
        0.62 + (report.playerWon ? 0.16 : 0.06),
        0.82,
        {
          relevantClass: 'mage',
          relatedParams: ['w_splash', 'p_freeze'],
          isSuccessObservation: false,
          evidenceKeys: ['z4p_missed_cluster'],
        }
      );
    } else if (
      aiCounts.barbarian > 0 &&
      aiTac.cleaveSingleTargetCastsWhenClusterAvailable >= 1
    ) {
      finalizeCandidate(
        'ineffective_area_targeting',
        'TAC_RULE_RZR_CLEAVE_CLUSTER',
        'barbarian_cleave_cluster',
        ['tactical.cleaveSingleTargetCastsWhenClusterAvailable'],
        [
          makeEvidenceRef(
            'rzr_missed_cluster',
            'tactical_telemetry',
            'Searing Saws hit at most one target while human cluster existed',
            'available'
          ),
        ],
        0.7,
        0.58 + (report.playerWon ? 0.16 : 0.05),
        0.78,
        {
          relevantClass: 'barbarian',
          relatedParams: ['w_cluster', 'p_cleave'],
          isSuccessObservation: false,
          evidenceKeys: ['rzr_missed_cluster'],
        }
      );
    }
  }

  // 10. inadequate_ally_protection (E-403 present, backline died without sufficient knight guard)
  if (
    tacAvail &&
    telAvail &&
    aiTac &&
    aiCounts.knight > 0 &&
    aiTac.backlineDeathsWithoutProtection >= 1 &&
    (aiClasses.knight.allyProtectionValue === 0 ||
      (aiClasses.knight.tauntAffectedEnemies >= 1 && aiClasses.knight.allyProtectionValue < 20))
  ) {
    const partialTaunt = aiClasses.knight.tauntAffectedEnemies >= 1 || aiClasses.knight.tauntActivations >= 1;
    finalizeCandidate(
      'inadequate_ally_protection',
      'TAC_RULE_INADEQUATE_PROTECTION',
      'knight_ally_guard',
      ['tactical.backlineDeathsWithoutProtection', 'combat.knight.allyProtectionValue'],
      [
        makeEvidenceRef(
          partialTaunt ? 'knight_partial_taunt_guard' : 'knight_failed_guard',
          'tactical_telemetry',
          partialTaunt
            ? 'E-403 taunted adjacent threats yet fragile Machine allies still fell'
            : 'Machine backline fell while E-403 recorded zero ally interception or protection',
          'available'
        ),
      ],
      0.72 + Math.min(0.16, aiTac.backlineDeathsWithoutProtection * 0.08),
      0.64 + (report.playerWon ? 0.18 : 0.05),
      0.84,
      {
        relevantClass: 'knight',
        relatedParams: ['w_allyProtection', 'w_engagement'],
        isSuccessObservation: false,
        evidenceKeys: partialTaunt ? ['knight_taunt_partial_guard'] : ['knight_failed_guard'],
      }
    );
  }

  // 11. effective_execution (.exe secured clean kills / Phantom Execution finishes & post-kill moves)
  if (
    telAvail &&
    aiCounts.assassin > 0 &&
    (aiClasses.assassin.kills >= 2 || (aiClasses.assassin.superKills >= 1 && aiClasses.assassin.kills >= 1)) &&
    (!aiTac || aiTac.missedExecutions === 0)
  ) {
    const isSuperExec = aiClasses.assassin.superKills >= 1 || aiClasses.assassin.postKillMoves >= 1;
    finalizeCandidate(
      'effective_execution',
      'TAC_RULE_EFFECTIVE_EXECUTION',
      'assassin_precision_kill',
      ['combat.assassin.kills', 'combat.assassin.superKills'],
      [
        makeEvidenceRef(
          isSuperExec ? 'exe_super_execution' : 'exe_clean_kills',
          'combat_telemetry',
          isSuperExec
            ? '.exe identified weakened foes and executed them cleanly'
            : '.exe secured decisive eliminations without missed kill opportunities',
          'available'
        ),
      ],
      0.78,
      report.aiWon ? 0.68 : 0.52,
      0.82,
      {
        relevantClass: 'assassin',
        relatedParams: ['w_execute', 'w_backline'],
        isSuccessObservation: true,
        evidenceKeys: isSuperExec ? ['exe_super_execution'] : ['exe_clean_kills'],
        overrideResponseStatus: 'retain',
      }
    );
  }

  // 12. effective_kiting (==> kited cleanly and dealt strong damage / stayed alive)
  if (
    tacAvail &&
    telAvail &&
    aiTac &&
    aiCounts.archer > 0 &&
    aiTac.rangedKiteMoves >= 2 &&
    aiTac.rangedKiteOpportunitiesMissed === 0 &&
    aiClasses.archer.damageDealt >= 70
  ) {
    finalizeCandidate(
      'effective_kiting',
      'TAC_RULE_EFFECTIVE_KITING',
      'archer_kiting_success',
      ['tactical.rangedKiteMoves', 'combat.archer.damageDealt'],
      [
        makeEvidenceRef(
          'ranged_clean_kite',
          'tactical_telemetry',
          '==> executed kite steps while sustaining pulse damage',
          'available'
        ),
      ],
      0.76,
      report.aiWon ? 0.64 : 0.5,
      0.78,
      {
        relevantClass: 'archer',
        relatedParams: ['d_kite'],
        isSuccessObservation: true,
        evidenceKeys: ['ranged_clean_kite'],
        overrideResponseStatus: 'retain',
      }
    );
  }

  // 13. effective_defensive_behavior (E-403 reflected ranged damage, intercepted hits, or absorbed shields effectively)
  if (telAvail && aiCounts.knight > 0) {
    const aiKnight = aiClasses.knight;
    const strongReflection =
      aiKnight.retaliationImpacts >= 1 &&
      (aiKnight.reflectedHpDamageDealt >= 15 || aiKnight.reflectedKills >= 1);
    const strongGuard =
      ((aiKnight.allyProtectionValue >= 35 || aiKnight.shieldAbsorbed >= 55) &&
        aiKnight.tauntedHitsIntercepted >= 1) ||
      ((aiKnight.tauntAffectedEnemies >= 2 || aiKnight.tauntRedirects >= 2) &&
        aiKnight.shieldAbsorbed >= 30);

    if (strongReflection || strongGuard) {
      const broadControl =
        !strongReflection && (aiKnight.tauntAffectedEnemies >= 2 || aiKnight.tauntRedirects >= 2);
      const evKey = strongReflection
        ? 'knight_reflection_success'
        : broadControl
          ? 'knight_extended_taunt'
          : 'knight_clean_guard';
      finalizeCandidate(
        'effective_defensive_behavior',
        strongReflection ? 'TAC_RULE_REACTIVE_DEFENSE' : 'TAC_RULE_EFFECTIVE_DEFENSE',
        'knight_vanguard_success',
        strongReflection
          ? ['combat.knight.retaliationImpacts', 'combat.knight.reflectedHpDamageDealt']
          : ['combat.knight.shieldAbsorbed', 'combat.knight.tauntedHitsIntercepted', 'combat.knight.tauntAffectedEnemies'],
        [
          makeEvidenceRef(
            evKey,
            'combat_telemetry',
            strongReflection
              ? 'E-403 Code: Block shields absorbed ranged fire and delivered successful retaliation damage'
              : broadControl
                ? 'E-403 exerted wide taunt control and absorbed burst damage cleanly'
                : 'E-403 intercepted enemy fire and absorbed significant damage via Code: Block',
            'available'
          ),
        ],
        strongReflection ? 0.8 : 0.76,
        report.aiWon ? 0.66 : 0.52,
        0.78,
        {
          relevantClass: 'knight',
          relatedParams: strongReflection ? ['p_shield'] : ['w_allyProtection', 'p_shield'],
          isSuccessObservation: true,
          evidenceKeys: [evKey],
          overrideResponseStatus: 'retain',
        }
      );
    }
  }

  // 14. effective_area_damage (Z4P splash/Thunder Pillar control + cluster hits)
  if (
    telAvail &&
    aiCounts.mage > 0 &&
    (aiClasses.mage.ccInflictedMs >= 2000 || (aiTac && aiTac.mageSplashHits >= 3)) &&
    aiClasses.mage.damageDealt >= 75
  ) {
    finalizeCandidate(
      'effective_area_damage',
      'TAC_RULE_EFFECTIVE_AREA_DAMAGE',
      'mage_area_control_success',
      ['combat.mage.ccInflictedMs', 'combat.mage.damageDealt'],
      [
        makeEvidenceRef(
          'mage_effective_aoe',
          'combat_telemetry',
          'Z4P delivered high Chain Surge / Thunder Pillar area disruption',
          'available'
        ),
      ],
      0.75,
      report.aiWon ? 0.66 : 0.5,
      0.8,
      {
        relevantClass: 'mage',
        relatedParams: ['w_splash', 'p_freeze'],
        isSuccessObservation: true,
        evidenceKeys: ['mage_effective_aoe'],
        overrideResponseStatus: 'retain',
      }
    );
  }

  // 15. effective_ability_timing (AI won cleanly with multiple impactful supers cast)
  if (
    telAvail &&
    report.aiWon &&
    report.aiCombat.supersCast >= 2 &&
    (!aiTac || (aiTac.unusedShieldExpired < 25 && aiTac.cleaveSingleTargetCastsWhenClusterAvailable === 0))
  ) {
    finalizeCandidate(
      'effective_ability_timing',
      'TAC_RULE_EFFECTIVE_ABILITY_TIMING',
      'synchronized_super_timing',
      ['combat.supersCast', 'battleResult.aiWin'],
      [
        makeEvidenceRef(
          'clean_super_execution',
          'combat_telemetry',
          'Machine units converted multiple super activations into victory',
          'available'
        ),
      ],
      0.66,
      report.margin === 'decisive' ? 0.62 : 0.48,
      0.68,
      {
        relatedParams: ['p_shield', 'p_cleave', 'p_shadowSlash', 'p_volley', 'p_freeze'],
        isSuccessObservation: true,
        evidenceKeys: ['clean_super_execution'],
        overrideResponseStatus: 'retain',
      }
    );
  }

  return candidates;
}
