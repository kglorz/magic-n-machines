# Machine deployment search efficacy

The GA optimizes Machine unit choice, tier investment, and placement. Every candidate uses the shared combat simulator and the same Machine tactical profile. Weighted battle wins determine rank. The existing combat fitness breaks tied win rates. Remaining HP, composition counts, and formation counts serve as diagnostics.

## Experiment

The [native benchmark](../../framework/benchmarks/ga.cpp) pairs the previous GA and the updated GA on fixture IDs `0–199` at a cap of 120 search battles. IDs vary Year, space, Valor, lineup archetype, and one of four observation histories. The histories cover a cold start, a repeated strategy, a recent switch, and varied opponents. Each run uses the same seed for a given ID. Historical wins and losses come from the same combat rules used in the search. The fixed and random controls each generate one legal, full-capacity Machine deployment per fixture.

Each selected formation fights four holdout opponents, with three common seeds per opponent. Two opponents use the fixture's target archetype with different deployments. The other two use different archetypes. These 12 battles score the output and are outside the search budget. The holdouts and historical deployments come from separate scenario partitions. Several fixtures share archetypes and budget schedules, so the measured rates describe this panel.

## Holdout results

| Method | All 2,400 trials | Same-archetype trials | Other archetypes |
| --- | ---: | ---: | ---: |
| Updated GA | 1,990 (82.9%) | 1,034/1,200 (86.2%) | 956/1,200 (79.7%) |
| Previous GA | 1,933 (80.5%) | 1,016/1,200 (84.7%) | 917/1,200 (76.4%) |
| Fixed template | 1,196 (49.8%) | 579/1,200 (48.3%) | 617/1,200 (51.4%) |
| Random legal army | 1,070 (44.6%) | 542/1,200 (45.2%) | 528/1,200 (44.0%) |

The updated GA gained at least one holdout win on 65 fixtures, tied on 80, and lost ground on 55. The overall gain was 2.38 percentage points. The fixture groups gained 10 wins from cold starts, seven against repeated strategies, 14 after a recent switch, and 26 against varied strategies. The updated GA averaged 2.02 completed generations and 4.28 fully scored finalists, compared with 0.25 generations and 1.50 finalists for the previous GA at the same cap.

The cap check skipped 634 simulations that would have gone into unfinished candidate panels across 55 of the 200 searches. It preserved the scored outcomes, selected deployments' holdout results, and completed generation counts in the paired run. The final search used 23,334 simulations, compared with 24,000 for the previous GA.

The mean number of distinct compositions fell from 11.7 in the first completed generation to 8.8 in the last. Both generations averaged 12 distinct formations. Class choices concentrated over generations while the search continued to test different deployments.

The deeper caps gave mixed results. With 360 search battles, the updated GA won 192/240 holdouts on IDs `0–19`, compared with 194/240 for the previous GA. On IDs `80–119` it won 395/480, compared with 413/480. With 720 search battles on IDs `40–59`, it won 213/240 compared with 205/240. The 120-battle results support the smaller search plan on this fixture panel. The deeper runs leave the best allocation for larger budgets uncertain.

## Campaign timing

These measurements predate the removal of Epoch-based search growth. See [Cross-Epoch learning](EPOCH_LEARNING.md) for the fixed-budget comparison.

The [WebAssembly timing probe](../../tools/benchmarks/gaGameplay.ts) ran the previous and updated modules sequentially with the Normal campaign budget on the same host. It uses generated campaign observations and reports search work. Across its six fixtures, the previous GA ran 3,483 simulations and the updated GA ran 2,351. Deadline cutoffs fell from four to two. Each Year 5 fixture completed one more generation. The faster Years generally finished fewer generations under the calibrated plan.

| Epoch and Year | Previous completed generations | Updated completed generations | Previous wall time | Updated wall time |
| --- | ---: | ---: | ---: | ---: |
| Epoch 1, Year 1 | 10 | 6 | 0.98 s | 1.21 s |
| Epoch 1, Year 3 | 9 | 8 | 3.00 s | 2.22 s |
| Epoch 1, Year 5 | 4 | 5 | 3.00 s | 3.01 s |
| Epoch 4, Year 1 | 13 | 12 | 1.51 s | 1.35 s |
| Epoch 4, Year 3 | 9 | 6 | 3.00 s | 1.66 s |
| Epoch 4, Year 5 | 4 | 5 | 3.00 s | 3.00 s |

All 16 seeded combat traces matched their pre-change hashes in each runtime. The TypeScript wall-clock GA probe selected a different search schedule under a different load. The fixed-battle reference and WebAssembly tests matched on the selected formation, score history, work count, and generation diversity.

## Screening and roster diagnostics

The first-screen audit on IDs `0–39` ran each screened army against the same four independent opponents, using one common seed per opponent. The best discarded army exceeded the best retained army on five updated-GA fixtures and one previous-GA fixture. This shows that the smaller search can miss promising armies even where it improves the selected armies' aggregate holdout score. Giving a refinement slot to a candidate with the same screen win rate and a new composition left those five misses and reduced holdout wins from 394 to 389 in the audit group. It tied the active search at 1,596 wins on IDs `40–199`. The alternative did not enter the search.

Of the 1,000 deployed units selected by the updated GA, 446 were Archers and 339 were Knights. Four final armies consisted entirely of Archers or Assassins. On the 40-fixture single-class controls, Archers won 51.7%, Assassins 51.5%, Barbarians 34.0%, Mages 17.7%, and Knights 17.5%. The stronger standalone performance of Archers can contribute to their prevalence. Knights' lower standalone rate and frequent selection in mixed armies are consistent with a supporting role. These controls use a fixed placement template and cannot isolate a class's balance from opponent mix, formation, tier investment, or synergy.

## Reproduce

Build the native `mnm_ga_benchmark` target in Release mode. Run `200 120 ga`, `200 120 fixed`, and `200 120 random` and save standard output to CSV. Use `40 120 screen` for the screening audit, `20 360 ga` and `40 360 ga 80` for the mid-budget checks, and `20 720 ga 40` for the deeper check. Use the single-class IDs as the mode with `40 120` for the class controls.

To rebuild the previous GA, apply [the baseline source patch](ga-previous.patch) with `git apply --ignore-space-change` to a disposable copy of this source tree. It restores the previous native search and opponent sampler with measurement hooks. Rebuild the same target there and run the same fixture arguments. The saved reports pair each implementation and control by fixture ID, Year, observation history, space, and Valor.

```sh
node tools/benchmarks/gaReport.mjs docs/research/ga-previous-120.csv docs/research/ga-updated-120.csv docs/research/ga-fixed-120.csv docs/research/ga-random-120.csv
```

## Search behavior

- The opponent archive combines recent evidence, historically difficult battles, predictions, strategically different observations, and synthetic lineups. Repetition increases the weight of familiar opponents, composition switches reduce it, and the panel keeps synthetic coverage. The sampler adapts past deployments to current space and Valor and deduplicates equivalent formations. Predictions retain a share of the familiar weight when a predictable player has enough history.
- The starting population interleaves complementary class pairs, synergy templates, random armies, and compatible historical candidates. Stable player behavior and relevant archive evidence increase reuse. A historical candidate's previous score affects its place in the queue. It competes on the same current trials as fresh deployments. The archive keeps probes from distinct archetypes and reserves a random start in each group of five slots.
- Population diagnostics count class multisets and exact class, tier, and hex formations independently. Breeding retries duplicate formations, limits repeated compositions when alternatives are available, and raises mutation probability and introduces a random deployment when the population clusters.
- A full search uses the first four screened formations to estimate affordable population and generation limits. Every formation in a stage sees the same opponents and seeds. Promising candidates receive more trials on expanded panels, and finalists use the full weighted distribution. With a fixed battle cap, the evaluator checks whether the rest of a candidate's panel fits, including cache hits. Only a fully evaluated finalist round counts as a completed generation.
