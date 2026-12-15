# Research data schema and export audit

[Verification](RESEARCH_VERIFICATION_RESULTS.md) · [Issues I16–I19](RESEARCH_VALIDITY_ISSUES.md) · [Metrics](RESEARCH_METRICS_AUDIT.md)

## Actual record flow

`src/research/core/storage.ts:12–27` defines a bundle with `experiment`, `matches`, `battles`, `gaGenerations`, `psoIterations`, `adaptationSnapshots` and optional `checkpoint`. `src/research/core/types.ts:159–475` defines their shapes. `src/research/runner/experimentRunner.ts:74–82,965–1004` returns `record` instead of `experiment`. `src/research/ui/ResearchWorkbench.tsx:176–249` wraps that record, accumulating rows through callbacks. Nothing in this path reads the user's campaign save for training.

| Required evidence | Stored JSON and source | Export state and limits |
|---|---|---|
| Experiment ID, design, settings | `experiment.id/config`, types:149–202, runner:965–982 | Present. Timestamp-derived ID, mutable live config in the UI. No immutable protocol version, revision or source digest. |
| Software and hardware | `engineVersion/battlefieldVersion/tacticalPolicyVersion/systemInfo` | Final runner captured 14/5/1, UA, logical core count, mode and version labels. No verified CPU model, memory, build digest or actual backend diagnostics. Checkpoint and UI export supply 1/1/1. |
| Run, seed, sequence | `runIndex`, config base seed, one schedule, battle seed | No independent run manifest, stratum or trial seed ledger. Only the selected opponent strategy ID is attached per outer row. Custom definitions stored separately. |
| Checkpoint, Epoch, match, Year | `epoch` loop index, `MatchRecord.id/yearBattleIds/yearResults` and `YearBattleRecord.id/year/evalIndex`, types:287–376 | JSON joins are possible for complete Bo5. No checkpoint observation set, evaluation index on matches or parent match ID on battles. C/D lack parents by design. |
| Controller and branch | `controllerId/branchId/controllers` | Available. Final controllers only in detailed object. Identity of training policy and validation panel not retained per trial. |
| Purpose | `battleKind` is gameplay, observation, heldout_eval or scalability, types:297 | Bo5 and both branch controls share gameplay. No purpose on match. GA/PSO training and validation only have aggregate counts and summaries. |
| Formations, tiers, resources, synergies | Both formations, IDs, class, tier, axial q,r, both budgets, AI spend, ranks | In battle JSON. CSV omits actual armies, ranks and player budget. Starting resource equivalence must be checked independently. |
| Tactical weights and decisions | `playerWeights/aiWeights`, profiles in iteration records, `memoryAfter` revisions | Actual outer weights preserved in JSON. `tacticalDecisions` and `actionSelectionTimingMs` declared but not populated. `parameterKeys` always empty. No full observation-to-policy lineage. |
| Outcome | Winner, ticks, durationMs, HP fractions, survivors, damage, sudden death, score, `complete` | Match completion only in JSON. Individual final HP and detailed events depend on trace retention. Healing and behavior need telemetry. No standard internal battle outcomes. |
| Search allowance, cost, fitness | Config budgets, battle GA/PSO/validation counts and timings, generation top candidates and particle arrays, types:206–285 | No authoritative stage charge record. GA incumbent fitness null, challenger is generation best, verdict inferred. PSO last attempt only. Missing partial evaluations, search IDs and validation reasons. |
| Adaptation | `switchBlockIndex`, switch flags, three rates, policy fields, types:378–400 | Actual rates are single outcomes. Missing controls copied, opponent array empty, old weights default. No event/censor rows or provenance for branch cases. |
| Errors, checkpoints and hardware timings | Stats and optional mutable controller/branch states, types:402–475 | No durable failure list. Checkpoints omitted in UI downloads. No per-unit sample, timer precision, warm-up or execution order log. |

## File inspection

The first [diagnostic ZIP](diagnostics/pilot.json) was generated from the reloaded runner bundle through `exportBundleZip`. The reader parsed JSON and CSV directly from this archive. The archive itself is reproducible with `AUDIT_ZIP` as described in [verification](RESEARCH_VERIFICATION_RESULTS.md). Raw archives are intentionally excluded from the paper data. Small-case CRC and field tests do not establish large-volume reliability.

| Entry | Rows | Columns | Serialization and result |
|---|---:|---:|---|
| experiment.json | 1 bundle | nested | 3,789,465 bytes. Short content hash `de7d185c282ed640` matched source and reloaded DETAILED bundle. |
| matches.csv | 28 | 19 | IDs, run, epoch, arm, branch, opponent, score and stage totals. No completion or Year array. |
| battles.csv | 100 | 36 | Purpose and seed included. HP to four decimals, times and damage to two. |
| ga_generations.csv | 32 | 23 | Scores to six decimals, validation label, counts. No finalist genomes. |
| pso_iterations.csv | 72 | 18 | Summary floats, validation and costs. No particle vectors or accepted profile. |
| adaptation_snapshots.csv | 12 | 14 | Rates to four decimals. No policy snapshots. |

[storage.ts](../../src/research/core/storage.ts) lines 190–305 escape quoted cells and assemble the ZIP. No detected duplicate IDs within these five pilot tables, width errors or mismatched values at the harness tolerance of .00501 for numeric cells. The parser supports quoted delimiters. Embedded newlines were outside the test. The repeat had zero broken match-to-Year links. CSV precision is unsuitable for exact state hashes. Uniqueness failed under C (GA observation and evaluation repeat the same generation ID, PSO 12 rows/6 IDs), and stop/resume duplicates match and battle keys. The D trace ID also omits size.

**The UI uses another construction path.** [DesignerAndRunnerViews.tsx:933–989](../../src/research/ui/DesignerAndRunnerViews.tsx#L933) rebuilds the bundle from the current dataset. [Edge output](diagnostics/browser.json) shows a real FULL_TRACE one-match three-Year IndexedDB round-trip. Stored battle rows equaled runner rows. The JSON download retained the same rows and 302 first-battle snapshots, yet replaced 14/5/1 with 1/1/1 and backend `typescript-parity`. The ZIP Blob was 86,612 bytes. ZIP serialization unconditionally removes `fullTraceResult`. The inspector can regenerate from archived inputs using the **current** simulator, without a revision match or automatic outcome comparison. This can silently change replay across versions.

## Persistence and recovery

S refers to `src/research/core/storage.ts`, W to `src/research/ui/ResearchWorkbench.tsx` and R to `src/research/runner/experimentRunner.ts`.

- IndexedDB `mnm-research-workbench` v1, stores `bundles` keyed by `experiment.id` and `custom_strategies` keyed by ID, separate from gameplay. No external database or simulation service. A clean Edge profile also opened the sprite asset store. No user account data was accessed.
- S:55–87 removes traces except FULL_TRACE. If IndexedDB cannot open, `mnm_research_bundle_*` local storage preserves only the last 400 battles and indexes the latest 20 IDs. The 401-row fixture reloaded IDs 1–400, losing 0. Quota exceptions resolved without an error. The IndexedDB writer suppresses failures without retry. This is storage loss even when ZIP serialization later succeeds.
- W:210–249 does not await periodic saves. Records are copied into state on most callbacks. S:109–129 fetches complete bundles. Full reserialization, a large single object, browser quota and concurrent copies threaten feasibility. No measured upper bound for reliable archive size. No demonstrated large ZIP truncation beyond the explicit storage and trace limits.
- R:947–955 saves only at configured run intervals. The next-run cursor can contain prior-run memory. R:984–993 persists a stopped checkpoint with a current cursor and partly advanced states. W:176–180 appends new rows to old. There is no deduplication, stage marker, atomic completion token or last committed observation hash.

## Minimum future export contract

The following schema is proposed for future implementation. A relational or partitioned file representation is sufficient.

1. **Manifest** with immutable experiment ID, protocol and schema versions, actual game tree and backend digests, rules, costs, schedule, script definitions, controller flags, optimizer parameters, all-in limits, runtime and hardware, start/end time, timer resolution, random derivation version, file counts and checksums.
2. **Run and checkpoint** keyed by experiment, design, sequence, replicate, checkpoint and controller. Record pre-state digest, block, switch origin, observation commit digest and independent-run seed. Keep full versioned state for exact recovery with record offsets.
3. **Case and match** with a shared case key across controllers and branches, unique match instance, purpose, evaluation ordinal, seed, completion and interruption status, score and reached Years. Separate observation, primary held-out, frozen evaluation, previous-history evaluation and scalability. No imputed controls.
4. **Year** keyed to match or isolated case, including size, public information horizon, sealed opponent commitment, both legal armies, resources, profiles and controllers, per-purpose seeds, raw result and pre-/post-sudden-death health snapshots.
5. **Search and trial** with parent Year, stage, generation or iteration, candidate ID, scenario category, panel and partition, both controllers, side, reference, phase, seed, outcome, component scores, cost, cache provenance, timing and explicit promotion status. Separate GA training, PSO training and validation, including archive and context work. Link particle dimensions and accepted profiles.
6. **Timing and integrity** with sampled unit decision intervals, warm-up flag, order, failures and counts. Atomic partitions, stable unique keys and row counts must reconcile from trial through run. Include a machine-readable dictionary and analysis code.

An analyst can reconstruct a small completed gameplay scoreboard or canonical roster counts from existing JSON. They cannot recover the missing held-out matches, rebuild controller knowledge through undocumented trials, reproduce timing or infer the specified branch effects from this archive alone.
