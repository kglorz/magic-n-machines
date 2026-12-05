# Battlefield

The board has 7 rows and 9 staggered columns. Coordinates in deployment rules are zero-based offset columns. Combat, saved positions, and playback use axial coordinates. Row 0 appears at the bottom of the canvas. The board configuration and coordinate conversion live in `src/engine/hex.ts`.

| Zone | Columns | Hexes |
| --- | --- | ---: |
| Humanity | 0–2 | 21 |
| Neutral | 3–5 | 21 |
| H.I.M. | 6–8 | 21 |
| Total | 0–8 | 63 |

Deployment requires an empty hex on the unit's side and sufficient Army Space and Valor. Years 1–5 allow 3, 4, 5, 6, and 7 units. Every class uses one Space, and formations may repeat classes. Once combat starts, all 63 hexes can be entered by either team. Occupied hexes and outer edges constrain movement, teleport landings, and knockback. The neutral columns apply zero terrain modifiers.

All ability geometry uses the same board. Adjacent effects and Glacial Nova clip to playable hexes at the edge. Volley rays travel across the board, and Shadow Slash requires a free landing hex adjacent to a visible target. Units begin facing inward. The canvas shares the same staggered coordinate conversion for drawing, hovering, selection, and placement. Battle playback interpolates movement as a hop between hexes.

Normal combat ends at elimination or after 600 ticks of 50 ms. Sudden Death begins with the next tick. Each surviving unit loses 1 HP per tick while normal actions and Mana generation are suspended. Shields and DEF are bypassed. Simultaneous elimination uses the existing health, survivor count, and player tie-resolution rules.

## Versioned saves

Campaign and JSON export version 2 use the new battlefield. An unversioned save is read as battlefield version 1, the 8-row × 7-column layout. Migration maps each old deployment row to its depth from the front and the old offset column to the new row. This preserves formation depth and lateral ordering on the rotated board. A duplicate location moves to the nearest free cell, with preference for the same depth and deterministic coordinate tie-breaking. IDs, classes, tiers, Valor, and campaign scores carry forward.

Year logs keep their original outcome's `battlefieldVersion` and `rulesVersion`. A successful remap adds `formationBattlefieldVersion` and retains the original deployment in `originalDeployment`. Older results remain visible as archived results. Replay is available for matching current-board records. If a historical formation cannot fit or is invalid in its source geometry, the original stays in the record without a current formation version. An incompatible live deployment is preserved in `incompatibleDeployments` and surfaced when loading the save. Unfinished old-board combat returns to planning.

The GA can use remapped historical layouts in fresh evaluations. Current-board results qualify for performance-based archive ranking. Existing tactical profiles carry forward for PSO warm starts. The migration clears cached optimizer telemetry and the aggregate balance display so subsequent measurements reflect the new board. [AI evaluation details](algorithm.md)

## Unit sprite sheets

Place optional transparent PNG or WebP sheets at `src/assets/units/<player|ai>/<class>/<animation>.<png|webp>`. Use the class IDs `knight`, `barbarian`, `assassin`, `archer`, and `mage`. Supported animations are `idle`, `hop`, `attack`, `super`, and `hit`.

Each sheet contains 64 equally sized cells in an 8×8 grid. Rows are north, northeast, east, southeast, south, southwest, west, and northwest. Each row advances eight frames from left to right. Use consistent frame dimensions, transparent padding, and a centered ground contact across states. The canvas anchors the frame near the unit's feet and maps each hex direction to the nearest atlas direction. A missing state uses the idle sheet when available. A missing or invalid sheet uses the current geometric class icon. Unit assets load in the renderer, outside the simulator and AI workers.

## Balance experiments

The live game uses the codex stats and the baseline Vanish configuration. The reproducible benchmark can run three independent simulation variants for the Assassin. [Balance measurements](battlefield-balance.md)

| Variant | Opening Vanish (T1 / T2–T3) | Shadow Slash range (T1–T2 / T3) | Opening movement bonus |
| --- | --- | --- | --- |
| A, live baseline | 1s / 2s | 4 / 5 | 0% |
| B, extended opening stealth | 2s / 3s | 4 / 5 | 0% |
| C, extended teleport reach | 1s / 2s | 5 / 6 | 0% |
| D, opening mobility | 1s / 2s | 4 / 5 | 25% |

The mobility multiplier applies after Skirmisher and frost modifiers while opening Vanish is active. When it expires, the remaining movement cooldown converts to the regular speed. Kill-triggered Vanish uses its regular timer and movement speed in every experiment.

## Files changed

| Area | Files |
| --- | --- |
| Board, combat, and deployment | `src/engine/hex.ts`, `src/engine/simulator.ts`, `src/engine/economy.ts` |
| AI and campaign compatibility | `src/engine/ga.ts`, `src/engine/pso.ts`, `src/engine/persistence.ts`, `src/engine/types.ts`, `src/App.tsx` |
| Rendering and interface | `src/components/battlefieldLayout.ts`, `src/components/HexBoardCanvas.tsx`, `src/components/unitSprites.ts`, `src/components/Modals.tsx`, `src/components/UnitTooltip.tsx`, `src/components/ResultPanel.tsx`, `src/components/EpochSummaryScreen.tsx` |
| Tests and benchmarks | `src/engine/battlefield.test.ts`, `src/engine/simulator.vanish.test.ts`, `scripts/battlefield-balance.ts`, `scripts/run-battlefield-balance.mjs`, `package.json`, `tsconfig.json` |
| Documentation | `README.md`, `docs/battlefield.md`, `docs/battlefield-balance.md`, `docs/codex.md`, `docs/algorithm.md` |
