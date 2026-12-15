# Research validity issues

[Audit](RESEARCH_HUB_AUDIT.md) · [Test procedures and artifacts](RESEARCH_VERIFICATION_RESULTS.md) · [Correction order](RESEARCH_CORRECTION_PLAN.md)

Severity describes the affected claim. CRITICAL invalidates inference, HIGH materially distorts or prevents a required analysis, MEDIUM weakens interpretation or reliability, LOW concerns presentation or optional features. “Rerun” means retain originals read-only for diagnosis, exclude affected rows from official analyses and recollect after correction. “Recompute” presumes complete, otherwise valid raw records. No prior paper dataset was authenticated or changed.

**Location key.** All lines are in the current working tree. R = `src/research/runner/experimentRunner.ts`, C = `src/research/core`, U = `src/research/ui`, A = `U/AnalyticsAndInspectorViews.tsx`, D = `U/DesignerAndRunnerViews.tsx`, W = `U/ResearchWorkbench.tsx`, S = `C/storage.ts`, E = `src/game/engine`, O = `E/optimization`, P = `O/sharedPso.ts`, G = `E/ga.ts`. Test names below are in `diagnostics/`. All fixtures are diagnostic only.

## CRITICAL

### I01 · Missing held-out match experiment

**Location and evidence.** R:630–671,698–751,864–910 and C/presets.ts:85–92,124–145. Run `pilot.cjs` with four evaluations requested. There are 12 adaptive matches, all Years `gameplay` at index 0, zero explicitly held-out or observation matches. All primary matches feed history. R:556–557 calls every non-observation battle an evaluation.

**Expected and impact.** Five independent copies from one pre-checkpoint state, with only one observation committed. A learning trajectory cannot estimate the prescribed held-out win rate. The test set does not exist.

**Correction and regression.** Implement purpose-indexed Bo5 copies, explicit commit, immutable match keys and finalization. Assert 100/400 per controller-run and exact primary totals independently of branch work. **Disposition** — rerun all affected match experiments.

### I02 · Evaluation leakage and privileged opponent access

**Location and evidence.** R:312–321,437,452–465,489,796–839, P:302–312,442–459,605–615,669–695. Run `verify.cjs` with zero and one evaluation. The GA's stored last formation differs. PSO receives the current observation ID before evaluation. In `tactics.cjs` Year 3, evaluation 3 earns a context alternative and evaluation 4 enters with a different memory hash. `counterexamples.cjs` matches each PSO opponent hash to the actual forthcoming army.

**Expected and impact.** Every copy starts from the same pre-match knowledge, using no exact future deployment. Same-case search and writable test memory destroy independence. The final held-out winner is not explicitly appended in C. Search itself leaks information, even without appending the winner.

**Correction and regression.** Separate public information from sealed cases. Supply history-derived training scenarios only. Deep-copy all state and discard test updates. Permute evaluation order, remove evaluations and substitute hidden rosters. Assert identical next-state hashes and pre-reveal decisions. **Disposition** — rerun affected observations and evaluations from fresh memory.

### I03 · Both adaptation controls are compromised

**Location and evidence.** R:339–345,430–447,453–462,674,698–718,866–907. Run `counterexamples.cjs`. The frozen branch lacks Year 4 and spends 16 GA simulations there. In `pilot-rows.json` hybrid pre-switch Years 1–4 have four weight hashes, frozen uses Year 3's persistent hash for all four. Previous-history restores one array after running live GA, PSO and review. `pilot-search.json` shows post-switch Year 1 in both Year 2 optimizers. It can also persist tactical updates. Rule and frozen formations already differ in Year 1 of checkpoint 2. In `checks.json`, adaptive rule wins checkpoints 4 and 5 where frozen rule loses both.

**Expected and impact.** Frozen reuses each last deployed Year policy or the fixed baseline with zero optimization. Previous-history searches on pre-switch evidence only. These controls cannot separate search effort, fresh information and immediate transfer.

**Correction and regression.** Snapshot actual per-Year deployments and weights at the switch. Make frozen read-only. Gate all data channels into previous-history, including current logs, archive and validation. Compare state hashes at every boundary, force a previously absent Year, require zero frozen calls, and assert identical rule/frozen traces. **Disposition** — rerun adaptation.

### I04 · Treatment definitions do not isolate the two optimizers

**Location and evidence.** R:128–136,324–329,430–434,531–550, O/formationOperators.ts:131–138, E/simulator.ts:624–626,2728–2741. `budget.json` opens with Barbarian, Barbarian, Assassin. The seed and Year plus epoch select a synergy roster. The required Knight, Archer, Barbarian, Mage, Assassin, Knight, Archer prefix, fixed positions and upgrade priority are absent. Both PSO arms also change basic to advanced control independently of the chosen weights.

**Expected and impact.** Fixed common baseline for rule and PSO, basic tactics for rule and GA. The measured tactical contrast includes access to new decision logic. Even a retained default can differ. A claim about PSO weight optimization alone would be unsupported.

**Correction and regression.** Implement the specified prefix, role placement, deterministic ties and roster-order upgrades. Preserve the four requested arms. Identify their treatment as a package and add a matched fixed-advanced diagnostic to isolate tuning before attributing effects to PSO. Test weights held fixed, all Years, seeds, checkpoints and branch copies. **Disposition** — rerun four-way and interaction comparisons.

### I05 · Unequal Year budgets and illegal frozen deployments

**Location and evidence.** R:339–343,655–682 versus E/economy.ts:13–31,50–82. Run `pilot.cjs`. Valor follows earlier wins (+2) and losses (+3). Frozen rule spends 6 against 5 and 4, frozen PSO spends 8 against 7 twice. All four violations pass into combat without a gate. Opponent upgrades also depend on outcomes.

**Expected and impact.** Each reached Year has protocol-equivalent resources across copies and full, legal armies. Same seed no longer implies the same opponent or feasible set. Campaign rewards are legitimate in gameplay.

**Correction and regression.** Resolve and version the research Year limits, independently reset both sides, validate both before simulation and reject violations. Exercise all legal score paths, including missing incumbents. **Disposition** — rerun resource-sensitive comparisons.

### I06 · Sudden death conflicts with required mechanics

**Location and evidence.** E/classes.ts:159–161, E/simulator.ts:2453–2517, `framework/src/magic_machines/combat.cpp:773–803`. T9 seed 1 shows HP 226/252 becoming 223/249 at tick 601 with shields intact. Both sources use 3 per 50 ms.

**Expected and impact.** One actual HP per 50 ms. The rate changes duration and can merge unequal low-HP survivors into a Humanity tie. The two source implementations agree on the discrepant rule.

**Correction and regression.** Reconcile the authoritative game with the supplied rule before collection, including hard cap E/combat/timing.ts:3–4. Test first drain, one/two HP, shields, projectiles and simultaneous death on both backends. **Disposition** — rerun affected battles and optimizer-dependent descendants. Internal trial exposure is unknown, so regenerate experimental runs.

### I07 · Shared objective and opponent weights differ from the specification

**Location and evidence.** E/fitness.ts:15–34, E/simulator.ts:2456, G:247–286,409–438, O/opponentArchive.ts:149–207, P:154–161,547–555, `framework/src/domain/combat_math.cpp:88–90`. T10 gives 1.15 versus 1.175. A diagnostic recent/synthetic split is 2/3 versus 1/3. Sudden-death margins come from before the drain. Both searches rank wins before fitness in key comparisons.

**Expected and impact.** Separate per-side survivor denominators, eliminated sides zero, equal represented category mass, and the stated scalar objective. Search can prefer a different controller or formation. Separate-seed validation cannot repair objective mismatch.

**Correction and regression.** Match the specified formula, snapshot endpoint and category weights, explicitly align ranking and promotion with the protocol. Test unequal maxima, elimination, ties, duplicate scenarios and win-versus-fitness reversals. **Disposition** — rerun searches and outcomes. Reweighting final wins cannot recover unselected candidates.

### I08 · Partial matches and resume corrupt the experimental unit

**Location and evidence.** R:139–145,237–247,653,698–750,754–769,940–955,984–993, W:176–180,240–248, C/stats.ts:265–276. Stop after one Year in `verify.cjs`. A 0–1 gets score 2–3, history length 1 and `complete=false`, yet increments completed matches. Resume repeats the ID and reaches two completed epochs out of one. Resuming at run 2 carries run 1 history because reset requires `runIndex > startRun`. Block cursor also resets to −1.

**Expected and impact.** Commit complete matches exactly once. Independent runs start clean. Current recovery duplicates observations and couples replicates.

**Correction and regression.** Transactional complete-checkpoint snapshots or a full intra-match cursor with exact RNG and state. Filter incomplete rows everywhere. Interrupt at every boundary and compare concatenated rows, state, seeds and counters with continuous execution. **Disposition** — exclude interrupted/resumed lineages and rerun from verified clean boundaries.

## HIGH

### I09 · GA acceptance is inferred and cross-checkpoint learning is blocked

**Location and evidence.** R:346–378,405–411,698–718, G:425–441,528–531, O/intelligencePolicy.ts:11–17,32–46, O/epochValidation.ts:58–75,118–150,173–210, O/benchmarkScenarios.ts:57–62. Different output from the last array, including the initial empty array, is labeled accepted. There is no independent incumbent comparison. An incomplete search can return a screened candidate. The separate policy review needs 10 scenarios × 2 seeds × 2 policies = 40 battles even before nested GA. Its 32 cap cannot suffice. It retains a 250 ms deadline and defaults to advanced/advanced, incompatible with the default basic opponent for archive eligibility (O/opponentArchive.ts:30–34). All 10 pilot reviews timed out. `applyGAPolicy` filters by accepted history IDs, initially empty.

**Expected and impact.** Independent validation retains the incumbent on incomplete evidence and admits usable observation history. GA can exploit earlier Years within a match but these runs cannot establish GA learning across checkpoints. The Hub drops pending archive candidates.

**Correction and regression.** Provide authorized history separately from promotion, validate the actual incumbent/challenger on identical independent cases within the stage allowance and record real verdicts. Verify negative, incomplete and positive cases and next-checkpoint history use. **Disposition** — rerun GA arms and learning comparisons.

### I10 · All-in budgets and validation accounting are unreliable

**Location and evidence.** R:362,465,480–493,684–690,698–716, P:388–411,459–466,647–695, O/epochValidation.ts:205–210. T8 shows 284 against 256 with 14 particles. PSO receives budget plus reserve. Earlier match attempts and context checks disappear into training. Pilot validation sums to 968 PSO battles versus 700 classified. GA uses the full cap plus a separate review. Match totals omit review. Review's `decision.simulations` excludes archive work when present.

**Expected and impact.** All search costs inside stage caps, including validation, recovery and mirrored battles. Unequal work biases resource comparisons. Underuse alone is compatible with a cap, but cannot substantiate identical realized effort.

**Correction and regression.** One charged ledger per stage and Year, reserve inside it, log cache hits separately, stop before overruns. Reconcile with simulator entry counts on all phases, including stress and partial traces. **Disposition** — rerun affected budget comparisons.

### I11 · Schedule, matching and RNG namespaces are incomplete

**Location and evidence.** C/presets.ts:45–74, R:317,360,432,456,656,775–789,802–834,844, D:354–359,560–615. The default selects balanced, assassin-heavy, ranged-heavy and tank-heavy. `schedule.json` confirms a single order over all 32 runs. A and D ignore switching. For the same Year, run 1 checkpoint 101 and run 2 checkpoint 1 share a root. The standard 100 avoids this specific collision. Optimizers derive streams by addition from the case seed. No match test index or explicit split namespace exists.

**Expected and impact.** Eight balanced sequences, four seeds each, matched test cases and separated seeded roles. Order, time and strategy can be confounded. Small seeded repeats do not show general recovery reproducibility.

**Correction and regression.** Generate a run manifest, disjoint purpose-indexed seed derivation, collision audit and balanced block counts. Require run-specific sequence and matched condition joins. **Disposition** — rerun unmatched schedules.

### I12 · The inferential design loses pairing

**Location and evidence.** C/stats.ts:73–97,209–287, D:64–99, A:632–741. Run values lose IDs, intervals resample one vector at a time with caps 2,000/3,000, comparisons use independent-sample U, Holm and Cliff's delta. There is no paired factorial estimator. With D data the fallback returns a pooled battle rate. Empty samples can become zeros. Browser shows a one-run point interval.

**Expected and impact.** Paired 10,000 stratified whole-run draws, complete purpose filters and missing values. Current p-values and intervals answer a different question.

**Correction and regression.** Retain keyed runs in external or internal analysis, reject broken pairs, compare seeded synthetic panels against independent paired calculations. **Disposition** — recompute inference only if inputs pass all design checks. Current experiments require recollection.

### I13 · Recovery, transfer and branch summaries misrepresent switches

**Location and evidence.** R:892–933, C/stats.ts:309–373, A:126–161,219–237. Before a switch, missing controls are filled with adaptive performance. Snapshots use current Year 1 and final Year as before/after, an empty opponent and default previous weights. The summary pools runs, averages the first two post-switch results for immediate drop, uses rolling means after only the first switch and lacks censoring. Zero baseline recovers at 3. A 0,1,1,1 block following all wins never recovers.

**Expected and impact.** Actual snapshots, immediate first point, raw consecutive checkpoints per switch, undefined zero threshold and right censoring. Apparent recovery can be invented or hidden.

**Correction and regression.** Store observed branches only, real same-Year policy transitions and per-run switch outcomes. Test T10 plus three switches, missing values and end-of-block censoring. **Disposition** — recompute from valid trajectories, rerun compromised branches.

### I14 · Search telemetry and diversity conflate different quantities

**Location and evidence.** G:83–93,280,388–456,495–521, P:560–633, R:384–413,497–523, A:248–359,407–418. GA counts trial requests including cache hits as candidates, mixes evaluation panels and can repeat previous repair counts. PSO traces omit widening and validation, reset the panel, include initialization and leave parameter keys empty. Trace IDs omit evaluation and size. T5 has 12 iterations but six unique IDs. Latest “learned” profile is training best even if rejected. Curves pool groups, and GA population counts do not measure deployed diversity.

**Expected and impact.** Comparable grouped panels, unique search IDs, measured cumulative cost, accepted profiles, class-tier and layout proportions. Convergence or diversity claims are unsupported.

**Correction and regression.** Record ordered evaluations and phases with panel IDs, join deployed policies and calculate block metrics from canonical multisets. Assert counts against instrumentation and ID uniqueness. **Disposition** — recompute deployment summaries where valid, rerun missing search histories.

### I15 · Scalability measures mixed workloads

**Location and evidence.** C/presets.ts:159–172, R:310–324,489,530–552,840–863, P:306–309,605–615, O/benchmarkScenarios.ts:35–55, C/types.ts:332–340, A:540–599. T12 detects upgraded 7v7 simulations inside 3v3 and 5v5. One mutable state serves all sizes. D has no observation append, defaults to 8 × 10 secondary, uses one script and does not populate unit timing. Normal performance keys 3–7 are compared directly with Year 1–5.

**Expected and impact.** Independent fixed Tier 1 Year 5 conditions, primary budgets and full schedule. Timings mix other sizes, omit action latency and cannot characterize scaling.

**Correction and regression.** Enforce size and tier throughout internal panels, separate state, record hardware, warm-up and order, measure decision boundaries. Check every simulator input and exclude D from match and Year analytics. **Disposition** — rerun timing study.

### I16 · Export recreates incorrect provenance

**Location and evidence.** W:210–234,274–282, D:933–989, R:965–982, S:292–305. `browser.mjs` loaded 14/5/1 and exported 1/1/1 with hardcoded backend. Configuration can be edited separately from results. ZIP strips full traces, export drops checkpoint and original start/end times.

**Expected and impact.** Immutable original record, real revision and explicitly documented omissions. An archive cannot establish which software generated the results.

**Correction and regression.** Bind the stored experiment and manifest directly, verify exact round-trip after configuration edits, reload and export. **Disposition** — regenerate archives from authentic records if recoverable, otherwise rerun.

### I17 · Trial-level lineage and fields are missing

**Location and evidence.** C/types.ts:219–400, R:559–615,721–747, S:199–305. Inspect T10 CSV and JSON. No internal battle table, actual git tree, protocol ID, run sequence assignment, validation panels, per-action samples or authoritative failure ledger. Match CSV drops completion. No unique foreign key from a trace to the searched Year case.

**Expected and impact.** An independent analyst must reconstruct purpose, budget, selection and pairing. Current files support limited outer summaries only.

**Correction and regression.** Implement the [data contract](RESEARCH_DATA_SCHEMA.md), reconstruct all metrics using only exports and fail on missing joins. **Disposition** — rerun where evidence was never captured.

### I18 · Persistence can silently lose data

**Location and evidence.** S:55–87,109–123,292–305, W:176–249. T10 fallback stores only the last 400 of 401 battles and resolves a quota exception. IndexedDB write rejections are swallowed. Fallback index limits discovery to 20 bundles. Async checkpoint saves are not awaited. Whole-array copies, `getAll`, JSON materialization and ZIP assembly put large runs at risk. No full-size failure was forced.

**Expected and impact.** Transactional, verified, bounded storage with visible failures. Missing rows can change denominators without notification.

**Correction and regression.** Incremental durable records, awaited commit markers, size limits, streaming parts, checksums and explicit failure. Test low quota, crash, 401 rows and representative large synthetic archives. **Disposition** — recover from verified copies or rerun affected data.

### I19 · Launch and verification can accept unsafe configurations

**Location and evidence.** C/presets.ts:290–313, C/validationSuite.ts:11–212, D:263–285,388–530,691–714, W:140–175,252–262,383–409, R:211–216,270. Validation covers five narrow cases. Designer validates only some fields. Other launch paths bypass validation. No exclusive launch guard. On pause, repeated `updatePerf` can replace UI paused status with running. No exception-to-failure accounting. Concurrent launches may interleave UI arrays. This race was identified by inspection only.

**Expected and impact.** One validated immutable run, observable error and checkpoint state. Five passing checks do not certify this protocol.

**Correction and regression.** Validate centrally, lock active configuration and launch, record errors and test double-start, stop, pause, invalid numbers, gaps, custom strategies and rejected persistence. **Disposition** — inspect manifests and failures, rerun unverifiable sessions.

## MEDIUM

### I20 · Runtime selection and production packaging are unresolved

**Location and evidence.** `vite.config.ts:14–31,52`, `scripts/build-framework.mjs:12–29`, E/framework/runtime.ts:132–156, R:14–35. SDK absent here. Source inspection predicts the WASM-present build guard will reject reachable reference modules. Browser fallback works. No production WASM failure is claimed as observed.

**Expected and impact.** A pinned runnable artifact shared or demonstrably equivalent across modes. Portability to native-enabled installations is uncertain.

**Correction and regression.** Verify both production builds, expose the selected backend and run differential fixtures before claiming parity. **Disposition** — retain versioned fallback diagnostics. Recheck any unidentified backend.

## LOW

### I21 · Estimates, controls and inspection scope need clearer presentation

**Location and evidence.** C/presets.ts:34–41,225–286, D:451–528,588,641–655,752–775, A:511,806,901, `src/research/opponents/strategies.ts:102–113,276–312`. “Unbounded” uses finite limits. Several numeric changes substitute defaults for zero. Estimates assume 400 sims/s, 70% work, 2.2 branch factor for B and constant bytes per battle. Visual preview shows only the last frame. Inspector lists last 100 battles and first 80 logs, formations last 60. Missing custom scripts can fall back to balanced, schedule gaps to the default. Custom rosters can be short. These fallbacks become data blockers if used as experimental conditions.

**Expected and impact.** Transparent estimates, real control semantics, visible limits and rejection of unresolved conditions. No evidence of fabricated combat timings.

**Correction and regression.** Require valid scripts and caps at launch under I19. Optionally calibrate estimates, paginate and label previews. Check limits and control round-trips. **Disposition** — UI-only changes require no rerun. Rerun mislabeled or fallback conditions.
