# Epoch — Adaptive Hex-Grid Autobattler

A single-player 8×7 hex-grid tactical autobattler (with a 2-row neutral zone separating deployment areas) where the AI opponent learns from your formations across Years and Epochs using a **Genetic Algorithm (GA)** and **Dual Particle Swarm Optimization (PSO)** running in a Web Worker.

## Architecture

- `src/engine/types.ts` — Core types for units, formations, battle snapshots, campaign state, GA/PSO telemetry, and settings.
- `src/engine/classes.ts` — Centralized class definitions, base stats, Tier 1–3 scaling, and combat balance constants.
- `src/engine/hex.ts` — Pointy-top 8×7 axial `(q, r)` hex math, 2-row neutral zone & deployment zone checks, directional facing, 3-front/3-rear arcs, 7-hex flower clusters, and 3-ray cones.
- `src/engine/rng.ts` — Deterministic Mulberry32 seeded PRNG.
- `src/engine/economy.ts` — Year schedules (`6/8/9/11/12` Space), Valor rules, 100% recall refund validation, and auto-fill heuristic.
- `src/engine/simulator.ts` — Deterministic 50 ms fixed-tick simulator supporting both headless AI evaluation and full snapshot-recorded playback.
- `src/engine/ga.ts` — Formation search with legal deployment repair, staged evaluation, and cached seeded battles.
- `src/engine/pso.ts` — Tactical tuning with separate swarms for the AI and optional player auto-tuning, and matched validation seeds.
- `src/engine/explainer.ts` — Post-battle template explanation engine powered by live class-ablation simulations and PSO weight deltas.
- `src/engine/persistence.ts` — `localStorage` autosave, load, reset, and JSON export/import.
- `src/workers/ai.worker.ts` — Off-thread Web Worker running GA and Dual-PSO with incremental progress streaming.
- `src/components/*` — Single `<canvas>` battlefield renderer (`HexBoardCanvas.tsx`), HUD, planning workspace, optimization charts, battle controls, and modals.

## Gameplay documentation

- Unit stats, tier upgrades, and the current rules for Vanish and Sudden Death. [Epoch Unit Codex](docs/codex.md)
- Target selection, AI difficulty, and seeded evaluation. [How the Machines learn](docs/algorithm.md)
- The original gameplay design brief. [Core Gameplay Mechanics](public/assets/aistudio/core-mechanics_d52a08cf.md)

## Verification

Run `npm run lint` for TypeScript checking, `npm test` for seeded combat and optimizer regressions, and `npm run build` for the production bundle.
