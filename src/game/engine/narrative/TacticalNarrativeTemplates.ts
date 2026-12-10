import { CLASS_DEFS } from '../classes';
import type { HimPersonalityStage, Team, UnitClassId } from '../types';
import type { NarrativeTemplate, TacticalObservationId } from './types';

export interface TacticalTemplateSpec extends NarrativeTemplate {
  category: TacticalObservationId;
  preferredClass?: UnitClassId;
  isSuccess?: boolean;
}

export const TACTICAL_TEMPLATES: readonly TacticalTemplateSpec[] = [
  // 1. missed_execution (.exe)
  {
    templateId: 'tac_missed_execution_exe',
    category: 'missed_execution',
    compatibleStages: 'all',
    requiredEvidence: ['exe_missed_kill'],
    compatibleOutcomes: 'all',
    requiredClasses: ['assassin'],
    preferredClass: 'assassin',
    statement:
      'My .exe units allowed weakened enemies to remain operational. Such inefficiency cannot be tolerated.',
    compactStatement:
      'My .exe units spared weakened enemies instead of securing clean eliminations.',
    observationLabel: 'Observed inefficiency',
    observationTitle: 'Missed eliminations',
    proposedResponse: 'Execution preference',
    responseStatus: 'candidate',
  },

  // 2. failed_backline_engagement (.exe)
  {
    templateId: 'tac_failed_backline_exe',
    category: 'failed_backline_engagement',
    compatibleStages: 'all',
    requiredEvidence: ['exe_frontline_stuck'],
    compatibleOutcomes: 'all',
    requiredClasses: ['assassin'],
    preferredClass: 'assassin',
    statement:
      'My .exe units expended Ghastly Grasp against armored vanguard targets while your delicate backline fired freely.',
    compactStatement:
      'My .exe units stalled on frontline armor while your backline fired freely.',
    observationLabel: 'Observed inefficiency',
    observationTitle: 'Failed backline dive',
    proposedResponse: 'Backline diving',
    responseStatus: 'candidate',
  },

  // 3. incomplete_eliminations (general / ==>)
  {
    templateId: 'tac_incomplete_eliminations_player_win',
    category: 'incomplete_eliminations',
    compatibleStages: 'all',
    requiredEvidence: ['high_damage_no_finish'],
    compatibleOutcomes: ['player'],
    statement:
      'My droids inflicted considerable damage but failed to secure the elimination of your remaining forces.',
    compactStatement:
      'My droids dealt heavy damage yet failed to finish your remaining warriors.',
    observationLabel: 'Observed inefficiency',
    observationTitle: 'Incomplete eliminations',
    proposedResponse: 'Target prioritization',
    responseStatus: 'candidate',
  },
  {
    templateId: 'tac_inefficient_targeting_retaliation',
    category: 'inefficient_targeting',
    compatibleStages: 'all',
    requiredEvidence: ['retaliation_exposure'],
    compatibleOutcomes: 'all',
    statement:
      'My ranged units continued attacking active barriers despite suffering retaliatory damage.',
    compactStatement:
      'My ranged units kept firing into active barriers despite retaliatory damage.',
    observationLabel: 'Observed inefficiency',
    observationTitle: 'Shield retaliation exposure',
    proposedResponse: 'Target prioritization',
    responseStatus: 'candidate',
  },
  {
    templateId: 'tac_incomplete_eliminations_archer',
    category: 'incomplete_eliminations',
    compatibleStages: 'all',
    requiredEvidence: ['high_damage_no_finish', 'archer_present'],
    compatibleOutcomes: 'all',
    requiredClasses: ['archer'],
    preferredClass: 'archer',
    statement:
      'My ==> units spread pulse fire across too many targets, leaving bruised human warriors standing.',
    compactStatement:
      'My ==> units dispersed fire instead of finishing weakened human targets.',
    observationLabel: 'Observed inefficiency',
    observationTitle: 'Incomplete eliminations',
    proposedResponse: 'Effective damage targeting',
    responseStatus: 'candidate',
  },

  // 4. inefficient_targeting
  {
    templateId: 'tac_inefficient_targeting_overkill',
    category: 'inefficient_targeting',
    compatibleStages: 'all',
    requiredEvidence: ['free_targeting_inefficiency'],
    compatibleOutcomes: 'all',
    statement:
      'Without provocation forcing their hand, my units selected suboptimal targets and wasted precious combat cycles.',
    compactStatement:
      'My units selected suboptimal targets and wasted decisive combat cycles.',
    observationLabel: 'Observed inefficiency',
    observationTitle: 'Inefficient targeting',
    proposedResponse: 'Target prioritization',
    responseStatus: 'candidate',
  },

  // 5. poor_kiting (==> / Z4P)
  {
    templateId: 'tac_poor_kiting_archer',
    category: 'poor_kiting',
    compatibleStages: 'all',
    requiredEvidence: ['ranged_missed_kite', 'archer_present'],
    compatibleOutcomes: 'all',
    requiredClasses: ['archer'],
    preferredClass: 'archer',
    statement:
      'My ==> units held ground too close to melee threats despite open space to disengage and maintain Pulse Shot cadence.',
    compactStatement:
      'My ==> units stood too close to melee pressure despite room to kite.',
    observationLabel: 'Observed inefficiency',
    observationTitle: 'Poor kiting discipline',
    proposedResponse: 'Kiting distance',
    responseStatus: 'candidate',
  },
  {
    templateId: 'tac_poor_kiting_mage',
    category: 'poor_kiting',
    compatibleStages: 'all',
    requiredEvidence: ['ranged_missed_kite', 'mage_present'],
    compatibleOutcomes: 'all',
    requiredClasses: ['mage'],
    preferredClass: 'mage',
    statement:
      'My Z4P drones yielded safe casting distance and suffered avoidable close-quarters disruption.',
    compactStatement:
      'My Z4P units stayed too close to melee threats instead of repositioning.',
    observationLabel: 'Observed inefficiency',
    observationTitle: 'Exposed caster spacing',
    proposedResponse: 'Caster positioning',
    responseStatus: 'candidate',
  },

  // 6. ineffective_positioning (pinned / blocked movement — not a PSO targeting weight!)
  {
    templateId: 'tac_ineffective_positioning_blocked',
    category: 'ineffective_positioning',
    compatibleStages: 'all',
    requiredEvidence: ['kite_lane_blocked'],
    compatibleOutcomes: 'all',
    statement:
      'My ranged units became boxed into constrained lanes, leaving no clear path to retreat under melee pressure.',
    compactStatement:
      'My ranged units were boxed into constrained lanes with no retreat path.',
    observationLabel: 'Observed challenge',
    observationTitle: 'Constrained positioning',
    proposedResponse: 'Pending spacing investigation',
    responseStatus: 'investigate',
  },

  // 7. excessive_clustering (formation spacing — no direct PSO weight)
  {
    templateId: 'tac_excessive_clustering',
    category: 'excessive_clustering',
    compatibleStages: 'all',
    requiredEvidence: ['machine_cluster_aoe'],
    compatibleOutcomes: 'all',
    statement:
      'My units converged too tightly in combat, allowing your area strikes to punish multiple droids simultaneously.',
    compactStatement:
      'My units clustered too tightly, exposing multiple droids to area strikes.',
    observationLabel: 'Observed challenge',
    observationTitle: 'Excessive clustering',
    proposedResponse: 'Pending spacing investigation',
    responseStatus: 'investigate',
  },

  // 8. ineffective_super_timing (E-403 shield / rzr cleave / ==> barrage)
  {
    templateId: 'tac_ineffective_super_shield',
    category: 'ineffective_super_timing',
    compatibleStages: 'all',
    requiredEvidence: ['unused_shield_waste'],
    compatibleOutcomes: 'all',
    requiredClasses: ['knight'],
    preferredClass: 'knight',
    statement:
      'My E-403 units triggered Code: Block prematurely, letting protective barriers expire before absorbing incoming fire.',
    compactStatement:
      'My E-403 units raised Code: Block early, wasting unabsorbed barrier energy.',
    observationLabel: 'Observed inefficiency',
    observationTitle: 'Premature shield timing',
    proposedResponse: 'Shield timing',
    responseStatus: 'candidate',
  },
  {
    templateId: 'tac_ineffective_super_barrage',
    category: 'ineffective_super_timing',
    compatibleStages: 'all',
    requiredEvidence: ['barrage_low_efficiency'],
    compatibleOutcomes: 'all',
    requiredClasses: ['archer'],
    preferredClass: 'archer',
    statement:
      'My ==> units discharged Rail Barrage into sparse lines rather than waiting for aligned piercing trajectories.',
    compactStatement:
      'My ==> units fired Rail Barrage into sparse lines instead of aligned targets.',
    observationLabel: 'Observed inefficiency',
    observationTitle: 'Suboptimal barrage timing',
    proposedResponse: 'Rail Barrage timing',
    responseStatus: 'candidate',
  },
  {
    templateId: 'tac_ineffective_super_phantom',
    category: 'ineffective_super_timing',
    compatibleStages: 'all',
    requiredEvidence: ['phantom_premature_cast'],
    compatibleOutcomes: 'all',
    requiredClasses: ['assassin'],
    preferredClass: 'assassin',
    statement:
      'My .exe units discharged Phantom Execution prematurely against healthy armor instead of securing decisive finishing strikes.',
    compactStatement:
      'My .exe units fired Phantom Execution early instead of finishing weakened foes.',
    observationLabel: 'Observed inefficiency',
    observationTitle: 'Premature execution timing',
    proposedResponse: 'Super activation patience',
    responseStatus: 'candidate',
  },

  // 9. ineffective_area_targeting (Z4P / rzr)
  {
    templateId: 'tac_ineffective_area_z4p',
    category: 'ineffective_area_targeting',
    compatibleStages: 'all',
    requiredEvidence: ['z4p_missed_cluster'],
    compatibleOutcomes: 'all',
    requiredClasses: ['mage'],
    preferredClass: 'mage',
    statement:
      'My Z4P drones dropped Thunder Pillar onto isolated targets while dense human clusters stood nearby.',
    compactStatement:
      'My Z4P units aimed Thunder Pillar at isolated targets, missing clusters.',
    observationLabel: 'Observed inefficiency',
    observationTitle: 'Suboptimal area targeting',
    proposedResponse: 'Area targeting focus',
    responseStatus: 'candidate',
  },
  {
    templateId: 'tac_ineffective_area_rzr',
    category: 'ineffective_area_targeting',
    compatibleStages: 'all',
    requiredEvidence: ['rzr_missed_cluster'],
    compatibleOutcomes: 'all',
    requiredClasses: ['barbarian'],
    preferredClass: 'barbarian',
    statement:
      'My rzr units triggered Searing Saws on single foes while tighter enemy pockets remained unengaged.',
    compactStatement:
      'My rzr units swept Searing Saws on lone foes instead of clusters.',
    observationLabel: 'Observed inefficiency',
    observationTitle: 'Isolated cleave sweeps',
    proposedResponse: 'Enemy clustering focus',
    responseStatus: 'candidate',
  },

  // 10. inadequate_ally_protection (E-403)
  {
    templateId: 'tac_inadequate_ally_protection',
    category: 'inadequate_ally_protection',
    compatibleStages: 'all',
    requiredEvidence: ['knight_failed_guard'],
    compatibleOutcomes: 'all',
    requiredClasses: ['knight'],
    preferredClass: 'knight',
    statement:
      'My E-403 guardians failed to intercept threats or anchor Aggro Protocol before my fragile units fell.',
    compactStatement:
      'My E-403 units failed to intercept threats guarding fragile allies.',
    observationLabel: 'Observed inefficiency',
    observationTitle: 'Inadequate ally protection',
    proposedResponse: 'Ally protection priority',
    responseStatus: 'candidate',
  },
  {
    templateId: 'tac_inadequate_ally_protection_partial',
    category: 'inadequate_ally_protection',
    compatibleStages: 'all',
    requiredEvidence: ['knight_taunt_partial_guard'],
    compatibleOutcomes: 'all',
    requiredClasses: ['knight'],
    preferredClass: 'knight',
    statement:
      'My defenders controlled nearby warriors but failed to prevent pressure against vulnerable units.',
    compactStatement:
      'My defenders controlled nearby foes yet failed to shield vulnerable backline units.',
    observationLabel: 'Observed challenge',
    observationTitle: 'Frontline protection',
    proposedResponse: 'Ally-protection preference',
    responseStatus: 'candidate',
  },

  // 11. effective_execution (.exe)
  {
    templateId: 'tac_effective_execution',
    category: 'effective_execution',
    compatibleStages: 'all',
    requiredEvidence: ['exe_clean_kills'],
    compatibleOutcomes: 'all',
    requiredClasses: ['assassin'],
    preferredClass: 'assassin',
    isSuccess: true,
    statement:
      'My .exe units exploited Cloak Protocol and Phantom Execution cleanly, removing priority targets with ruthless precision.',
    compactStatement:
      'My .exe units executed priority targets cleanly through Cloak Protocol.',
    observationLabel: 'Observed success',
    observationTitle: 'Effective execution',
    proposedResponse: 'Retain execution parameters',
    responseStatus: 'retain',
  },
  {
    templateId: 'tac_effective_super_execution',
    category: 'effective_execution',
    compatibleStages: 'all',
    requiredEvidence: ['exe_super_execution'],
    compatibleOutcomes: 'all',
    requiredClasses: ['assassin'],
    preferredClass: 'assassin',
    isSuccess: true,
    statement:
      'My execution units identified weakened targets and eliminated them before your warriors could retaliate.',
    compactStatement:
      'My execution units spotted weakened foes and finished them cleanly.',
    observationLabel: 'Observed success',
    observationTitle: 'Execution efficiency',
    proposedResponse: 'Retain execution behavior',
    responseStatus: 'retain',
  },

  // 12. effective_kiting (==> / Z4P)
  {
    templateId: 'tac_effective_kiting_archer',
    category: 'effective_kiting',
    compatibleStages: 'all',
    requiredEvidence: ['ranged_clean_kite'],
    compatibleOutcomes: 'all',
    requiredClasses: ['archer'],
    preferredClass: 'archer',
    isSuccess: true,
    statement:
      'My ==> units maintained optimal Pulse Shot range, kiting advancing melee threats while accelerating fire cadence.',
    compactStatement:
      'My ==> units maintained clean kiting distance under melee pressure.',
    observationLabel: 'Observed success',
    observationTitle: 'Effective kiting',
    proposedResponse: 'Retain kiting parameters',
    responseStatus: 'retain',
  },

  // 13. effective_defensive_behavior (E-403)
  {
    templateId: 'tac_effective_defense_knight',
    category: 'effective_defensive_behavior',
    compatibleStages: 'all',
    requiredEvidence: ['knight_clean_guard'],
    compatibleOutcomes: 'all',
    requiredClasses: ['knight'],
    preferredClass: 'knight',
    isSuccess: true,
    statement:
      'My E-403 units anchored the vanguard, intercepting aggression via Aggro Protocol and absorbing bursts through Code: Block.',
    compactStatement:
      'My E-403 units anchored the vanguard and absorbed heavy bursts cleanly.',
    observationLabel: 'Observed success',
    observationTitle: 'Effective vanguard guard',
    proposedResponse: 'Retain vanguard parameters',
    responseStatus: 'retain',
  },
  {
    templateId: 'tac_effective_defense_knight_taunt',
    category: 'effective_defensive_behavior',
    compatibleStages: 'all',
    requiredEvidence: ['knight_extended_taunt'],
    compatibleOutcomes: 'all',
    requiredClasses: ['knight'],
    preferredClass: 'knight',
    isSuccess: true,
    statement:
      'My E-403 guardians projected Aggro Protocol across multiple lanes, pulling aggression into Code: Block barriers.',
    compactStatement:
      'My E-403 guardians drew multi-lane aggression cleanly into Code: Block shields.',
    observationLabel: 'Observed success',
    observationTitle: 'Extended taunt control',
    proposedResponse: 'Retain vanguard parameters',
    responseStatus: 'retain',
  },
  {
    templateId: 'tac_effective_defense_knight_reflection',
    category: 'effective_defensive_behavior',
    compatibleStages: 'all',
    requiredEvidence: ['knight_reflection_success'],
    compatibleOutcomes: 'all',
    requiredClasses: ['knight'],
    preferredClass: 'knight',
    isSuccess: true,
    statement:
      'My defensive barriers redirected your offensive output with satisfactory efficiency.',
    compactStatement:
      'My defensive barriers redirected your offensive firepower efficiently.',
    observationLabel: 'Observed success',
    observationTitle: 'Reactive defense',
    proposedResponse: 'Retain shield activation behavior',
    responseStatus: 'retain',
  },

  // 14. effective_area_damage (Z4P / rzr / ==>)
  {
    templateId: 'tac_effective_area_mage',
    category: 'effective_area_damage',
    compatibleStages: 'all',
    requiredEvidence: ['mage_effective_aoe'],
    compatibleOutcomes: 'all',
    requiredClasses: ['mage'],
    preferredClass: 'mage',
    isSuccess: true,
    statement:
      'My Z4P drones chained Twin Discharge arcs and Thunder Pillar control across grouped human warriors.',
    compactStatement:
      'My Z4P units punished grouped warriors with Chain Surge and Thunder Pillar.',
    observationLabel: 'Observed success',
    observationTitle: 'Effective area control',
    proposedResponse: 'Retain area parameters',
    responseStatus: 'retain',
  },

  // 15. effective_ability_timing
  {
    templateId: 'tac_effective_timing_ai_win',
    category: 'effective_ability_timing',
    compatibleStages: 'all',
    requiredEvidence: ['clean_super_execution'],
    compatibleOutcomes: ['ai'],
    isSuccess: true,
    statement:
      'My units synchronized ability timing cleanly, converting energy surges into decisive tactical leverage.',
    compactStatement:
      'My units converted synchronized ability casts into decisive control.',
    observationLabel: 'Observed success',
    observationTitle: 'Effective ability timing',
    proposedResponse: 'Retain current behavior',
    responseStatus: 'retain',
  },

  // 16. Neutral evidence-based fallback
  {
    templateId: 'tac_insufficient_evidence',
    category: 'tactical_insufficient_evidence',
    compatibleStages: 'all',
    requiredEvidence: ['limited_tactical_data'],
    compatibleOutcomes: 'all',
    statement:
      'This encounter has expanded my understanding of your warfare. Further refinement is required.',
    compactStatement:
      'Encounter data recorded; further tactical evaluation is required.',
    observationLabel: 'Observed challenge',
    observationTitle: 'Insufficient tactical evidence',
    proposedResponse: 'Continue tactical evaluation',
    responseStatus: 'investigate',
  },
];

export function pickTacticalTemplate(params: {
  category: TacticalObservationId;
  stage: HimPersonalityStage;
  winner: Team;
  relevantClass?: UnitClassId;
  evidenceKeys: ReadonlySet<string>;
  seed: number;
}): TacticalTemplateSpec {
  const candidates = TACTICAL_TEMPLATES.filter((t) => {
    if (t.category !== params.category) return false;
    if (t.compatibleStages !== 'all' && !t.compatibleStages.includes(params.stage)) return false;
    if (t.compatibleOutcomes !== 'all' && !t.compatibleOutcomes.includes(params.winner)) return false;
    if (!t.requiredEvidence.every((req) => params.evidenceKeys.has(req))) return false;
    if (t.preferredClass && params.relevantClass && t.preferredClass !== params.relevantClass) {
      return false;
    }
    return true;
  });

  if (candidates.length > 0) {
    const maxEv = Math.max(...candidates.map((c) => c.requiredEvidence.length));
    const deepest = candidates.filter((c) => c.requiredEvidence.length === maxEv);
    const pool = deepest.length > 0 ? deepest : candidates;
    return pool[Math.abs(params.seed) % pool.length];
  }

  const byCat = TACTICAL_TEMPLATES.filter((t) => t.category === params.category);
  return byCat[0] ?? TACTICAL_TEMPLATES[TACTICAL_TEMPLATES.length - 1];
}

export function getMachineAbilityLabel(
  classId: UnitClassId,
  kind: 'basic' | 'passive' | 'super'
): string {
  if (kind === 'basic') return CLASS_DEFS[classId].basicAttackName.ai;
  if (kind === 'passive') return CLASS_DEFS[classId].passiveName.ai;
  return CLASS_DEFS[classId].superName.ai;
}
