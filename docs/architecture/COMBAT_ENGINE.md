# Combat engine

[CombatBattle](../../framework/src/magic_machines/combat.cpp) executes campaign combat, replay, GA and PSO trials, and Training Grounds. Browser callers use the [WebAssembly adapter](../../src/game/engine/framework/combat.ts) or its worker. The [TypeScript simulator](../../src/game/engine/simulator.ts) remains a parity reference. It accepts formations, class tactical profiles, a seed, Overclock status and explicit recording flags. The public simulation options and result fields remain compatible with existing callers.

## Execution and ownership

The following reference modules describe the tick contract checked against C++. See [the migration audit](CPP_MIGRATION.md) for implementation ownership.

1. [Unit setup](../../src/game/engine/combat/units.ts) creates unit state from class and tier definitions, rejects duplicate IDs or occupied cells, keeps stable unit order, and applies optional demonstration overrides. Rank calculation uses the same contributors and thresholds as the UI.
2. Each tick advances the clock and ages visual effects. Sudden Death takes its own branch. During normal combat, the simulator records active status time, advances queued retaliation projectiles, applies Overclock, and updates timers before the unit action phase.
3. Unit actions use effective movement and attack timing, target scoring, path reachability, and cast locks. [Pathfinding](../../src/game/engine/combat/pathfinding.ts) owns the board index and reusable synchronous search buffers. It keeps the existing neighbor and tie-break order and returns coordinate data rather than exposing those buffers to callers.
4. [Damage math](../../src/game/engine/combat/damage.ts) supplies basic attack predictions, attack speed, critical chance, defense and shield math. The simulator still applies combat side effects in order, including energy, shields, retaliation, statuses, kills, and class-specific effects.
5. [Recording](../../src/game/engine/combat/recording.ts) produces logs, visual event records, snapshots, pre-drain fitness snapshots and final telemetry. Events and snapshots describe already resolved combat. Presentation can draw extra terminal frames without advancing the simulation.

`classes.ts` owns mechanical numbers and tier scaling, `casting.ts` owns cast windows, `hex.ts` owns geometry and `rng.ts` owns seed generation. `COMBAT_RULES_VERSION` and `BATTLEFIELD_CONFIG.version` govern replay compatibility. Structural extractions keep these versions. A future rule change should explicitly evaluate replay and legacy-save implications before changing either version.

From rules version 11, two eligible units activate Rank 2. Rank 3 needs three or more eligible units with both eligible classes represented. Duplicates contribute to the count. Army preparation, combat and scouting read the same rank calculation. The old mechanical values and count-only rank rule are available through the synchronous original benchmark profile.

| Rule | Version 10 | Version 11 |
| --- | --- | --- |
| Barbarian Mana | 5 | 6 |
| Barbarian Frenzy ATK, Tier I / II–III | +20% / +30% | +15% / +25% |
| Barbarian Frenzy attack speed, Tier I / II–III | +75% / +100% | +50% / +75% |
| Barbarian Frenzy movement, Tier I / II–III | +25% / +50% | +25% / +40% |
| Barbarian healing per third basic attack | 5% max HP | 4% max HP |
| Barbarian Tier III Cleave | 42 raw damage, 1.5 s stun | 38 raw damage, 1 s stun |
| Assassin Tier I ATK, critical chance, Mana | 16, 25%, 4 | 15, 20%, 5 |
| Assassin kill-triggered Vanish, Tier I / II–III | 1 s / 2 s | 1 s / 1.5 s |
| Shadow Slash missing-HP coefficient | 30% | 20% |
| Knight taunt trigger and Tier II–III radius | Every 7 qualifying hits, 2 hexes | Every 5 qualifying hits, 3 hexes |
| Archer Tier I ATK and attacks per ramp stack | 10 ATK, 3 attacks | 11 ATK, 2 attacks |
| Mage Mana | 7 | 6 |

The simulator uses the same tables for Humanity and Machines. In rules 12, opening Vanish lasts up to 2 s at Tier I and 2.5 s at higher tiers. It ends after the first resolved basic or Super hit, including a fully absorbed hit. Damage resolution can award fresh kill invisibility before the opening timer clears. Tier III resolves its reserved clone strikes as a batch and grants one kill refund and one Vanish activation.

Mage starts with 2 of 6 Mana before Training Grounds overrides. Combat controller and balance rules are specified independently. Both controllers resolve the same attacks, casts, passives, visibility, status effects, movement limits, and Sudden Death.

The Tier III Knight super applies its personal shield and can raise one eligible ally's shield to 20% of the caster's maximum HP within five hexes. The simulator ranks eligible allies by effective HP percentage, current HP, and unit ID. A target pulse plays at resolution. Reflection on a recipient's existing self-shield retains its own timer and absorption attribution. Rules 10, 11, and 12 remain available for historical comparisons. [Rules 12 measurements](BALANCE_RULES_12.md)

Run the [deterministic benchmark](../development/TESTING_GUIDE.md#compare-seeded-combat) when touching tick order, target filters, damage, balance definitions, recording or RNG calls.

## Combat controllers

The campaign selects formations with GA, then runs one faction-independent PSO swarm. The simulator receives both formations, the effective profiles, and the controller for each side. A battle can apply the same class profile to both sides or use fixed control for an opted-out army. The fixed controller obeys hostile taunts, picks the closest reachable visible opponent with stable ID ties, advances to attack range, and uses useful ready supers under fixed eligibility rules. [Shared tactical intelligence](SHARED_TACTICAL_INTELLIGENCE.md)

Campaign preparation rejects an illegal GA result. A worker failure reports an error and returns to planning. An initial-only swarm retains the incumbent. After a complete updated round, an independently validated challenger may apply to the match. Persistent promotion requires the broader validation panel.

The advanced controller scores local assistance against ordinary engagement. Knights can intercept in up to two steps or improve taunt coverage in one legal step when a credible hit can trigger it. Barbarians and Assassins can engage nearby threats using their existing attacks. Archers and Mages provide supporting fire from range, or step into range without moving adjacent to a melee enemy. Urgency, ally health, expected contribution, time to engage, a lost ready attack, existing allied coverage, and brief commitment affect the comparison. Target selection and movement use observable threats, and actual occupancy is checked during execution. The chosen intent expires when it stops being useful. Passing `recordTacticalDecisions` records the assistance scores and selected intents without consuming RNG.

Knight protection uses `w_allyProtection`. The other four classes use `w_assistance`. Existing parameters still determine contextual target choice, ranged spacing, and whether to use or hold a super. Tactical profile schema 3 preserves schema-2 values and supplies a neutral 0.50 assistance preference. Tactical policy version 1 is stored separately from the combat rules. Same-rules replays without policy metadata select the historical controller, and the replay guard continues to reject incompatible balance or battlefield versions.

### Headless research configurations

| Method | Formation selection | Combat controller |
| --- | --- | --- |
| Rule-based | Declared fixed roster, upgrades and placements | Fixed |
| GA only | GA evaluates its candidates with the fixed controller | Fixed |
| PSO only | Exactly the rule-based formation and resource investment | Advanced with PSO-selected preferences |
| GA–PSO | Reuse the matched GA-only formation, then tune the profile | Advanced with PSO-selected preferences |

The [versioned experiment](../research/FRAMEWORK_EVALUATION.md) uses a balanced formation recipe up to capacity, with a seeded placement and upgrade schedule. Humanity uses basic control in the attribution panel. The campaign and learning runs apply the advanced profile to both armies.
