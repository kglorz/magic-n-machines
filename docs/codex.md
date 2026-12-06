# Epoch Unit Codex

This file documents the unit rules currently implemented in the game engine. Unit shapes and display scales are unchanged. Player names are the familiar unit names; robot names use the names requested for the Machines.

## Global combat rules

- Humanity deploys in columns 0–2 of the 7-row × 9-column battlefield. H.I.M. deploys in columns 6–8. Once combat starts, movement and abilities can use all 63 hexes.
- Each unit uses 1 Army Space and has exactly two synergy tags. Duplicate units count separately.
- Combat runs for 30 seconds at 50 ms per simulation tick (600 ticks). If both teams still have units, combat enters sudden death.
- At 30 seconds, units stop moving, attacking, casting, healing, gaining Mana, and triggering passives. Every following 50 ms, each living unit loses 1 actual HP. This ignores DEF and shields. The last team with a survivor wins. If both teams lose their last units on the same tick, the existing player-win tie rule applies.
- Every unit starts with 0 Mana. Basic attacks normally grant 1 Mana and kills normally grant 1 Mana. Vanguard is the only synergy that grants Mana from damage taken. Year 5 Overclock grants all living units 1 Mana every 2 seconds during normal combat.
- Critical hits deal 1.5x raw damage, rounded upward. DEF is flat damage reduction; damage cannot be reduced below 1. Super attacks use an attack action.
- Shield absorption is not actual HP loss. Healing is capped at maximum HP. Battle-only counters, buffs, and stacks reset for the next battle.
- The internal state still calls Mana `energy` for compatibility; all player-facing labels say Mana.

## Tiers

Tier 2 enhances a unit's passive. Tier 3 enhances its Super. HP, ATK, and DEF are calculated from the Tier 1 values using unrounded base stats, then rounded to the nearest integer.

| Tier | Player label | Total Valor invested | Cost to reach tier | Stat multiplier | Passive | Super |
| --- | --- | ---: | ---: | ---: | --- | --- |
| T1 | Novice | 0 | 0 | 100% | Base | Base |
| T2 | Veteran | 2 | 2 | 110% of T1 | Enhanced | Base |
| T3 | Master | 5 | 3 more | 132% of T1 (120% of T2) | Enhanced | Enhanced |

Attack speed, movement speed, range, critical chance, and Mana cost do not scale with tier.

## Synergies

Count each team's deployed units at battle start. Only units that carry a tag receive that tag's bonus. One matching unit does not activate a synergy. Three or more matching units use the 3+ bonus; it replaces the 2-unit bonus. Synergy strength remains fixed for the rest of the battle even if units die.

| Tag | Classes | 2 units | 3 or more units |
| --- | --- | --- | --- |
| Vanguard | Knight, Barbarian | Gain 1 Mana per 10 actual HP lost | Gain 1 Mana per 8 actual HP lost |
| Dominion | Knight, Mage | Outgoing hard CC lasts 15% longer | Outgoing hard CC lasts 25% longer |
| Skirmisher | Barbarian, Assassin | +10% movement speed | +20% movement speed |
| Precision | Assassin, Archer | +5 percentage points critical chance | +10 percentage points critical chance |
| Artillery | Archer, Mage | +5% attack speed | +10% attack speed |

Vanguard carries partial HP loss toward the next Mana pip. Shield absorption does not count. Dominion extends outgoing taunts and freezes only; it does not extend damage-over-time, shield duration, frost-field lifetime, or slow strength. Hard CC is capped at 2.5 seconds after the bonus and rounded to the nearest 50 ms tick. Precision adds percentage points rather than multiplying the base chance. Artillery modifies base attack speed before other attack-speed bonuses.

## Unit stats

Stats below are the unit's base stats at each tier, before synergy bonuses or temporary effects. AS means attacks per second; MS means hexes per second; Range is in hexes. Critical chance and Mana cost do not change by tier.

| Unit | Robot name | Shape | Tier | HP | ATK | DEF | AS | MS | Range | Crit | Mana |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Knight | E-403 | Square | T1 | 76 | 9 | 7 | 0.8 | 2 | 1 | 5% | 4 |
| Knight | E-403 | Square | T2 | 84 | 10 | 8 | 0.8 | 2 | 1 | 5% | 4 |
| Knight | E-403 | Square | T3 | 100 | 12 | 9 | 0.8 | 2 | 1 | 5% | 4 |
| Barbarian | rzr | Pentagon | T1 | 60 | 11 | 4 | 1.0 | 2 | 1 | 15% | 4 |
| Barbarian | rzr | Pentagon | T2 | 66 | 12 | 4 | 1.0 | 2 | 1 | 15% | 4 |
| Barbarian | rzr | Pentagon | T3 | 79 | 15 | 5 | 1.0 | 2 | 1 | 15% | 4 |
| Assassin | .exe | Triangle | T1 | 40 | 13 | 2 | 1.5 | 2 | 1 | 25% | 3 |
| Assassin | .exe | Triangle | T2 | 44 | 14 | 2 | 1.5 | 2 | 1 | 25% | 3 |
| Assassin | .exe | Triangle | T3 | 53 | 17 | 3 | 1.5 | 2 | 1 | 25% | 3 |
| Archer | ==&gt; | Circle | T1 | 38 | 8 | 2 | 1.3 | 1 | 4 | 20% | 4 |
| Archer | ==&gt; | Circle | T2 | 42 | 9 | 2 | 1.3 | 1 | 4 | 20% | 4 |
| Archer | ==&gt; | Circle | T3 | 50 | 11 | 3 | 1.3 | 1 | 4 | 20% | 4 |
| Mage | Z4P | Hexagon | T1 | 42 | 11 | 2 | 0.9 | 1 | 3 | 10% | 5 |
| Mage | Z4P | Hexagon | T2 | 46 | 12 | 2 | 0.9 | 1 | 3 | 10% | 5 |
| Mage | Z4P | Hexagon | T3 | 55 | 15 | 3 | 0.9 | 1 | 3 | 10% | 5 |

## Knight - Main Tank

**Robot name:** E-403. **Tags:** Vanguard, Dominion. **Shape:** Square. **Display scale:** 1.00.

### Passive - Provocation

After every seventh incoming attack, taunt nearby enemies and reset the counter. The counter continues while a taunt is active. Shield-absorbed attacks count; freeze-shatter damage does not. Taunt forces target priority but does not increase attack range. Dominion can extend the taunt.

| Tier | Radius | Duration |
| --- | ---: | ---: |
| T1 | 1 hex | 1 second |
| T2-T3 | 2 hexes | 1.5 seconds |

### Super - Aegis Barrier

Costs 4 Mana and lasts 5 seconds. At T1-T2, shields the Knight for 20% of its maximum HP. At T3, the Knight receives a 30% maximum-HP shield and allied units adjacent at cast time each receive a shield equal to 20% of their own maximum HP. Recasting refreshes the shield instead of accumulating shield points.

**Strength:** Durability and formation protection. **Weakness:** Low damage; Provocation needs incoming attacks.

## Barbarian - Bruiser

**Robot name:** rzr. **Tags:** Vanguard, Skirmisher. **Shape:** Pentagon. **Display scale:** 0.88.

### Passive - Frenzy

Once per battle, when below 50% HP, gains temporary attack, attack-speed, and movement-speed bonuses for 7 seconds. The buff does not end early if the Barbarian heals above half HP and does not trigger again after expiring. Separately, every third basic attack heals 5% of maximum HP.

| Tier | ATK bonus | Attack-speed bonus | Movement-speed bonus |
| --- | ---: | ---: | ---: |
| T1 | +20% | +20% | +25% |
| T2-T3 | +30% | +35% | +50% |

### Super - Seismic Cleave

Costs 4 Mana and hits the six adjacent hexes. T1-T2 deal 20 raw damage. T3 deals 28 raw damage, ignores 3 DEF, and knocks surviving targets back 1 hex. A target that cannot move because of a wall or occupied hex is stunned for 1.5 seconds.

**Strength:** Temporary melee burst, self-healing, and disruption. **Weakness:** Ranged pressure and kiting can limit attack uptime.

## Assassin - Burst Diver

**Robot name:** .exe. **Tags:** Skirmisher, Precision. **Shape:** Triangle. **Display scale:** 0.72.

### Passive - Vanish

Vanish has independent opening and kill-triggered timers. At the start of each battle, the Assassin is invisible for 1 second at T1 or 2 seconds at T2-T3. Attacking and casting Shadow Slash do not end this opening invisibility. It ends early only if the Assassin dies or normal combat ends.

Each enemy kill with a basic attack or Shadow Slash starts or refreshes a separate invisibility timer of 1 second at T1 or 2 seconds at T2-T3. A basic attack or Shadow Slash ends the kill-triggered timer before resolving the hit. If that hit kills an enemy, it starts a fresh timer. A kill during the opening window leaves the opening timer active for its full duration, and the kill timer can continue after the opening window expires.

Enemies drop an Assassin as a direct target when Vanish activates. Basic attacks, targeted Supers, and Provocation skip invisible Assassins. Splash damage, area damage, and area crowd control can still hit them. Invisible Assassins can move through free hexes, attack, gain Mana, and cast normally.

At T2-T3, each activation grants one +30% raw damage bonus for the next successful basic attack. Ambush stays ready even if the timer expires or the Assassin casts Shadow Slash first. A new activation refreshes any unused bonus. T1 grants invisibility only. Both timers and the ambush bonus clear at death and at the end of normal combat.

Battle playback shows the Vanish effect from its opening frame, with independent countdowns in the unit details when both timers are active.

### Super - Shadow Slash

Shadow Slash costs 3 Mana at every tier. Each strike can critically hit at the Assassin's critical chance, including Precision, and adds 10% of the target's missing HP to its base raw damage.

| Tier | Base raw damage per strike | Range | Target priority | DEF ignored | Mana refunded on a kill |
| --- | ---: | ---: | --- | ---: | ---: |
| T1-T2 | 13 | 4 hexes | Furthest eligible enemy | 0 | 0 |
| T3 | 12 | 5 hexes | Up to three furthest eligible enemies | 3 | 1 per cast |

At T1-T2 the Assassin teleports to a free hex next to its target. At T3, the Assassin ranks living, directly targetable enemies by hex distance from the cast position, furthest first. Equal distances use ascending unit ID. Each clone reserves a different free hex next to its target and faces that target. Blocked enemies are skipped. The cast uses any of the battlefield's 63 hexes for landings, including the neutral zone and enemy deployment area. If no clone can land, the Assassin keeps its Mana and continues normal combat.

The clone strikes resolve together as one action. Each deals 12 raw damage plus 10% of the target's missing HP, ignores up to 3 DEF, and rolls its own critical hit. The original Assassin receives all kill and damage credit. It permanently moves to the landing hex of the clone that removed the most HP after shields, DEF, and the target's remaining HP limit. Equal damage, including all-zero results, follows the same distance and unit ID priority. The Assassin keeps its unit ID, stats and combat state and resumes normal target selection from the new position.

Casting clears kill-triggered Vanish and preserves the opening timer. One or more clone kills activate kill-triggered Vanish once and refund 1 Mana total. Clone strikes leave any Ambush bonus ready for the next basic attack and grant no basic-attack Mana.

Battle playback records the cast origin, each target and landing, actual HP lost, critical hits, kills, the winning destination, Vanish and the Mana refund. It animates the clones as temporary effects using the caster's faction and the existing 8-direction, 8-frame sprite sheets or faction-colored placeholders. The effect can finish after the last combat snapshot. GA and PSO use the same combat rules without recording playback.

**Strength:** High immediate basic-attack damage and execution pressure. **Weakness:** Durable targets, shields, and securing the first kill.

## Archer - Sustained Line DPS

**Robot name:** ==&gt;. **Tags:** Precision, Artillery. **Shape:** Circle. **Display scale:** 0.72.

### Passive - Rapid Rhythm

Basic attacks build permanent attack-speed stacks for the battle.

| Tier | Attacks per stack | Speed per stack | Maximum stacks | Maximum bonus |
| --- | ---: | ---: | ---: | ---: |
| T1 | 3 | +15% | 3 | +45% |
| T2-T3 | 2 | +15% | 4 | +60% |

### Super - Tri-Piercing Volley

Costs 4 Mana. Fires projectiles along a narrow, infinite-range spread. Each enemy can be hit at most three times per cast.

| Tier | Projectiles | Raw damage per hit | DEF penetration | Additional effect |
| --- | ---: | ---: | ---: | --- |
| T1-T2 | 3 | 14 | 0 | None |
| T3 | 5 | 12 | 2 | Starts Overdrive |

T3 Overdrive grants +40% attack speed for 3 seconds, added to Rapid Rhythm (not multiplied by it). An Archer generates no basic-attack Mana during Overdrive and cannot cast another Super until Overdrive ends. Artillery applies after these additive Archer bonuses. With four stacks and Overdrive, the Archer reaches 2.6 attacks per second before Artillery.

**Strength:** Sustained ranged damage and attack-speed scaling. **Weakness:** Divers, DEF, and interrupted attack uptime.

## Mage - AoE Controller

**Robot name:** Z4P. **Tags:** Artillery, Dominion. **Shape:** Hexagon. **Display scale:** 0.82.

### Passive - Fiery Cascade

Basic attacks splash damage into cells on the far side of the primary target, oriented by the incoming attack direction. Splash damage is raw damage before DEF and does not chain to another ring.

| Tier | Splash damage | Splash cells |
| --- | ---: | --- |
| T1 | 30% ATK | 2 rear-adjacent hexes |
| T2-T3 | 50% ATK | 4 adjacent far-side hexes |

### Super - Glacial Nova

Costs 5 Mana and affects a seven-hex flower cluster centered on the selected target. Nonlethal hits freeze enemies. Dominion extends the freeze, up to the 2.5-second hard-CC cap.

| Tier | Initial raw damage | Freeze | Shatter damage | Frost field |
| --- | ---: | ---: | ---: | --- |
| T1-T2 | 20 | 1.5 seconds | None | None |
| T3 | 24 | 2 seconds | 7 raw damage when freeze expires | 4 seconds; 30% attack-speed slow and 50% movement-speed slow |

The T3 field slows unfrozen enemies inside its cells. Overlapping fields do not stack slow strength. Dominion extends the freeze, not the field lifetime or slow strength.

**Strength:** Punishes clustered enemies and controls space. **Weakness:** Spread formations and backline divers.

## Notes

- Temporary counters, stacks, shields, and effects are local to a battle and reset when a new battle is created.
- Unit definitions and tier calculations live in `src/engine/classes.ts`; combat behavior and synergy activation live in `src/engine/simulator.ts`.
