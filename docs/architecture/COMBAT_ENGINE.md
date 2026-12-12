# Combat engine

`runBattleSimulation` in [simulator.ts](../../src/game/engine/simulator.ts) is the entry for campaign battles, archival replay, GA, PSO and Training Grounds. It accepts formations, class tactical profiles, a seed, Overclock status and explicit recording flags. The public simulation options and result fields remain compatible with existing callers.

## Execution and ownership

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

Mage starts with 2 of 6 Mana before Training Grounds overrides. In rules 13, Knights advance and attack by default. A Knight can temporarily redirect to a visible threat to an Archer or Mage when it can reach melee in two ordinary steps. One hit before taunt, it can take a single step that improves coverage while preserving a credible incoming attack. The Knight resumes frontline engagement when the threat ends or the response is no longer useful. Hostile taunts and ordinary movement and attack restrictions still apply. Hidden enemies can block an attempted step at execution without influencing the planned route.

The Tier III Knight super applies its personal shield and can raise one eligible ally's shield to 20% of the caster's maximum HP within five hexes. The simulator ranks eligible allies by effective HP percentage, current HP, and unit ID. A target pulse plays at resolution. Reflection on a recipient's existing self-shield retains its own timer and absorption attribution. Rules 10, 11, and 12 remain available for historical comparisons. [Rules 12 measurements](BALANCE_RULES_12.md)

Run the [deterministic benchmark](../development/TESTING_GUIDE.md#compare-seeded-combat) when touching tick order, target filters, damage, balance definitions, recording or RNG calls.
