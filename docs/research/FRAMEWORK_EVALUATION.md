# Magic & Machines C++ framework evaluation

**The strongest observed improvement came from formation search.** Against fixed basic Humanity, the GA won 169 of 200 held-out battles, compared with 127 for a balanced template and 72 for random legal deployments. Adding unified PSO to that GA deployment yielded 171 wins. The incremental tactical effect varied with the army and opponent. The evidence supports keeping separate controls for formation quality, advanced controller behavior and parameter optimization.

This is a headless study. There are no Research Hub screens or campaign experiment toggles. [Raw CSV](framework-v1/results.csv) and [JSON with metadata, summaries, columns and records](framework-v1/results.json) contain 728 rows from 87,554 simulated battles. [Reproduction instructions](../development/TESTING_GUIDE.md#native-framework-study) cover the native executable, standalone WebAssembly module, browser checks and exports.

## Experimental boundaries

The [C++ study](../../framework/benchmarks/study.cpp) uses the same combat library and combat fitness as the game. The [versioned protocol](../../tools/benchmarks/study.v1.json) defines the run sets. The [runner](../../tools/benchmarks/study.mjs) checks common inputs, budgets, deployments, control settings and parity, then packages results. Configurations use Normal difficulty. Caps are counts of simulator calls. Cache hits consume no additional battles. No cap guarantees that all possible work will finish.

- **Rule-based control.** Both sides use basic control. Machine deployment uses the balanced class list truncated to Year capacity with seeded placement and upgrades. The controller obeys taunts, chooses a close reachable visible target, follows a legal path and uses ready intrinsic abilities under fixed eligibility rules. The control performs no GA, PSO or advanced diagnostic battles.
- **GA only.** Machine formation search has 96 battles. Both armies use basic control in search and combat. Each fixture supplies three common past observations, the first against another style. The random legal army control samples one formation under the same constraints.
- **PSO only.** The exact template deployment receives a single 96-battle shared tactical search. Humanity uses basic control in scored combat. The fixed advanced profile uses neutral preferences. The uniform control tests independently sampled active-class vectors, retaining the same incumbent, decoding, evaluation, shortlist and validation machinery. Primary swarm proposals use the ring update.
- **Hybrid.** The controlled hybrid reuses the exact GA-only winner and tunes once. A fixed advanced arm uses that same deployment without a search. Advanced targeting, assistance, threat interception, kiting and tactical step selection belong to this controller layer. Fixed advanced control is a diagnostic for these authored behaviors. It is distinct from the negative control.
- **Campaign.** The learning and timing suites use advanced control for both sides. The GA evaluates deployments under one stable shared incumbent. One unified swarm then sees both deployed armies, tests candidate preferences from both perspectives and passes a validated match profile to combat. The controlled hybrid isolates an intervention on the same army. Its win rate cannot be used as a forecast of campaign difficulty.

All configurations use the same unit stats, tiers, synergies, attack and cast timing, legal deployment constraints and intrinsic passive and super mechanics. The [controller tests](../../src/game/engine/combat/tacticalController.test.ts) check all five classes, zero versus full preferences, intervention, ranged spacing, super timing and staged ability execution.

## Strategic and tactical results

There are 50 paired fixture IDs covering ten training archetypes and all five Years. Investment schedules alternate across the panel. Each result column contains four scoring seeds per fixture, or 200 Machine-side trials. The final column uses the unchanged simulator fitness on the novel panel.

| Configuration | Current lineup, fresh seeds | Validation | Novel composition | Novel fitness |
| --- | ---: | ---: | ---: | ---: |
| Rule-based template | 127 | 116 | 127 | 0.6677 |
| Random legal army | 96 | 97 | 72 | 0.3353 |
| GA only | 170 | 181 | 169 | 0.9398 |
| Template with fixed advanced control | 119 | 119 | 110 | 0.5717 |
| Template with random parameter search | 121 | 117 | 115 | 0.6017 |
| PSO only | 127 | 119 | 110 | 0.5718 |
| GA with fixed advanced control | 162 | 174 | 168 | 0.9326 |
| GA–PSO hybrid | 164 | 174 | 171 | 0.9509 |

GA completed 141 generations and 291 full finalist evaluations in 4,724 battles. Template PSO completed 200 swarm updates in 4,280 battles and accepted 20 match profiles. Uniform search used 4,256 battles and accepted 24. The controlled hybrid used 4,270 additional battles for 200 updates and accepted 18 profiles.

PSO beat neutral preferences by eight wins on the current template lineup. It tied neutral preferences and trailed uniform search by five wins on novel compositions. On the GA deployment it gained three novel wins over fixed advanced control. The hybrid lost six current-lineup wins against GA only. Claims of general PSO superiority or uniformly beneficial cooperation are unsupported.

### Which faction benefits?

An independent diagnostic applies the selected profile to one faction at a time against the fixed advanced profile on the novel deployment. Both armies use advanced controllers for this diagnostic. These trials never enter selection or historical memory. The neutral reference has the same deployment and seeds.

| Deployment | Humanity wins, fixed → tuned | Machine wins, fixed → tuned | Humanity fixtures improved / worse | Machine fixtures improved / worse |
| --- | ---: | ---: | ---: | ---: |
| Template | 89 → 90 | 111 → 111 | 4 / 3 | 4 / 4 |
| GA | 56 → 57 | 144 → 144 | 2 / 2 | 2 / 1 |

There were individual benefits and regressions on both sides. Aggregate Machine wins were flat in these tests. A consistent net benefit for both factions remains unverified. Because the two scores come from separate battles they need not sum to 200.

## Ablations

Each row changes the named component while holding its parent arm's scenario set, seeds and maximum work fixed. Actual spending can change. The GA execution switch changes several operations together and cannot identify the contribution of a single genetic operator.

| Variant | Search battles | Completed generations or updates | Current wins | Validation wins | Novel wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| GA standard | 4,724 | 141 | 170 | 181 | 169 |
| Earlier opponent sampler | 4,700 | 145 | 172 | 170 | 172 |
| Earlier GA execution schedule | 4,800 | 0 | 161 | 167 | 161 |
| PSO standard | 4,280 | 200 | 127 | 119 | 110 |
| Without widening the training panel | 2,626 | 200 | 123 | 121 | 107 |
| Without mirrored validation extensions | 4,148 | 200 | 125 | 119 | 111 |

The earlier GA schedule evaluated 100 finalists but completed no full generations at this cap. The current execution schedule gained eight novel wins. The current sampler gained eleven validation wins and lost three novel wins against the earlier sampler. Widening cost 1,654 additional simulations for three more novel wins. The standard swarm used 39 mirrored validation extensions. Their effect was mixed. These comparisons do not justify attributing all GA gains to opponent modeling or all tactical gains to extra evaluation.

## Adaptation and memory

Three paired runs use six Epochs of three Years each. Both arms observe battles within an Epoch, search and pay for the same review process. The reset arm discards observations and both memories at each boundary. Retention carries accepted policy revisions, review candidates, tactical profiles and past observations. The sequence advances regardless of the winner so the two arms see identical schedules. Year-specific budgets and seeds change. Each cell gives reset / retained wins in 36 battles.

| Epoch | Opponent | Current lineup | Novel lineup |
| --- | --- | ---: | ---: |
| 1 | Infiltration | 22 / 22 | 16 / 16 |
| 2 | Repeated infiltration | 18 / 14 | 16 / 26 |
| 3 | Switch to ranged | 19 / 12 | 29 / 23 |
| 4 | Repeated ranged | 16 / 18 | 31 / 35 |
| 5 | Unconventional | 34 / 35 | 32 / 35 |
| 6 | Returning infiltration | 13 / 22 | 11 / 19 |
| Total | All 216 trials | 122 / 123 | 135 / 154 |

At the ranged switch, retained memory scored 2/12, 3/12 and 7/12 in successive Years, compared with 4/12, 7/12 and 8/12 after reset. The retained arm first passed reset on ranged opponents in the next Epoch. It recovered to 22/36 when infiltration returned, matching its opening level. The early decline is evidence of a possible cost to stale knowledge. The repeated schedule and three runs are too small to estimate a general recovery time.

| Work across 54 Years per arm | Reset | Retained |
| --- | ---: | ---: |
| GA simulations | 5,114 | 5,096 |
| Completed generations | 168 | 161 |
| PSO simulations | 5,030 | 5,796 |
| Completed swarm updates | 216 | 216 |
| Strategic review simulations | 7,296 | 9,016 |
| Tactical alternative evaluations | 1 | 7 |
| Strategic policy promotions | 0 | 1 |

Both arms have 96 GA and 128 PSO battles per Year and 640 review battles per Epoch. Actual search and review totals were 17,440 and 19,908. These are equal allowances with unequal spending. The experiment cannot separate the effect of more completed validation work from the effect of retained information.

Twelve of 15 later openings in the retention arm had a nonzero tactical revision. Run 2, using zero-based IDs, promoted a strategic policy after Epoch 5. Its 15 observations were available in each Year of Epoch 6. No archived formation seeded the GA in this panel. Gains cannot be attributed to elite reuse. A separate [campaign integration test](../../src/game/campaign/epochLearning.test.ts) demonstrates successful promotion, actual archive starts, tactical reuse, reassessment and slot reloads through Epoch 3, including a delayed review. [Earlier memory experiments](EPOCH_LEARNING.md) isolate the two optimizers on separate fixtures.

## Native and WebAssembly performance

Ten one-worker hybrid cases with the same seeds, two advanced controllers, fixed caps and no carried history produced identical recorded formations, decisions, work counts and scores within the runner's fitness tolerance of 1e−9. Each backend completed 954 GA battles, 838 PSO battles, 28 generations, 40 swarm updates and 200 external scoring simulations.

| Backend | GA time | PSO time | Search simulations/s | External scoring simulations/s |
| --- | ---: | ---: | ---: | ---: |
| Native C++, GNU 14.2.0 | 6.116 s | 5.105 s | 159.7 | 152.6 |
| WebAssembly, Clang 22.0.0 in Node | 5.826 s | 5.092 s | 164.1 | 180.8 |

The host was a Windows x64 Intel Core i5-1155G7 with eight logical processors, about 7.8 GiB of RAM and Node 24.16.0. Each backend ran once in sequence. These times exclude process startup, rendering, worker transfer and asset loading. The small difference cannot establish a faster backend. The matrix and learning suites used four independent fixture workers and overlapped other work. Use the serial speed panel for timing comparisons.

### Historical references

The [archived TypeScript and dual-PSO run](pso-before-cleanup.json) recorded 232 simulations, zero completed updates and 36/72 held-out wins for the dual implementation. Timed unified PSO recorded 217 simulations, 12 updates and 37/72 wins. The evaluation-matched unified run recorded 209 simulations, 14 updates and 36/72 wins. Those older workloads and execution conditions differ from this study. No historical implementation was restored. See the [archive inventory](PSO_HISTORY.md), [previous GA comparison](GA_EFFICACY.md) and [finalist review experiment](GA_PSO_COOPERATION.md).

## Reproduction and verification

Framework 0.1.0, combat rules 13, tactical policy 1, battlefield 5 and protocol `mnm-study-1` were measured over the working tree based on Git commit `965fe6202ba43926806ecabb201630ed4fbe0650`. The workspace contained uncommitted changes. Preserve the measured sources alongside the report. The commit alone cannot rebuild these binaries. The exports record a normalized SHA-256 of the framework sources, CMake file, experiment and configuration, plus runner and binary hashes.

- The matrix, learning and timing root seeds are 918271, 5018271 and 9018271. The runner records scenario IDs, fixture variants, stage seeds, resource limits, controls, backends, hardware and worker counts. The four external trials use each panel's recorded seed plus 0 through 3.
- Training uses the named deployment and permitted historical fixtures. The optimizer's own matchup gate can revisit the training battlefield with separate seeds. The external validation panel uses the same style from the archive partition with variant offset 20. Current-lineup scoring uses fresh seeds. The final novel panel uses a separate generated class multiset at each capacity, checked against all ten standard training recipes. These are five related held-out compositions. The check does not guarantee absence from every internal synthetic sample. External scores never enter search or promotion.
- JSON records are arrays indexed by `columns`. The runner also writes summaries, per-Epoch results and faction comparisons. In CSV, blank tactical scores indicate that the diagnostic was disabled. `reusedGa=1` identifies controlled arms charged the same original deployment cost. Count that physical search only once. The totals include 26,342 GA, 32,082 tactical, 16,312 policy review, 258 observation and 12,560 scoring simulations.
- All 296 automated tests, two native budget tests, 12 fixed-budget optimizer parity cases, the production build and both browser modes passed. The browser ran the campaign and a batch on single-threaded and threaded WebAssembly. A missing binary produced a visible initialization error. The build checks both entry points for TypeScript reference computation. Production defaults to shared tactics on both sides and preserves the existing player opt-out. GA, unified PSO, combat and fitness run in C++. The TypeScript reference remains available for explicit offline comparisons.
- All 16 seeded combat hashes and the selected PSO profile hash matched the pre-study run. The timed comparison command returned a mismatch for the GA. Throughput calibration changed its population from ten to six and its battle count from 38 to 19. Deterministic caps of 100 and 60 reproduced both hashes at seed 593. No unit, ability, balance or combat rule was changed.
- Repository lint still reports 31 existing Asset Studio API errors in `StudioApp.tsx`, `DirectionalInspector.tsx` and `studioBridge.ts`. The production build warned about large chunks. The headless study does not measure browser frame rate, memory pressure or cross-device stability.

All results are descriptive. Seeds within a fixture share deployments, some panels reuse histories, and multiple ablations were inspected. No statistical significance or general balance conclusion is claimed.
