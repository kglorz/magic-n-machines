# Research requirements matrix

15 December 2026 · [Report](RESEARCH_HUB_AUDIT.md) · [Issue register](RESEARCH_VALIDITY_ISSUES.md) · [Reproduction](RESEARCH_VERIFICATION_RESULTS.md)

The pasted requirements govern this review. No Sections III–IV manuscript was found. PASS is confined to the stated test scope. PARTIAL means usable pieces with a material gap. FAIL denotes contradictory behavior. MISSING denotes no implementation found. UNVERIFIED means insufficient evidence. NOT APPLICABLE marks an unsupported mode outside the current path.

Paths below are relative to `src`. R = `research/runner/experimentRunner.ts`, C = `research/core/`, U = `research/ui/`, A = `U/AnalyticsAndInspectorViews.tsx`, D = `U/DesignerAndRunnerViews.tsx`, W = `U/ResearchWorkbench.tsx`, E = `game/engine/`, O = `E/optimization/`. T numbers refer to the verification report. S denotes source inspection, R/T denotes execution or a recorded test. No inference of efficacy from pilot wins.

| Research requirement | Expected implementation | Actual implementation | Source file and line | Verification performed | Status | Impact on research | Required correction |
|---|---|---|---|---|---|---|---|
| Manuscript alignment | Compare Sections III and IV | Manuscript unavailable | No file found | Repository and attachment inventory | UNVERIFIED | Cannot certify final equations or pilot settings | Reconcile before preregistration |
| Hub and simulation | Reachable real runner | Lazy route, React views, real TS battles | App.tsx:9–23,86–91, W:152–249, R:538–551 | Browser route, views, pilot | PASS | Functional diagnostic access | Retain smoke test |
| Fallback combat | Identical on same inputs | Same simulator | E/framework/tsFramework.ts:86–130,176–185, R:538–551 | T9 frames, events, outcomes, advanced decisions | PASS | Supports fallback checks | Pin build |
| Native combat | Same shipped engine | Hub bypasses runtime | E/framework/runtime.ts:132–156, R:14–35 | S, SDK unavailable | UNVERIFIED | No native equivalence claim | I20 |
| Timing and ties | 600 normal ticks then 1 HP each tick, Humanity wins tie | 3 HP, normal actions halted, tie correct | E/classes.ts:159–161, E/simulator.ts:2453–2517,2906–2917 | T9 | FAIL | Wrong time rule | I06 |
| Match structure | Stop at three, null unreached Years | Correct uninterrupted | R:630–696,721–751 | T1 all scores, T2 | PASS | Valid completed score counts | Protect in regression |
| Interruption | No partial wins or updates | Partial winner, counters and history | R:698–750,940–943 | T11 | FAIL | Inflated denominators | I08 |
| Experimental fairness | Fixed equivalent budgets and full legal deployments | Outcome-based rewards, illegal frozen spending | R:639–682,339–437 | T6, 200 side checks | FAIL | Changes opponent strength and controls | I05 |
| Rule control | Prescribed prefix, fixed roles and tactics | Variable synergy formation, basic policy | R:128–136,430–434, O/formationOperators.ts:131–138 | T4 and combat tests | FAIL | Baseline estimand changes | I04 |
| Optimizer switches | Only enabled algorithms execute | Correct top-level calls in ordinary cases | R:345–373,447–478 | T4 separate calls and T8 | PASS | Real treatments, subject to frozen exception | Preserve gates, I03 |
| Strategic optimization | GA changes legal class, tier and placement | Search operators and selection work, flawed objective and validation | E/ga.ts:133–201,383–531 | T8 traces, S | PARTIAL | Search exists, promotion unsupported | I07, I09 |
| Tactical optimization | Shared bounded PSO changes decisions | Two battles per pair, movement, assistance, target and winner changed | O/sharedPso.ts:144–161,517–695, O/particleSwarm.ts:12–32 | T4, tactical replay | PARTIAL | Mechanism real, treatment confounded | I02, I04, I07 |
| Hybrid handoff | Validate formation then tune and reuse accepted profile | GA output directly enters PSO, persistent incumbent feeds next GA | R:324–374,452–489 | S, pilot hashes | PARTIAL | No independent formation gate | I09 |
| Search fairness | Per-Year all-in caps, 32 reserved per stage | Extra reserve, partial validation accounting | R:362,465,481–493,698–716 | T8 including override | FAIL | Uncontrolled work | I10 |
| Competitive effectiveness | 1 observation plus 4 independent held-out matches | One learning match | R:864–904,656–665 | Pilot, T5 | FAIL | No primary outcome | I01 |
| Observation isolation | Only observation advances next checkpoint | C evaluates live mutable state | R:437,489,796–839 | T5 | FAIL | Contaminated test cases | I02 |
| Hidden information | History only before deployment | GA sees prior Years, PSO sees exact encounter | R:312–321,348–361,452–463 | T5 input hashes | FAIL | Privileged information | I02, I03 |
| Opponent scripts | Four distinct legal patterns | Four available and distinct | research/opponents/strategies.ts:122–223,309–350 | T7, 1,120 deployments | PASS | Fixtures usable | Require schedule validation |
| Counterbalance | Eight orders × four runs | Single schedule across runs, balanced replaces dispersed | C/presets.ts:45–74, R:775–789 | S, schedule enumeration | FAIL | Order confounding | I11 |
| Adaptive performance | Persistent learning follows observations | No evaluable matches, GA review cannot complete under reserve | R:698–718, O/epochValidation.ts:173–210 | T5, T7, review counts | FAIL | Cannot attribute adaptation | I01–03, I09 |
| Frozen-policy comparison | Immutable per-Year policies, baseline for absent Year | Shared final weights, GA on missing Year | R:339–437,866–884 | T6 forced and natural | FAIL | Invalid counterfactual | I03, I05 |
| Previous-history comparison | Continue search without fresh evidence | Restores history array only | R:357,453–462,698–718,902–907 | T7 call log | FAIL | Information effect unidentified | I03 |
| Recovery analysis | Per-run switch, third qualifying point, censor at block end | Rolling mean after first pooled switch | C/stats.ts:309–373 | T10 fixtures | FAIL | Biased recovery | I13 |
| Algorithm interaction | Paired factorial contrast in secondary design | Pairwise table only, missing valid cases | A:632–741, C/stats.ts:209–257 | S, T10 arithmetic | MISSING | No combined-effect estimate | I01, I04, I10, I12 |
| Search convergence | Comparable scores vs actual cumulative simulations | Mixed panels and groups, omitted partial work | E/ga.ts:388–456, O/sharedPso.ts:560–633, A:248–404 | T8, T10 | PARTIAL | Apparent change can reflect panel change | I14 |
| Roster diversity | Distinct class-tier multisets per block divided by deployments | Population class-only count | E/ga.ts:83–93, A:250–263,317–344 | S, independent reorder test | MISSING | Raw deployments needed | I14 |
| Positional diversity | Distinct layouts per matched block divided by deployments | Population hash count, raw coordinates available | O/shared.ts:31–38, A:317–344 | T10, S | PARTIAL | Can compute externally with valid cases | I14 |
| Computational scalability | Independent Year 5 size conditions throughout | Outer battles correct, mixed search sizes, shared memory, no decision clock | R:840–863, C/types.ts:332–340 | T12 | FAIL | Size effect confounded | I15 |
| Reproducibility | Matched indexed seeds, repeatable state | Repeatable small sample, deadlines, seed collision, bad restoration | R:656,704–710,754–769,947–993 | T3, T11 | PARTIAL | Cannot guarantee run independence | I08, I11 |
| Worker-count invariance | Compare supported worker counts | Hub runs sequentially on caller | R:84–88,757–794 | S | NOT APPLICABLE | No worker-count claim | Test if added |
| Statistical validity | Paired stratified 10,000 whole-run draws | Marginal run CIs, unpaired comparisons, capped draws | C/stats.ts:73–97,209–287, A:636–649 | T2, T10, browser | FAIL | No intended uncertainty estimate | I12 |
| Raw data completeness | Purpose, decisions, context, timings, lineage | Outer rows rich, internal trials and source identity absent | C/types.ts:219–400, R:559–615,965–982 | T10 | PARTIAL | Cannot reproduce protocol | I16, I17 |
| Export reliability | Stored data and export agree | Rows round-trip in small case, false versions and truncation risks | D:933–989, C/storage.ts:55–87,292–305 | T10, Edge, fallback | FAIL | Wrong provenance or lost rows | I16, I18 |
| Validation suite | Detect invalid workloads and inference | Five local checks pass despite counterexamples | C/validationSuite.ts:11–212 | Executed all checks | PARTIAL | False assurance | I19 |
| Supplementary analytics | Descriptive performance and behavior | Some displays plus raw telemetry | A:85–108,465–488, R:578–606 | T10 | PARTIAL | Descriptive only | I21 optional |
