# Machine competitiveness investigation

## What the results support

**On 30 new repeated-opening fixtures the corrected campaign won 109 of 120 battles versus 70 previously.** When the opponent switched and PSO tuned to the new board, it won 81 versus 72. On an earlier switch panel the frozen profile lost 11 wins. The results support a narrow improvement against recurring openings.

The historical comparison did not reproduce a general drop in Machine wins. The latest cold start won more often than either older checkpoint on this panel. The assessment cannot establish when the game last felt challenging. No real player save, replay set or identified challenging build accompanied the report. I used actual earlier battle records from simulated campaigns and synthetic legal deployments. Human play patterns may differ.

Two concrete problems emerged. The campaign could discard all evidence of a recurring opening when a broader strategic policy failed promotion. A capped tactical search could also spend its persistent validation allowance on extra match comparisons. These affect different paths. The first changes actual deployment choices. The second applies to finite simulation ceilings, including research runs. Normal time-limited gameplay has a separate maintenance window.

The [CSV](regression-v1/results.csv) and [JSON](regression-v1/results.json) contain raw results. The JSON adds metadata, summaries and paired comparisons. All win counts below are Machine wins unless otherwise stated. Four final seeds on one deployment are correlated. Intervals use 10,000 paired bootstrap resamples of entire fixture IDs, seed 281849. They describe variation within the sampled recipes. They cannot estimate difficulty for a population of players.

## Starting point and execution audit

The starting tree was clean on `main` at `9f4eb4c56f3db3c5fc3e7b8c6feb623e003afe5c`. Framework 0.1.0 uses ABI 1, rules 13, board 5, tactical policy 1, profile schema 3 and search version 2. [Earlier framework data](FRAMEWORK_EVALUATION.md) included 170/200 wins for GA under basic control, 164/200 for a Machine-only hybrid and 123/216 with learning versus 122/216 without. Those configurations differ from the shared campaign. [Earlier cooperation work](GA_PSO_COOPERATION.md) found 8 additional wins in 2,400 battles with three finalists. [The historical archive](PSO_HISTORY.md) includes time-limited comparisons.

1. `GameApp.tsx` calls `campaign/combinedSearch.ts`. The adapter recovers the shared incumbent and controller settings. `applyGAPolicy` selects accepted history IDs, opponent model and elites. The current player deployment stays out of the GA payload. The opening correction below only supplies corroborated previous observations.
2. `aiWorkerClient.ts` sends worker requests. The browser bridge reads both fixed profiles and the controller pair. C++ `genetic_search.cpp` and `opponent_archive.cpp` model recent, difficult, predicted, varied and synthetic opponents. Historical weights cannot override explicit campaign weights. Epoch policy evaluation also supplies both fixed sides. Normal starts with up to 20 individuals, 10 generations, six opponents, two seeds per finalist and a 3,000 ms wall budget. The first four candidates calibrate the population and generation limits. Starts include archived deployments or adapted patterns, class combinations, synergies and random legal armies.
3. The two highest-weight scenarios screen each candidate on one stream. Up to four scenarios refine the leaders. Full-panel finalists rank by weighted win rate, then existing combat fitness. A completed finalist can beat the prior winner even when the whole generation cannot finish. Only complete generations increment the counter. No new objectives or balance parameters were added.
4. The campaign commits the GA winner **before** PSO receives the actual board. One C++ swarm starts from the incumbent, applicable specialist and alternatives. It searches active classes and preserves absent-class parameters. Normal allows 1,000 ms per enabled side, four particles and up to four completed moves after initialization. Candidate-perspective scoring faces reference profiles on both sides. It differs from playing both sides with the same candidate. Paired match validation can add a mirror. Broader validation gets up to 850 ms more. A rejected general challenger can earn a separately validated contextual slot. There are at most four alternatives.
5. A changed battle profile must have passed match or migration validation. The earlier GA score remains attached to its original tactical revision. `sharedBattleInputs` applies the accepted profile to both armies by default. Player opt-out uses foundational control. The worker calls the C++ combat tick loop and native fitness via WebAssembly. Node benchmarks run that module or a native executable. TypeScript implementations remain reference tests only. Browser initialization failures are explicit.
6. `createYearLog` captures deployment, outcome, effective tactics, budget and policy evidence. `applyBattleOutcome` commits tactical memory at resolution. `useEpochIntelligence`, `strategic_intelligence.cpp` and `progression.ts` manage paired Epoch review, pending reviews, archive rotation, rejection and accepted promotion. The archive checks up to six formations per review and keeps at most five per Year. A validated candidate can remain pending if the full policy fails. Retry restores prior tactical state. The save tests exercise actual validation, slot reload, deferred review, duplicate response rejection, subsequent search and another transition. Cancellation and stale results cannot authorize a new profile. Existing loss-based difficulty relief remains separate. No strength increase follows automatically from the Epoch number.

## Historical checkpoints

The last pre-unification source was `a605589`. Initial shared PSO and the last pre-C++ validation/memory checkpoint coincide at `965fe62`. The next commit combines multiple changes. The historical runner extracts just the old engine into a temporary directory, inserts count cutoffs at existing deadline checks and removes the export. The dual search gets 120 per side with 84 for training. The shared search has a ceiling of 240. All GAs get 192. Earlier versions can stop without consuming their allowance. No historical optimizer is imported by production.

All four runs use Normal cold starts, identical holdout deployments, constraints, search seeds and final rules-13 WebAssembly scoring. The class and combat implementation diff between these checkpoints contained no unit rebalance. Training uses each checkpoint’s own simulator. Each winning deployment also plays with fixed advanced tactics.

| Checkpoint | Fixed | Hybrid | Mean fitness | HP margin | Unit fraction margin | GA calls | Generations | PSO calls |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Pre-unified | 95/120 | 88/120 | .813 | .201 | .370 | 192 | 2 | 215.2 |
| First shared | 95/120 | 97/120 | .898 | .220 | .439 | 192 | 2 | 76.5 |
| Before corrections | 105/120 | 105/120 | 1.002 | .345 | .608 | 190.4 | 3.2 | 85.1 |
| Corrected | 105/120 | 105/120 | 1.002 | .345 | .608 | 190.4 | 3.2 | 85.1 |

The cold comparison has no retained observations or persistent review. Neither correction should affect it. The older code has no matched saved history, and the relative work performed differs. These results do not isolate the migration as a causal effect.

## Strategy, screening and counter discovery

The native GA panel crosses ten rosters with all five Years, three to seven units, Valor from zero to twelve, upgrades through tier three and Overclock. It covers defensive Knight–Mage, Barbarian rush, Assassin infiltration, Archer and Mage concentrations, mixed armies, synergies, spread, compact and unconventional armies. Placement variants change backline coverage, including exposed and protected ranged units. Knight shields and defensive mixes provide sustain cases. No dedicated healer class was added. Snapshot files include exact hexes and tiers. Independent observation boards come from the archive partition. The final board is generated from the holdout partition. A separate transfer test rotates placement of one reserved Archer/Barbarian-led recipe truncated to capacity. It is a narrow test of unfamiliar composition. Results on IDs 0–49 were exploratory despite the board partition name.

| Method | Matched / 200 | Transfer / 200 | Fitness | Mean GA calls |
| --- | ---: | ---: | ---: | ---: |
| Single random legal army | 82 | 77 | .391 | 0 |
| Fixed template | 96 | 103 | .487 | 0 |
| Independent random proposals | 159 | 144 | .894 | 95 |
| GA without observations | 165 | 174 | .935 | 94.6 |
| GA with observations | 168 | 148 | .947 | 93.56 |
| Different opening threats and a diverse refinement slot | 161 | 149 | .904 | 93.56 |

The random search uses fresh legal draws for initialization and offspring, with the same screening, elite carryover, caching and 96-call limit. The nine-win edge includes initialization and genetic operators together. The alternative screen moved a different roster into the second slot and kept a different roster if refinement would have been homogeneous. Its matched result fell, so it stays headless.

GA evaluated nine initial candidates and averaged 2.88 complete generations, 25.44 distinct formations and 18 compositions per run. There were 30.62 duplicate or composition-limit retries per search. Across 144 completed generations, 85/489 crossed children and 106/529 mutated children beat their first parent on the common opening screen. These labels overlap. They are descriptive, without a causal attribution to an individual operator. GA predicted .887 weighted wins versus .840 observed. Replaying the same six opponents and seed pairs reproduced the selected scores exactly. On fresh streams the highest and lowest ranked finalists scored 168 and 131 wins. Mean within-fixture Spearman rank association with actual fitness was about .29. Rankings have predictive value and substantial error. Small panels, composition changes and stream variation remain plausible sources of missed counters.

Four exploratory fixtures won at most one of four. On new streams the following searches faced the same legal budgets. The offline reference alone has access to the target board. It tries 144 legal random formations on four independent selection seeds each. No target information enters campaign GA.

| ID and opponent | GA 96 | GA 576 | Random search 576 | Offline reference |
| --- | ---: | ---: | ---: | ---: |
| 3 defensive | 0 | 0 | 1 | 3 |
| 13 infiltration | 2 | 1 | 4 | 3 |
| 16 ranged | 0 | 4 | 3 | 3 |
| 37 spread | 0 | 4 | 4 | 4 |

Larger budgets helped two cases and failed to solve the defensive matchup. All four admit competitive legal counters. The expanded search was not exhaustive. Frequent Archer or Assassin selections alone do not establish an imbalance.

## Shared intelligence and tactical quality

All A–E comparisons on IDs 50–99 freeze one GA selection per fixture. A is advanced control with fixed defaults on both sides. B, C and D reuse one shared search output and change only its application. All four begin with the same fixed incumbent, so an independent deterministic GA run under the applicable pre-commit profile has identical inputs. E uses basic behavior and the same armies. E-search separately optimizes the army for basic controllers. Normal gameplay always uses the combined path with shared parameters unless the player opts out.

| Configuration | Machine / Humanity wins | Machine fitness | HP margin | Survivor advantage | Ticks | Attacks | Damage | Healing | Engagement tick |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A fixed | 159 / 41 | .8985 | .288 | 2.32 | 343.5 | 72.7 | 779 | 7.18 | 20.78 |
| B shared | 159 / 41 | .8997 | .292 | 2.36 | 351.7 | 73.5 | 784 | 7.06 | 20.73 |
| C Machine only | 158 / 42 | .8928 | .290 | 2.27 | 350.0 | 72.8 | 780 | 7.14 | 20.78 |
| D Humanity only | 160 / 40 | .9036 | .288 | 2.29 | 349.1 | 73.2 | 780 | 7.12 | 20.73 |
| E basic | 144 / 56 | .7994 | .228 | 2.08 | 309.8 | 67.0 | 774 | 6.62 | 19.06 |
| E-search | 169 / 31 | .9597 | .315 | 2.90 | 338.0 | 69.1 | 807 | 10.32 | 21.43 |

Telemetry columns are per battle for Machines, with a 50 ms tick. Engagement averages unit first engagement, assigning the ending tick to never-engaged units. A through D give no evidence that Humanity disproportionately benefits. B changed outcomes in both directions and tied A overall. Candidate-only application cost each faction one win versus fixed. Basic controllers on a deployment optimized for advanced behavior did worse, yet the independently optimized basic arm did better. This exposes sensitivity to army choice. A relative Machine win rate cannot establish the intrinsic quality of both sides’ tactics.

Uniform parameter search scored 161/200 matched and 148/200 transfer. Local perturbation within .2 of the incumbent scored 155 and 151. Shared PSO scored 159 and 150. The candidate-perspective net versus fixed was +3, 0 and −2 wins respectively. The paired PSO minus uniform match interval ranged from −4.5 to +3 percentage points. Among 24 fixtures activating recovery, keeping it tied 77 wins and scored 60 transfer wins versus 63 without. This is insufficient evidence to justify adding restarts. The capped fix below naturally avoids those late recovery draws. A larger time-based sample is needed before changing the general stall rule.

The tick observer counted 79 immediate Machine reversals under A versus 71 under B. Ready ticks with a visible in-range enemy and no move or attack totaled 3,553 versus 3,528. Target changes while the old target remained alive averaged 18.16 versus 18.19 per battle. These are warnings. Range alone does not prove attack eligibility or that changing targets was wasteful. The capped correction actually increased ready ticks from 6,797 to 6,931 over 400 battles. No inactivity improvement is claimed. Existing [controller tests](../../src/game/engine/combat/tacticalController.test.ts), protection, Assassin, Mage, Archer and reachable-target fixtures cover threatened and safe allies, class assistance, vanishing, firing, movement, casts and fallback targets. The [earlier behavior audit](PSO_EFFICACY.md) measures duplicate coverage, retreat, crowding and abandoned opportunities. Separate causal labels for every unnecessary movement, cluster, or missed attack are unavailable. No behavior scripts were added.

### Independent deployment searches with a retained profile

The [warm deployment runner](../../tools/benchmarks/warmDeployment.mjs) first validated one real shared incumbent on an independent training fixture. It ran each arm separately with a fresh GA seed stream shared across arms, no strategic archive, GA 96 and PSO 128 where enabled. Each GA received the correct pre-deployment weights on each side. The tactical arms ran the same unified optimizer on their own committed formations. This complements the frozen comparison. The side-only settings are diagnostic.

| Warm suite arm | Machine wins / 80 | Fitness | Deployments different from A / 20 |
| --- | ---: | ---: | ---: |
| A fixed defaults | 54 | .727 | 0 |
| Validated incumbent without further tuning | 57 | .777 | 14 |
| B shared | 57 | .779 | 14 |
| C Machine only | 59 | .812 | 10 |
| D Humanity only | 62 | .849 | 11 |
| E foundational | 50 | .669 | 18 |
| Fresh shared PSO without memory | 55 | .738 | 0 |

The retained incumbent changed 14 deployment choices. B accepted eight match changes and tied incumbent-only combat wins. It completed three moves per search, compared with four from fresh memory. Distinct reference profiles increase paired review work. The different GA winners confound tactical attribution, especially in D. One inherited profile over 20 fixtures cannot establish that tactical learning reliably helps either faction.

### Validation budget defect

**Confirmed, high impact on capped persistent learning.** In `shared_pso.cpp` the reserved allowance covered the original incumbent and first challenger. The second candidate and conditional paired mirrors could then consume review capacity. On 100 paired fixtures with cap 96, 23 of 36 attempted persistent reviews ended without a decision after spending 244 simulations. The fix reserves for up to three profiles across the base and mirrored match panels, subject to keeping a minimum initial and moved pair. The TypeScript test reference uses identical arithmetic. The validation thresholds, both-side requirements, memory capacity and time limits are unchanged. Tiny ceilings can still preclude review.

| Measure over 100 paired fixtures | Before | Corrected |
| --- | ---: | ---: |
| Wins / 400 matched | 331 | 333 |
| Wins / 400 transfer | 322 | 325 |
| Fitness / HP margin | .9383 / .3078 | .9437 / .3084 |
| Survivor advantage | 2.50 | 2.53 |
| Completed moves / distinct profiles | 4 / 20 | 3 / 16.6 |
| Mean initial / updated / widening / recovery calls | 8 / 54.4 / 8 / 1.6 | 8 / 43.6 / 8 / 0 |
| Mean mirror calls, included in validation | 2.36 | 2.36 |
| Total training / validation calls | 7,200 / 1,780 | 5,960 / 1,852 |
| Mean PSO / validation ms | 1,642 / 322 | 1,396 / 329 |
| Match / persistent / contextual promotions | 36 / 6 / 0 | 31 / 10 / 0 |
| Incomplete persistent reviews | 23 | 0 |
| GA + PSO calls | 18,422 | 17,254 |

Of the original 50 tactical fixtures, match rejections included 53 insufficient fitness gains, 19 faction win regressions and one contextual fitness regression. Four gain rejections and four faction rejections subsequently had a positive net candidate result on fresh streams. Conversely their groups lost three and eight net wins respectively. Keeping thresholds is justified until a larger independent study demonstrates otherwise. The new schedule traded a round of exploration for complete reviews. The main evidence is completed validation at lower cost. The two-win change is small. Time-based production runs do not receive a fixed 96-call cap.

### Finalist review before deployment commitment

The experiment keeps up to three compositionally distinct full-panel leaders, including the original. PSO sees only the most heavily weighted permitted modeled opponent and the GA winner. A changed shared profile triggers a full paired reranking on the original six-opponent, two-seed panel with both armies using that profile. Exact ties preserve earlier rank. The profile is frozen for the live-equivalent test. No second swarm uses the current player board in this experiment. The existing campaign cannot use the actual-board PSO result to select a different formation without leaking current information.

Original exploratory results were 161, 165 and 165 wins out of 200 for one, two and three candidates. Extra simulation costs were 0, 360 and 480. With corrected scheduling these became 161, 163 and 164. On fresh IDs 100–149 the three arms scored 173, 171 and 171, costing 0, 408 and 588 extra simulations. The normal sequential arm scored 173. Revalidation remains in the native harness. It did not justify the cost or loss of actual-board context.

## Cross-Epoch evidence

The seven-exposure experiment holds one Year’s capacity constant per stream. Five starting archetypes use three identical boards, a transition with a substituted class and changed deployment, two sharply different boards, then the opening again. Each step runs GA 96, PSO 128 and a strategic review capped at 640. Reset still pays for the review. Actual work differs with archive eligibility and accepted profiles. This isolates exposure but bypasses the campaign victory gate. [Campaign tests](../../src/game/campaign/epochLearning.test.ts) verify real transitions, saved tactical revision, accepted archive, specialist reuse in the related PSO tests and stale review protection. [An earlier multi-Year study](EPOCH_LEARNING.md) supplies additional sequences.

| History policy | Wins by exposure out of 20 | Total / 140 | Unseen / 140 | Same armies with incumbent / 140 |
| --- | --- | ---: | ---: | ---: |
| Reset | 12, 14, 14, 15, 19, 17, 12 | 103 | 111 | 104 |
| Existing policy | 12, 14, 14, 16, 20, 14, 15 | 105 | 115 | 107 |
| All raw observations | 12, 12, 20, 17, 13, 17, 17 | 108 | 112 | 110 |

The unrestricted variant gained six wins at the third encounter, lost seven relative to retention on the abrupt switch and recovered four of its own wins at the next exposure. Small samples preclude a reliable time-to-recovery estimate. Retention produced five persistent and two contextual tactical acceptances and three warm alternatives. The retained GA policy passed twice across 35 reviews. There were 30 individually validated formation events including reassessments, but no historical starts in this sequence. This distinction explains why counting stored records exaggerates effective strategic learning.

**Confirmed, high impact on repeated openings.** `policyHistory` filters observations by accepted policy IDs. When there were none, an opening search with no current logs could face only synthetic opponents even after exact repetition. In a separate GA experiment with two repeated past deployments, using those observations scored 177/200 versus 149/200 without them, with 157 versus 146 transfer wins. Of 50 independent previous winners, 20 passed the archive gate. Direct reuse on those cases scored 75/80, while a fresh blind search scored 60/80. Offering those individually validated entries as experimental starts produced 19 actual starts and 73 wins, equal to observation-only GA on that subset. Production still requires full policy acceptance for elite promotion.

The correction in `combinedSearch.ts` requires an empty approved history, progression mode, no current logs and matching legal Year 1 deployments from both immediately preceding Epochs. It checks board version, class, tier and position, while ignoring unit IDs and array order. It passes observations to the existing C++ model. A changed, missing, duplicated or invalid opening disables this path. This adds no approval to the archive, advances no revision and grants no Epoch-based bonus. The first experiment showed overconfidence on changes. `opponent_archive.cpp` now reserves at least half of total weight for independent synthetic opponents on this fallback path when available. It changes neither normal approved history weights nor the underlying fitness formula.

| Single-worker WebAssembly campaign | First 30 repeat / 120 | First 30 switch / 120 | Next 30 repeat / 120 | Next 30 switch / 120 | Next 30 switch with new PSO / 120 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pre-correction | 85 | 109 | 70 | 73 | 72 |
| Observations, original weighting | 109 | 98 | 108 | 84 | 80 |
| Observations, bounded weighting | 107 | 98 | 109 | 87 | 81 |

These runs exercise the campaign adapter with real C++ WASM, cap 96 for GA and 128 for PSO. The switch column freezes the repeat profile and army. The final column reruns PSO after commitment on the switched board. The first switch panel still lost 11 wins. Across 60 fixtures, bounded weighting produced 216/240 repeated and 185/240 switched wins versus 155 and 182 before. Compared with unrestricted weighting, it traded one repeat win for three switch wins and brought mean predicted rate from .964 to .897 against .900 observed. Mean squared error against the changed-board win fraction fell from .162 to .118. Final repeat uplift was 32.5 percentage points with a fixture-bootstrap interval of 19.2 to 46.7 points. These are strata selected for repetition. This is not a general player win-rate estimate. Some scenarios share a roster and vary only deployment or streams.

For the first actual seed per board, Machines won 38/60 before and 56/60 after. Mean HP margin rose from .118 to .351 and surviving fraction margin from .233 to .661. Including all four final streams, mean fitness went from .692 to 1.025. The capped GA completed 176 versus 182 generations, consuming 5,620 versus 5,596 battles. PSO completed 240 moved rounds in each arm, consuming 5,814 versus 5,590 simulations. No extra gameplay resources were used.

### Production timing check

A separate sequential run used unmodified Normal wall limits on ten more opening fixtures per version. Results were 31/40 before and 36/40 after for repeats, with 30 and 28 wins under a frozen-profile switch. The limited switch result reinforces the overfitting risk. Mean combat fitness on repeats was .855 versus 1.047. No search hit its deadline in this opening sample. GA calls fell from 3,950 to 3,268 across ten runs, with 81 versus 71 generations. Both versions completed 40 moved PSO rounds. Total optimizer time fell from 25.75 to 22.82 seconds, about 191 versus 185 simulations/s. Wall timing changes with host load. A separate Year 1/3/5 probe completed 10/9/6 GA generations and 4/4/4 swarm moves. The last GA hit its deadline. The [prior isolated backend comparison](FRAMEWORK_EVALUATION.md) measured 159.7 native and 164.1 WASM simulations/s. The new native work ran across independent fixtures, sometimes concurrently with other experiments. It is suitable for comparing completed deterministic work. Its wall times cannot establish a backend speedup.

## Severity and disposition

| Finding | Evidence and decision |
| --- | --- |
| High, confirmed opening retrieval gap | `afec7cc` supplies two corroborated observations in an otherwise empty search. `33a3f4a` bounds their combined weight with projections. `combinedSearch.test.ts` checks wrong version, duplicates, change, current-round exclusion, real C++ consumption and reference agreement. |
| High, confirmed loss of capped reviews | `d605701` changes the reservation in `shared_pso.cpp` and the offline `sharedPso.ts` reference. A regression test verifies full paired validation after a mirror at 96 calls. |
| Medium, confirmed explanation mismatch | `d35bae2` updates `explainer.ts` and tests. H.I.M. describes the panel actually tested, distinguishes match selection from persistent promotion and reports when only initialization finished. It no longer infers a specific counter-plan from a frequent class. |
| Medium, suspected overfitting | Generalization fell in the full-history GA and first opening switch panels. Recognition stops when the next recorded opening differs. No proof of robust adaptation to arbitrary shifts. |
| Unconfirmed engine or balance regression | Shared combat traces agree. Legal counters existed in every selected failure case. Unit definitions, passive and super mechanics, economy, board, save keys and difficulty rules remain unchanged. |
| Deferred | No automatic finalist switch, weaker promotion gate, per-faction swarm, new fitness objective, inspection UI or Research Hub. No proof that a more elaborate screen, a larger population or more tactical adjustments consistently raises win rate. |

## Verification and limits

- All 298 automated tests and both native budget tests passed. Production build passed with the existing large-chunk warning. Browser integration exercised single and threaded WebAssembly for the campaign and deterministic batch and showed an explicit error with the binary unavailable.
- Before and after, 136/136 native combat parity fixtures matched the TypeScript reference across 382,149 state, event, fitness and telemetry rows. These include attack timing, movement, targeting, critical hits, mana, abilities, synergies, crowd control, shields, healing, deaths and Sudden Death. In the campaign harness, every packed incremental frame, event, final winner and native fitness matched headless execution on the same field. No first divergence was found. These are automation traces, not visual recordings of real play.
- All 12 current fixed-budget optimizer probes matched the corresponding offline reference. Comparing with the old reference instead changed two PSO cases, IDs 2 and 5, as expected from the revised finite-budget allocation. The 16 combat regression traces were unchanged, aggregate SHA-256 `e0e98f1343d2c08ff663696c7d7cd82cf568584cbbe2ab3c3bced1712f455244`. The timed `benchmark:combat -- --compare` command returned 1 on the GA sample. Seed 593 calibrated to 6 versus 7 individuals, consuming 19 versus 25 battles. Replaying with deterministic ceilings 60 and 70 reproduced both complete GA hashes (`6b50e65b…` and `8c5cb649…`). Timed PSO chose the same profile hash. No comparison threshold was relaxed.
- `npm run lint` still fails on 31 unrelated Asset Studio type errors, six in `StudioApp.tsx`, one in `DirectionalInspector.tsx`, and 24 in `shared/assets/studioBridge.ts`. These are the same modules and counts as the [previous audit](FRAMEWORK_EVALUATION.md). No optimizer or campaign type errors remain.
- This investigation did not obtain the player’s historical save, measure real player difficulty, exhaustively enumerate the board or prove that individual tactical errors caused losses. The first and last checkpoints differ in multiple features. The current isolated study does not retrain a separate faction-specific swarm, exhaustively cross every independent memory/application switch, or replay the entire seven-exposure sequence on every Git revision. The results support a targeted opening fix and more complete validation. Broad efficacy restoration remains unproven.

The highest-value follow-up is a consented set of anonymized campaign logs with recurring and changing openings, exact difficulty, available Valor, and paired seed replay. Evaluate the recognition rule on those logs, compare robust finalist ranking to independent resampling and examine the high ready-idle traces before changing any tactical decision rule. [Reproduction guide](REGRESSION_REPRODUCTION.md) gives the commands, data dictionary and test boundaries.
