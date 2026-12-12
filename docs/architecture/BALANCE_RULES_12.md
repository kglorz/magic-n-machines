# Rules 12 balance validation

The before run used the unmodified checkout at `3f6c6587f72bb88a84952d60f57e249f2c0d919f`. Each ruleset ran 6,600 grid battles across 66 composition pairings, using 100 battles per pairing and the same seeds, legal budgets, deployments and tier investments. Rates average the ten other lineups with equal weight, with half a win for exact ties.

| Composition | Rules 11 | Rules 12 |
| --- | ---: | ---: |
| All Knight | 24.60% | 22.55% |
| All Barbarian | 43.05% | 44.65% |
| All Assassin | 79.40% | 55.90% |
| All Archer | 61.90% | 75.00% |
| All Mage | 11.85% | 48.35% |
| Balanced | 66.30% | 56.05% |
| Barbarian–Knight bruisers | 33.85% | 38.60% |
| Screened ranged | 73.45% | 75.10% |
| Knight–Mage | 50.55% | 56.05% |
| Assassin–Barbarian | 67.85% | 43.25% |
| Frontline-heavy | 37.20% | 34.50% |
| Median fight duration | 16.68 s | 17.55 s |
| Sudden Death | 22.3% | 25.1% |

| All-Assassin matchup | Rules 11 | Rules 12 |
| --- | ---: | ---: |
| vs. all Barbarian | 22% | 1% |
| vs. screened ranged | 97% | 86% |
| vs. Knight–Mage | 99% | 78% |
| vs. balanced | 90% | 67% |

All 250 paired faction flips per ruleset preserved the raw winner, duration and side metrics. Equivalent-faction trials scored 50.0% per faction.

## Targeted Tier III Knight trials

Each ruleset ran 1,000 additional fights with a Tier III Knight leading a screened ranged or Knight–Mage lineup. Both sides invested five Valor and deployed five units. Each protected lineup fought the same five opponent compositions in 100 seeded and side-paired trials. The sample contained 2,000 Mages and 3,000 ranged allies on the Knight's side.

| Measure | Rules 11 | Rules 12 |
| --- | ---: | ---: |
| Mages reaching a first Super | 1,572/2,000 (78.6%) | 1,422/2,000 (71.1%) |
| Median first Super among Mages that cast | 7.55 s | 6.10 s |
| Mages dying before their first Super | 428/2,000 (21.4%) | 578/2,000 (28.9%) |
| Actual ally shielding granted per battle | 43.51 HP | 129.90 HP |
| Actual ally shielding absorbed per battle | 37.23 HP | 60.10 HP |
| Ranged allies with an observed shield | 256/3,000 | 1,013/3,000 |
| Shield reached a ranged ally before the first ranged death, among fights with a ranged death | 88/556 (15.8%) | 141/682 (20.7%) |
| Raw wins for the protected army | 637/1,000 | 625/1,000 |

Mages that cast did so earlier under the combined update. More Mages died without casting in these particular protected matchups. The bubble reached more ranged allies, but most first ranged deaths in this sample still preceded the first observed ranged shield. The snapshot check counts strictly earlier ticks and measures bubble coverage. Positioning and taunts are separate sources of protection.

## Optimizer checks

The compact benchmark used 12 paired three-Year openings. GA and GA + PSO faced the same static lineups and used the same compact search settings under both rulesets. GA averaged 14 combat evaluations per request in both profiles. The Machine GA + PSO scenario used 249 PSO evaluations across 36 requests under rules 11 and 255 under rules 12.

| Paired comparison | Rules 11 | Rules 12 |
| --- | ---: | ---: |
| Static Machine vs. static player | 15/36 | 14/36 |
| GA vs. static | 20/36 | 27/36 |
| GA + PSO vs. static | 20/36 | 28/36 |
| GA + PSO vs. GA | 19/36 wins, one tie | 22/36 wins |

The compact runs completed within their evaluation budgets. The paired samples are small and cover repeated openings. All-Assassin remains strongly favored against screened ranged and Knight–Mage, and all-Barbarian is an extreme counter to all-Assassin. All-Archer leads the composition average alongside screened ranged. Sudden Death occurred more often under rules 12.

## Regression checks

The rules-11 compatibility run matched all 16 baseline battle hashes. The rules-12 run changed five winners and reproduced all 16 of its new battle hashes on repeat. The serial headless benchmark measured 11.53 ms per battle under rules 11 and 12.74–13.92 ms under rules 12. GA completed four generations and ran 43 and 44 simulations respectively. PSO completed 129 simulations in both profiles. A repeat of the compact optimizer suite reproduced every recorded result after elapsed-time fields were excluded.

The production bundle built successfully. The full test suite passed 253 of 254 checks. The failure came from the pre-existing missing Asset Forge fixture `tools/asset-forge/workspace/head-icons/icon_knight_32.png`. TypeScript lint still reports existing asset API errors in Asset Studio and its bridge.

Raw JSON, trial CSV and matchup matrices are under `balance-results/consolidated/`. The [testing guide](../development/TESTING_GUIDE.md#run-the-balance-benchmark) documents reruns.
