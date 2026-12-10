# Combat engine

`runBattleSimulation` in [simulator.ts](../../src/game/engine/simulator.ts) is the entry for campaign battles, archival replay, GA, PSO and Training Grounds. It accepts formations, class tactical profiles, a seed, Overclock status and explicit recording flags. The public simulation options and result fields remain compatible with existing callers.

## Execution and ownership

1. [Unit setup](../../src/game/engine/combat/units.ts) creates unit state from class and tier definitions, rejects duplicate IDs or occupied cells, keeps stable unit order, and applies optional demonstration overrides. Rank calculation uses the same contributors and thresholds as the UI.
2. Each tick advances the clock and ages visual effects. Sudden Death takes its own branch. During normal combat, the simulator records active status time, advances queued retaliation projectiles, applies Overclock, and updates timers before the unit action phase.
3. Unit actions use effective movement and attack timing, target scoring, path reachability, and cast locks. [Pathfinding](../../src/game/engine/combat/pathfinding.ts) owns the board index and reusable synchronous search buffers. It keeps the existing neighbor and tie-break order and returns coordinate data rather than exposing those buffers to callers.
4. [Damage math](../../src/game/engine/combat/damage.ts) supplies basic attack predictions, attack speed, critical chance, defense and shield math. The simulator still applies combat side effects in order, including energy, shields, retaliation, statuses, kills, and class-specific effects.
5. [Recording](../../src/game/engine/combat/recording.ts) produces logs, visual event records, snapshots, pre-drain fitness snapshots and final telemetry. Events and snapshots describe already resolved combat. Presentation can draw extra terminal frames without advancing the simulation.

`classes.ts` owns mechanical numbers and tier scaling, `casting.ts` owns cast windows, `hex.ts` owns geometry and `rng.ts` owns seed generation. `COMBAT_RULES_VERSION` and `BATTLEFIELD_CONFIG.version` govern replay compatibility. Structural extractions keep these versions. A future rule change should explicitly evaluate replay and legacy-save implications before changing either version.

Run the [deterministic benchmark](../development/TESTING_GUIDE.md#compare-seeded-combat) when touching tick order, target filters, damage, balance definitions, recording or RNG calls.
