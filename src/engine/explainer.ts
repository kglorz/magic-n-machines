import { CLASS_DEFS } from './classes';
import { makeSeedList } from './rng';
import { runBattleSimulation } from './simulator';
import {
  AblationImpact,
  BattleExplanation,
  ClassPSOProfile,
  PlacedUnit,
  UnitClassId,
  YearLog,
} from './types';

export function buildBattleExplanation(params: {
  epoch: number;
  year: number;
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  playerWeights: ClassPSOProfile;
  aiWeights: ClassPSOProfile;
  currentEpochLogs: readonly YearLog[];
  trainingHistory: readonly YearLog[];
  isOverclock: boolean;
  seed: number;
  aiValidated: boolean;
}): BattleExplanation {
  const { playerFormation, aiFormation, playerWeights, aiWeights, currentEpochLogs, trainingHistory } = params;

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
  const compositionReasons: string[] = [];

  const aiCounts = new Map<UnitClassId, number>();
  for (const u of aiFormation) {
    aiCounts.set(u.classId, (aiCounts.get(u.classId) ?? 0) + 1);
  }
  const aiSummary = Array.from(aiCounts.entries())
    .map(([c, n]) => `${n}x ${CLASS_DEFS[c].aiName}`)
    .join(', ');

  if (params.epoch === 1 && params.year === 1) {
    return {
      headline: `Epoch 1, Year 1: AI evolved ${aiSummary} for its opening squad.`,
      compositionReasons: [
        `No prior battle logs existed yet, so the Genetic Algorithm evolved an opening squad (${aiSummary}) via sparring simulations.`,
        'Starting Year 2, the Genetic Algorithm evolves counter-formations directly from your recorded matches.',
      ],
      tacticalReasons: params.aiValidated
        ? ['Dual-PSO tuned targeting and positioning weights and passed 30-seed validation.']
        : ['Tactical PSO weights stayed balanced near 0.50 for the opening match.'],
      ablations,
    };
  }

  // Historical frequency insight
  const totalLogs = Math.max(1, history.length);

  if (history.length > 0) {
    let bestHistClass: UnitClassId | null = null;
    let bestPct = 0;
    for (const cls of ['knight', 'archer', 'mage', 'barbarian', 'assassin'] as UnitClassId[]) {
      const yearsWith = history.filter((l) => l.playerFormation.some((u) => u.classId === cls)).length;
      const pct = Math.round((yearsWith / totalLogs) * 100);
      if (pct > bestPct) {
        bestPct = pct;
        bestHistClass = cls;
      }
    }
    if (bestHistClass) {
      compositionReasons.push(
        `AI observed ${bestPct}% of your recorded Years fielded ${CLASS_DEFS[bestHistClass].playerName}, so it selected ${aiSummary}.`
      );
    }
  } else {
    compositionReasons.push(`AI evolved ${aiSummary} against your prior Epoch profile.`);
  }

  if (ablations.length > 0) {
    const topThreat = ablations[0];
    const deltaPct = Math.round(topThreat.deltaWinRate * 100);
    if (deltaPct > 0) {
      compositionReasons.push(
        `Ablation check: removing your ${CLASS_DEFS[topThreat.classId].playerName} boosts AI win rate by +${deltaPct}%, making it the AI’s primary counter target.`
      );
    } else {
      compositionReasons.push(
        `Your ${CLASS_DEFS[topThreat.classId].playerName} had the highest tactical impact in simulation.`
      );
    }
  }

  // Tactical PSO deltas vs 0.5 default
  const tacticalReasons: string[] = [];
  if (!params.aiValidated) {
    tacticalReasons.push(
      'Held-out 30-seed validation found no reliable edge over 0.50 defaults, so AI kept balanced 0.50 tactical weights.'
    );
  } else {
    for (const cls of Array.from(aiCounts.keys())) {
      const w = aiWeights[cls];
      const name = CLASS_DEFS[cls].aiName;
      if (cls === 'archer' || cls === 'mage') {
        if (w.d_kite >= 0.65) {
          tacticalReasons.push(`${name}s kite more aggressively (d_kite ${w.d_kite.toFixed(2)} vs 0.50) to keep distance.`);
        } else if (w.d_kite <= 0.35) {
          tacticalReasons.push(`${name}s hold ground instead of kiting (d_kite ${w.d_kite.toFixed(2)} vs 0.50) to maximize DPS.`);
        }
      }
      if (w.w_lowestHP >= 0.68) {
        tacticalReasons.push(`${name}s prioritize finishing wounded targets (w_lowestHP ${w.w_lowestHP.toFixed(2)}).`);
      } else if (w.w_threat >= 0.68) {
        tacticalReasons.push(`${name}s focus high-ATK carries (w_threat ${w.w_threat.toFixed(2)}).`);
      }
      if (w.p_super >= 0.68 && (cls === 'mage' || cls === 'archer' || cls === 'barbarian')) {
        tacticalReasons.push(`${name}s hold Mana longer (p_super ${w.p_super.toFixed(2)}) for multi-target Super hits.`);
      }
    }
    if (tacticalReasons.length === 0) {
      tacticalReasons.push('PSO fine-tuned target priority slightly around the 0.50 baseline and passed 30-seed validation.');
    }
  }

  return {
    headline: `Why the AI fielded ${aiSummary}`,
    compositionReasons,
    tacticalReasons,
    ablations,
  };
}
