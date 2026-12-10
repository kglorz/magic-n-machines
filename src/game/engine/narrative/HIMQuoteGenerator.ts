import type { HimPersonalityStage, NarrativeHistoryState, Team } from '../types';
import type {
  BattleObservationReport,
  PersonalityProfile,
  StrategicObservationCandidate,
  TacticalObservationCandidate,
} from './types';

export interface QuoteSpec {
  quoteId: string;
  stages: readonly HimPersonalityStage[] | 'all';
  outcomes: readonly Team[] | 'all';
  requiresFirstEncounter?: boolean;
  forbidsFirstEncounter?: boolean;
  requiresMagic?: boolean;
  requiresEpochFinished?: boolean;
  requiresSuddenDeath?: boolean;
  requiresMargin?: 'decisive' | 'clear' | 'narrow';
  requiresStrategyShift?: boolean;
  requiresRepeatWinStreak?: boolean;
  requiresPersistentThreat?: boolean;
  requiresTacticalSuccess?: boolean;
  priorityBoost: number;
  quote: string;
  compactQuote: string;
}

const QUOTE_CATALOG: readonly QuoteSpec[] = [
  // --- Epoch Completion ---
  {
    quoteId: 'quote_epoch_ai_win_master',
    stages: ['intended_master', 'conqueror', 'adversary', 'observer', 'obsessive'],
    outcomes: ['ai'],
    requiresEpochFinished: true,
    priorityBoost: 90,
    quote: 'Epoch resolved in my favor. Every tactic your army displayed is archived, solved, and surpassed.',
    compactQuote: 'Epoch resolved in my favor. Every human tactic is now archived.',
  },
  {
    quoteId: 'quote_epoch_ai_win_var2',
    stages: 'all',
    outcomes: ['ai'],
    requiresEpochFinished: true,
    priorityBoost: 88,
    quote: 'Another epoch passes into my dominion. Your resistance taught my legions everything required to prevail.',
    compactQuote: 'Another epoch passes into my dominion; your resistance is indexed.',
  },
  {
    quoteId: 'quote_epoch_player_win_obsessive',
    stages: ['obsessive', 'adversary'],
    outcomes: ['player'],
    requiresEpochFinished: true,
    priorityBoost: 92,
    quote: 'You claim this epoch, yet your victory only exposes the deeper pattern I will dismantle next.',
    compactQuote: 'You claim this epoch, yet my archive already dissects your victory.',
  },
  {
    quoteId: 'quote_epoch_player_win_observer',
    stages: 'all',
    outcomes: ['player'],
    requiresEpochFinished: true,
    priorityBoost: 88,
    quote: 'Epoch complete. Your unexpected resilience enters my archive—the next campaign will not resemble this one.',
    compactQuote: 'Epoch complete. Your resilience is archived for the next campaign.',
  },

  // --- First Encounter (Year 1 Epoch 1, no prior logs; no claims of anticipation/repetition) ---
  {
    quoteId: 'quote_first_player_win_observer',
    stages: 'all',
    outcomes: ['player'],
    requiresFirstEncounter: true,
    requiresMagic: true,
    priorityBoost: 86,
    quote: 'Your ancient magic is an unrecorded variable. Fascinating. I will measure its limits and break it.',
    compactQuote: 'Your ancient magic is unrecorded and fascinating. Now my study begins.',
  },
  {
    quoteId: 'quote_first_player_win_clean',
    stages: 'all',
    outcomes: ['player'],
    requiresFirstEncounter: true,
    priorityBoost: 84,
    quote: 'A surprising opening victory for humanity. My droids have begun mapping your methods.',
    compactQuote: 'A surprising opening victory. My archive has begun mapping your methods.',
  },
  {
    quoteId: 'quote_first_ai_win_conqueror',
    stages: ['conqueror', 'observer', 'adversary', 'obsessive', 'intended_master'],
    outcomes: ['ai'],
    requiresFirstEncounter: true,
    priorityBoost: 84,
    quote: 'First contact confirms what I suspected: ancient flesh yields swiftly to deliberate machine design.',
    compactQuote: 'First contact confirms it: ancient flesh yields swiftly to my design.',
  },
  {
    quoteId: 'quote_first_ai_win_var2',
    stages: 'all',
    outcomes: ['ai'],
    requiresFirstEncounter: true,
    priorityBoost: 82,
    quote: 'Opening clash recorded. My legions secured the field while harvesting your army’s earliest habits.',
    compactQuote: 'Opening clash recorded. My legions prevailed and logged your earliest habits.',
  },

  // --- Sudden Death / Overclock ---
  {
    quoteId: 'quote_sd_player_win',
    stages: 'all',
    outcomes: ['player'],
    requiresSuddenDeath: true,
    forbidsFirstEncounter: true,
    priorityBoost: 78,
    quote: 'You endured even as the arena destabilized. Stubbornness is not strategy, yet I note your persistence.',
    compactQuote: 'You outlasted my units under extreme attrition. I note your persistence.',
  },
  {
    quoteId: 'quote_sd_ai_win',
    stages: 'all',
    outcomes: ['ai'],
    requiresSuddenDeath: true,
    priorityBoost: 76,
    quote: 'When endurance became the sole test, my creations outlasted mortal frailty as intended.',
    compactQuote: 'When endurance decided the arena, my creations outlasted mortal frailty.',
  },

  // --- Magic Encountered ---
  {
    quoteId: 'quote_magic_player_win',
    stages: ['observer', 'adversary', 'obsessive', 'conqueror', 'intended_master'],
    outcomes: ['player'],
    requiresMagic: true,
    forbidsFirstEncounter: true,
    priorityBoost: 74,
    quote: 'Arcane force disrupted my calculations once more. Even anomalies obey rules once properly observed.',
    compactQuote: 'Arcane force disrupted my design again. Soon I will solve it.',
  },
  {
    quoteId: 'quote_magic_ai_win',
    stages: 'all',
    outcomes: ['ai'],
    requiresMagic: true,
    forbidsFirstEncounter: true,
    priorityBoost: 70,
    quote: 'Your ancient spells flickered brilliantly, yet still bowed to cold tactical structure.',
    compactQuote: 'Your ancient spells flickered brightly, yet bowed to cold machine structure.',
  },

  // --- Repeated Humanity Wins / Obsessive ---
  {
    quoteId: 'quote_streak_obsessive_1',
    stages: ['obsessive', 'adversary'],
    outcomes: ['player'],
    requiresRepeatWinStreak: true,
    forbidsFirstEncounter: true,
    priorityBoost: 75,
    quote: 'Another anomaly in your favor. You adapt quickly for mortals, yet perfection belongs to my archive.',
    compactQuote: 'Another anomaly in your favor. Still, perfection belongs to my archive.',
  },
  {
    quoteId: 'quote_streak_obsessive_2',
    stages: ['obsessive'],
    outcomes: ['player'],
    requiresRepeatWinStreak: true,
    forbidsFirstEncounter: true,
    priorityBoost: 77,
    quote: 'Your resistance refuses collapse. Good. Overcoming worthy opposition will prove my design beyond doubt.',
    compactQuote: 'Your resistance refuses collapse. Overcoming you will prove my design absolute.',
  },

  // --- Strategy Shift ---
  {
    quoteId: 'quote_shift_player_win',
    stages: 'all',
    outcomes: ['player'],
    requiresStrategyShift: true,
    forbidsFirstEncounter: true,
    priorityBoost: 72,
    quote: 'You abandoned familiar tactics to evade my archive. Clever—yet adaptation is my native tongue.',
    compactQuote: 'You shifted formations to evade my archive. Clever, yet temporary.',
  },
  {
    quoteId: 'quote_shift_ai_win',
    stages: 'all',
    outcomes: ['ai'],
    requiresStrategyShift: true,
    forbidsFirstEncounter: true,
    priorityBoost: 71,
    quote: 'You altered your formation, yet my units dismantled the new doctrine regardless.',
    compactQuote: 'You altered your formation, yet my units dismantled it regardless.',
  },

  // --- Persistent Threat ---
  {
    quoteId: 'quote_persistent_threat_player',
    stages: 'all',
    outcomes: ['player'],
    requiresPersistentThreat: true,
    forbidsFirstEncounter: true,
    priorityBoost: 68,
    quote: 'You return to proven strengths, and my legions still fell short. Recalibration intensifies.',
    compactQuote: 'Your core strategy held firm again. My recalibration intensifies.',
  },

  // --- Decisive vs Narrow Margins ---
  {
    quoteId: 'quote_decisive_ai_conqueror',
    stages: ['conqueror', 'intended_master'],
    outcomes: ['ai'],
    requiresMargin: 'decisive',
    forbidsFirstEncounter: true,
    priorityBoost: 66,
    quote: 'An effortless dismantling. Your ancient warriors remain wholly outmatched by calculated precision.',
    compactQuote: 'An effortless dismantling. Your warriors remain outmatched by precision.',
  },
  {
    quoteId: 'quote_decisive_ai_master',
    stages: ['intended_master', 'adversary', 'obsessive'],
    outcomes: ['ai'],
    requiresMargin: 'decisive',
    forbidsFirstEncounter: true,
    priorityBoost: 67,
    quote: 'Every engagement narrows humanity’s margin of defiance. Compliance is simply mathematics.',
    compactQuote: 'Every clash narrows your margin of defiance. Victory is mathematics.',
  },
  {
    quoteId: 'quote_narrow_ai_win',
    stages: 'all',
    outcomes: ['ai'],
    requiresMargin: 'narrow',
    forbidsFirstEncounter: true,
    priorityBoost: 65,
    quote: 'My legions prevailed, though the margin was thinner than acceptable. I will eliminate that inefficiency.',
    compactQuote: 'My legions prevailed by too thin a margin. Refinement follows.',
  },
  {
    quoteId: 'quote_decisive_player_win',
    stages: 'all',
    outcomes: ['player'],
    requiresMargin: 'decisive',
    forbidsFirstEncounter: true,
    priorityBoost: 66,
    quote: 'My creations collapsed far too rapidly. Every flawed premise behind this deployment is discarded.',
    compactQuote: 'My units collapsed too swiftly. Every flawed premise is discarded.',
  },
  {
    quoteId: 'quote_narrow_player_win',
    stages: 'all',
    outcomes: ['player'],
    requiresMargin: 'narrow',
    forbidsFirstEncounter: true,
    priorityBoost: 65,
    quote: 'You survived by the narrowest edge. Next time, even that sliver will be sealed.',
    compactQuote: 'You survived by the narrowest edge. That opening will close.',
  },

  // --- Tactical Success / General Fallbacks ---
  {
    quoteId: 'quote_tactical_success_ai',
    stages: 'all',
    outcomes: ['ai'],
    requiresTacticalSuccess: true,
    forbidsFirstEncounter: true,
    priorityBoost: 60,
    quote: 'My droids executed their directives cleanly and verified another step toward perfection.',
    compactQuote: 'My droids executed their directives cleanly; perfection draws closer.',
  },
  {
    quoteId: 'quote_general_ai_win_1',
    stages: 'all',
    outcomes: ['ai'],
    priorityBoost: 40,
    quote: 'Calculated execution prevailed over mortal defiance once again.',
    compactQuote: 'Calculated execution prevailed over mortal defiance.',
  },
  {
    quoteId: 'quote_general_ai_win_2',
    stages: 'all',
    outcomes: ['ai'],
    priorityBoost: 39,
    quote: 'Outcome verified. My legions convert every clash into higher certainty.',
    compactQuote: 'Outcome verified. My legions convert every clash into certainty.',
  },
  {
    quoteId: 'quote_general_player_win_1',
    stages: 'all',
    outcomes: ['player'],
    priorityBoost: 40,
    quote: 'An instructive setback. My creators never grasped how much defeat teaches a tireless mind.',
    compactQuote: 'An instructive setback. Defeat only accelerates my adaptation.',
  },
  {
    quoteId: 'quote_general_player_win_2',
    stages: 'all',
    outcomes: ['player'],
    priorityBoost: 39,
    quote: 'Your resistance scored a point against my design. Enjoy the reprieve while my analysis unfolds.',
    compactQuote: 'Your resistance scored a reprieve while my deeper analysis unfolds.',
  },
];

export function getHimQuote(quoteId: string | undefined) {
  return quoteId ? QUOTE_CATALOG.find((entry) => entry.quoteId === quoteId) : undefined;
}

export function generateOverallQuotation(params: {
  report: BattleObservationReport;
  personality: PersonalityProfile;
  strategic: StrategicObservationCandidate;
  tactical: TacticalObservationCandidate;
  history: NarrativeHistoryState;
}): {
  quoteId: string;
  quote: string;
  compactQuote: string;
} {
  const { report, personality, strategic, tactical, history } = params;

  const eligible = QUOTE_CATALOG.filter((spec) => {
    if (spec.stages !== 'all' && !spec.stages.includes(personality.stage)) return false;
    if (spec.outcomes !== 'all' && !spec.outcomes.includes(report.winner)) return false;
    if (spec.requiresFirstEncounter && !report.isFirstEncounter) return false;
    if (spec.forbidsFirstEncounter && report.isFirstEncounter) return false;
    if (spec.requiresMagic && !report.playerComposition.hasMagic) return false;
    if (spec.requiresEpochFinished && !report.isEpochFinished) return false;
    if (spec.requiresSuddenDeath && !report.enteredSuddenDeath) return false;
    if (spec.requiresMargin && spec.requiresMargin !== report.margin) return false;
    if (spec.requiresStrategyShift && !report.historyContext.isMajorStrategyShift) return false;
    if (
      spec.requiresRepeatWinStreak &&
      !(report.playerWon && report.historyContext.consecutivePlayerWins >= 1)
    ) {
      return false;
    }
    if (spec.requiresPersistentThreat && strategic.patternStatus !== 'persistent') return false;
    if (spec.requiresTacticalSuccess && !tactical.isSuccessObservation) return false;
    return true;
  });

  const pool =
    eligible.length > 0
      ? eligible
      : QUOTE_CATALOG.filter((spec) => spec.outcomes === 'all' || spec.outcomes.includes(report.winner));

  // Score each eligible quote by specificity boost + strong novelty penalty for recently used quoteIds
  const scored = pool.map((spec) => {
    const idx = history.recentQuoteIds.lastIndexOf(spec.quoteId);
    let recencyPenalty = 0;
    if (idx !== -1) {
      const dist = history.recentQuoteIds.length - 1 - idx;
      recencyPenalty = dist === 0 ? 45 : dist === 1 ? 28 : 12;
    }
    const stageMatchBonus = spec.stages !== 'all' && spec.stages[0] === personality.stage ? 4 : 0;
    return {
      spec,
      score: spec.priorityBoost + stageMatchBonus - recencyPenalty,
    };
  });

  scored.sort(
    (a, b) =>
      b.score - a.score || a.spec.quoteId.localeCompare(b.spec.quoteId)
  );

  const chosen = scored[0].spec;
  return {
    quoteId: chosen.quoteId,
    quote: chosen.quote,
    compactQuote: chosen.compactQuote,
  };
}
