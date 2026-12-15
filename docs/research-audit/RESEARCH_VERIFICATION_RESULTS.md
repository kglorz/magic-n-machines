# Verification results and feasibility

**Diagnostic evidence only.** 15 December 2026, Windows 10.0.26300, Intel Core i5-1155G7 @ 2.50 GHz, 8 logical CPUs, 8,362,713,088 bytes RAM, Node v24.16.0, Edge 159 headless. Base HEAD `71a0e88ffdda00f3bb6fae4be7c5bb3dba8ef4d0` plus pending changes, including all 11 Hub files untracked. [SHA-256 source inventory](diagnostics/source.sha256) fingerprints the relevant working files. HEAD alone will not reproduce these tests.

## How to reproduce

From the project root on the same working tree, with installed project dependencies. These scripts replace only audit outputs on rerun. Copy the evidence directory first to preserve timing samples. The process-local CommonJS hooks in [probe.cjs](diagnostics/probe.cjs) wrap the actual TS simulator before loading consumers, count combat calls while each optimizer is active and attribute nested GA to epoch review. Top-level Years are counted from the runner callback. No simulator arithmetic is replaced. Only explicit forced fixtures change the returned top-level winner after combat. Do not interpret their HP or learning as measurements.

```powershell
$dir = 'docs/research-audit/diagnostics'
node --require tsx/cjs "$dir/pilot.cjs"
$env:REPEAT = '1'
node --require tsx/cjs "$dir/pilot.cjs"
Remove-Item Env:REPEAT
node --require tsx/cjs "$dir/budget.cjs"
$env:AUDIT_SIZES = '1'
node --require tsx/cjs "$dir/verify.cjs"
Remove-Item Env:AUDIT_SIZES
node --require tsx/cjs "$dir/counterexamples.cjs"
node --require tsx/cjs "$dir/tactics.cjs"
node --require tsx/cjs "$dir/checks.cjs"
node --require tsx/cjs "$dir/schedule.cjs"
node "$dir/browser.mjs"
npm run lint
npm test -- src/game/engine/combat/tacticalController.test.ts src/game/engine/optimization/sharedPso.test.ts src/game/engine/auditRegression.test.ts src/game/engine/battlefield.test.ts src/game/campaign/progression.test.ts
```

Node supplies `window.setTimeout` and, for fallback tests, isolated Map-backed local storage. The [browser harness](diagnostics/browser.mjs) uses a new temporary Edge profile and a local Vite origin, loads the actual research route and mounts the actual statistics, inspector and export components on diagnostic data. It intercepts Blob downloads before saving to disk. `pilot.cjs` creates a real ZIP in memory, verifies CRC and reads all six entries. An optional unused path in `AUDIT_ZIP` retains a copy. No personal profile or existing experimental database was opened. Do not import diagnostic artifacts into the Hub.

**Test environment.** [117 focused tests passed](diagnostics/suites.txt), zero failed or skipped. Pretest reported no Emscripten SDK. Names mentioning C++ in those tests do not prove native execution. [Lint](diagnostics/lint.txt) failed with 31 TypeScript errors in `src/StudioApp.tsx`, `src/components/DirectionalInspector.tsx` and `src/shared/assets/studioBridge.ts` involving missing asset APIs. All five built-in Hub checks passed, including GA 23/48 and PSO 30/36. They exercise one deterministic fixture, 25 scripted deployments, two direct optimizer budgets and synthetic statistics. They never run the experimental protocol.

## Pilot and repeat

[First run](diagnostics/pilot.json) · [Repeat](diagnostics/repeat-pilot.json) · [Independent metrics](diagnostics/repeat-metrics.json) · [Cross-checks](diagnostics/checks.json)

The requested 2 × 12 plan would need 96 observations plus 384 held-out matches before branches. The Bo5 path cannot create those copies. A preliminary four-arm, single-checkpoint run with preset 96/16 took about 99 s for 1,357 battles. To exercise the first switch and the following checkpoint economically, the recorded pilot used **one run, three checkpoints, all four arms, switch at 2**, balanced then assassin-heavy. Base seed 42001, normal, basic Humanity, headless, DETAILED, eight requested per population/swarm, reduced 48 per stage plus configured reserve 16, evaluation setting 4. These are custom overrides of the pilot preset. Its static description is stale. Full allowances were checked separately below. No full study was started.

| Measured quantity | First | Repeat |
|---|---:|---:|
| Adaptive / frozen / previous-history matches | 12 / 8 / 8 | 12 / 8 / 8 |
| Explicit observation / held-out Bo5 matches | 0 / 0 | 0 / 0 |
| Outer Years, all gameplay | 100 | 100 |
| GA / PSO / review calls | 32 / 36 / 10 | 32 / 36 / 10 |
| Actual GA / PSO / review battles | 1,536 / 1,740 / 60 | 1,536 / 1,740 / 148 |
| Overall simulator calls | 3,436 | 3,524 |
| Runner elapsed, seconds | 176.260 | 77.592 |
| Calls per second | 19.49 | 45.42 |
| RSS before export, bytes | 194,732,032 | 152,498,176 |
| Peak process RSS through export, KiB | 216,172 | 184,828 |
| Compact serialized bytes | 2,226,303 | 2,226,316 |
| ZIP bytes | 3,833,097 | 3,832,931 |

No execution exception in either recorded pilot, no counter-versus-wrapper total discrepancy, 0/28 incomplete matches per run. The small sample cannot bound failure risk. The failure counter is initialized but never advanced. All ten reviews per pilot returned deadline. Four frozen Years per pilot violated Valor. Aggregated historical state is not additional replication. The first sample overlapped other diagnostics. The repeat was run separately from other combat probes. No enforced CPU frequency, warm-up, background-load control or sustained thermal test. Node timings exclude React, disk persistence and ZIP generation. They include instrumentation and timer yields.

[Row arrays](diagnostics/pilot-rows.json) and [repeat](diagnostics/repeat-pilot-rows.json) contain ID, seed, winner, available/spent AI Valor, GA, reported PSO training and validation counts, AI formation, weight and opponent hashes, preparation and combat milliseconds. [Search arrays](diagnostics/pilot-search.json) and [repeat](diagnostics/repeat-pilot-search.json) contain parent battle ID if applicable, stage, counted and reported calls, last two history and current log IDs, input memory, opponent and GA-weight hashes, candidate counter, initial/best PSO score, first GA scores and promotion attempts. Hashes are short SHA-256 fingerprints of JSON used for comparisons only. The second probe also captured GA training history, which the first left null. The two memory hashes can differ because the objects include timing. [Independent arithmetic](diagnostics/independent.cjs) was added for the repeat.

## Twelve requested diagnostics

### T1 — Termination · PASS for uninterrupted matches

[Forced fixtures](diagnostics/verification.json) called the actual Bo5 loop with W meaning Machine victory. All six yielded one match each. Battle count, played count and history count were identical. Unplayed slots were null.

| Sequence | Score | Years | Winner |
|---|---|---:|---|
| WWW | 3–0 | 3 | Machines |
| LWWW | 3–1 | 4 | Machines |
| WLWLW | 3–2 | 5 | Machines |
| LWLWL | 2–3 | 5 | Humanity |
| WLLL | 1–3 | 4 | Humanity |
| LLL | 0–3 | 3 | Humanity |

Year 5 occurs only at 2–2 by the loop invariant. See T11 for interruption.

### T2 — Known result · PARTIAL

WWW, LWWW, WLWLW, LLL produced 3/4 = 75% via `runWinRatesFromRecords`. Raw data reproduces 9/15 = 60% across played Years, Year 5 reach 1/4 = 25% and conditional win 1/1 = 100%. The latter two denominators are distinct. Only the conditional Year curve and run rate have corresponding Hub paths. These forced matches test arithmetic only.

### T3 — Seeds · PARTIAL

Two C Year 1 runs with all four arms, observation plus one evaluation and 246 actual simulations each produced the same outcome/decision fingerprint `b614256b638fed59`. Seeds 143032 and 143225 matched across controllers. In the repeated Bo5 pilot, all 100 rows agreed through the first 11 fields. GA scores, PSO scores, validation verdicts and outer results agreed. Review work changed from 60 to 148. Elapsed-time differences alone are expected. Counts changing under deterministic mode are not. There is no Hub worker pool to vary. Fresh-run indices reset memory during continuous execution. T11 shows failure on restart.

### T4 — Controller invocation and tactical effect · PARTIAL

[Budget calls](diagnostics/budget.json) ran each arm alone. For one Year the outer GA/PSO call pairs were 0/0, 1/0, 0/1 and 1/1 in each design. No disabled optimizer called in those cases. Reviews add nested GA in match modes. [Operator checks](diagnostics/checks.json) reduced mutation/crossover from .70/.75 to .05/.05. Generation 1 top candidates agreed, generation 2 changed. GA can boost mutation to .95. An illegal input with five violation types repaired to four legal units. Five one-dimensional particles consumed ten draws and clipped velocities at ±.2.

[Tactical cases](diagnostics/tactics.json) varied only Machine weights under the same advanced AI and basic Humanity. On Year 3 seed 143673, profile `70d6500822b41f54` changed ai_u_3's target at tick 75 from player_opp_2 to player_opp_4. The first recorded protection difference was tick 75, position 83 and active ability ID 102. Default advanced won at 15,600 ms. Tuned lost at 11,150 ms. In another [60-seed probe](diagnostics/counterexamples.json), six outcome tuples changed and no winner flipped. These are selected diagnostic contrasts. No effect size or superiority follows.

### T5 — Leakage · FAIL

The C zero-versus-one-evaluation probe held observation IDs constant. GA-only last-formation hash changed from `58e264f1a1ebebd6` to `d8105ccef85dbe3c`. Hybrid changed too. One PSO case retained its incumbent in both treatments. The stronger Year 3 fixture in T4 records a context acceptance on evaluation 3 followed by an input memory change from `d30d099659ae9922` to `25c4df305ab069aa` on evaluation 4. Revision alone missed it. In another case, the observation promoted revision 1 and the very first evaluation already had that observation in history. All 36 pilot PSO calls saw their forthcoming enemy formation. Bo5 supports no comparable held-out toggle.

### T6 — Frozen policy · FAIL

Pilot hybrid Year 1 deployed `376e6e3d8fd5f351`. The frozen copy used `0230ebfee03fb262` for all reached Years in both subsequent checkpoints. Frozen histories contained only checkpoint 1 and unchanged existing formations did recur. This does not restore the deployed per-Year profiles. The forced missing-Year case in `counterexamples.json` recorded frozen GA work [0,0,0,16]. In the six-checkpoint rule test, balanced to tank-heavy at 2, adaptive won checkpoints 4 and 5 while frozen lost both. No claim of an archive change is needed to reject the control.

### T7 — Previous-history isolation and opponents · FAIL

In `pilot-search.json` find `e2_y2_k0_ga_pso_previous_history`. GA current logs and PSO history contain post-switch Year 1. End-of-run history reverted to checkpoint 1. Hybrid frozen and previous-history tactical state hashes differ. The call inputs alone disprove isolation. The first script check used tank-heavy, ranged-heavy, assassin-heavy and dispersed across all five Years at variant 71. The [expanded probe](diagnostics/schedule.json) added frontline-heavy, protected-backline and flank-oriented, testing 1,120 deployments. All were legal, full and distinct within each Year and variant. For the required patterns I mapped durable to tank-heavy (two forward Knights at Year 1), protected to protected-backline (screen with deeper Archer and Mage), flank to flank-oriented (edge lanes) and dispersed to dispersed (center Knight and split edges). The manuscript may specify different IDs. The standard schedule never selects the latter three IDs. Only public schedule inputs were enumerated for 32 runs. No full experiment was conducted.

### T8 — Search accounting · FAIL

Isolated C observation, Year 1, per-controller execution, no evaluation, deterministic normal, base 42001, requested eight formations/particles and reserve 32. Same stage entry as the Bo5 runner. No post-match review here. Actuals exclude the one scored outer battle. PSO validation below sums **all** promotion attempts. Training includes rescoring and recovery.

| Design | Controller | Required GA + PSO | Passed caps | Actual GA | PSO train + validation | Actual search total |
|---|---|---|---|---:|---|---:|
| Total | Rule | 0 + 0 | 0 + 0 | 0 | 0 + 0 | 0 |
| Total | GA | 512 + 0 | 512 + 0 | 228 | 0 + 0 | 228 |
| Total | PSO | 0 + 512 | 0 + 544 | 0 | 144 + 32 | 176 |
| Total | Hybrid | 256 + 256 | 256 + 288 | 206 | 144 + 12 | 362 |
| Component | Rule | 0 + 0 | 0 + 0 | 0 | 0 + 0 | 0 |
| Component | GA | 256 + 0 | 256 + 0 | 184 | 0 + 0 | 184 |
| Component | PSO | 0 + 256 | 0 + 288 | 0 | 144 + 32 | 176 |
| Component | Hybrid | 256 + 256 | 256 + 288 | 206 | 144 + 12 | 362 |

[Stress](diagnostics/stress.json) with 30 requested iterations stopped on stagnation at 206 + 252. A separate 14-particle PSO-only probe under secondary settings reached **284 > 256**. The hybrid did not consume twice its primary allowance. Its permitted caps sum to 544 before review. In the reduced pilot 18/36 PSO searches exceeded 48, maximum 64. GA screen, refinement and final trials cost cache misses. The PSO first candidate had two calls on seed 1834591426. The next pair exchanged the candidate and reference hashes on two distinct calls. No phase was counted as an iteration proxy.

### T9 — Combat parity · PARTIAL

Matched `runBattleSimulation` to `createTsFramework` with `orderedOptions`, live advance in batches of 11, plus unrecorded headless runs. This tests the fallback simulation boundary. Visual frame delivery was outside that comparison. Five increasing armies were reconstructed from the forced fixture inputs, then fought without forced outcomes. Table HP is the remaining fraction. Complete per-unit HP and alive arrays and event hashes are in `verification.json`.

| Seed | Winner | ms | Humanity / Machine HP | Survivors H/M | Log rows |
|---:|---|---:|---|---|---:|
| 145078 | Humanity | 10,400 | .3319 / 0 | 2 / 0 | 96 |
| 145155 | Humanity | 21,650 | .4362 / 0 | 3 / 0 | 234 |
| 145232 | Humanity | 18,500 | .4719 / 0 | 4 / 0 | 255 |
| 145309 | Machine | 13,700 | 0 / .0113 | 0 / 1 | 244 |
| 145386 | Humanity | 9,150 | .3824 / 0 | 4 / 0 | 204 |
| 1, Tier III Knights | Humanity | 33,800 | .0800 / 0 | 1 / 0 | 58 |

No first differing frame, winner, HP, death, duration or ordered log found. Advanced profile seed 143032 separately agreed on result, logs and tactical decisions. The Knight example labeled `tie` in the harness is actually a **non-tie**. At ticks 600/601/602 both shields stay 90 while HP goes 226→223→220 and 252→249→246. First divergence from the written rule is tick 601. Only overclock and kill log types follow tick 600. A separate passive fixture in `counterexamples.json` forces equal survivors to double KO at 33,800 ms. Humanity wins. Native binary, live frame-rate variation and exhaustive cross-backend parity remain unverified.

### T10 — Export and metrics · PARTIAL

[Browser evidence](diagnostics/browser.json) and [schema](RESEARCH_DATA_SCHEMA.md) cover the differing export paths. Pilot ZIP yielded 28 matches, 100 battles, 32 generations, 72 iteration rows and 12 snapshots. All five tables parsed with zero detected width or value errors under rounding tolerance. The [metrics reconciliation](RESEARCH_METRICS_AUDIT.md) documents arithmetic, failure cases, omitted purposes and destructive aggregation. Fallback 401→400, quota exception resolved, checkpoint duplication and incorrect version export prevent a reliability pass.

### T11 — Pause, stop and restore · FAIL

An in-process 110 ms pause preserved outcome hash `a0d0a245c700e157`. JSON round-trip after stopping at Year 1 replayed Year 1, produced the same match ID twice, and yielded 2/1 checkpoints and four Years versus three. A clean second run had empty optimizer history. Resuming its run-boundary checkpoint passed a run 1 battle ID. No trustworthy exact continuation.

### T12 — Scalability · FAIL

Reduced D, three arms, all nine final rows at Year 5, exact 3/5/7 per side, Tier 1, zero spend and zero Bo5 rows. PSO-only 3v3 contained 44 Tier 1 3v3 calls **and 18 upgraded 7v7 calls**. The 5v5 condition included six upgraded 7v7 calls. The generic run-rate function still returned 1/3 for rule. Same input memory hash in this sample did not exercise a promotion across sizes. Shared writable state is established by R:840–863. Action latency is absent.

## Feasibility model

There is no executable full protocol in this build. The following capacity model assumes a corrected runner. Use both budget designs, 32 × 100 controller-matched checkpoints per design, five primary matches, and four evaluations for each additional branch at each of 75 post-switch checkpoints. Assume previous-history searches per reached evaluation Year, frozen performs none, and no extra branch observations. Include one separate primary-budget scalability study of 32 × 100 × three sizes × four controllers, one scored battle per condition. This last repetition count and branch scope are explicit planning assumptions. Exclude extra reviews outside budget, isolated C, retries, warm-up and infrastructure.

For mean match length L, primary calls = 16,000 × L × (1,540 + 1,028). The two terms include four scored battles plus each design's stage allowances. Supplementary calls = 9,600 × L × (1,544 + 1,032), which includes eight scored battles per design. Scalability adds 9,600 × 1,540. All allowances assumed consumed. At L = 3.5 (42 adaptive Years / 12 matches), this is 143,808,000 primary + 86,553,600 supplementary + 14,784,000 scalability = **245,145,600 calls**. The two measured throughputs imply **62–146 continuous days** on one serial process. L = 3–5 expands the sensitivity envelope to 54–204 days. The sensitivity envelope has no statistical coverage interpretation. Different training panels, full budgets, JIT, hardware load and larger armies can shift throughput materially.

At L = 3.5 there are 755,200 outer rows including branches and scalability. First pilot density gives **16.8 GB compact JSON equivalent and 28.9 GB ZIP** decimal, before a proper trial ledger. Full traces, additional particles and longer search histories may greatly increase this. Even 100 bytes per internal call would add roughly 24 GB. The present whole-bundle workflow has no demonstrated ability to sustain this volume. Rebenchmark a corrected implementation with measured stage mix and storage before allocating hardware.
