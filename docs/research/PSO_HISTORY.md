# PSO benchmark archive

The final comparison before removal of the faction-specific optimizer ran from commit `965fe6202ba43926806ecabb201630ed4fbe0650`. Both commands completed successfully.

| Command at the archived commit | Raw output |
| --- | --- |
| `npm run --silent benchmark:shared-pso` | [Paired optimizer comparisons](pso-before-cleanup.json) |
| `npm run --silent benchmark:combat` | [Combat and optimizer baseline](pso-before-cleanup-combat.json) |

The paired data includes the historical timing and evaluation comparisons, search diagnostics, seeds, profiles, and held-out results. The combat baseline records all 16 trace hashes. An [earlier six-workload measurement](../architecture/SHARED_TACTICAL_INTELLIGENCE.md#historical-comparison) is preserved alongside the shared optimizer documentation. Timed results depend on host load.

Git history at the archived commit contains the historical implementation and runner. The current benchmark executes only the shared search and uses a fixed profile as its held-out control.

## Cleanup inventory

| Area | Files |
| --- | --- |
| Deleted engine | `src/game/engine/pso.ts` |
| Search and result contract | `sharedPso.ts`, `tacticalProfile.ts`, `optimization/shared.ts`, `engine/types.ts` |
| Campaign and migration | `GameApp.tsx`, `campaign/progression.ts`, `campaign/useEpochIntelligence.ts`, `engine/persistence.ts` |
| Strategic evaluation | `epochValidation.ts`, `intelligenceEvaluation.ts`, `intelligencePolicy.ts`, `intelligenceTypes.ts` |
| H.I.M. and interface | `explainer.ts`, narrative `BattleObservationAnalyzer.ts` and `types.ts`, `BattleReportTechnical.tsx`, `EpochSummaryScreen.tsx`, `Modals.tsx`, `OptimizationPanel.tsx`, `PlanningPanel.tsx`, `ResultPanel.tsx`, `game.css` |
| Codex | `codexData.ts`, `AlgorithmGuide.tsx`, `MechanicsTab.tsx` |
| Benchmarks | `scripts/rebalance_bench.ts`, `tools/benchmarks/balance.ts`, `combat.ts`, `intelligence.ts`, `sharedPso.ts`, `tacticalControllers.ts` |
| Regression updates | `progression.test.ts`, `battlefield.test.ts`, `himNarrativeEngine.test.ts`, `intelligence.test.ts`, `sharedPso.test.ts`, `simulator.vanish.test.ts`, `telemetryMvp.test.ts` |
| Documentation | `CPP_MIGRATION.md`, `HIM_INTELLIGENCE.md`, `OPTIMIZATION_SYSTEMS.md`, `SHARED_TACTICAL_INTELLIGENCE.md`, `STATE_AND_PERSISTENCE.md`, `TESTING_GUIDE.md` |

The retained adapters read old save fields and normalize old H.I.M. report records. Historical balance and combat replay support uses the recorded effective weights. Shared search accepts compatible old profiles as migration candidates. The particle update kernel and the worker lifecycle are unchanged.
