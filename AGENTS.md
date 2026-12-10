# Working in Magic & Machines

- Begin with [project structure](docs/architecture/PROJECT_STRUCTURE.md) and [testing](docs/development/TESTING_GUIDE.md).
- Use `src/game/engine/classes.ts` and `casting.ts` for authoritative unit, ability, tier, synergy and timing rules. `hex.ts` owns the board and `economy.ts` owns Valor, space and upgrade costs.
- Keep combat, optimizers and H.I.M. evidence analysis independent of React, DOM and asset generation. Work through the same simulator for live battles, replay, GA, PSO and Codex training.
- Preserve simulation order and seeded RNG consumption during structural changes. Run `npm run lint`, the relevant `npm test` suites and a before/after `npm run benchmark:combat` for combat or optimizer changes.
- Keep save keys, migration behavior and browser asset overrides intact. Preserve approved asset pixels, frame metadata and direction order. Stage new images in [Asset Forge](docs/development/ASSET_GENERATION.md) and review them before registration.
- Check the worktree before refactoring. Keep pending user work and verify dynamic, manifest, build, worker and tooling references before removing files.
