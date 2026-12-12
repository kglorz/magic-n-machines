# Unified PSO efficacy

## Experiment

The baseline is the working tree's C++ shared search before this experiment. The source was untracked at the time, so the Git commit alone cannot reproduce it. The SHA-256 of `shared_pso.cpp` was `d03e63fbcedc556478cbb84ac88c4352519c6738f2e963aed8da3b070a4dade0`. The [recorded baseline](pso-unified-before.csv) includes an instrumented rerun to retain both challengers. Its battle counts, decisions and follow-up results match the original runs. See the [testing guide](../development/TESTING_GUIDE.md) for commands.

Each set of 50 fixtures covers ten archetypes in each of five Years. The first 100 use variants 0 and 1. Each search starts from the same fixed profile, with a 96-battle limit including validation. The archive experiment supplies ten other formations per fixture. The fixed control skips tuning. Uniform search spends the same allowance on independent active-class vectors, reserving a four-trial comparison of the incumbent and up to two finalists. Both searches use the same 0.01 match threshold and regression limits. Early exits and cache hits change the actual spend.

Follow-up uses three fresh seeds per fixture. Each seed contributes a pair of candidate scores, one per army, against the fixed profile. Swapped trials exchange deployments with depth, lane, roster IDs and seed preserved. Holdouts use a different partition and variant. Swapping deployment zones on an offset hex grid and replaying the same random stream do not guarantee identical outcomes. The fixed score is exactly 0.5 by construction. These are repeated observations within fixtures, not independent win trials.

## Gameplay budgets

The [timed runs](pso-gameplay.csv) use the campaign single-thread WebAssembly module in Node, Normal difficulty, fresh memory, and the campaign's separate 850 ms maintenance allowance. Each row below totals ten searches. All started four particles. Timings depend on host load.

| Search | Application | Budget per match | Total ms | Battles | Updated rounds | Scored ring updates | Scored restarts | Match promotions | Persistent promotions |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous | Both | 2,000 | 4,494 | 800 | 35 | 140 | 0 | 3 | 2 |
| Updated | Both | 2,000 | 5,447 | 892 | 40 | 156 | 4 | 2 | 0 |
| Previous | One | 1,000 | 5,792 | 789 | 34 | 137 | 0 | 3 | 2 |
| Updated | One | 1,000 | 5,696 | 892 | 40 | 156 | 4 | 2 | 0 |

Six previous two-sided searches reported stagnation. Five actually lost a round. One single-sided run stopped at the training deadline. All updated searches scored four complete updates. The two-sided runs cost about 95 ms more per search. One-sided application still scores both candidate perspectives.

## Combined results

Each win column has 600 outcomes. Mean fitness combines the two deployment directions. The [new results](pso-unified-after.csv) include the behavioral audit.

| Method | Search battles | Updated rounds | Promoted | Current | Swapped | Holdout | Holdout swapped | Current fitness | Holdout fitness |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Fixed | 0 | 0 | 0 | 300 | 300 | 300 | 300 | .5000 | .5000 |
| Uniform random | 9,424 | 0 | 60 | 309 | 310 | 299 | 302 | .5204 | .5031 |
| Previous shared PSO | 7,808 | 372 | 43 | 320 | 303 | 308 | 295 | .5226 | .5038 |
| Updated shared PSO | 8,438 | 400 | 43 | 317 | 301 | 309 | 299 | .5172 | .5086 |
| Previous with history | 7,732 | 367 | 41 | 312 | 302 | 305 | 300 | .5147 | .5052 |
| Updated with history | 8,490 | 400 | 44 | 307 | 305 | 311 | 291 | .5133 | .5043 |

The updated search completed more rounds and reduced duplicate coverage. Fresh-seed current wins declined by five and holdout wins rose by five. The total across all four panels tied the previous search. The measured gains are specific to the budget, context and behavior tests. This sample does not demonstrate a general win-rate advantage.

### Confirmation on 50 more fixtures

The [confirmation set](pso-confirmation.csv) uses variant 2 with starting index 100 and was run after choosing the changes. Each row has 1,200 candidate-perspective follow-ups. The formation, seed and budget are identical across methods within each fixture.

| Search | Search battles | Updated rounds | Current and swapped | Holdout and swapped | All wins | Mean fitness |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Fixed | 0 | 0 | 300 | 300 | 600 | .5000 |
| Uniform random | 4,712 | 0 | 305 | 309 | 614 | .5141 |
| Previous shared PSO | 3,896 | 185 | 304 | 302 | 606 | .5066 |
| Updated shared PSO | 4,252 | 200 | 314 | 311 | 625 | .5265 |

The updated search gained 19 wins over the previous PSO and 11 over uniform search here. With history on the first 100 fixtures it lost five total wins versus the previous PSO. Treat the small differences as fixture-dependent. All methods had the same cap, with actual consumption shown above.

## Independent comparisons

Each row changes one component against the previous implementation unless a different starting point is given. Win totals combine both deployments, with 1,200 outcomes per column.

| Change | Updated rounds | Current | Holdout | Decision |
| --- | ---: | ---: | ---: | --- |
| Previous shared PSO | 372 | 623 | 603 | Reference |
| Three particles, six scoring passes | 408 | 614 | 600 | Keep normal width when affordable |
| Longer narrow screening without wider panel | 554 | 613 | 605 | Keep widening |
| Widen with another current seed | 366 | 622 | 601 | Keep second scenario |
| One weak-particle restart | 400 | 624 | 602 | Keep for extra rounds and current fitness |
| Double every validation panel | 372 | 618 | 599 | Reject |
| Repeat the original panel on changed fitness and tied wins | 372 | 622 | 601 | Reject |
| Add a swapped pair on positive gain with tied wins | 372 | 624 | 600 | Keep for deployment coverage and swapped wins |
| Separate-army retrieval with history | 367 | 614 | 612 | Keep against 614 and 605 with old retrieval |
| Combined before limiting competing helpers | 400 | 624 | 600 | Investigate redundant cover |
| Cap all assistance at .50 | 400 | 613 | 605 | Reject |
| Cap all assistance at .60 | 400 | 615 | 605 | Reject |
| Cap all assistance at .70 | 400 | 620 | 600 | Reject |
| Limit competing preferences only | 400 | 618 | 608 | Keep for overlap and holdout performance |
| Also swap deployments during wider training | 400 | 621 | 605 | Reject due to more retreats and weaker holdouts |

At a 20-battle cap the previous swarm completed no updated round in 50 fixtures. It spent 600 battles scoring four initial particles and two updates per search. Reducing width to three alone gave 50 complete rounds, 150 updates and 305 current wins in 600 trials. The combined version scored 306 current and 297 holdout wins, compared with 300 each for fixed and previous PSO and 306 and 304 for random. The combined version used 1,000 search battles and random used 944. The 12-battle test scores only the two starting profiles and never promotes.

## Promotion quality

Match gates require retained wins on each side, at most .16 fitness loss per side, at most .28 per context and .01 aggregate gain. Persistent review still requires eight samples and .02 gain. Additional observations enter the same paired scorecard. Incomplete extensions cannot promote. Attempts count each challenger, so a search can contribute two rejections. The following comparisons are from the fresh 96-battle runs.

| Search | Accepted / attempts | Acceptance | Below gain | Side wins lost | Context loss | Accepted follow-up | Below-gain follow-up | Side-loss follow-up |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous | 43 / 164 | 26.2% | 78 | 42 | 1 | 149 / 258 | 245 / 468 | 127 / 252 |
| Updated | 43 / 161 | 26.7% | 73 | 45 | 0 | 146 / 258 | 234 / 438 | 139 / 270 |

The updated search extended 55 comparisons. Eighteen passed, 25 fell short of the gain threshold and 12 lost side wins. The accepted group outperformed rejected groups on the original matchup with new seeds. The overlap in performance leaves false rejections possible. Thresholds were held fixed throughout.

The separate persistent experiment allowed 112 battles, including 16 for independent memory review. Previous PSO accepted 18 of 43 attempts (41.9%), rejecting 13 on gain, ten on side wins and two on context loss. Updated PSO accepted 14 of 43 (32.6%), rejecting 18 on gain, nine on side wins and two on context loss. Accepted profiles won 66/108 and 52/84 fresh-seed current trials respectively. Across all fixtures, the inherited profile won 1,218/2,400 previously and 1,211/2,400 after the changes. This is a single review from fresh memory. It leaves long-campaign performance unresolved.

## Behavior

The audit steps the same C++ combat loop for the 43 promoted fixtures, three fresh seeds, both candidate sides and both deployments. It repeats these 516 battles with fixed tactics. Counters stop at Sudden Death and exclude forced displacement from the voluntary move count. They are warning signals. They cannot establish the tactical necessity of every move.

| Observation | Selected | Paired fixed |
| --- | ---: | ---: |
| Candidate unit-ticks | 693,782 | 682,737 |
| Moves | 18,889 | 18,216 |
| Longest ready inactivity | 50 ticks | 72 ticks |
| Return to prior hex without acting | 177 | 166 |
| Consecutive reversals | 14 | 14 |
| Step farther from nearest visible enemy ending outside attack range | 504 | 478 |
| At least three adjacent allies, unit-ticks | 12,144 | 14,285 |
| Leave attack range with action ready | 166 | 166 |
| Same protected ally and same threat, unit-ticks | 346 | 383 |

At the 20-battle cap, the smaller audit had four consecutive reversals versus three and 130 overlapping unit-ticks versus 87. The preference limit cannot prevent every overlap.

The longest ready pause for the selected profiles in the main audit was 2.5 seconds. Reversals per move were 0.94% versus 0.91%, and possible retreats were 2.67% versus 2.62%. These small excesses merit monitoring. Consecutive reversals still occurred. Overlapping cover dropped from 1,651 unit-ticks in the unrestricted experiment and 1,358 in the previous PSO. The promoted sets differ, so compare each to its own fixed rerun. The assistance constraint limits search preferences only when multiple helpers could compete. Threat visibility, urgency, cost, coverage and useful attacks still determine actions in combat.
