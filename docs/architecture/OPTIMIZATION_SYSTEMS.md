# Optimization systems

GA searches for deployments. PSO adjusts per-class tactical weights for a fixed deployment. Both call `runBattleSimulation` and [scoreBattleForTeam](../../src/game/engine/fitness.ts). Fitness is based on the recorded result and its pre-drain snapshot when a battle goes to Sudden Death. The worker runs when supported. The asynchronous fallback loads the same implementations on demand.

## Genetic Algorithm

[GA](../../src/game/engine/ga.ts) owns the population, seed schedule, progressive evaluation, ranking, parent selection, deadlines and result. [Formation operators](../../src/game/engine/optimization/formationOperators.ts) seed, repair, cross and mutate deployments under the board and Valor rules. The [opponent archive](../../src/game/engine/optimization/opponentArchive.ts) chooses history using compatibility versions, adds synthetic opponents, and calculates category weights. The shared comparison and formation identity preserve canonical position order.

## Particle Swarm Optimization

[PSO](../../src/game/engine/pso.ts) owns particle state, iteration, velocity, validation and decisions about battle and campaign weights. [Tactical profiles](../../src/game/engine/optimization/tacticalProfile.ts) map a deployed class to its search dimensions and convert bounded vectors to gameplay weights. The evaluation cache computes matchup data once per side and uses the vector key and validation seed set to select entries.

[Shared tuning](../../src/game/engine/optimization/shared.ts) defines difficulty parameters for the optimizers and the Codex. Keep fitness objectives, budgets, deadlines, search dimensions and candidate order stable during structural changes. Wall-clock deadlines can shorten a run on a busy machine. Compare completed samples and use the fixed-clock regression in `simulator.vanish.test.ts` for seeded equivalence.

H.I.M. sees selected formations and progress summaries, along with real combat observations. Historical memory, condition scoring and quote choice live under [narrative/](../../src/game/engine/narrative/). They do not mutate optimizer scoring. See the [narrative engine notes](../HIM_NARRATIVE_ENGINE.md).
