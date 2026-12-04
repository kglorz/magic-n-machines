# Epoch — Adaptive Hex-Grid Autobattler

A single-player 8×7 hex-grid tactical autobattler (with a 2-row neutral zone separating deployment areas) where the AI opponent learns from your formations across Years and Epochs using a **Genetic Algorithm (GA)** and **Dual Particle Swarm Optimization (PSO)** running in a Web Worker.

## Architecture

- `src/engine/types.ts` — Core types for units, formations, battle snapshots, campaign state, GA/PSO telemetry, and settings.
- `src/engine/classes.ts` — Centralized class definitions, base stats, Tier 1–3 scaling, and combat balance constants.
- `src/engine/hex.ts` — Pointy-top 8×7 axial `(q, r)` hex math, 2-row neutral zone & deployment zone checks, directional facing, 3-front/3-rear arcs, 7-hex flower clusters, and 3-ray cones.
- `src/engine/rng.ts` — Deterministic Mulberry32 seeded PRNG.
- `src/engine/economy.ts` — Year schedules (`6/8/9/11/12` Space), Valor rules, 100% recall refund validation, and auto-fill heuristic.
- `src/engine/simulator.ts` — Deterministic 50 ms fixed-tick simulator supporting both headless AI evaluation and full snapshot-recorded playback.
- `src/engine/ga.ts` — Genetic Algorithm (elitism, 3-way tournament, single-point crossover, Hex Shift / Valor Swap / Equal-Space Substitution mutations, budget repair, common random numbers, fitness cache).
- `src/engine/pso.ts` — Dual-PSO with 12 particles, ring topology, inertia decay (`0.9 -> 0.4`), velocity clamping (`0.2`), warm-starting, and 30-seed held-out validation fallback.
- `src/engine/explainer.ts` — Post-battle template explanation engine powered by live class-ablation simulations and PSO weight deltas.
- `src/engine/persistence.ts` — `localStorage` autosave, load, reset, and JSON export/import.
- `src/workers/ai.worker.ts` — Off-thread Web Worker running GA and Dual-PSO with incremental progress streaming.
- `src/components/*` — Single `<canvas>` battlefield renderer (`HexBoardCanvas.tsx`), HUD, planning workspace, optimization charts, battle controls, and modals.

## Assumptions

Where `core-mechanics.md` left minor edge cases open, the simplest consistent interpretation was chosen:

1. **Raw Damage vs. DEF:** All "raw damage" ability numbers (e.g., Barbarian Super `9`, Archer Super `8`, Mage Super `8`, Mage Splash `3`, Barbarian Tier 2 Cleave `3`, Assassin Super `ceil(ATK * 1.5) = 11`) pass through the unified damage formula `max(1, rawDamage - effectiveDEF)` (with `ignoreDef` applied where specified, such as Assassin Tier 2 rear-hex `-1 DEF` and Archer Tier 3 `-1 DEF`).
2. **Mage Tier 3 Freeze Shatter:** "Shattering the freeze deals +3 bonus damage to each frozen target" triggers when the 1.75s freeze expires, preserving the full crowd-control duration while reliably applying the +3 shatter burst.
3. **Knight Tier 2 Two Rear Hexes:** The "2 rear hexes" protected from ranged attacks are computed as the directly opposite rear hex `(facing + 3) % 6` and the adjacent back-row rear flank relative to the Knight's facing.
4. **Super Cast Hold (`p_super`):** Multi-target Supers (Knight taunt, Barbarian AoE, Archer 3-ray volley, Mage flower) hold casting until hitting at least `1 + round(p_super * 2)` enemies or waiting 3.0s (`60` ticks), during which the unit continues basic attacks and movement normally. Assassin's single-target blink requires `>= 1` reachable target in radius.
5. **Tie-Breaker at 60s Timeout:** If both teams tie on remaining HP% and living unit count at 60.0s, the battle resolves deterministically in favor of the player.
6. **Retry Year:** Clicking "Retry Year" re-enters the planning phase for that Year without duplicating the Year's score/Valor tally.
