# How the Machines learn

The game uses two search methods for two different decisions:

- The **Genetic Algorithm (GA)** chooses the Machines' unit classes, hexes, and Valor upgrades.
- **Particle Swarm Optimization (PSO)** tunes tactical preferences for units in the next battle.

Both methods evaluate candidates by running the normal battle simulator with fixed seeds. Search battles do not record playback snapshots or combat logs. The actual match is simulated afterward with recording enabled.

## Preparation flow

At the start of a year, `src/App.tsx` runs the GA using the Army Space and Valor limits, campaign history, difficulty, and the saved AI profile. The GA uses completed historical player formations and synthetic formations; it does not receive the current player formation. It returns one legal AI formation, which is locked before behavior tuning begins.

On Normal and Hard, PSO tunes AI behavior against the locked formations. If **Auto-tune Player** is enabled, a second swarm then tunes the player's behavior against the selected AI profile. Easy skips the search and uses role defaults for AI behavior. The actual battle and its year log follow. Workers run the searches where supported; the worker and direct-call paths share the same engine functions.

The campaign stores separate player and AI profiles. A profile selected for one battle does not become the saved campaign profile automatically. Campaign profile replacement is reserved for campaign archive validation, which is not currently implemented; therefore the existing campaign profile remains the incumbent.

## Shared battle fitness

The GA and PSO use `scoreBattleForTeam` in `src/engine/fitness.ts`. It returns the actual simulator winner plus three margins:

```text
F = W + 0.15 × M_HP + 0.10 × M_SURVIVAL + 0.05 × M_UNITS

M_HP       = allied remaining HP / allied initial HP
           − enemy remaining HP / enemy initial HP
M_SURVIVAL = (allied highest remaining unit HP − enemy highest remaining unit HP)
           / max(1, either side's highest initial unit HP)
M_UNITS    = allied surviving fraction − enemy surviving fraction
W          = 1 for a win, otherwise 0
```

Each margin is clamped to `[-1, 1]`. HP is actual unit HP; shields are not included. A unit that has died has zero remaining HP. The simulator captures these metrics at the end of normal combat, or immediately before the first Sudden Death drain tick. The winner indicator still comes from the simulator's actual final outcome, including its existing Sudden Death and simultaneous-elimination rules. There is no speed bonus.

When candidates were evaluated on the same opponents and seeds, search ranking uses win rate first and this fitness second. Fitness is a comparison aid; it is not a probability or a display score.

## Genetic Algorithm

### Legal formation and repair

A candidate contains each Machine's class, tier, and axial hex. `repairFormation` limits the count to Army Space and the 21 legal hexes. It reserves valid positions before moving invalid or duplicate entries to the nearest free Machine hex. Ties use row proximity and then coordinates. Repair fills missing spaces and downgrades tiers until the Valor cost fits. Repaired units are sorted into a stable order and assigned stable IDs.

Repair attempts to retain inherited units and their tiers. When it must fill a space, it sometimes chooses a class sharing a synergy tag with the preceding unit and otherwise chooses randomly. If Valor is over budget, it lowers the least expensive available upgrade first.

### Synergy-aware starting population

The five tags used by the game are:

| Tag | Classes |
| --- | --- |
| Vanguard | Knight, Barbarian |
| Dominion | Knight, Mage |
| Skirmisher | Barbarian, Assassin |
| Precision | Assassin, Archer |
| Artillery | Archer, Mage |

The initial population aims for 35% synergy-focused formations, 25% tactical templates, 20% successful historical AI formations, and the remaining slots random. The six template cores are Fortress (Knight/Knight/Barbarian), Crowd Control (Knight/Mage/Mage), Execution (Barbarian/Assassin/Archer), Ranged Offense (Archer/Archer/Mage), Balanced (Knight/Barbarian/Archer/Mage), and Full Diversity (one of each class). Cores are extended to the current Army Space and repaired to the current Valor budget. Synergies are not directly added to fitness; their in-game effects are evaluated by the simulator.

Templates use deployment depth and lane position. Tanks prefer the front column, Assassins and Mages the middle column, and Archers the back column. Variants place units around the center, on the upper or lower flank, or spread across lanes. Historical elite warm starts require a win on the current battlefield under the current combat rules and a formation that fits the current Army Space and Valor caps.

### Historical opponent archive

The GA builds a bounded opponent set of up to 3 formations on Easy, 6 on Normal, and 10 on Hard. It starts with these category weights and reassigns the total weight across categories that have examples:

| Category | Weight |
| --- | ---: |
| Recent player formations from this Epoch | 45% |
| Difficult historical player formations (player wins) | 20% |
| Historically diverse class compositions | 20% |
| Synthetic legal sparring formations | 15% |

Repeated formations are deduplicated across categories. A formation must have coordinates on the current battlefield and fit the current Army Space and Valor caps. Recent and diverse archives can supply successfully remapped formations as sparring opponents. The difficult-opponent category ranks historical wins only if the recorded battlefield and combat rules versions both match. Recorded tactical profiles and Year 5 Overclock settings are used for each newly simulated trial. The current uncommitted formation stays outside this archive.

### Breeding and mutation

Each generation uses three evaluation stages, with all candidates inside a stage sharing its opponent and seed schedule:

| Stage | Candidates | Opponents | Seeds per opponent |
| --- | --- | --- | --- |
| Screen | Entire population | Up to 2 | 1 |
| Refine | Top 4 Easy / 8 Normal / 12 Hard | Up to 4 | 1 Easy / 2 Normal and Hard |
| Finalists | Top 2 Easy / 3 Normal / 4 Hard | Entire archive | Difficulty seed count (2 Easy, 2 Normal, 3 Hard) |

For each completed generation, the final-stage best is retained and the two finalists are carried as elites. Parents are selected from the refinement ranking by a three-entry tournament. If a later stage runs out of time, partial scores are not ranked against completed scores; the search returns the best formation from the last fully completed finalist generation. If no full generation completes, it returns the first legal initialized formation.

With 75% probability, two parents cross over. The crossover type is selected as follows:

| Crossover | Probability | How it combines parents |
| --- | ---: | --- |
| Front/back spatial split | 40% | Split the three deployment columns at one of the two depth boundaries |
| Upper/lower spatial split | 25% | Combine opposite sides of the center row |
| Synergy group | 25% | Takes one tag group from a parent and the complement from the other |
| Array prefix | 10% | Uses a prefix from one parent and the remaining units from the other |

With 70% probability, a child receives one mutation:

| Mutation | Probability |
| --- | ---: |
| Move one unit to a free hex | 20% |
| Swap two units' hexes | 15% |
| Replace one unit's class | 15% |
| Transfer an upgrade tier between units | 15% |
| Complete a missing two-unit synergy breakpoint | 15% |
| Move one unit locally as a group-placement operation | 10% |
| Change one unit's tier | 10% |

Repair runs after crossover and mutation. Some operators may be unable to make a useful change for a particular formation; in that case, repair still returns a legal candidate.

### GA fitness, caching, and runtime

The GA evaluates the candidate against the weighted opponent archive, averages its fixed seeds per opponent, then normalizes by the archive weights used for that stage. Candidates are ordered by weighted win rate, then shared fitness. There is no scripted reward for any unit class, synergy count, or quick victory.

The per-trial cache key includes the canonical AI formation, opponent formation, both behavior profiles, seed, Overclock state, battlefield version, and combat rules version. The cache stores compact fitness and win outcomes for reuse across generations and evaluation stages. It is bounded to 12,000 entries.

| Difficulty | Population | Planned generations | GA time budget | PSO |
| --- | ---: | ---: | ---: | --- |
| Easy | 10 | 4 | 2 seconds | Off |
| Normal | 20 | 10 | 3 seconds | 5 iterations |
| Hard | 28 | 14 | 4.8 seconds | 8 iterations |

Deadlines are checked between battle simulations. A single synchronous battle simulation can finish after the target deadline. `battlesSimulated` counts actual engine executions; `evaluationRequests` counts requested trials including cache hits; `uniqueFormationsEvaluated` counts distinct formations fully evaluated at any stage. The legacy `candidateCount` telemetry is the number of finalist picks accumulated across completed generations, used with class and tier appearances in the balance report.

## Particle Swarm Optimization

### Parameters and what they control

There is one shared particle swarm for each tuned side, not a separate swarm per class. A swarm has three dimensions per class deployed by that side, up to 15 dimensions. Weights for classes not deployed remain preserved in the profile.

| Class | Parameter | Meaning in the simulator |
| --- | --- | --- |
| Knight | `w_allyProtection` | Influence of nearby allies threatened by the target |
|  | `w_engagement` | Influence of favoring nearer targets |
|  | `p_shield` | Selectivity threshold for Aegis Barrier |
| Barbarian | `w_cluster` | Influence of nearby enemy clustering |
|  | `w_nearest` | Influence of favoring nearer targets |
|  | `p_cleave` | Selectivity threshold for Seismic Cleave |
| Assassin | `w_execute` | Influence of estimated kill probability in targeting and Tier 3 cast evaluation |
|  | `w_backline` | Influence of ranged/backline target preference |
|  | `p_shadowSlash` | Selectivity threshold for Shadow Slash |
| Archer | `w_effectiveDamage` | Influence of expected useful damage after target durability |
|  | `d_kite` | Preferred legal distance when moving to maintain range |
|  | `p_volley` | Selectivity threshold for Tri-Piercing Volley |
| Mage | `w_splash` | Influence of legal directional splash opportunity |
|  | `d_kite` | Preferred legal distance when moving to maintain range |
|  | `p_freeze` | Selectivity threshold for Glacial Nova |

All parameter values are clamped to `[0,1]`, with role defaults at `0.5`. Target scoring blends these preferences with fixed nonzero baseline features. It retains deterministic tie-breaking and the simulator's reachability, taunt, visibility, damage, crit, and ability rules. Mage splash uses the engine's actual directional mask. These are tactical preferences, not extra unit stats or changes to the unit codex.

Both opening and kill-triggered Vanish lower the weight of distance in an Assassin's target scoring. During the opening window, the Assassin can choose beyond the nearest target even before its first attack. Reachable backline targets are evaluated using `w_execute` and `w_backline`. Occupied hexes still block paths. The planning preview uses the same selection rules on the initial board. Direct-target selection excludes invisible Assassins, and area effects can hit them.

Super utility uses lightweight estimates from the current simulator state. It evaluates shield need and nearby danger for Knight, damage and collision opportunities for Barbarian, legal damage and kill opportunities for Assassin, volley hits and Tier 3 Overdrive value for Archer, and cluster damage and control for Mage. A class-specific `p_*` value sets a normalized selectivity threshold. Mana requirements, cast legality and the bounded wait apply.

Tier 3 Shadow Slash evaluates the clones with legal reserved landings. It estimates HP damage and execution probability after DEF, shields, remaining HP and Precision, and values damage to ranged targets through `w_backline`. `p_shadowSlash` controls how much better the cast must score than an available basic attack. Every cast selects the furthest eligible enemies and relocates to the clone that removed the most HP. GA formation fitness uses the simulated outcome, including real synergy effects. GA and PSO trial caches include the combat rules version, so the new Shadow Slash uses fresh evaluations.

### Swarm setup and updates

| Setting | Normal | Hard |
| --- | ---: | ---: |
| Particles | 8 | 12 |
| Maximum iterations | 5 | 8 |
| Training seeds per particle | 3 | 4 |
| Validation seeds per distinct profile | 12 | 20 |
| Time budget per tuned side | 1 second | 2 seconds |
| Inertia | 0.9 down to 0.4 | 0.9 down to 0.4 |
| Cognitive/social coefficients | 1.5 / 1.5 | 1.5 / 1.5 |
| Velocity bounds | `[-0.2, 0.2]` | `[-0.2, 0.2]` |
| Position bounds | `[0,1]` | `[0,1]` |
| Neighborhood | Ring of self and adjacent particles | Ring of self and adjacent particles |

Normal initialization uses the saved incumbent, role default, three incumbent perturbations, one alternative tactical profile, and two random profiles. Hard uses the same incumbent and default, four perturbations, three alternatives, and three random profiles. Search training seeds are common to all compared particles. The validation seed set is disjoint from training and shared by the default, incumbent, and challenger profiles.

On migration, saved tactical profiles become warm-start candidates on the new board. The game clears old validation telemetry. New PSO trials and held-out validation use the current geometry, with the battlefield and combat rules versions in the evaluation cache key.

Each iteration updates personal bests and ring-neighborhood bests using win rate first and shared fitness second. The inertia decreases linearly. PSO checks the training deadline between battles and reserves 30% of each side's budget for validation. A synchronous battle can still run past a deadline.

### Matched validation and profile persistence

PSO validates at most three distinct profiles on the same held-out battle seeds: role default, saved incumbent, and best search challenger. It keeps the incumbent unless the challenger has at least as many wins and improves mean fitness by more than `0.01`. For the battle profile, the validated default, incumbent, and challenger are compared by win rate and then fitness. If validation is incomplete, the incumbent is used. Duplicate profiles are validated once.

Battle and campaign profiles have different purposes. The chosen battle profile is used for the imminent match; it does not automatically replace the campaign profile. Campaign profiles remain unchanged because the separate, diverse campaign-archive validation proposed in the improvement plan is not implemented yet. This avoids treating one matchup's result as general learning.

AI tuning runs before optional player tuning. Easy skips both swarms and uses default AI weights; if player auto-tuning is disabled, the saved player profile is kept. The app saves campaign weights only when campaign validation is marked complete.

## Difficulty and runtime boundaries

Difficulty changes search effort and the sophistication of the search, not unit attributes. The game keeps the existing sequential preparation: GA selects one formation, AI PSO tunes that matchup, optional player PSO tunes against it, then the recorded battle runs. There is no GA shortlist re-optimization or nested GA/PSO loop.

The GA targets 2/3/4.8 seconds on Easy/Normal/Hard. Each tuned PSO side targets 1/2 seconds on Normal/Hard. These are wall-clock budgets, not guarantees; the deadline is checked between whole simulator calls, so device speed and one in-progress simulation affect elapsed time. Search simulations use no snapshots or logs to reduce allocations.

## Relevant code

- `src/engine/ga.ts` — GA population, archive, breeding, progressive evaluation, repair, and trial cache.
- `src/engine/fitness.ts` — shared Sudden Death-aware outcome score.
- `src/engine/pso.ts` — class-specific dimensions, swarm updates, matched validation, and budgets.
- `src/engine/simulator.ts` — target priorities, ability utilities, battle rules, and fitness snapshots.
- `src/engine/classes.ts` — unit definitions, synergies, defaults, and profile migration.
- `src/engine/persistence.ts` — profile migration and saved campaign data.
- `src/App.tsx` — optimizer ordering, history recording, and campaign profile persistence.
- `src/workers/ai.worker.ts` and `src/engine/aiWorkerClient.ts` — worker execution and progress transport.
