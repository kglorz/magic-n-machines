import {
  getBattleTelemetry,
  getStableUnitLabels,
  getUnitDisplayName,
  getUnitFactionLabel,
  getUnitTierLabel,
} from './telemetry';
import {
  BattleResult,
  BattleTelemetrySummary,
  BattleUnitTelemetry,
  Team,
  UnitClassId,
} from './types';

export interface MvpCategoryBreakdown {
  offense: number;
  healPrevention: number;
  controlProtection: number;
  eliminations: number;
  survival: number;
}

export interface MvpHighlightMetric {
  key: string;
  label: string;
  value: string;
}

export interface MvpAward {
  unitId: string;
  displayName: string;
  baseName: string;
  team: Team;
  factionLabel: string;
  classId: UnitClassId;
  tier: 1 | 2 | 3;
  tierLabel: string;
  title: string;
  totalScore: number;
  roleScore: number;
  categories: MvpCategoryBreakdown;
  activeWeights: MvpCategoryBreakdown;
  highlights: MvpHighlightMetric[];
  explanationText: string;
  telemetry: BattleUnitTelemetry;
}

/**
 * Deterministic Most Valuable Piece (MVP) scoring weights.
 *
 * Scoring formula & design notes:
 * - Only units from the winning team (`result.winner`) are eligible.
 * - Five normalized categories combine to form the composite contribution score:
 *   1. Offense (0.30): actual HP damage dealt (excludes overkill & Sudden Death drain).
 *   2. Healing & Damage Prevention (0.25): effective healing (overheal excluded) +
 *      personal shield absorption (unused shield capacity excluded).
 *   3. Crowd Control & Ally Protection (0.20): realized enemy CC duration in ms
 *      (non-overlapping Freeze > Stun > Taunt ticks) + ally protection value
 *      (ally shield damage absorbed + taunted hits intercepted * 8).
 *   4. Eliminations (0.15): direct normal-combat enemy kills (Sudden Death excluded).
 *   5. Survival (0.10): 65% time-alive ratio + 35% surviving final HP standing.
 * - Sub-metrics within a category are averaged only across sub-metrics that had > 0
 *   total across the winning squad so zero/unavailable mechanics do not distort scores.
 * - Categories where the entire winning squad scored 0 have their weight redistributed
 *   proportionally across active categories.
 * - Raw `actualDamageTaken` is intentionally NOT rewarded so unmitigated tanking or
 *   early deaths never inflate defensive scores.
 * - Tie-breaking order: composite totalScore -> class role alignment score ->
 *   actualDamageDealt -> (healingDone + shieldAbsorbed + allyProtectionValue) ->
 *   ccInflictedMs -> kills -> survivedMs -> survived -> finalHp/maxHp -> unitId.
 * - Limitations: strictly cosmetic award (grants zero Valor, stats, or progression);
 *   archived legacy saves without `result.telemetry` fall back to available damage,
 *   kills, and survival metrics with healing/shield/CC reported as 0.
 */
export const MVP_CATEGORY_WEIGHTS: MvpCategoryBreakdown = {
  offense: 0.30,
  healPrevention: 0.25,
  controlProtection: 0.20,
  eliminations: 0.15,
  survival: 0.10,
};

const ROLE_PRIORITIES: Record<UnitClassId, (keyof MvpCategoryBreakdown)[]> = {
  knight: ['controlProtection', 'healPrevention', 'survival'],
  barbarian: ['offense', 'healPrevention', 'eliminations'],
  assassin: ['eliminations', 'offense', 'survival'],
  archer: ['offense', 'eliminations', 'survival'],
  mage: ['controlProtection', 'offense', 'eliminations'],
};

function computeSurvivalRaw(unit: BattleUnitTelemetry, durationMs: number): number {
  const denom = Math.max(1, durationMs);
  const timeRatio = Math.min(1, Math.max(0, unit.survivedMs / denom));
  const hpRatio = unit.survived && unit.maxHp > 0 ? Math.max(0, Math.min(1, unit.finalHp / unit.maxHp)) : 0;
  return 0.65 * timeRatio + 0.35 * (unit.survived ? 0.5 + 0.5 * hpRatio : 0);
}

function chooseDynamicTitle(
  unit: BattleUnitTelemetry,
  categories: MvpCategoryBreakdown,
  survivingTeammates: number,
  teamKills: number
): string {
  const allyProtection = unit.allyProtectionValue;
  const selfPrevention = unit.shieldAbsorbed;
  const healing = unit.healingDone;
  const ccMs = unit.ccInflictedMs;

  if (
    allyProtection > 0 &&
    (unit.shieldAbsorbedForAllies > 0 || unit.tauntedHitsIntercepted > 0) &&
    categories.controlProtection >= categories.offense * 0.8 &&
    categories.controlProtection >= 0.45
  ) {
    return 'The Protector';
  }

  if (
    unit.survived &&
    selfPrevention > 0 &&
    categories.healPrevention >= categories.offense &&
    categories.healPrevention >= 0.45 &&
    selfPrevention >= healing
  ) {
    return 'The Unbreakable';
  }

  if (healing > 0 && healing >= selfPrevention && categories.healPrevention >= categories.offense * 0.85) {
    return 'The Lifeline';
  }

  if (ccMs > 0 && categories.controlProtection >= categories.offense * 0.85 && categories.controlProtection >= 0.45) {
    return 'Master of Control';
  }

  if (unit.kills >= 2 && (categories.eliminations >= 0.85 || (teamKills > 0 && unit.kills >= Math.ceil(teamKills * 0.5)))) {
    return 'The Executioner';
  }

  if (unit.survived && survivingTeammates === 1 && unit.actualDamageDealt > 0 && unit.team) {
    return 'Last Stand';
  }

  if (unit.actualDamageDealt > 0 && unit.kills >= 1 && categories.offense >= 0.6) {
    return 'The Relentless';
  }

  if (unit.actualDamageDealt > 0) {
    return 'Vanguard Spearhead';
  }

  return 'Keystone Contributor';
}

function buildHighlights(unit: BattleUnitTelemetry, categories: MvpCategoryBreakdown): MvpHighlightMetric[] {
  const candidates: Array<{ priority: number; metric: MvpHighlightMetric }> = [];

  if (unit.actualDamageDealt > 0) {
    candidates.push({
      priority: categories.offense * 1.15 + 0.1,
      metric: {
        key: 'damage',
        label: 'DMG',
        value: Math.round(unit.actualDamageDealt).toLocaleString('en-US'),
      },
    });
  }

  if ((unit.reflectedHpDamageDealt ?? 0) > 0) {
    const refl = unit.reflectedHpDamageDealt ?? 0;
    candidates.push({
      priority: categories.offense * 0.8 + categories.healPrevention * 0.35 + 0.04,
      metric: {
        key: 'reflected',
        label: 'REFLECTED',
        value: Number.isInteger(refl) ? refl.toLocaleString('en-US') : String(Number(refl.toFixed(1))),
      },
    });
  }

  const totalShieldPrevented = unit.shieldAbsorbed + unit.shieldAbsorbedForAllies;
  if (totalShieldPrevented > 0) {
    candidates.push({
      priority: (categories.healPrevention + categories.controlProtection) * 0.65 + 0.08,
      metric: {
        key: 'shield',
        label: unit.shieldAbsorbedForAllies > 0 && unit.shieldAbsorbedForAllies >= unit.shieldAbsorbed ? 'ALLY SHIELD' : 'SHIELDED',
        value: Math.round(totalShieldPrevented).toLocaleString('en-US'),
      },
    });
  }

  if (unit.healingDone > 0) {
    candidates.push({
      priority: categories.healPrevention * 1.1 + 0.06,
      metric: {
        key: 'heal',
        label: 'HEALED',
        value: Math.round(unit.healingDone).toLocaleString('en-US'),
      },
    });
  }

  if (unit.ccInflictedMs > 0) {
    candidates.push({
      priority: categories.controlProtection * 1.1 + 0.05,
      metric: {
        key: 'cc',
        label: 'CONTROL',
        value: `${(unit.ccInflictedMs / 1000).toFixed(1)}s`,
      },
    });
  }

  if (unit.tauntedHitsIntercepted > 0) {
    candidates.push({
      priority: categories.controlProtection * 0.95 + 0.04,
      metric: {
        key: 'taunt',
        label: 'INTERCEPTS',
        value: `${unit.tauntedHitsIntercepted}`,
      },
    });
  }

  if (unit.kills > 0) {
    candidates.push({
      priority: categories.eliminations * 1.05 + 0.03,
      metric: {
        key: 'kills',
        label: unit.kills === 1 ? 'ELIM' : 'ELIMS',
        value: `${unit.kills}`,
      },
    });
  }

  if (unit.survived && unit.maxHp > 0) {
    candidates.push({
      priority: categories.survival * 0.7,
      metric: {
        key: 'hp',
        label: 'END HP',
        value: `${Math.max(1, Math.round((unit.finalHp / unit.maxHp) * 100))}%`,
      },
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  const selected = candidates.slice(0, 3).map((item) => item.metric);

  if (selected.length === 0) {
    selected.push({
      key: 'survived',
      label: unit.survived ? 'STANDING' : 'TIME',
      value: unit.survived ? `${Math.round(unit.finalHp)} HP` : `${(unit.survivedMs / 1000).toFixed(1)}s`,
    });
  }

  return selected;
}

function buildExplanationText(
  displayName: string,
  unit: BattleUnitTelemetry,
  categories: MvpCategoryBreakdown
): string {
  const clauses: string[] = [];

  if (unit.actualDamageDealt > 0 && categories.offense >= 0.45) {
    clauses.push(`dealt ${Math.round(unit.actualDamageDealt).toLocaleString('en-US')} HP damage`);
  }
  if (unit.shieldAbsorbedForAllies > 0 || unit.tauntedHitsIntercepted > 0) {
    const parts: string[] = [];
    if (unit.shieldAbsorbedForAllies > 0) {
      parts.push(`blocked ${Math.round(unit.shieldAbsorbedForAllies)} damage for allies`);
    }
    if (unit.tauntedHitsIntercepted > 0) {
      parts.push(`intercepted ${unit.tauntedHitsIntercepted} taunted strike${unit.tauntedHitsIntercepted === 1 ? '' : 's'}`);
    }
    clauses.push(parts.join(' and '));
  } else if (unit.shieldAbsorbed > 0) {
    clauses.push(`absorbed ${Math.round(unit.shieldAbsorbed)} damage with shields`);
  }
  if ((unit.reflectedHpDamageDealt ?? 0) > 0) {
    const refl = unit.reflectedHpDamageDealt ?? 0;
    const reflText = Number.isInteger(refl) ? String(refl) : String(Number(refl.toFixed(1)));
    const reflKills = unit.reflectedKills ?? 0;
    clauses.push(
      `reflected ${reflText} HP damage${reflKills > 0 ? ` (${reflKills} elimination${reflKills === 1 ? '' : 's'})` : ''}`
    );
  }
  if (unit.healingDone > 0) {
    clauses.push(`restored ${Math.round(unit.healingDone)} effective HP`);
  }
  if (unit.ccInflictedMs > 0) {
    clauses.push(`applied ${(unit.ccInflictedMs / 1000).toFixed(1)}s of crowd control`);
  }
  if (unit.kills > 0) {
    clauses.push(`secured ${unit.kills} elimination${unit.kills === 1 ? '' : 's'}`);
  }
  if (unit.survived && clauses.length < 2 && unit.maxHp > 0) {
    clauses.push(`survived to the end at ${Math.max(1, Math.round((unit.finalHp / unit.maxHp) * 100))}% HP`);
  }

  if (clauses.length === 0) {
    return `${displayName} recorded the highest composite contribution score on the winning squad (cosmetic award only).`;
  }

  const picked = clauses.slice(0, 3);
  const joined =
    picked.length === 1
      ? picked[0]
      : picked.length === 2
        ? `${picked[0]} and ${picked[1]}`
        : `${picked[0]}, ${picked[1]}, and ${picked[2]}`;
  return `${displayName} ${joined}. Cosmetic post-battle recognition based on normalized combat impact.`;
}

export function computeBattleMvp(
  result: BattleResult,
  providedTelemetry?: BattleTelemetrySummary
): MvpAward | null {
  const telemetry = providedTelemetry ?? getBattleTelemetry(result);
  const candidates = telemetry.units.filter((u) => u.team === result.winner);
  if (candidates.length === 0) return null;

  const labels = getStableUnitLabels(candidates);
  const totalDurationMs = Math.max(1, result.durationMs);

  const maxDamage = Math.max(0, ...candidates.map((u) => u.actualDamageDealt));
  const maxHeal = Math.max(0, ...candidates.map((u) => u.healingDone));
  const maxShieldAbs = Math.max(0, ...candidates.map((u) => u.shieldAbsorbed));
  const maxCc = Math.max(0, ...candidates.map((u) => u.ccInflictedMs));
  const maxAllyProt = Math.max(0, ...candidates.map((u) => u.allyProtectionValue));
  const maxKills = Math.max(0, ...candidates.map((u) => u.kills));
  const teamKills = candidates.reduce((s, u) => s + u.kills, 0);
  const survivingTeammates = candidates.filter((u) => u.survived).length;

  const survivalRaws = new Map<string, number>();
  for (const u of candidates) {
    survivalRaws.set(u.id, computeSurvivalRaw(u, totalDurationMs));
  }
  const maxSurvival = Math.max(0, ...survivalRaws.values());

  const healSubCount = (maxHeal > 0 ? 1 : 0) + (maxShieldAbs > 0 ? 1 : 0);
  const ctrlSubCount = (maxCc > 0 ? 1 : 0) + (maxAllyProt > 0 ? 1 : 0);

  const activeFlags = {
    offense: maxDamage > 0,
    healPrevention: healSubCount > 0,
    controlProtection: ctrlSubCount > 0,
    eliminations: maxKills > 0,
    survival: maxSurvival > 0,
  };

  const activeWeightSum =
    (activeFlags.offense ? MVP_CATEGORY_WEIGHTS.offense : 0) +
    (activeFlags.healPrevention ? MVP_CATEGORY_WEIGHTS.healPrevention : 0) +
    (activeFlags.controlProtection ? MVP_CATEGORY_WEIGHTS.controlProtection : 0) +
    (activeFlags.eliminations ? MVP_CATEGORY_WEIGHTS.eliminations : 0) +
    (activeFlags.survival ? MVP_CATEGORY_WEIGHTS.survival : 0);

  const denom = activeWeightSum > 0 ? activeWeightSum : 1;
  const activeWeights: MvpCategoryBreakdown = {
    offense: activeFlags.offense ? MVP_CATEGORY_WEIGHTS.offense / denom : 0,
    healPrevention: activeFlags.healPrevention ? MVP_CATEGORY_WEIGHTS.healPrevention / denom : 0,
    controlProtection: activeFlags.controlProtection ? MVP_CATEGORY_WEIGHTS.controlProtection / denom : 0,
    eliminations: activeFlags.eliminations ? MVP_CATEGORY_WEIGHTS.eliminations / denom : 0,
    survival: activeFlags.survival ? MVP_CATEGORY_WEIGHTS.survival / denom : 0,
  };

  const scored = candidates.map((u) => {
    const offense = maxDamage > 0 ? u.actualDamageDealt / maxDamage : 0;
    const healPart = maxHeal > 0 ? u.healingDone / maxHeal : 0;
    const shieldPart = maxShieldAbs > 0 ? u.shieldAbsorbed / maxShieldAbs : 0;
    const healPrevention = healSubCount > 0 ? (healPart + shieldPart) / healSubCount : 0;

    const ccPart = maxCc > 0 ? u.ccInflictedMs / maxCc : 0;
    const protPart = maxAllyProt > 0 ? u.allyProtectionValue / maxAllyProt : 0;
    const controlProtection = ctrlSubCount > 0 ? (ccPart + protPart) / ctrlSubCount : 0;

    const eliminations = maxKills > 0 ? u.kills / maxKills : 0;
    const survival = maxSurvival > 0 ? (survivalRaws.get(u.id) ?? 0) / maxSurvival : 0;

    const categories: MvpCategoryBreakdown = {
      offense,
      healPrevention,
      controlProtection,
      eliminations,
      survival,
    };

    const totalScore =
      categories.offense * activeWeights.offense +
      categories.healPrevention * activeWeights.healPrevention +
      categories.controlProtection * activeWeights.controlProtection +
      categories.eliminations * activeWeights.eliminations +
      categories.survival * activeWeights.survival;

    const roleKeys = ROLE_PRIORITIES[u.classId];
    const roleScore =
      categories[roleKeys[0]] * 0.5 +
      categories[roleKeys[1]] * 0.3 +
      categories[roleKeys[2]] * 0.2;

    return {
      unit: u,
      categories,
      totalScore,
      roleScore,
    };
  });

  scored.sort((a, b) => {
    if (Math.abs(b.totalScore - a.totalScore) > 1e-6) return b.totalScore - a.totalScore;
    if (Math.abs(b.roleScore - a.roleScore) > 1e-6) return b.roleScore - a.roleScore;
    if (b.unit.actualDamageDealt !== a.unit.actualDamageDealt) {
      return b.unit.actualDamageDealt - a.unit.actualDamageDealt;
    }
    const defA = a.unit.healingDone + a.unit.shieldAbsorbed + a.unit.allyProtectionValue;
    const defB = b.unit.healingDone + b.unit.shieldAbsorbed + b.unit.allyProtectionValue;
    if (defB !== defA) return defB - defA;
    if (b.unit.ccInflictedMs !== a.unit.ccInflictedMs) {
      return b.unit.ccInflictedMs - a.unit.ccInflictedMs;
    }
    if (b.unit.kills !== a.unit.kills) return b.unit.kills - a.unit.kills;
    if (b.unit.survivedMs !== a.unit.survivedMs) return b.unit.survivedMs - a.unit.survivedMs;
    if (b.unit.survived !== a.unit.survived) return Number(b.unit.survived) - Number(a.unit.survived);
    const hpPctA = a.unit.maxHp > 0 ? a.unit.finalHp / a.unit.maxHp : 0;
    const hpPctB = b.unit.maxHp > 0 ? b.unit.finalHp / b.unit.maxHp : 0;
    if (Math.abs(hpPctB - hpPctA) > 1e-6) return hpPctB - hpPctA;
    return a.unit.id.localeCompare(b.unit.id);
  });

  const winner = scored[0];
  const displayName = labels.get(winner.unit.id) ?? getUnitDisplayName(winner.unit.team, winner.unit.classId);
  const title = chooseDynamicTitle(winner.unit, winner.categories, survivingTeammates, teamKills);

  return {
    unitId: winner.unit.id,
    displayName,
    baseName: getUnitDisplayName(winner.unit.team, winner.unit.classId),
    team: winner.unit.team,
    factionLabel: getUnitFactionLabel(winner.unit.team),
    classId: winner.unit.classId,
    tier: winner.unit.tier,
    tierLabel: getUnitTierLabel(winner.unit.team, winner.unit.tier),
    title,
    totalScore: +winner.totalScore.toFixed(4),
    roleScore: +winner.roleScore.toFixed(4),
    categories: winner.categories,
    activeWeights,
    highlights: buildHighlights(winner.unit, winner.categories),
    explanationText: buildExplanationText(displayName, winner.unit, winner.categories),
    telemetry: winner.unit,
  };
}
