# Optimization systems

GA searches for deployments. PSO adjusts per-class tactical weights for a fixed deployment. Both call `runBattleSimulation` and [scoreBattleForTeam](../../src/game/engine/fitness.ts). Fitness is based on the recorded result and its pre-drain snapshot when a battle goes to Sudden Death. Campaign workers run the WebAssembly implementations.

## Campaign handoff

[The campaign adapter](../../src/game/campaign/combinedSearch.ts) takes one snapshot of the shared incumbent and controller settings. GA receives fixed weights for each side and prior observations. The player's current formation first enters the optimizer pipeline when the unified swarm receives both formations. PSO searches once using this deployment and selects relevant history by battlefield similarity. A change to the battle profile requires accepted matchup or migration validation. Broader tactical promotion affects future searches.

The battle report identifies the tactical revision used for GA trials and whether PSO changed the profile for battle. GA fitness and win rates always describe the original search. Both search APIs remain independently callable. [The cooperation study](../research/GA_PSO_COOPERATION.md) evaluates a separate finalist review.

## Genetic Algorithm

The [C++ GA](../../framework/src/magic_machines/genetic_search.cpp) runs in the browser framework. The [TypeScript reference](../../src/game/engine/ga.ts) follows the same seeded schedule. The GA owns Machine composition, tier investment and deployment. Both sides use fixed tactical profiles throughout a search. Win rate ranks candidates first, with existing combat fitness breaking ties.

The [opponent archive](../../framework/src/magic_machines/opponent_archive.cpp) constructs a legal panel from prior observations and synthetic armies. A change in recent composition reduces the influence of predictions. Repetition increases it. Compatible archive entries compete on the same current panel as fresh deployments. Historical scores only inform which entries to try.

In a full search the first four screens estimate simulation throughput. Difficulty sets search ceilings. Screening, refinement and final comparison share opponent and seed prefixes. A cutoff returns the best fully scored candidate from the deepest available stage. Only a complete finalist round advances the generation counter. [GA measurements](../research/GA_EFFICACY.md) distinguish class counts from full deployment diversity.

## Particle Swarm Optimization

[Shared PSO](../../src/game/engine/optimization/sharedPso.ts) owns the single swarm, paired validation and selection of match and campaign profiles. [Tactical profiles](../../src/game/engine/optimization/tacticalProfile.ts) map each deployed class to its search dimensions and convert bounded vectors to gameplay weights. The cache distinguishes the candidate, reference, scenario, seed and army role. The [particle update kernel](../../src/game/engine/optimization/particleSwarm.ts) supplies the bounded ring update.

[GA search settings](../../src/game/engine/optimization/shared.ts) define deployment-search resources and power the Codex GA table. The shared swarm owns its separate budget. Wall-clock deadlines can shorten a run on a busy machine. The seeded optimizer tests check equivalence under deterministic limits.

H.I.M. sees selected formations and progress summaries, along with real combat observations. Historical memory, condition scoring and quote choice live under [narrative/](../../src/game/engine/narrative/). They do not mutate optimizer scoring. See the [narrative engine notes](../HIM_NARRATIVE_ENGINE.md).
