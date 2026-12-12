# GA and unified PSO cooperation

**Decision** — Keep one deployment search followed by one tactical search in the campaign. Rescoring the finalists gained eight Machine wins over 2,400 battles, with an uncertain effect and a small loss in tactical performance. The review remains available only in the native benchmark.

## Paired experiment

The [native benchmark](../../framework/benchmarks/cooperation.cpp) covers 200 fixture IDs, each with two settings. Shared tactics apply to both armies in one setting. In the other, the player uses basic control and only the Machine army uses the shared profile. The fixtures span all five Years, ten opponent archetypes, four deployment variants and both investment schedules. History is empty, repeated, recently changed or varied. All searches start with the default tactical incumbent. Earlier observations use separate archive fixtures.

Each pair shares the same GA and PSO results. This keeps the search seed, evaluation budget, prior observations and tactical challenger identical. The Normal GA receives at most 120 battles with a fixed profile for each side. It passes the winning legal deployment to one unified PSO search with at most 128 battles, including validation. PSO sees the current battlefield and the relevant historical scenarios. The sequential arm fields the GA winner with the selected match profile.

The experimental arm keeps the three highest-ranked distinct deployments that completed the full GA panel, including the winner. It skips review when the tactical profile is unchanged or fewer than two finalists are available. Otherwise it rebuilds the same modeled opponent panel and evaluates every retained deployment with the selected match profile and configured controllers. The current player formation stays out of that panel. Each candidate gets the same six modeled opponents and two GA seeds per opponent, up to 36 battles in total. Weighted victory rate ranks first, with existing fitness breaking ties. Exact ties favor the earlier GA rank. Only fresh scores enter this comparison. Replaying the original profile in audit mode reproduced the original finalist scores.

## Results

| Measure | Sequential | With finalist review |
| --- | ---: | ---: |
| Strategic wins with original tactics | 2,119 / 2,400 | 2,125 / 2,400 |
| Tactical wins from both candidate perspectives | 2,440 / 4,800 | 2,431 / 4,800 |
| Mean tactical fitness | 0.5107 | 0.5085 |
| Combined Machine wins | 2,114 / 2,400 | 2,122 / 2,400 |
| Mean combined combat fitness | 1.0090 | 1.0142 |
| Wins against an alternate deployment | 2,111 / 2,400 | 2,123 / 2,400 |
| Total search simulations | 85,182 | 89,814 |
| Mean native search time per request | 2,410 ms | 2,530 ms |

Six fresh combat seeds per fixture and setting score each deployment. Strategic trials use the original fixed tactics and gameplay controllers. Tactical trials give the selected profile to each side separately against the default reference, with advanced control on both sides, following the shared swarm's validation convention. The paired arms use the same profile, so a tactical difference measures its fit to the changed deployment. Combined trials use the actual configured controllers and match profile. The transfer panel uses another deployment of the same archetype with the same budget. Independent scoring, archive setup and audit replays are excluded from search cost. Fitness uses the simulator's unscaled score.

| Combined victories by panel | Sequential | With review |
| --- | ---: | ---: |
| Initial IDs 0–99 | 1,081 / 1,200 | 1,087 / 1,200 |
| Confirmation IDs 100–199 | 1,033 / 1,200 | 1,035 / 1,200 |
| Both armies advanced, all IDs | 1,001 / 1,200 | 1,004 / 1,200 |
| Basic player control, all IDs | 1,113 / 1,200 | 1,118 / 1,200 |

The review ran 129 times in 400 searches and changed 47 deployments. Combined wins improved on 12 searches, declined on seven and tied on the rest. The overall gain was 0.33 percentage points. A 10,000-draw paired bootstrap over fixture IDs, grouping both controller settings and all seeds, gave a descriptive 95% interval of −0.42 to +1.08 points. The confirmation panel gained two wins while losing seven tactical wins.

The review used 4,632 extra simulations (+5.44%). Mean additional time was 120 ms across all requests (+5.0%) and 373 ms when triggered. Times include the shared shortlist observer in both arms and measure native execution with four concurrent workers. Browser worker startup, rendering and real-time timeout behavior are outside these measurements. A small, uncertain gain and lower tactical scores did not justify adding that wait to normal gameplay.

## Regression checks

All 16 recorded combat traces and the shared PSO output matched before and after the change. The timed TypeScript GA probe completed four generations in each run and reported a different hash. Throughput calibration selected different population sizes. Replaying the same seed with deterministic limits of 100 and 80 battles reproduced the original and final hashes respectively, with populations of ten and eight and actual spending of 38 and 28 battles. All 12 fixed-budget native optimizer cases matched the reference.

## Reproduction

The [testing guide](../development/TESTING_GUIDE.md#ga-and-unified-pso-cooperation) includes build and run commands. In the [paired CSV](ga-pso-cooperation.csv), columns ending in `2` are the reviewed outcomes. `choice` is the zero-based original rank selected after review, with zero for an unchanged deployment. Regimes 0–3 denote empty, repeated, switched and varied history. To summarize the saved run, use the following command.

```sh
node --import tsx tools/benchmarks/cooperationReport.ts docs/research/ga-pso-cooperation.csv
```
