# Tier 3 Shadow Slash balance

The comparison used the committed single-target implementation at `b61fc62` and the revised engine. Run `node scripts/shadow-slash-balance.mjs b61fc62 64` from the repository root to reproduce it. Each row used seeds 1–64 on the same pair of formations for both rulesets, for 576 battles per ruleset. All profiles used the default tactical weights. The seven-unit formations used Overclock. The small-army fixture represents early access to a first T3, which requires 5 Valor. A separate 128-battle comparison on lower-tier armies verified identical T1 and T2 combat states, logs, and outcomes across both rulesets.

The late mixed lineup includes both Skirmisher and Precision. The stacked lineup includes two T3 Assassins and one T2 Assassin. Clustered and spread formations use different deployment positions. The Valor comparisons demote the first T3 Assassin and either leave its 5 Valor unspent or use it to upgrade a T1 ally to T3. The stacked test retains its second T3 Assassin in both controls.

## Battle outcomes

| Opposing formation | Previous wins | Revised wins | 5 Valor unspent | 5 Valor on ally | Actual HP per cast, previous → revised | Revised clones per cast |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Knight-heavy, clustered | 100% | 100% | 51.56% | 65.63% | 15.74 → 22.56 | 2.57 |
| Barbarian-heavy, clustered | 95.31% | 95.31% | 64.06% | 76.56% | 12.39 → 30.91 | 2.50 |
| Assassin-heavy, spread | 26.56% | 29.69% | 0% | 10.94% | 11.91 → 34.82 | 2.59 |
| Archer-heavy, spread | 17.19% | 9.38% | 1.56% | 1.56% | 12.64 → 35.21 | 2.76 |
| Mage-heavy, clustered | 93.75% | 87.50% | 53.13% | 65.63% | 15.55 → 30.09 | 2.56 |
| Mixed, spread | 64.06% | 60.94% | 10.94% | 26.56% | 13.14 → 24.53 | 2.43 |
| Small early army, first T3 | 92.19% | 89.06% | 0% | 67.19% | 15.77 → 5.37 | 1.19 |
| Stacked T3, spread mixed opponent | 87.50% | 82.81% | 43.75% | 68.75% | 14.47 → 21.23 | 2.32 |
| One enemy, T3 Knight | 100% | 96.88% | 0% | — | 18.91 → 12.59 | 1.00 |

Win rates are for the team fielding the measured Assassin. Damage per cast is actual HP loss, after shields and the remaining-HP cap.

## Cast behavior

| Opposing formation | Casts per T3 per battle | Kills per cast | Backline entries | Survival after two seconds | Opening damage per T3 | Vanish uptime | Refunds per cast |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Knight-heavy | 4.02 → 3.53 | 0.60 → 0.32 | 14 → 20 | 99.22% → 98.67% | 41.32 → 41.32 | 47.09% → 39.60% | 31.42% |
| Barbarian-heavy | 2.16 → 2.00 | 0.90 → 0.58 | 5 → 12 | 94.20% → 94.53% | 32.80 → 32.80 | 71.35% → 66.51% | 53.13% |
| Assassin-heavy | 1.38 → 1.23 | 0.89 → 0.62 | 5 → 4 | 72.73% → 51.90% | 13.98 → 13.98 | 72.29% → 68.48% | 49.37% |
| Archer-heavy | 0.77 → 0.70 | 0.82 → 0.31 | 7 → 11 | 59.18% → 42.22% | 24.78 → 24.78 | 75.51% → 74.43% | 28.89% |
| Mage-heavy | 2.06 → 1.77 | 0.69 → 0.35 | 38 → 37 | 87.12% → 78.76% | 59.80 → 63.38 | 65.70% → 63.63% | 33.63% |
| Mixed, spread | 1.98 → 1.70 | 0.69 → 0.46 | 8 → 13 | 88.98% → 86.24% | 11.48 → 11.48 | 59.60% → 60.43% | 43.12% |
| Small early army | 2.92 → 2.38 | 0.30 → 0.16 | 18 → 0 | 97.86% → 94.08% | 31.35 → 31.35 | 32.89% → 30.47% | 15.79% |
| Stacked T3 | 2.07 → 1.79 | 0.49 → 0.36 | 30 → 35 | 93.96% → 90.83% | 17.00 → 17.00 | 52.31% → 51.59% | 36.24% |
| One enemy | 1.86 → 1.33 | 0.39 → 0.13 | 64 → 64 | 100% → 97.65% | 25.63 → 25.63 | 34.27% → 28.11% | 12.94% |

An entry counts when Shadow Slash crosses into the enemy deployment zone. Survival is sampled two seconds after the cast or at battle end, whichever comes first. Opening damage uses the simulator's credited damage counter through the initial Vanish window, which includes shield absorption and overkill. Vanish uptime uses living ticks during normal combat. The previous implementation cleared Mana after resolving damage, so it recorded zero retained refunds.

Across the fixtures, average HP removed per cast rose from 14.81 to 22.48, while kills per cast fell from 0.59 to 0.36. The revised cast averaged 2.21 clones. It landed 22 multi-kill casts out of 1,166, with no Assassin recording two multi-kill casts in the same battle. It cast 346 times with one opposing survivor at the preceding tick. The stacked formation gained damage per cast and lost 4.69 percentage points in win rate. Spending the 5 Valor on the measured Assassin beat spending it on the selected ally in all eight fixtures with an eligible ally. These fixed lineups measure a promotion tradeoff in the tested formations.

Keep the base damage at 12 for now. Test a wider set of matched flank and ranged-defense formations before tuning damage or activation patience. The Archer-heavy result warrants particular attention. Actual damage nearly tripled, survival fell from 59% to 42%, and win rate fell by 7.81 points.

## Simulation performance

The headless benchmark ran four paired passes of 576 battles per ruleset with logging and snapshots disabled, alternating ruleset order. The GA and dual PSO measurement used seed 90210 and disabled time-based cutoffs to complete each workload. GA evaluated an archive formation containing two T3 Assassins. Dual PSO tuned both factions. GA can explore different candidates under the revised rules even with the same seed.

| Workload | Previous | Revised |
| --- | ---: | ---: |
| Headless median ms per battle | 13.64 | 13.21 |
| GA elapsed, simulated battles / cache hits | 5.10 s, 286 / 554 | 4.15 s, 232 / 608 |
| Dual PSO elapsed, simulated battles / cache hits | 5.48 s, 282 / 2 | 4.49 s, 282 / 2 |

These are local Node.js wall-clock measurements. Different battle lengths and GA search paths contribute to the measured times.

## Implementation files

- Combat and metadata include `src/engine/simulator.ts`, `src/engine/classes.ts`, and `src/engine/types.ts`.
- Playback and UI include `src/App.tsx`, `src/components/battlePlayback.ts`, `src/components/HexBoardCanvas.tsx`, `src/components/BattlePanel.tsx`, `src/components/PlanningPanel.tsx`, `src/components/ResultPanel.tsx`, and `src/components/UnitTooltip.tsx`.
- Verification includes `src/engine/battlefield.test.ts`, `src/engine/simulator.vanish.test.ts`, and `scripts/shadow-slash-balance.mjs`.
- Documentation includes `README.md`, `docs/codex.md`, `docs/algorithm.md`, this report, and `public/assets/aistudio/core-mechanics_d52a08cf.md`.
