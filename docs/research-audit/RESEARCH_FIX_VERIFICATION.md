# Research Hub correction verification

16 December 2026 · Protocol `mnm-2026.12-v2` · **Official collection blocked**

The tracker records 18 verified fixes, two partial findings (I05 and I15), and one blocked finding (I20). The corrected TypeScript Hub produced one independently verified pilot checkpoint. It establishes that all four arms can complete, store and reload a matched checkpoint. It cannot establish comparative effectiveness, effects after a switch, or full-study reliability. No official collection ran.

## Baseline and scope

Started at `a6b7a8db43b266993a74f0e4a0111d6fa0760c18`. The original audit used a working tree based on `71a0e88`. All 119 entries in [the original fingerprint list](diagnostics/source.sha256) matched at the start. The checkout was clean. The empty diff Git blob was `e69de29bb2d1d6434b8b29ae775ad8c2e48c5391`. All seven original reports and their diagnostics remain unchanged. New measurements are under [fixes-20261216](fixes-20261216/). The archived overrun probe ran from a separate extraction of HEAD under `build/research-fix-a6b7-01/old`.

Windows, Node 24.16.0, npm 11.17.0, Vite 8.4.3, Edge headless, MinGW g++ 14.2.0. CMake, Emscripten and built WASM artifacts were absent. The baseline fallback build succeeded. The baseline game selection passed 117/117. Type checking reported 31 errors. The broader suite was first run after editing.

No manuscript or approved five-Year Valor fixture accompanied this checkout. The operative brief supplied the contract. Both factions use provisional ceilings **0, 2, 4, 6, 8** from the campaign schedule's win totals, with no reward carry-over. D uses zero throughout. Official presets are for planning only. Editing a preset in the designer creates a custom configuration. Campaign rewards, save keys, normal intelligence storage and approved images were left intact.

The checkpoint stores the original 14/5/1 compatibility versions. The protocol version, runtime digest and drain rule distinguish the revised physics. Do not use those three numbers alone to pool records. The combat endpoint and basic-policy fixes are shared with gameplay. The fixed-budget research pathways use the existing GA, shared PSO and simulator. The campaign's separate time-budgeted intelligence review remains in place.

## Commands and measured results

Run from the repository root. The codes in the tracker refer to these commands.

| Code | Command | Result |
|---|---|---|
| R | `npm run test:research` | 16/16 focused tests, followed by an independent simulator-entry probe. [Log](fixes-20261216/research-complete.txt) |
| G | `npm test` | 314 passed, 3 failed, 0 skipped in 112.46 s. Three additional research tests were subsequently covered in R. [Summary](fixes-20261216/suite-summary.txt) |
| L | `npm run lint` | The same 31 diagnostics before and after, line-for-line. Six in StudioApp, one in DirectionalInspector and 24 in studioBridge. [Before](fixes-20261216/baseline-lint.txt) and [after](fixes-20261216/last-lint.txt) |
| B | `npm run build -- --outDir build/research-fix-a6b7-01/dist-final` | TypeScript fallback built in 2.63 s. ResearchWorkbench-BBx_faWU.js SHA-256 `9778fe9fbd1ff3d990ba618ea77597cc70d9b049f02eafaf31b48c8db3378696` |
| T | `npm run benchmark:combat` | 16 cases. Median 26.050 ms before, 25.074 ms after. Deadline-limited search counts varied. Concurrent test activity and changed rules preclude a speed claim. [Before](fixes-20261216/before.json) and [after](fixes-20261216/last-benchmark.json) |
| U | `npm run test:research-browser` | Isolated Edge profile. Pause, resume, stop at commit, reload, restore, download, duplicate write, conflict, retention and actual quota exhaustion. [Storage evidence](fixes-20261216/browser3.txt) |
| P | `node scripts/research-browser.mjs build/research-production-check build/research-fix-a6b7-01/dist-final` | Production fallback UI restored and completed a three-checkpoint Rule custom run, downloaded partition 3, loaded the match cohort and exported a rejected launch after reload. [UI](fixes-20261216/production-final.txt) and [independent results](fixes-20261216/production-final-check.json) |
| V | `npm run research:verify -- docs/research-audit/fixes-20261216/pilot-1.zip` | Independent Node/JSZip reader verifies CRC, SHA-256, row counts, IDs, scores, matched deployments, objective, caps and raw analytics. [Pilot check](fixes-20261216/pilot-check.json) |
| N | Native probe below | C++ live/headless check passed for both passive fixtures. [Output](fixes-20261216/native.txt) |

The wider suite fails because `tools/asset-forge/workspace/head-icons/icon_knight_32.png` is missing and two tests in `tools/benchmarks/frameworkBrowser.test.ts` require a native browser ABI. No images were substituted and the native assertions remain enabled. The normal cross-checkpoint campaign regression uses a positive fixture with search seeds 84311 plus opening seed and 1625 plus Year. The previous match promotion fixture now gains 0.009254 against a 0.01 threshold and must retain the incumbent. That negative control is tested. The positive mirrored fixture was selected by a deterministic seed scan for branch coverage. Its original acceptance, sample count, persistence and symmetry assertions remain. These fixture outcomes have no research significance.

```powershell
$e = 'docs/research-audit/fixes-20261216'
$src = (Get-ChildItem framework/src/domain/*.cpp,framework/src/magic_machines/*.cpp,framework/src/optimization/*.cpp).FullName
g++ -std=c++20 -O2 -ffp-contract=off -Iframework/include $src framework/tests/combat_probe.cpp -o build/research-probe.exe
Get-Content "$e/native.in" | & ./build/research-probe.exe | Select-String '^(T 60[01] |R |F )'
```

## I01–I21 tracker

The evidence column refers to [the original findings](RESEARCH_VALIDITY_ISSUES.md) and [prior results](RESEARCH_VERIFICATION_RESULTS.md). Paths below are relative to `src/research` for Hub code and `src/game/engine` for engine code.

| ID | Prior evidence | Status | Affected files and checks | Result and residual risk |
|---|---|---|---|---|
| I01 | One adaptive match, no true evaluation set | Verified fixed | runner/experimentRunner.ts, core/types.ts · R V | 4 observations and 16 primary tests in the saved pilot checkpoint. First-to-three stops on all six legal scores. |
| I02 | Future armies and test logs entered search | Verified fixed | runner/experimentRunner.ts, runner/prepare.ts, scripts/research-entry.cjs · R | Prepare receives pre-checkpoint state and optimizer settings only. Changing the hidden script left the policy digest unchanged. Flipping a test winner and reducing test count left persistent state unchanged. |
| I03 | Frozen searched unseen Years and controls received new evidence | Verified fixed | runner/experimentRunner.ts, runner/prepare.ts, runner.test.ts · R | Frozen dispatches no searches, including unseen Year 5. Rule matched Frozen. Previous-history searches afresh each checkpoint against the locked pre-switch snapshot. PSO trace IDs remained pre-switch. First-transfer decisions agreed. Full pilot controls remain unmeasured. |
| I04 | Synergy-generated fixed arms and conflated tactical change | Verified fixed | core/protocol.ts, runner/prepare.ts, combat/tacticalController.ts, framework/src/magic_machines/combat.cpp · R G | Legal Knight, Archer, Barbarian, Mage, Assassin, Knight, Archer prefix, fixed depth/row positions, upgrades in roster rounds. Basic uses stable nearest targeting and first legal cast. Fixed advanced diagnostic has a separate role. Primary PSO effect is the tactical package. Tuning-only comparison uses fixed advanced versus PSO-only. |
| I05 | Asymmetric campaign rewards and stale frozen formations | Partial | core/presets.ts, core/protocol.ts, runner/experimentRunner.ts · R V | Matched legal full slots, independent spend and unspent fields, no earned rewards. Exact approved economy remains absent. |
| I06 | Three HP per tick, pre-drain fitness | Verified fixed | classes.ts, combat/timing.ts, simulator.ts, MechanicsTab.tsx, framework/src/magic_machines/combat.cpp · R G N | First drain at 30,050 ms, actual HP through shields, no traveling shard, no new cast. At tick 601 1/1 went to Humanity and 1/2 left one Machine HP. Hard-cap allowance covers 1,200 drain HP. WASM qualification remains under I20. |
| I07 | Shared denominator and uneven categories | Verified fixed | fitness.ts, ga.ts, optimization/{opponentArchive,particleSwarm,sharedPso}.ts, framework/src/domain/combat_math.cpp · R V | Own-side normalization gives 1.175 versus former 1.15. Independent objective matched 12,034 trials. Two recent and one synthetic case received 0.25, 0.25, 0.50. Research ranking uses fitness with explicit promotion safeguards. Native search is unqualified. |
| I08 | Incomplete matches counted and resume inherited wrong history | Verified fixed | runner/experimentRunner.ts, core/storage.ts · R U P | Only atomic completed checkpoints count. Interrupted work is discarded. JSON restore, reversed controller order, seeded decisions and independent run 2 passed. Stop can wait for the current synchronous Year. |
| I09 | Changed array treated as acceptance, review could never fit | Verified fixed | runner/prepare.ts, ga.ts, optimization/sharedPso.ts · R V | 34 GA searches each faced 16 matched validation pairs. Gain must exceed 1e-12. Incomplete, tied and inferior fixtures retain. Each new checkpoint can use its own earlier observations. Hybrid PSO used the validated army. |
| I10 | 284 calls under a 256 cap | Verified fixed | runner/prepare.ts, ga.ts, optimization/sharedPso.ts · R V | [Old probe](fixes-20261216/old2.txt) reproduced 284 with internal limit 288. The 14-particle independent probe counted 728 total entries including 2 actual Years. GA used 180 and 226, PSO 148 and 172, all inside 256. Cache hits are separate. |
| I11 | Biased sequences and arithmetic seed offsets | Verified fixed | core/{presets,protocol}.ts, runner/experimentRunner.ts · R | Eight forward/reverse rotations, four runs per sequence, switches 26/51/76. Role-specific seed paths and shared test cases. Only one execution worker is supported. |
| I12 | Independent-sample inference and missing pairs | Verified fixed | core/stats.ts, ui/AnalyticsAndInspectorViews.tsx · R | Missing and duplicate keys reject inference. Known matched 32-run contrasts and 10,000 whole-run resamples within sequence passed. Interaction restricted to equal-component. One-run intervals suppressed. No pilot inference. |
| I13 | Invented missing controls and incorrect recovery | Verified fixed | core/stats.ts, ui/ResearchWorkbench.tsx · R | Three-switch fixture gave 50 and 25 percentage point contrasts. Five pre-switch values, third consecutive raw qualifying checkpoint, zero baseline undefined, censoring and missing controls tested. No measured pilot recovery yet. |
| I14 | Mixed-panel curves and diversity | Verified fixed | ga.ts, optimization/sharedPso.ts, runner/prepare.ts, core/stats.ts · R V | Within-search finalist and fixed-training curves, initialization flags, cumulative simulator counts, accepted profiles and class/tier/position multisets. 18 deployment groups independently reconciled. Cohort analysis pools across partition boundaries and releases timing samples after each block. The duplicate-roster fixture gave 1/3 composition and 2/3 positional diversity. |
| I15 | Mixed sizes, upgraded internal trials and whole-battle latency | Partial | combat/state.ts, simulator.ts, runner/{experimentRunner,prepare}.ts, core/stats.ts · R | D isolated sizes and rotated order with warm-up, monotonic preparation and individual decision samples. Checked 316, 338 and 346 hybrid entries at sizes 3, 5 and 7, all Tier 1. No 100-checkpoint calibration or hardware-generalization evidence. |
| I16 | Export substituted versions and current designer values | Verified fixed | core/{storage,protocol}.ts, vite.config.ts, scripts/research-source.mjs · P V | Original immutable ZIP, original timestamps, manifest, source digests, browser information and 14/5/1 retained. Unidentified local test manifests cannot qualify production runs. |
| I17 | Missing parent keys, trials and decisions | Verified fixed | core/{types,storage}.ts, runner/prepare.ts · R V | Unique trial, search, Year and match paths, raw inputs and endpoints, costs, decisions, panel results and counts. Integrity checks reject malformed partitions. Browser failures are separate downloadable JSON records with last committed cursor, config and error. P verified recovery after reload. If even the failure record cannot be persisted, the UI warns and offers an immediate download. Incomplete work is excluded. |
| I18 | Silent truncation and swallowed writes | Verified fixed | core/storage.ts, ui/ResearchWorkbench.tsx · R U | 490/490 rows reloaded. Real QuotaExceededError retained cursor 1 after an attempted second commit. Quota override required a delay and in-transaction pressure. Atomic head and ZIP writes, conflict protection and identical retries tested. Total study storage still needs provisioning. |
| I19 | Invalid launch and misleading smoke checks | Verified fixed | core/{presets,validationSuite}.ts, ui/{DesignerAndRunnerViews,ResearchWorkbench}.tsx · R U | Central launch rejects invalid coverage, scripts, caps, modes and concurrency. Official collection blocked. Busy lock, zero controls and smoke labeling implemented. P rejected a zero-arm run from the console. Concurrent tabs may duplicate computation before a transaction conflict, but cannot replace an existing partition. |
| I20 | Native packaging and equivalence uncertain | Blocked | vite.config.ts, scripts/research-source.mjs, framework/src/{domain/combat_math,magic_machines/combat}.cpp · B P N G | Fallback and narrow native C++ probes ran. Hub imports executable TypeScript optimizer modules, so the existing WASM production guard is expected to reject that graph. No guard exception added. SDK absent. No native Hub equivalence claim. |
| I21 | Optimistic estimates and unlabeled samples | Verified fixed | core/presets.ts, ui/{DesignerAndRunnerViews,AnalyticsAndInspectorViews,ResearchWorkbench}.tsx · R P | Planned workloads use match copies and bounds. Storage and speed require measurements. Partitions, first 100 rows, last 100 Inspector battles and first 80 logs labeled. Full saved match cohort can be loaded from history. |

## Pilot, experimental isolation and costs

The pilot driver imports the same Hub runner and IndexedDB journal in a temporary Edge profile. It stops only after the commit and reopens the stored archive. The production UI was exercised separately. A first engineering pass took 248.18 seconds. After adding provenance and validation checks, the final pass below repeated checkpoint 1. These are repeats of the same seeded cases. They count once.

| Final run | Observations | Primary matches | Supplementary matches | Reached Years | Search entries | End-to-end time | Compressed bytes |
|---|---:|---:|---:|---:|---:|---:|---:|
| Isolated Year 1 smoke | 4 battles | 0 | 0 | 8 | 1,090 | 13.64 s | 218,181 |
| Pilot run 1, checkpoint 1 | 4 matches | 16 | 0 | 74 | 12,034 | 219.48 s | 2,846,738 |
| Planned pilot, two runs × 12 | 96 matches | 384 | 384 | depends on wins | measured separately | pending | pending |

The final [portable checkpoint](fixes-20261216/pilot-1.zip) has SHA-256 `b2b71466f6801bd785adf6de21ecbedc736dceec0756e00cb23ab75b468f82db`. The runtime SHA-256 is `294143d8902de0cedaeceb951e0631e5ae7a93c82db55de184816e9677811d2d`. Later test and presentation edits affect the full tree digest. Resume verifies the runtime and protocol and preserves the creation manifest. [Original dashboard values](fixes-20261216/pilot-dashboard.json) and [independent reconstruction](fixes-20261216/pilot-check.json) agree, including 123,441 individual Machine timing samples for held-out Years. The downloaded production fixture independently yielded 3/4 MWR and 2/4 Year 1 wins. The browser fixture and pilot checkpoint have no active controls. In a separate two-checkpoint Rule fixture, the [switched partition](fixes-20261216/switch-2.zip) gave 0 pp for both matched contrasts in the [dashboard calculation](fixes-20261216/switch-dashboard.txt) and [independent reader](fixes-20261216/switch-check.json).

| Pilot arm | MWR | Year 1 | Year 2 | Year 3 | Year 4 | Year 5 |
|---|---|---|---|---|---|---|
| Rule | 3/4 | 2/4 | 4/4 | 3/4 | 1/2 | undefined |
| GA | 4/4 | 2/4 | 4/4 | 4/4 | 2/2 | undefined |
| PSO | 2/4 | 1/4 | 4/4 | 2/4 | 1/4 | 1/2 |
| Hybrid | 4/4 | 3/4 | 4/4 | 4/4 | 0/1 | 1/1 |

Observed maxima were 300/512 GA, 112/512 PSO, 256/256 hybrid GA and 112/256 hybrid PSO. The 12,108 entries include 7,146 GA training, 3,192 PSO training, 1,696 validation and 74 evaluation/observation battles. The reserve is a ceiling. PSO uses one fixed reference in separate candidate-side battles. Match, persistent and optional context panels use 2, 4 and 2 scenarios respectively, each with two sides and two profiles. Match and context require four samples per profile, persistent requires eight. Side-win regression, side/context fitness safeguards and minimum gains remain explicit. No wall-clock verdict is used for these panels.

Measured wall throughput was about 55 entries/s. With unchanged reach and search work, a 24-checkpoint pilot with previous-history search for 12 checkpoints costs approximately 2.05 hours. This scales 219.48 seconds by 24 plus 12 × 4/5. Frozen adds gameplay time. Allow about 123 MB if ZIP volume scales with match copies. For 3,200 checkpoints the primary design projects roughly 195 hours and 9.1 GB. With controls over the last 75 checkpoints per run, search time projects to 312 hours and proportional match storage to 20 GB. Hardware load, archive growth, conditional Year reach and promotion rates can materially change these extrapolations. Each full competitive design dry-run produced 12,800 observations and 51,200 main tests, 400 tests per controller-run. None were collected.

## Reproduction and next gates

```powershell
npm run test:research
npm run test:research-browser
$e = 'docs/research-audit/fixes-20261216'
$env:RESEARCH_DASHBOARD = "$e/pilot-dashboard.json"
node scripts/research-verify.mjs "$e/pilot-1.zip"
Remove-Item Env:RESEARCH_DASHBOARD
node scripts/research-verify.mjs "$e/browser-3.zip" "$e/smoke-1.zip" "$e/switch-2.zip"
npm run research:pilot -- build/research-fix-a6b7-01/final 0
npm run research:pilot -- build/research-fix-a6b7-01/final 23
```

[Limit 0](fixes-20261216/restore.txt) successfully restored cursor 1 and stopped with 12,108 prior simulations. The final command resumes up to 23 more pilot checkpoints. It has **not** been run. On a fresh clone, first create the output directory and copy only `pilot-1.zip` there from the evidence directory. Use the same runtime bytes and dependencies. Store newly generated results separately. For a fresh smoke check use `node scripts/research-pilot.mjs smoke build/new-smoke`. Set `MNM_BROWSER` to a Chromium executable when Edge is elsewhere.

After installing the supported SDK, run `npm run build:framework -- --require-wasm`, `npm run build -- --outDir build/research-wasm-check`, `npm test -- tools/benchmarks/frameworkBrowser.test.ts` and `npm run test:browser-framework`. Resolve the native research API and bundling boundary before attempting cross-backend qualification. Repeat differential combat, validation, budget and resume fixtures on each deployed backend. Obtain approval for the five Valor ceilings before registering an official protocol.

Legacy records remain read-only and exploratory. Recompute descriptive rates, score distributions, reachable-Year counts and positional diversity only where raw complete rows and their roles can be authenticated. Recalculation cannot recover missing held-outs, clean switch histories, correct combat endpoints, matched validation, missing individual timings or silently dropped rows. All scientific comparisons require fresh runs.

| Area | Decision |
|---|---|
| Competitive performance | Fixture and single-checkpoint pipeline verified. Insufficient evidence for performance claims. |
| Adaptation | Switch regressions passed. Pilot transfer, recovery and repeated switches remain unqualified. |
| Optimizer interaction | Known-data paired estimator verified. No complete matched equal-component cohort. |
| Scalability | Internal condition checks passed. No full timing study. |
| Export | Verified for tested TypeScript partitions. Full retention capacity remains open. Failure records are exported separately. |
| Official collection | **Blocked** pending economy approval, backend qualification, full pilot and resolution of the partial items. |
