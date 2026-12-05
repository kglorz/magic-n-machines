# Battlefield migration balance report

The 7×9 board extended mean first melee contact from **0.61s to 0.99s**. Mean battle duration fell from **12.31s to 10.29s**, and Sudden Death fell from **35 of 384 battles to 5 of 384**. The live configuration retains the codex stats and baseline Assassin abilities.

## Method

The comparison ran 384 battles per board using 16 scripted matchups, 12 identical seeds per matchup, and a faction swap for each seed. Rosters covered 3-, 5-, and 7-unit campaign budgets, all five single-class and class-heavy compositions, mixed and mirrored armies, and Precision, Skirmisher, and Artillery compositions. Front, back, clustered, spread, and flank formations kept their deployment depth and lateral lane across layouts. Tier and Valor allocations and both default tactical profiles were fixed for each paired matchup. Year 5 ran with Overclock.

The original executable baseline came from commit `b0bdd7f`. Run `npm run benchmark:battlefield` with that commit available locally to generate the raw JSON in `build/battlefield-balance-*/`. The runner builds the original engine from Git and runs that engine and the working tree in separate processes. Balance cases use recorded battles. Throughput runs separately in headless mode, and GA and PSO timings come from three seeded optimization runs per board and difficulty.

## Combat comparison

| Metric | 8×7 | 7×9 |
| --- | ---: | ---: |
| Focus roster win rate across scripted matchups | 50.8% | 35.9% |
| Focus roster win rate as Humanity | 41.7% | 38.5% |
| Focus roster win rate as H.I.M. | 59.9% | 33.3% |
| First melee contact | 0.61s | 0.99s |
| Ranged damage before first melee contact, per focus army | 12.45 | 10.50 |
| Battle duration | 12.31s | 10.29s |
| Sudden Death frequency | 9.1% | 1.3% |
| Remaining HP fraction, per focus army | 16.3% | 13.9% |
| Survivors, per focus army | 1.47 | 1.27 |
| Seismic Cleave targets per cast, estimated | 1.62 | 1.69 |
| Glacial Nova targets per cast, estimated | 1.40 | 1.52 |
| Tri-Piercing Volley targets and ray hits per cast, estimated | 1.95 / 2.28 | 2.14 / 2.51 |
| Freeze and collision stun per battle, summed enemy-unit seconds | 0.99 | 1.24 |
| Frost-field slow exposure per battle, summed enemy-unit seconds | 0.009 | 0.028 |

The scripted focus rosters include intentionally extreme matchups. The faction swap checks sensitivity to orientation and ordering for those matchups. In the equal-roster mirror, Humanity won 5 of 12 seeds on the old board and 6 of 12 on the new board. The 7×9 Assassin-heavy matchup won 11 of 12 as Humanity and 4 of 12 as H.I.M. That spread warrants more paired samples before treating a faction difference as systematic.

| Class | First basic attack, old → new | DPS while alive, old → new | In-range uptime, old → new | First Super, old → new | Supers per unit, old → new |
| --- | ---: | ---: | ---: | ---: | ---: |
| Knight | 0.99s → 1.48s | 1.93 → 1.46 | 74% → 64% | 4.02s → 4.30s | 2.48 → 1.82 |
| Barbarian | 0.81s → 1.15s | 10.32 → 8.38 | 68% → 57% | 4.35s → 4.35s | 0.52 → 0.39 |
| Assassin | 1.31s → 1.59s | 13.47 → 11.23 | 30% → 23% | 3.44s → 3.60s | 0.73 → 0.50 |
| Archer | 0.30s → 0.69s | 13.04 → 12.09 | 89% → 80% | 3.20s → 3.35s | 1.79 → 1.62 |
| Mage | 0.71s → 1.35s | 8.54 → 6.54 | 76% → 67% | 5.27s → 5.62s | 0.43 → 0.53 |

- **Knight.** Provocations per Knight fell from 2.99 to 2.86 and measured shield depletion fell from 30.75 to 25.42 HP. Switches from attacks on ranged allies to adjacent Knights rose from 0.90 to 0.93 per Knight. Knight-only won 16 of 24 battles on the old board and 0 of 24 on the new board, against the scripted mixed roster. Those old battles supplied 23 of the 35 old-board Sudden Death cases. Stalled movement near allies declined across the sample.
- **Barbarian.** Melee contact was later and uptime fell by about 10 percentage points. Frenzy activation rose from 93.6% to 98.9%. Cleave coverage held at about 1.6–1.7 targets per cast. The larger opening gap and lower attack uptime are the first places to investigate for melee-heavy formations.
- **Archer.** The Archer-heavy roster won 24 of 24 on the new board against the specified mixed formation. Across all rosters, kites per Archer dipped from 1.52 to 1.42, time to max stacks rose from 5.69s to 6.19s, and mean Overdrive time rose from 0.28s to 0.33s per Archer. The opening ranged damage and kiting data support keeping the four-hex range while testing a broader opponent set.
- **Mage.** Splash secondaries per basic attack fell from 0.53 to 0.43. Nova gained about 0.12 targets per cast and hard-control exposure rose. The Mage-heavy fixture won 3 of 24 on the original board and 9 of 24 on the new board. The sample supports keeping the current AoE coverage.

First-attack and first-Super means include units that performed the action. In-range uptime is the share of normal-combat ticks alive and free of hard control with the current target in basic attack range. AoE and ray counts estimate coverage from actual cast effects and previous-tick positions. Movement, deaths, or displacement earlier in the cast tick can change the precise hit count. Interception and blocked movement are snapshot indicators rather than isolated causal measurements.

## Assassin alternatives

Each variant ran the same 120 Assassin-focused battles on the 7×9 board. The subset includes lone Assassin and repeated Assassin formations, Skirmisher-focused formations, a ranged-heavy opponent, and a mixed opponent. Backline success means an attack or Shadow Slash against a ranged opponent that deployed behind its front column.

| 7×9 variant | Focus win rate | First attack | First Shadow Slash | Backline success | Backline during opening | Survived opening window | Opening damage | Kills / Vanish chains per Assassin |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A, baseline | 47.5% | 1.54s | 3.60s | 66.3% | 27.6% | 100% | 9.76 | 0.96 / 0.30 |
| B, extended opening stealth | 62.5% | 1.94s | 3.78s | 74.0% | 53.5% | 97.4% | 23.19 | 1.35 / 0.43 |
| C, extended teleport reach | 47.5% | 1.54s | 3.61s | 66.3% | 27.6% | 100% | 9.76 | 0.94 / 0.29 |
| D, opening mobility | 49.2% | 1.48s | 3.44s | 67.6% | 32.4% | 99.7% | 10.26 | 1.00 / 0.30 |

The matching old-board baseline had 71.5% backline success, 42.9% backline success during opening, and 53.3% focus wins. Extended stealth more than doubled opening damage and pushed the pure Assassin fixture to 24 wins out of 24. Greater teleport reach produced the same aggregate win rate as the live baseline. Opening mobility modestly improved aggregate infiltration and reduced time to first attack, though the Assassin-heavy matchup fell from 15 to 12 wins out of 24.

**Recommendation.** Keep the current stats and baseline ability values. Opening mobility is the smallest candidate worth further testing if a broader matchup set confirms an infiltration problem. Keep it experimental alongside extended stealth and teleport reach. Within this sample, the different Skirmisher rosters expose synergy-sensitive behavior, with other roster and positioning differences also contributing to the results.

## Runtime

| Case | 8×7 | 7×9 |
| --- | ---: | ---: |
| Headless throughput, 3v3 | 343 battles/s | 413 battles/s |
| Headless throughput, 7v7 | 64 battles/s | 124 battles/s |
| GA median, Year 1 Normal | 445ms | 559ms |
| GA median, Year 5 Hard | 4,251ms | 4,802ms |
| Dual PSO median, Year 1 Normal | 1,148ms | 1,454ms |
| Dual PSO median, Year 5 Hard | 3,611ms | 3,763ms |

The throughput measurements are medians of three 120-battle batches after warm-up. This comparison includes cached ray geometry on the new engine. Wall-clock budgets influence how many candidates are scored. The new Hard GA runs completed 6–14 generations and the new Hard PSO runs completed 20-seed validation while reaching the training deadline. The held-out six-seed checks, run separately for each GA result, found similar wins with default and tuned Machine behavior. The tested opponents and runtime measurements constitute a local sample.
