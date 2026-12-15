# Magic & Machines Research Hub audit

**15 December 2026 · Decision — NOT READY for official data collection**

[Requirements matrix](RESEARCH_REQUIREMENTS_MATRIX.md) · [21 issues with reproductions](RESEARCH_VALIDITY_ISSUES.md) · [Metrics](RESEARCH_METRICS_AUDIT.md) · [Schema](RESEARCH_DATA_SCHEMA.md) · [Verification and runtime](RESEARCH_VERIFICATION_RESULTS.md) · [Correction plan](RESEARCH_CORRECTION_PLAN.md)

## 1. Executive summary

The Hub runs actual combat, evolutionary search and tactical optimization. The central failure is what the experiment measures. A checkpoint requested with four evaluations produces **one adaptive best-of-five match that also supplies learning**. The separate isolated-Year mode has evaluation rows, but the observation and evaluations share mutable policy state. Neither path produces the required held-out match sample.

A reduced, all-controller pilot produced 12 adaptive matches and 16 additional branch matches. **Zero were held-out Bo5 matches.** Four frozen Years exceeded available Valor. In separate tests, an ostensibly frozen controller ran GA, a held-out search changed the next evaluation's memory, and a 256-battle PSO allowance admitted 284 battles. These findings invalidate a causal comparison even if the displayed win percentages are calculated correctly for the rows present.

No manuscript or Sections III–IV were found in the repository or attachment. The supplied request is the specification. This audit covers the **working tree**, including uncommitted and untracked files, based on `71a0e88ffdda00f3bb6fae4be7c5bb3dba8ef4d0`. See [source fingerprints](diagnostics/source.sha256). The project structure and testing guides were used for orientation. Conclusions come from source paths, direct calls, controlled counterexamples and exported records. No implementation changes, existing-record edits or full-scale experiment were made.

## 2. Architecture and execution path

```mermaid
flowchart TD
  Route["App / Research Lab"] --> W["ResearchWorkbench"]
  W --> Designer["Designer + presets + schedule"]
  Designer --> Runner["ExperimentRunnerController.run"]
  Runner --> State["Run state, history, tactical memory, branch copies"]
  State --> Case["Bo5 gameplay OR isolated Year C/D"]
  Case --> Script["Scripted Humanity + case seed"]
  Case --> Machine["Controller flags + budgets + prior evidence"]
  Machine --> Fixed["Seeded synergy formation"]
  Machine --> GA["GA, opponent archive and fitness"]
  GA --> Formation["Selected Machine formation"]
  Fixed --> Formation
  Formation --> PSO["Optional shared PSO"]
  Script -->|"exact upcoming deployment"| PSO
  GA -->|"trial battles"| Sim["TypeScript runBattleSimulation"]
  PSO -->|"paired trials"| Sim
  Formation --> Outer["Outer Year with basic or advanced policy"]
  PSO --> Outer
  Script --> Outer
  Outer --> Sim
  Sim --> Result["Winner, HP, telemetry, optional snapshots"]
  Result --> Score["Bo5 score / isolated row"]
  Score -->|"history and policy review"| State
  PSO -->|"writes shared tactics even during C evaluations"| State
  GA --> Traces["Generation and particle summaries"]
  PSO --> Traces
  Traces --> Rows["Callbacks and React arrays"]
  Score --> Rows
  Rows --> Stats["Stats and charts"]
  Rows --> Replay["Inspector or seeded replay"]
  Replay --> Sim
  Rows --> DB["IndexedDB or compact local fallback"]
  DB --> W
  Rows --> Out["Rebuilt metadata, JSON, CSV, ZIP"]
  W --> Checks["Five direct validation checks"]
  Checks --> Sim
  Game["Campaign search + worker"] --> Runtime["initializeFramework"]
  Runtime --> Native["C++ / WASM when available"]
  Runtime -->|"TS fallback"| Sim
```

**Component inventory.** Paths below are relative to `src` unless indicated. R = `research/runner/experimentRunner.ts`, U = `research/ui`, C = `research/core`, E = `game/engine`, O = `E/optimization`. “Executed” refers to the diagnostic path. A view or storage component consumes data and does not generate independent evidence.

| Component and responsible entry | Actual behavior, dependencies and evidence |
|---|---|
| Entry and navigation — `App.tsx:9–23,33–57,86–91`, `game/GameApp.tsx:1403`, `game/components/TitleScreen.tsx:283–285`, `U/ResearchWorkbench.tsx:46–79,363–451` | Research Lab button or `?mode=research` loads the workbench after framework initialization. Edge route executed. Desktop/mobile navigation switches React views. No simulation in the menu. |
| Designer — `U/DesignerAndRunnerViews.tsx:256–665`, `C/presets.ts:11–120,225–313` | Creates config, controls rates, coefficients, design and schedule, validates some fields and estimates work. Presets executed. Estimates use uncalibrated assumptions. |
| Runner and state — `U/ResearchWorkbench.tsx:110–249`, R:84–126,186–285,754–796 | React starts a new controller. Local maps retain state per controller, then clone at switches. Sequential caller-thread execution yields via window timers. Node tests needed a timer shim. Actual runs executed. |
| Randomness and opponents — `E/rng.ts:1–37`, `research/opponents/strategies.ts:102–113,122–223,224–348` | `SeededRNG`, `resolveScheduledStrategy` and `generateOpponentFormation` implement seeded lane mirroring, nearest free placement and upgrades. Seven strategy IDs tested across five Years and 32 variant seeds each. |
| Rule and ablation flags — `C/types.ts:44–97`, R:128–137,324–345,430–437 | Metadata gates direct GA and PSO calls. Rule and PSO share `synergyFormation`. They do not use the prescribed fixed opening. |
| GA — `E/ga.ts:133–222,245–290,383–552`, `O/formationOperators.ts:25–66,131–198`, `O/opponentArchive.ts:91–208` | `runGeneticAlgorithm` uses staged seeded TS battles, training history, policy and opponent models. Executed with real traces. No independent deployment gate. |
| PSO — `O/sharedPso.ts:144–191,291–411,442–701`, `O/particleSwarm.ts:12–32` | `runSharedPSO`, `sharedTrials` and `advanceRingSwarm` train profiles, validate and maintain context memory. Executed. Exact current enemy passed in. |
| Combat and fitness — R:530–617, `E/simulator.ts:2343–2940`, `E/fitness.ts:15–35`, `E/combat/recording.ts:89–102,198–215` | Headless Years and optimizer calls use the TS simulator, seeded ticks, class definitions and telemetry. Results are genuine. Fitness and the sudden-death rule diverge from requested definitions. |
| Normal game — `game/GameApp.tsx:751–803`, `game/campaign/combinedSearch.ts:35–81`, `game/workers/ai.worker.ts:71–89`, `E/framework/runtime.ts:117–156` | `runCampaignSearch` dispatches worker GA, PSO and combat through the native interface. TS fallback wrapper exercised. No compiled WASM available. |
| Match and learning — R:147–184,630–751, `O/epochValidation.ts:173–213` | `runBo5Match` increments Years, applies campaign rewards, logs played battles and reviews strategy. Score loop works when uninterrupted. Review deadlines prevent intended learning. |
| Observation and evaluation — R:796–865,887–910 | C runs isolated observation then evaluations on the same object. A/B/pilot/custom run one Bo5 per active branch. D records isolated scalability Years. Executed. No valid primary case stream. |
| Branches — R:107–126,866–935 | State cloned before switch, optional frozen and previous-history matches on matched Year seeds. Actual controls diverge from methodology. |
| Metrics, statistics — R:379–428,480–525,559–617, `C/stats.ts:73–132,155–374` | Typed records and callbacks drive run summaries, bootstrap, U, Holm, delta and adaptation. Working computations with incorrect sampling and some misleading fields. |
| Visualization — `U/ResearchCharts.tsx:13–228,238–299,301–360`, `U/AnalyticsAndInspectorViews.tsx:26–744` | SVG curves, bars, boards and tables consume records. Statistics rendered in Edge. Other charts traced to inputs. No unrelated random score series found. |
| Replay — `U/AnalyticsAndInspectorViews.tsx:747–858,901`, `U/DesignerAndRunnerViews.tsx:752–775` | `InspectorView` uses recorded snapshots or reruns from seed, armies, policies and overclock. Browser inspector mounted. Runner preview only shows the last snapshot. |
| Storage and export — `C/storage.ts:22–129,190–318`, `U/DesignerAndRunnerViews.tsx:933–1048` | `saveExperimentBundle`, `loadExperimentBundle`, table writers and `exportBundleZip` executed. Storage works on small data. Fallback truncation and incorrect export metadata reproduced. |
| Validation — `C/validationSuite.ts:11–212`, `U/ResearchWorkbench.tsx:268–272` | `runValidationChecks` invokes genuine deterministic combat, legality, direct GA/PSO and a synthetic statistical example. All five passed. No end-to-end protocol assertion. |

**Interface-only behavior and fallbacks.** No evidence of fabricated winners, artificially improving fitness, random analytics, fake combat times or deliberately inert optimizer buttons was found in the inspected path. Progress uses actual loop counters, which still advance on partial work. Explicit synthetic checks are isolated. The misleading values are traceable to code. R:405–411 infers GA acceptance, R:513 leaves parameter names blank, R:892–896 copies nonexistent controls, R:927–931 substitutes empty/default fields, and the export view hardcodes version 1 at lines 942–949. `concurrency` and `visualPlaybackSpeed` (`C/types.ts:193,200`) are unused, evaluation count is only read by C, and action timing exists only in types. Designer exposes neither population/iteration overrides nor an end-to-end held-out mode. The [issue register](RESEARCH_VALIDITY_ISSUES.md) covers silent storage, optimizer, schedule and custom-script fallbacks and UI limits.

## 3. Methodology and experimental units

A Year is one fight. A complete Epoch is one Bo5 terminating at three wins. A research checkpoint should fan out into observation and independent evaluation Epochs. The current `epoch` loop counter doubles as checkpoint and match index. `ExperimentCheckpoint` is a persistence cursor. Independent runs should begin with fresh memory. GA generations and PSO iterations are correctly separate inner counters, although PSO trace iteration 0 is initialization.

The standard design requires 100 observations plus 400 held-out Epochs per controller-run, 3,200 plus 12,800 per controller-design and 12,800 plus 51,200 across four controllers per design. Static loop arithmetic gives only 12,800 adaptive gameplay Epochs at 32 × 100 × 4. With B's standard switches, 19,200 supplementary matches are added with one match per branch per post-switch checkpoint. They cannot substitute for 51,200 held-out matches. A uses one opponent unless changed. B's default switches at 26, 51 and 76 are correctly located but use a single schedule. The [schedule probe](diagnostics/schedule.json) found the same order in 32/32 slots and 16,000 distinct potential Bo5 Year seeds before matching across arms. Four forward plus four reverse rotations with four independent seeds each would give each strategy eight appearances per block position. That orchestration is missing.

Run and checkpoint seeds use additive offsets (R:656,802,834,844). Early termination does not shift the next computed case seed. GA and PSO use different offsets and generate further seeded lists. No uncontrolled `Math.random` was found on this Hub decision path. Missing purpose namespaces, wall-clock review caps and restore errors prevent a stronger reproducibility claim. No optimizer singleton, campaign save read or cross-controller weight cache was found driving research choices. Scratch buffers and local caches exist. Ordinary repeat evidence is limited to the tested fixtures.

## 4. Gameplay simulation parity

The Hub imports TS combat directly, with no simplified numerical proxy. Campaign selects WASM when present and otherwise `E/framework/tsFramework.ts:86–130,147–185`, which calls the same TS functions. `E/framework/combatPresentation.ts:316–317` returns projected TS results. The separate native implementations include `framework/src/magic_machines/combat.cpp:773–803,1864`, `genetic_search.cpp:395–399` and `shared_pso.cpp:410`. The Hub does not dispatch through them. Native parity and a WASM-present build remain unverified. The build guard at `vite.config.ts:14–31` rejects bundled TS reference modules when a WASM artifact exists.

| Mechanics checked | Execution evidence |
|---|---|
| Board, tiers, costs, stats and eligibility | `E/hex.ts:4–15,59–112` defines 7 rows × 10 columns, zones 0–2 and 7–9. `E/classes.ts:64–68,475–512,517–563` defines tier costs 0/2/5, multipliers 1/1.1/1.32 and synergies. `E/economy.ts:13–50` defines capacities 3–7. `E/combat/units.ts:98` constructs units. All 100 pilot battles filled both sides, but four frozen AI armies exceeded Valor. |
| Target, path, attack, casting and movement | `E/simulator.ts:447–649,1355–1460,1497–1628,1757–1952,2103–2265,2266–2341,2671–2881`, `E/casting.ts:169–186`, `E/combat/pathfinding.ts:143–226`. Same functions resolve cooldowns, class passives, Supers, assistance and movement. Focused controller tests include staged abilities, positioning and thresholds. |
| Mana, damage, critical hits, shields, healing, projectiles and death | `E/simulator.ts:315–382,439–446,733–852,878–1261,2103–2265,2552–2669` and `E/combat/damage.ts:59–77`. Same simulation-controlled projectiles, damage, status and elimination paths. Focused regressions cover retaliation, healing/HP reconciliation, Vanguard and cast locks. No independent proof of every numerical stat on every class-tier combination. |
| Time and winner | `E/classes.ts:159–161`, `E/combat/timing.ts:3–7` and `E/simulator.ts:2432–2517,2906–2917`. Normal actions stop after tick 600. Drain bypasses shields but is 3 HP every 50 ms. Exact tie goes to player, Humanity in this protocol. |

Six fallback fixtures matched winners, individual HP and deaths, duration, ordered logs and captured frames. A separate optimized case matched decisions. Rendering runs after fixed simulation steps. No animation or frame-rate input to combat was found. Real time does affect the review deadline and reported performance. Gameplay uses outcome-dependent rewards. The supplied design requires equivalent Year budgets across controllers.

## 5. Genetic algorithm

The active progression path is `seedAdaptive` (G:133–186,301–302, where G is `E/ga.ts`). A chromosome is a list of units with class, tier and axial coordinates. It reuses eligible archive entries or patterns and interleaves random, exploratory, synergy and template candidates. Duplicate retries, zone relocation, filling, tier downgrades and deterministic IDs are real. Tournament selection uses three draws, with two finalist elites, crossover, mutation, duplicate rejection and a collapse-triggered mutation increase. Invalid candidates are repaired by operators, without a universal terminal legality assertion.

G:214–222 filters current history to earlier Years. `O/opponentArchive.ts:91–207` builds recent, difficult, diverse, conditional predicted and synthetic samples. Prediction uses observed behavior and stability, with no direct forthcoming strategy label passed into GA. Categories need not all be represented. Their mass varies with predictability. G:245–286,348–354,383–444 screens up to two opponents, refines against up to four, and scores finalists on the full panel with common indexed seeds and caching. Within a stage this supports comparison. Partial evaluations and mixing stages in a population mean are problematic.

One full-budget probe improved generation-best fitness from .825057 to .844506 at generation 8. It retained 5–8 distinct class compositions and eight layouts across ten recorded generations. This individual search cannot establish general convergence. Winner-first ranking and the fitness discrepancy matter. The deployment has no independent incumbent challenge. The separate policy review cannot fit even the 40 scored trials inside 32, and GA history is filtered by accepted IDs. See I07, I09 and I14.

## 6. Particle swarm optimization

`O/tacticalProfile.ts:4–37` shares parameters by class across factions. `O/particleSwarm.ts:12–32` uses left/self/right personal bests, independent cognitive and social draws, velocity clipping ±.2 and position clipping to [0,1]. `O/sharedPso.ts:468–507,517–645` initializes particles, stores positions and velocities, decreases inertia, detects two stagnant iterations and can perturb the weakest particle near the strongest once. Matched initial-army trials are widened when feasible, which changes the fitness panel. Context competition can cap assistance above .6 relative to incumbent. A two-particle override degenerates the distinct three-neighbor topology.

`sharedTrials` and `evaluateSharedTrial` produce two actual battles per scenario and reference, swapping the candidate side. This is consistent with averaging both faction objectives on complete balanced panels. Match validation has its own seeds, a .01 gain threshold and side/context checks. Broader retention uses separate seeds, default .02 gain, eight samples and guards. Incomplete comparisons retain the relevant incumbent. A match-level acceptance can be deployed without permanent adoption. Context alternatives can later warm-start a search. The reference may be the incumbent or default. Outer Humanity keeps the default profile and configured controller. Exact enemy access during tuning still violates information isolation.

The weight path is explicit. Knight protection/engagement, Barbarian cluster/nearest, Assassin execute/backline, Archer effective damage and Mage splash enter `E/simulator.ts:519–595`. Spacing enters 2282–2291. Class thresholds enter 1609–1617 and 2827–2877. Assistance and interception use `E/combat/tacticalController.ts:135–171`. Taunt, invisibility, cast locks, range and melee alternatives can override choices (simulator:624–632,2708–2736,2791–2796). No entirely disconnected optimized dimension was identified statically. Every weight's independent causal effect was not established. In controlled Year 3 seed 143673, the deployed profile changed target, protection, movement, cast state and the winner against default advanced. The tuned Machine **lost** that case.

## 7. Controller assessment

| Arm | Observed Year search calls GA / PSO | Policy and limitation |
|---|---|---|
| Rule | 0 / 0 | Basic nearest visible reachable target, ID tie-break, no deliberate advanced intervention. Synergy roster varies. History is stored but neither optimizer reads it for this arm. |
| GA-only | 1 / 0 | GA composition, tier and placement with basic tactics. Additional end-match strategic review. |
| PSO-only | 0 / 1 | Same formation generator as rule, advanced tactics on Machines only. Optimization and controller logic change together. |
| Hybrid | 1 / 1 | GA under persistent incumbent weights then PSO on that deployment. Broader accepted profiles feed later GA searches. No independent GA deployment validation. |

Basic mode bypasses advanced kiting and deliberate assistance. `prefersSuper` still requires utility above .02 and class-specific legality, movement and cooldown conditions. First legal cast for every edge case is unproven. These are distinguishable configurations. Their current contrast cannot isolate the prescribed optimizer effects. Separate [budget diagnostics](RESEARCH_VERIFICATION_RESULTS.md) count actual simulator calls under both designs.

## 8. Adaptation assessment

The pre-switch clone happens before the adaptive match. Branch maps are replaced at the next switch and only adaptive state seeds the next set. That is a useful structure. Three defects defeat the interpretation. First, there is no independent immediate-transfer evaluation. Second, frozen copies take one global incumbent across Years, can overspend or optimize missing Years, and differ even for a rule controller. Third, previous-history uses new logs, opponent formations and optimization state, then resets only history. The controls cannot distinguish the effect of continued search from fresh opponent information.

## 9. Metrics and statistical assessment

The completed-match arithmetic and simple bootstrap arithmetic work on appropriate fixtures. The Hub uses run summaries for its standard comparison but applies unpaired inference, caps resamples, loses stratum identity and does not implement the factorial contrast. Rolling pooled recovery can report recovery after a zero baseline. GA totals omit partial searches. The PSO panel can display an unadopted best candidate as learned. Median preparation and deployed diversity can be reconstructed on sufficiently complete records. Unit action timing was never collected. See the [metric-by-metric audit](RESEARCH_METRICS_AUDIT.md).

## 10. Data collection and export assessment

Small-case IndexedDB and CSV/ZIP round-trips succeeded for the tested rows. UI metadata did not survive intact. Export cannot identify all training, validation, observation, held-out and branch purposes. Trace IDs collide, interrupted matches duplicate and local fallback drops rows. The [schema report](RESEARCH_DATA_SCHEMA.md) separates deficiencies requiring recollection from fields that can be recomputed externally.

## 11. Actual diagnostic results

All six completed score paths stopped correctly. The known fixture returned 75% match wins and raw 60% Year wins. Repeating the pilot matched all 100 outer decision/outcome rows on the compared non-time fields. The two pilots executed 3,436 and 3,524 simulator calls because reviews were time-limited. All five Hub checks and 117 focused project tests passed. Lint reported 31 asset API errors outside the Hub. The [12-test report](RESEARCH_VERIFICATION_RESULTS.md) provides commands, measurements, limitations and linked outputs. No historical comparison CSV was treated as new experimental evidence.

## 12. Runtime and feasibility

There is no valid full-run duration for the current code because it omits required work. Using measured rates of 19.49–45.42 calls/s, an assumed mean of 3.5 Years and full allowance use across both designs, branch evaluations and a separate 32-run scalability study gives about **245 million calls, 62–146 serial days and 29 GB of ZIP-equivalent output** at reduced-pilot density. A complete future trial ledger adds storage. The range is a planning scenario with uncertain sustained throughput. See [model and assumptions](RESEARCH_VERIFICATION_RESULTS.md#feasibility-model).

## 13. Critical research validity threats

I01–I08 cover absent evaluation, contaminated observations, invalid controls, baseline confounding, unequal resources, sudden-death mismatch, incorrect fitness and unsafe interruption. I09–I19 add learning, budget, inference, timing, provenance and reliability blockers. The issue register identifies the evidence and a regression test for every item.

## 14. Prioritized correction plan

First reconcile game and protocol, isolate cases and restore fair controller and branch boundaries. Then enforce actual stage budgets, independent validation, exact recovery and immutable provenance. Qualify external or built-in analysis and the controlled timing study with a new small pilot. Keep previous records read-only and separate. [Acceptance criteria and optional improvements](RESEARCH_CORRECTION_PLAN.md) are proposed only.

## 15. Final research readiness verdict

| Area | Verdict | Reason |
|---|---|---|
| Gameplay simulation | READY WITH LIMITATIONS | Fallback gameplay equivalence demonstrated for tested inputs. Required drain differs, native equivalence unverified. |
| Competitive effectiveness | NOT READY | No primary held-out Epoch stream. |
| Adaptation | NOT READY | Invalid controls and knowledge isolation. |
| Algorithm interaction | NOT READY | Treatment and cost confounds, missing paired contrast. |
| Computational scalability | NOT READY | Mixed internal sizes and missing action latency. |
| Statistical analysis | NOT READY | Incorrect pairing, resampling and censoring. |
| Research data export | NOT READY | False provenance and incomplete evidence. |
| Full experimental data collection | NOT READY | Scientific and operational gates remain open. |

### Direct answers

1. **Valid paper results now?** No. The Hub supports engineering diagnostics and exploratory gameplay summaries.
2. **Four independent, correct configurations?** No. The switches execute distinctly, but the baseline, tactical comparison, resource controls and restoration fail.
3. **Actual MnM GA and PSO?** Yes for the executable TypeScript implementations used by fallback gameplay. Equivalence with compiled C++ and the complete campaign workflow is unverified.
4. **Evidence that H.I.M. learns from earlier observations?** No defensible attribution. Tactical memory changes, but current-opponent access, failed GA promotion and the observation design confound learning.
5. **Separate continued search from new information?** No. Previous-history receives post-switch information and frozen can optimize.
6. **Beyond win rate?** Partly. HP, damage, healing, formations, tactical counters, search and timing summaries exist. Required convergence, diversity, recovery and action timing are incomplete.
7. **Reproducible from export alone?** No. Selected outer summaries are recoverable.
8. **Misleading functional metrics?** Yes. Examples include synthetic pre-switch controls, recovery, partial-match scores, GA acceptance and search totals, PSO validation split, and pooled scalability results.
9. **Keep previous results?** Preserve all originals for audit. Exclude affected Hub results from confirmatory claims. Review independent historical datasets on their own provenance.
10. **What must change first?** Correct the experiment unit, information boundaries, controller definitions, rules and costs, objective, promotion, restoration and raw accounting before qualification.
11. **Mandatory versus optional?** Design fidelity, verified data, paired inference and controlled timing are required. Richer charts, playback, optional supplementary rates and parallel execution can wait.
12. **Estimated full runtime?** Approximately 62–146 continuous single-process days under the stated planning assumptions. Recalibrate on the corrected implementation.
