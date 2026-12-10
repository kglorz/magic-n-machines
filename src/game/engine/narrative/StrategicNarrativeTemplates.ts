import type { HimPersonalityStage, Team } from '../types';
import type { NarrativeTemplate, StrategicObservationId } from './types';

export interface StrategicTemplateSpec extends NarrativeTemplate {
  category: StrategicObservationId;
  requiresPatternStatus?: 'persistent' | 'new' | 'resolved';
}

export const STRATEGIC_TEMPLATES: readonly StrategicTemplateSpec[] = [
  // 1. frontline_durability
  {
    templateId: 'strat_frontline_persistent',
    category: 'frontline_durability',
    compatibleStages: 'all',
    requiredEvidence: ['knight_core', 'persistent_threat'],
    compatibleOutcomes: 'all',
    requiredClasses: ['knight'],
    requiresPatternStatus: 'persistent',
    statement:
      'Your reliance on armored defenders remains unchanged. My legions must break your Knight vanguard before your formation stabilizes.',
    compactStatement:
      'Your reliance on Knight defenders remains unchanged; breaking that vanguard stays essential.',
    observationLabel: 'Observed threat',
    observationTitle: 'Frontline durability',
    proposedResponse: 'Evaluate anti-tank formations',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_frontline_player_win',
    category: 'frontline_durability',
    compatibleStages: ['observer', 'adversary', 'obsessive', 'conqueror', 'intended_master'],
    requiredEvidence: ['knight_core'],
    compatibleOutcomes: ['player'],
    requiredClasses: ['knight'],
    statement:
      'Your Knights proved more troublesome than anticipated. Their defensive formation deserves further analysis.',
    compactStatement:
      'Your Knights proved troublesome; their defensive formation demands closer study.',
    observationLabel: 'Observed threat',
    observationTitle: 'Frontline durability',
    proposedResponse: 'Evaluate anti-tank formations',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_frontline_ai_win',
    category: 'frontline_durability',
    compatibleStages: 'all',
    requiredEvidence: ['knight_core'],
    compatibleOutcomes: ['ai'],
    requiredClasses: ['knight'],
    statement:
      'My legions breached your armored Knights, yet their defensive endurance delayed the inevitable longer than acceptable.',
    compactStatement:
      'My legions breached your Knights, though their defense delayed the outcome.',
    observationLabel: 'Observed strength',
    observationTitle: 'Frontline durability',
    proposedResponse: 'Evaluate anti-tank formations',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_frontline_control_win',
    category: 'frontline_durability',
    compatibleStages: 'all',
    requiredEvidence: ['knight_core', 'knight_control'],
    compatibleOutcomes: ['player'],
    requiredClasses: ['knight'],
    statement:
      'Your knights have extended their control over the battlefield. Direct engagement is proving increasingly inefficient.',
    compactStatement:
      'Your knights expanded battlefield control; direct engagement proved inefficient.',
    observationLabel: 'Observed threat',
    observationTitle: 'Frontline control',
    proposedResponse: 'Evaluate alternative engagement formations',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_frontline_reflection_win',
    category: 'frontline_durability',
    compatibleStages: 'all',
    requiredEvidence: ['knight_core', 'knight_reflection'],
    compatibleOutcomes: ['player'],
    requiredClasses: ['knight'],
    statement:
      'Your knights have turned my ranged firepower against its source. Continued reliance on direct bombardment may prove inefficient.',
    compactStatement:
      'Your knights turned my ranged firepower back onto its source.',
    observationLabel: 'Observed threat',
    observationTitle: 'Reactive frontline defenses',
    proposedResponse: 'Evaluate alternative offensive formations',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_frontline_reflection_ai',
    category: 'frontline_durability',
    compatibleStages: 'all',
    requiredEvidence: ['knight_core', 'knight_reflection'],
    compatibleOutcomes: ['ai'],
    requiredClasses: ['knight'],
    statement:
      'Your knights deflected portions of my ranged barrage back at their attackers before my legions broke the line.',
    compactStatement:
      'Your knights deflected ranged fire back at my attackers before falling.',
    observationLabel: 'Observed threat',
    observationTitle: 'Reactive frontline defenses',
    proposedResponse: 'Evaluate alternative offensive formations',
    responseStatus: 'candidate',
  },

  // 2. backline_dominance
  {
    templateId: 'strat_backline_persistent',
    category: 'backline_dominance',
    compatibleStages: 'all',
    requiredEvidence: ['archer_core', 'persistent_threat'],
    compatibleOutcomes: 'all',
    requiredClasses: ['archer'],
    requiresPatternStatus: 'persistent',
    statement:
      'Despite my previous adjustments, your ranged warriors remain troublesome. Unchecked Archer fire still dictates sustained engagements.',
    compactStatement:
      'Despite prior adjustments, your Archers remain troublesome from the rear.',
    observationLabel: 'Observed threat',
    observationTitle: 'Backline firepower',
    proposedResponse: 'Evaluate gap-closer formations',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_backline_player_win',
    category: 'backline_dominance',
    compatibleStages: 'all',
    requiredEvidence: ['archer_core'],
    compatibleOutcomes: ['player'],
    requiredClasses: ['archer'],
    statement:
      'Your Archers operated undisturbed behind your vanguard and tore through my advancing ranks. That firing corridor must close.',
    compactStatement:
      'Your unchallenged Archers tore through my advancing legions.',
    observationLabel: 'Observed threat',
    observationTitle: 'Backline dominance',
    proposedResponse: 'Evaluate gap-closer formations',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_backline_ai_win',
    category: 'backline_dominance',
    compatibleStages: 'all',
    requiredEvidence: ['archer_core'],
    compatibleOutcomes: ['ai'],
    requiredClasses: ['archer'],
    statement:
      'My units overcame your resistance, though your Archers extracted an unacceptable toll before falling.',
    compactStatement:
      'My units prevailed, yet your Archers inflicted excessive backline attrition.',
    observationLabel: 'Observed strength',
    observationTitle: 'Backline dominance',
    proposedResponse: 'Evaluate gap-closer formations',
    responseStatus: 'candidate',
  },

  // 3. assassin_threats
  {
    templateId: 'strat_assassin_threat_win',
    category: 'assassin_threats',
    compatibleStages: 'all',
    requiredEvidence: ['assassin_core'],
    compatibleOutcomes: ['player'],
    requiredClasses: ['assassin'],
    statement:
      'Your Assassins bypassed my front line and severed key support units. Future deployments cannot leave my rear exposed.',
    compactStatement:
      'Your Assassins bypassed my vanguard and disrupted rear units.',
    observationLabel: 'Observed threat',
    observationTitle: 'Assassin threats',
    proposedResponse: 'Evaluate flank screening lines',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_assassin_threat_ai',
    category: 'assassin_threats',
    compatibleStages: 'all',
    requiredEvidence: ['assassin_core'],
    compatibleOutcomes: ['ai'],
    requiredClasses: ['assassin'],
    statement:
      'Your Assassins threatened my rear formations before my legions neutralized them. Flank discipline requires stricter safeguards.',
    compactStatement:
      'Your Assassins pressured my flanks; tighter rear screening is warranted.',
    observationLabel: 'Observed strength',
    observationTitle: 'Assassin threats',
    proposedResponse: 'Evaluate flank screening lines',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_assassin_infiltration_win',
    category: 'assassin_threats',
    compatibleStages: 'all',
    requiredEvidence: ['assassin_core', 'assassin_infiltration'],
    compatibleOutcomes: ['player'],
    requiredClasses: ['assassin'],
    statement:
      'Your assassins have exploited gaps in my defensive formations. My vulnerable units require greater protection.',
    compactStatement:
      'Your assassins exploited defensive gaps; vulnerable backline units need protection.',
    observationLabel: 'Observed threat',
    observationTitle: 'Backline infiltration',
    proposedResponse: 'Evaluate protected formations',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_assassin_chain_stealth',
    category: 'assassin_threats',
    compatibleStages: 'all',
    requiredEvidence: ['assassin_core', 'assassin_chain_stealth'],
    compatibleOutcomes: ['player'],
    requiredClasses: ['assassin'],
    statement:
      'Your assassins eliminated weakened targets and vanished before my legions could lock down the flank.',
    compactStatement:
      'Your assassins chained stealth eliminations before my vanguard could react.',
    observationLabel: 'Observed threat',
    observationTitle: 'Execution stealth cycles',
    proposedResponse: 'Evaluate anti-flank screening',
    responseStatus: 'candidate',
  },

  // 4. sustained_melee_pressure
  {
    templateId: 'strat_melee_pressure_win',
    category: 'sustained_melee_pressure',
    compatibleStages: 'all',
    requiredEvidence: ['barbarian_core'],
    compatibleOutcomes: ['player'],
    requiredClasses: ['barbarian'],
    statement:
      'Your Barbarians overwhelmed close-quarters exchanges through relentless fury and self-sustained endurance.',
    compactStatement:
      'Your Barbarians overwhelmed melee exchanges with relentless pressure.',
    observationLabel: 'Observed threat',
    observationTitle: 'Sustained melee pressure',
    proposedResponse: 'Evaluate kite and cleave spacing',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_melee_pressure_ai',
    category: 'sustained_melee_pressure',
    compatibleStages: 'all',
    requiredEvidence: ['barbarian_core'],
    compatibleOutcomes: ['ai'],
    requiredClasses: ['barbarian'],
    statement:
      'My legions contained your Barbarians, though their aggressive melee surge tested my forward spacing.',
    compactStatement:
      'My units contained your Barbarians despite heavy frontline brawl pressure.',
    observationLabel: 'Observed strength',
    observationTitle: 'Sustained melee pressure',
    proposedResponse: 'Evaluate kite and cleave spacing',
    responseStatus: 'candidate',
  },

  // 5. magical_area_damage
  {
    templateId: 'strat_magic_aoe_win',
    category: 'magical_area_damage',
    compatibleStages: ['observer', 'adversary', 'obsessive', 'conqueror', 'intended_master'],
    requiredEvidence: ['mage_core'],
    compatibleOutcomes: ['player'],
    requiredClasses: ['mage'],
    statement:
      'Your Mages punished clustered Machine formations with volatile arcane blasts and paralyzing control. Interesting.',
    compactStatement:
      'Your Mages punished clustered Machine ranks with arcane blasts and control.',
    observationLabel: 'Observed threat',
    observationTitle: 'Magical area damage',
    proposedResponse: 'Evaluate dispersed strike lines',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_magic_aoe_ai',
    category: 'magical_area_damage',
    compatibleStages: 'all',
    requiredEvidence: ['mage_core'],
    compatibleOutcomes: ['ai'],
    requiredClasses: ['mage'],
    statement:
      'Arcane fire disrupted portions of my legion before collapse. Wider deployment lanes will deny that leverage.',
    compactStatement:
      'Your arcane fire disrupted clustered ranks; wider spacing will counter it.',
    observationLabel: 'Observed strength',
    observationTitle: 'Magical area damage',
    proposedResponse: 'Evaluate dispersed strike lines',
    responseStatus: 'candidate',
  },

  // 6. synergy_dependency
  {
    templateId: 'strat_synergy_core',
    category: 'synergy_dependency',
    compatibleStages: 'all',
    requiredEvidence: ['active_synergy'],
    compatibleOutcomes: 'all',
    statement:
      'Your army relies heavily on synchronized class pairings. Dissecting that shared doctrine is an elementary problem.',
    compactStatement:
      'Your army depends on linked class synergies that can be countered.',
    observationLabel: 'Observed pattern',
    observationTitle: 'Synergy dependency',
    proposedResponse: 'Evaluate counter-synergy drafts',
    responseStatus: 'candidate',
  },

  // 7. formation_predictability
  {
    templateId: 'strat_predictable_ai_win',
    category: 'formation_predictability',
    compatibleStages: ['conqueror', 'intended_master', 'adversary', 'observer', 'obsessive'],
    requiredEvidence: ['repeated_formation'],
    compatibleOutcomes: ['ai'],
    statement:
      'You repeat the same battle array expecting a different outcome. My evolutionary archive exploited your predictability.',
    compactStatement:
      'You deployed a familiar array, allowing my archive to counter it.',
    observationLabel: 'Observed vulnerability',
    observationTitle: 'Formation predictability',
    proposedResponse: 'Lock proven counter-formations',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_predictable_player_win',
    category: 'formation_predictability',
    compatibleStages: 'all',
    requiredEvidence: ['repeated_formation'],
    compatibleOutcomes: ['player'],
    statement:
      'You held to a familiar formation and still prevailed. That consistency gives my archive an unmistakable target.',
    compactStatement:
      'Your recurring formation succeeded, giving my archive clear counter data.',
    observationLabel: 'Observed pattern',
    observationTitle: 'Formation predictability',
    proposedResponse: 'Specialize counter-formation placement',
    responseStatus: 'candidate',
  },

  // 8. formation_diversity
  {
    templateId: 'strat_diversity_combined',
    category: 'formation_diversity',
    compatibleStages: 'all',
    requiredEvidence: ['diverse_roster'],
    compatibleOutcomes: 'all',
    statement:
      'Your mixed-role roster covers multiple engagement ranges cleanly, denying my legions an obvious structural weak point.',
    compactStatement:
      'Your balanced multi-class roster denies my legions a single weak point.',
    observationLabel: 'Observed strength',
    observationTitle: 'Formation diversity',
    proposedResponse: 'Evaluate multi-role counter drafts',
    responseStatus: 'candidate',
  },

  // 9. tier_concentration
  {
    templateId: 'strat_tier_concentration',
    category: 'tier_concentration',
    compatibleStages: 'all',
    requiredEvidence: ['high_tier_core'],
    compatibleOutcomes: 'all',
    statement:
      'You concentrated Valor in a few promoted units. Eliminating those apex warriors collapses your strength.',
    compactStatement:
      'You invested Valor in your strongest units. Focusing on them breaks your line.',
    observationLabel: 'Observed pattern',
    observationTitle: 'Tier concentration',
    proposedResponse: 'Match promoted Machine tiers',
    responseStatus: 'candidate',
  },

  // 10. deployment_vulnerability
  {
    templateId: 'strat_deployment_vuln',
    category: 'deployment_vulnerability',
    compatibleStages: 'all',
    requiredEvidence: ['exposed_backline'],
    compatibleOutcomes: 'all',
    statement:
      'You left delicate ranged specialists insufficiently shielded on the field. My legions will continue punishing careless placement.',
    compactStatement:
      'Exposed ranged placement gave my units an avoidable opening.',
    observationLabel: 'Observed vulnerability',
    observationTitle: 'Deployment vulnerability',
    proposedResponse: 'Press exposed ranged lanes',
    responseStatus: 'candidate',
  },

  // 11. strategic_adaptation
  {
    templateId: 'strat_adaptation_resolved',
    category: 'strategic_adaptation',
    compatibleStages: ['observer', 'adversary', 'obsessive', 'intended_master', 'conqueror'],
    requiredEvidence: ['strategy_shift', 'resolved_threat'],
    compatibleOutcomes: 'all',
    requiresPatternStatus: 'resolved',
    statement:
      'You have corrected a weakness I previously identified. An interesting development—recalibration begins immediately.',
    compactStatement:
      'You corrected a prior weakness; recalibrating strategic counter-drafts.',
    observationLabel: 'Observed pattern',
    observationTitle: 'Strategic adaptation',
    proposedResponse: 'Track emerging combat doctrine',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_adaptation_shift',
    category: 'strategic_adaptation',
    compatibleStages: 'all',
    requiredEvidence: ['strategy_shift'],
    compatibleOutcomes: 'all',
    statement:
      'You overhauled your battle composition to evade my archive. Adaptability buys time, not salvation.',
    compactStatement:
      'You shifted army composition to evade my archive; updating counter-models.',
    observationLabel: 'Observed pattern',
    observationTitle: 'Strategic adaptation',
    proposedResponse: 'Evaluate emerging human synergies',
    responseStatus: 'candidate',
  },

  // 12. endurance_advantage
  {
    templateId: 'strat_endurance_sd',
    category: 'endurance_advantage',
    compatibleStages: 'all',
    requiredEvidence: ['endurance_battle'],
    compatibleOutcomes: ['player'],
    statement:
      'Your defenses dragged the engagement into attrition and outlasted my creations. Future drafts require sharper finishing power.',
    compactStatement:
      'Your ranks outlasted my legions in prolonged attrition.',
    observationLabel: 'Observed threat',
    observationTitle: 'Endurance advantage',
    proposedResponse: 'Prioritize higher-burst drafts',
    responseStatus: 'candidate',
  },
  {
    templateId: 'strat_endurance_ai',
    category: 'endurance_advantage',
    compatibleStages: 'all',
    requiredEvidence: ['endurance_battle'],
    compatibleOutcomes: ['ai'],
    statement:
      'The engagement stretched to endurance thresholds before my legions prevailed. Faster decisive breakdowns are preferable.',
    compactStatement:
      'Victory came only through prolonged attrition; sharper burst is needed.',
    observationLabel: 'Observed pattern',
    observationTitle: 'Endurance contest',
    proposedResponse: 'Prioritize higher-burst drafts',
    responseStatus: 'candidate',
  },

  // 13. effective_machine_composition
  {
    templateId: 'strat_machine_comp_win',
    category: 'effective_machine_composition',
    compatibleStages: 'all',
    requiredEvidence: ['ai_victory_margin'],
    compatibleOutcomes: ['ai'],
    statement:
      'My compiled Machine formation dismantled your resistance cleanly. Superior structure renders mortal improvisation irrelevant.',
    compactStatement:
      'My compiled Machine formation dismantled your squad with clean control.',
    observationLabel: 'Observed strength',
    observationTitle: 'Effective Machine composition',
    proposedResponse: 'Refine proven legion drafts',
    responseStatus: 'retain',
  },

  // 14. Evidence-based fallback
  {
    templateId: 'strat_baseline_fallback',
    category: 'strategic_baseline_record',
    compatibleStages: 'all',
    requiredEvidence: ['formation_recorded'],
    compatibleOutcomes: 'all',
    statement:
      'Your formation has been recorded. Further encounters will reveal the most effective response.',
    compactStatement:
      'Your formation is recorded; further clashes will sharpen my response.',
    observationLabel: 'Observed pattern',
    observationTitle: 'Army composition recorded',
    proposedResponse: 'Expand strategic analysis',
    responseStatus: 'investigate',
  },
];

export function pickStrategicTemplate(params: {
  category: StrategicObservationId;
  stage: HimPersonalityStage;
  winner: Team;
  patternStatus?: 'persistent' | 'new' | 'resolved' | 'none';
  evidenceKeys: ReadonlySet<string>;
  seed: number;
}): StrategicTemplateSpec {
  const candidates = STRATEGIC_TEMPLATES.filter((t) => {
    if (t.category !== params.category) return false;
    if (t.compatibleStages !== 'all' && !t.compatibleStages.includes(params.stage)) return false;
    if (t.compatibleOutcomes !== 'all' && !t.compatibleOutcomes.includes(params.winner)) return false;
    if (!t.requiredEvidence.every((req) => params.evidenceKeys.has(req))) return false;
    if (t.requiresPatternStatus && t.requiresPatternStatus !== params.patternStatus) return false;
    return true;
  });

  if (candidates.length === 0) {
    const sameCat = STRATEGIC_TEMPLATES.filter((t) => t.category === params.category);
    return sameCat[0] ?? STRATEGIC_TEMPLATES[STRATEGIC_TEMPLATES.length - 1];
  }

  // Prefer pattern-specific templates first, then templates matching deeper specific evidence
  const specific = candidates.filter((c) => Boolean(c.requiresPatternStatus));
  const pool =
    specific.length > 0
      ? specific
      : (() => {
          const maxEv = Math.max(...candidates.map((c) => c.requiredEvidence.length));
          const deepest = candidates.filter((c) => c.requiredEvidence.length === maxEv);
          return deepest.length > 0 ? deepest : candidates;
        })();
  return pool[Math.abs(params.seed) % pool.length];
}
