# Metrics and statistical audit

[Diagnostic data](RESEARCH_VERIFICATION_RESULTS.md) · [Parsed ZIP calculations](diagnostics/repeat-metrics.json) · [Source of independent calculations](diagnostics/independent.cjs)

**No primary estimate is available.** All pilot figures below test arithmetic with gameplay records. Every paper rate should first select completed purpose-specific records with validated keys. Stratify by design, controller, run and branch. Retain checkpoint, opponent sequence and switch block. Use percentage points (pp) for differences. Zero eligible rows means undefined. Missing data, unreached Years, valid losses and censoring are different states.

Locations use `src/research` as root. A = `ui/AnalyticsAndInspectorViews.tsx`, D = `ui/DesignerAndRunnerViews.tsx`, R = `runner/experimentRunner.ts`, S = `core/stats.ts`. G = `src/game/engine/ga.ts`, P = `src/game/engine/optimization/sharedPso.ts`. The independent reader parsed ZIP JSON, counted Machine wins from score fields and Year results, then compared against the functions backing the views. Only a small statistics and inspector sample was rendered directly in Edge.

## Primary and recovery measures

| Measure and source | Intended within-run calculation and missingness | Actual calculation and independent finding | Interpretation |
|---|---|---|---|
| Match win rate, match score and completion | 100 × completed held-out Machine wins / completed held-out matches. Average matched runs, preserve denominators. | S:260–287 groups adaptive matches by run but ignores completion and purpose. If none, pools non-observation battles including D. Known fixture 75% matches. Pilot 11/12 across arms describes gameplay only. | Arithmetic usable on clean rows. Primary rate undefined here. |
| Year-specific rate, reached Year result | 100 × Machine wins at y / matches reaching y. No unplayed slots. | A:30–36 uses existing adaptive battle rows excluding observations. Missing Year displayed 0. Includes D and interrupted matches. T2 Year 5 gives 100%. | Conditional outcome, subject to selection by earlier results. |
| Adaptation gain, paired branch matches | Adaptive minus frozen, same post-switch checkpoint and matched case set, in pp. Aggregate within run and switch first. Missing branch = no contrast. | S:309–335,364–373 subtracts pooled means after first switch. A:225–233 formats % instead of pp. T10 branch arithmetic agreed for the pilot. R:892–896 imputes pre-switch controls. | Search plus information effect cannot be inferred with current controls. |
| New information gain | Adaptive minus previous-history on the same support, in pp. | Same implementation as above. Prior-history copies see new opponents. | Arithmetic passes in tiny balanced data, interpretation fails. |
| Interaction, secondary design | For each run compute 100 × (hybrid − GA − PSO + rule) on proportions. Reject incomplete four-way joins. | A:632–741 has pairwise comparisons only. Diagnostic gameplay arithmetic gives 100 × (1 − 1 − 1 + 2/3) = −33.33 pp. The reduced pilot used only 48 simulations per active stage before reserve. | Missing estimator. Never use primary 512/256 as the equal-component contrast. |
| Immediate transfer / drop | First post-switch held-out rate, optionally report final-five mean minus first post-switch rate, pp. Require prior window. | S:337–345 subtracts mean of two points, accepts short baseline. For 1,1,1,1,1 then 0,1,1,1 it yields .5 versus 1. | Blends immediate transfer and first learning opportunity. |
| Recovery | Per run × controller × switch, target .9 × final-five pre-switch mean. Third successive raw checkpoint meeting it marks recovery. Zero mean undefined. Unrecovered right-censored at 25. | S:330–362 smooths pooled post-switch points, scans through later blocks and emits a nullable first-switch latency. A:236–237 treats null as not recovered. Zero baseline yields 3. The 0,1,1,1 example yields null instead of 4. | No valid per-switch time or censor flag. Report eligibility, event indicator, follow-up time and numbers at risk. |

[Known result and recovery tests](diagnostics/verification.json) also confirm 15 played Years, 9 Machine Year wins and one Year 5 reach in four constructed matches. Presence of a battle alone is insufficient if the parent match is incomplete.

### Parsed pilot reconciliation

Each cell for Year y is wins / reached. `—` means no eligible Year. Display backing function returned 2/3, 1, 1 and 1 for the four arms of the single gameplay run. The post-switch subsets have two matches per controller per branch. All four adaptive minus frozen and adaptive minus previous-history differences were 0 pp. In a separate [rule counterexample](diagnostics/checks.json) the false adaptive advantage was 2/5 = 40 pp against a supposedly identical frozen rule.

| Controller | Gameplay matches | Y1 | Y2 | Y3 | Y4 | Y5 | Conditional interpretation |
|---|---|---|---|---|---|---|---|
| Rule | 2/3 | 2/3 | 1/3 | 2/3 | 1/1 | — | Year 5 chart zero is misleading |
| GA | 3/3 | 3/3 | 3/3 | 2/3 | 1/1 | — | No Year 5 estimate |
| PSO | 3/3 | 1/3 | 3/3 | 2/3 | 2/2 | 1/1 | Only one Year 5 reach |
| Hybrid | 3/3 | 3/3 | 3/3 | 2/3 | 1/1 | — | No Year 5 estimate |

## Fitness, optimization and diversity

The specified battle score is `V + .15 Hr + .10 Sr + .05 Ur`. Hr and Ur subtract opponent from own remaining team HP fraction and surviving count fraction, respectively. Sr must subtract `opponent.maxRemaining / opponent.maxInitial` from `own.maxRemaining / own.maxInitial`. Eliminated sides contribute zero. `src/game/engine/fitness.ts:15–34` implements Hr and Ur on the supplied snapshot, but Sr is the difference of maxima divided by the larger initial maximum. Own 50/100 versus eliminated 0/200 with one survivor of one gives 1.15 instead of 1.175. `simulator.ts:2456` records margins before sudden death, including units later eliminated. Fitness can exceed one. No direct conversion of this fitness to dashboard match wins was found.

| Metric | Source and expected unit | Actual and independent comparison |
|---|---|---|
| Initial score | Same reference panel at search start, per stage and Year. Preserve missing if no completed evaluation. | G:388–444 reports the first completed generation and omits the incumbent baseline. P:546 records the first evaluation but R:495–524 omits that explicit diagnostic. Full-budget PSO case starts at .500000. First swarm best is .520553. |
| Best training fitness | Best candidate on comparable training cases per stage. Retain panel identity and sample count. | G:409–441,499 and P:547–580 prioritize wins then fitness. The GA trace reports each generation’s best, which can fall below an earlier best. GA primary first/last .825057/.844506. PSO .520553→.519624→.779937 as training widens. Training best is not the deployed policy. |
| Mean and spread | Mean over evaluated candidates on the same panel. Track incomplete cohorts. | G:453–456 mixes screen, refinement and finalist scores. PSO current mean is arithmetic over particles. All 72 means matched particle data, all 32 GA best rows matched the first listed finalist. Full population not exported, so GA mean cannot be independently reconstructed. |
| Improvement and convergence | Compare initial and best on fixed cases, plot against actual cumulative simulations, aggregate like conditions within run. | A:248–404 groups only by generation or iteration across controllers, sizes, Years and branches. Primary GA generation-best difference +.019449 in one search. Raw PSO endpoints span different panels. A trajectory alone cannot establish improvement or premature convergence. |
| Candidate counts and cost | Distinguish candidate panels, unique profiles, trial requests, cache hits and actual simulations. Include partial work. | G:280,508 uses requests. First primary GA generation reports 76 for eight members and 46 combat calls. P:384 counts completed panels including validation, omitted by R. PSO-only test had 56 panel evaluations, 176 battles and 128 iteration-trace battles. No valid conversion from particles alone. |
| Cumulative simulations | Sum unique actual simulator calls per phase to the current evaluation, then reconcile to stage, match and run. | A:261–263,289–290 sums completed generation rows. Pilot GA trace 1,216 versus 1,536 calls. PSO traces 728 versus 1,740 total, which includes 968 validation calls. Reported validation only 700 for PSO. No full phase ledger. |
| Roster diversity | Distinct sorted class-tier multisets / deployment count within matched run, block, controller, branch, Year or size. Empty = missing. | G:83–93 counts class-only population signatures, A:317–344 averages counts. External Year 1 post-switch GA 1/2, rule 2/2, PSO 2/2, hybrid 1/2. |
| Positional diversity | Same denominator, add starting axial q,r per unit to sorted tuple. Ignore IDs and array order, retain duplicates. | `optimization/shared.ts:31–38` canonicalizes layouts but UI uses population counts. Same four ratios as roster in this tiny Year 1 subset. Reversed input arrays yielded identical canonical layouts. Reordering for diversity does not imply identical combat tie-breaking. |

PSO training averages scores over complete balanced candidate-side panels (P:144–161,354–386). Under equal counts it equals `(FH + FM) / 2`. One candidate controls each faction in two separate simulations. Training generally uses the incumbent as the opponent reference. Validation may also use the fixed default. Current scenarios spread options without explicit controllers, so the TS simulator defaults both sides to advanced, while scored experiments default Humanity to basic. This limits interpretation of training improvements.

## Computational measures

| Metric | Source, formula and denominator | Verification and limitation |
|---|---|---|
| Median preparation | R:310–530, median of wall time in ms per valid Year or size. Record warm-up and missing samples separately. | Includes opponent generation, state setup, search simulations, validation and trace callbacks. Excludes scored combat and later policy review. A:558–599 shows means and a combined total. External medians below. |
| 95th percentile unit decision | Individual feature calculation start through selected action, per eligible unit decision and condition. | `core/types.ts:332–336` optional only. R:559–615 never assigns it. No p95 can be inferred from whole battles. |
| GA and PSO time | R:344–375,434,450–481. Elapsed per actual call, aggregate within condition. | PSO includes validation. Do not add validation time twice. Disabled GA still reports formation time. A:591–599 loses Years 1–2 when using keys 3–7. |
| Throughput | Counted simulator calls / elapsed seconds for the same segment. | R:277–285 uses cumulative time including pauses and callbacks. Recalculated 19.49 and 45.42 calls/s, consistent with counters within clock rounding. No conversion to FPS. |
| Budget consumed | Actual stage calls / all-in allowance for each optimizing reached Year. Undefined for zero allowance. | [T8](RESEARCH_VERIFICATION_RESULTS.md#t8--search-accounting--fail) includes counts. PSO stress 284/256 = 110.94%. GA post-match review is separate. |
| ETA and storage | Measure completed work fractions and serialized bytes under the target design. | `core/presets.ts:225–286`, D:641–655. Pilot estimator 1,526 total, 199 KiB, ~4 s at 400/s versus 3,436 calls, 2,226,303 compact bytes and 176.26 s. Partial checkpoint counters can yield negative ETA. |

Independent repeat, adaptive rows only, pooling reached Years for this diagnostic comparison. These are **not** controlled scaling estimates.

| Controller | Rows | Median preparation ms | Mean GA field ms | Mean PSO ms | Mean prep + combat ms |
|---|---:|---:|---:|---:|---:|
| Rule | 10 | 0.33 | 0.15 | 0 | 25.65 |
| GA | 10 | 517.74 | 568.14 | 0 | 578.82 |
| PSO | 12 | 1,409.54 | 0.12 | 1,526.45 | 1,558.30 |
| Hybrid | 10 | 1,852.68 | 1,015.65 | 1,208.19 | 2,242.70 |

## Supplementary measures

These are descriptive additions unless the manuscript imposes further requirements. Restrict to complete eligible cases, and keep missing telemetry distinct from zero. The independent examples use the three adaptive PSO gameplay matches and their 12 reached Years.

| Measure | Calculation and source | Availability and result |
|---|---|---|
| Score / sweep | Frequency of each final score, Machine 3–0 / completed matches | A:85–108 counts scores, includes incomplete. PSO one each 3–0, 3–1, 3–2. Sweep 1/3 externally. |
| Comeback / reverse sweep | Descriptive definition used here, Machine match win after ever trailing / completed, or after 0–2 / completed | JSON `yearResults`. External 2/3 and 0/3. No dedicated calculation. |
| Reach | Matches reaching y / completed | JSON links and `yearsPlayed`. PSO Y5 1/3. No dedicated series. |
| Remaining HP / survivors | Mean team remaining fraction and sum of living units over reached battles | A:86–94 mean HP .18563. Survivors 25 summed, 25/12 mean. Outer dataset lacks exact absolute individual HP without traces. |
| Damage / healing | Sum engine-reported AI damage and team healing per eligible logged row | R:591–592,605, `engine/types.ts:358–385`. Totals 8,139.71 and 345.5. Healing absent at SUMMARY. No independent event-level decomposition. |
| Sudden death | Entered / reached battles | R:586, A:87–89. 1/12. Duration fallback when telemetry absent. |
| Tactics | Sum measured counters or divide by explicit opportunities | `telemetry.tactical.byTeam.ai` gives 61 kite moves. No valid action latency or automatic denominator. |
| Class frequency | Selected class slots / all deployed slots | A:465–488. Knight 17/55 = 30.9%. Weights large armies more. |
| Synergy utilization | Battles with rank active / reached battles | R:578–581, A:522–530. External Vanguard 7/12. Inspector lists ranks without aggregate usage. |

## Statistical decision

S:73–132 correctly implements a simple percentile bootstrap of one vector using seeded draws and interpolation. S:155–258 computes tie-adjusted, continuity-corrected two-sided normal-approximation U, monotonic Holm adjustments and an independent-sample dominance effect. These are real calculations. Standard match summaries aggregate by run, so there is no evidence that this specific routine treats every battle as an independent replication. Nevertheless the paired design is lost. Reversing one controller's four-run order changes paired differences from [.25,.25,.25,.25] to [1,.5,0,−.5], yet the Hub returns identical U = 4.5, p ≈ .37782 and delta = −.4375. Empty inputs summarize as zeros, one run gives a point interval. D:67 and A:643 cap resampling at 2,000 and 3,000 respectively. The Overview title D:195 says 95% even if confidence changes.

For official inference, validate one-to-one matches on design, sequence, run, checkpoint, case and branch, retaining Year reach. Within each of eight sequence strata sample four entire independent runs with replacement. Carry all arms, blocks, branches and Years of each drawn run together, preserving duplicate draw multiplicity. Calculate within-run contrasts and average across matched runs. Repeat 10,000 times and report 2.5th and 97.5th percentiles. Define the conditional Year estimand and missing-run handling before collection. Track censored recovery separately. Bootstrap resampling cannot create absent cases or unlearn leaked information. An external implementation is sufficient if it has the complete keyed evidence. Current archives do not.
