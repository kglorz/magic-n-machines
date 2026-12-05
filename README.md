# Epoch — Adaptive Hex-Grid Autobattler

A single-player tactical autobattler on a 7-row × 9-column hex grid. Humanity deploys on the left, H.I.M. deploys on the right, and three neutral columns separate them. The AI learns from past formations using a **Genetic Algorithm (GA)** and **Dual Particle Swarm Optimization (PSO)** in a Web Worker.

## Architecture

- `src/engine/types.ts` — Core types for units, formations, battle snapshots, campaign state, GA/PSO telemetry, and settings.
- `src/engine/classes.ts` — Centralized class definitions, base stats, Tier 1–3 scaling, and combat balance constants.
- `src/engine/hex.ts` — Versioned battlefield configuration, axial and pixel coordinates, deployment checks, facing, and ability geometry.
- `src/engine/rng.ts` — Deterministic Mulberry32 seeded PRNG.
- `src/engine/economy.ts` — Year schedules (3, 4, 5, 6, 7 Army Space), Valor rules, recall refunds, deployment validation, and auto-fill.
- `src/engine/simulator.ts` — Deterministic 50 ms fixed-tick simulator supporting both headless AI evaluation and full snapshot-recorded playback.
- `src/engine/ga.ts` — Formation search with legal deployment repair, staged evaluation, and cached seeded battles.
- `src/engine/pso.ts` — Tactical tuning with separate swarms for the AI and optional player auto-tuning, and matched validation seeds.
- `src/engine/explainer.ts` — Post-battle template explanation engine powered by live class-ablation simulations and PSO weight deltas.
- `src/engine/persistence.ts` — `localStorage` autosave, load, reset, and JSON export/import.
- `src/workers/ai.worker.ts` — Off-thread Web Worker running GA and Dual-PSO with incremental progress streaming.
- `src/components/*` — Single `<canvas>` battlefield renderer (`HexBoardCanvas.tsx`), HUD, planning workspace, optimization charts, battle controls, and modals.

## Gameplay documentation

- Unit stats, tier upgrades, and the current rules for Vanish and Sudden Death. [Epoch Unit Codex](docs/codex.md)
- Board dimensions, formation migration, sprite sheets, and benchmark reproduction. [Battlefield](docs/battlefield.md)
- Comparative combat and optimizer measurements. [Battlefield Balance Report](docs/battlefield-balance.md)
- Target selection, AI difficulty, and seeded evaluation. [How the Machines learn](docs/algorithm.md)
- The original gameplay design brief. [Core Gameplay Mechanics](public/assets/aistudio/core-mechanics_d52a08cf.md)

## Verification

Run `npm run lint` for TypeScript checking, `npm test` for seeded combat and optimizer regressions, and `npm run build` for the production bundle. Run `npm run benchmark:battlefield` to reproduce the old-board comparison and the three Assassin experiments.
