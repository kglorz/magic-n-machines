# Cleanup report

The inventory compared the working tree before and after the refactor. It included source imports, type imports, Vite globs, worker creation, tests, dynamic imports, manifest keys, string paths, CSS URLs and the Asset Forge entry points. Runtime module reachability was checked separately from developer and test imports. Asset matches used SHA-256 across source assets, public files and checked-in editor artifacts.

## Removal manifest

| Original path | Evidence and reason | Replacement and verification |
| --- | --- | --- |
| `src/game/components/TopHud.tsx` | No consumer in the app, workers, dynamic imports, tests, scripts or Forge. Git confirmed the file was unchanged before removal. | The active interface uses `FloatingBattleControls`, including `TopCenterEpochHud`. Type check, test suite and production build passed. |
| `src/game/components/OptimizationPanel.tsx` | No consumer in the same entry points. Git confirmed the file was unchanged before removal. | Optimization progress remains in `GameApp` and the battlefield analysis presentation. Type check, test suite and production build passed. |
| `.aistudio/artifacts/brain/95100254-175f-4c4e-8d0f-581a5c4043e0/.system_generated/logs/media/step_265_media_0.png` | Generated editor log image. SHA-256 matched an existing public asset and no source, manifest, script or document named this log path. | `public/assets/aistudio/image_a4ce53f5.png` retains the same bytes and original URL. |
| `.aistudio/artifacts/brain/95100254-175f-4c4e-8d0f-581a5c4043e0/.system_generated/logs/media/step_365_media_0.png` | Generated editor log image with a confirmed public byte match and no reference to its log path. | `public/assets/aistudio/535713be-ef86-4e6f-9cd2-8edc1edd145b_397d393f.png` retains the same bytes and original URL. |
| `package.json` script `clean` | Referenced obsolete `server.js` and required POSIX `rm`. The repository has no callers. | Vite manages its normal output. A separate `--outDir` preserves existing artifacts for comparison. Both scripts and build configuration were reviewed. |
| `docs/ASSET_GENERATION.md` original path | Relocated as part of developer documentation organization. | The [generation guide](../development/ASSET_GENERATION.md) retains its content, with updated relative links. |

## Consolidated implementations

- Combat and UI now share synergy contributor counting, activation thresholds and mirrored effect values. Economy and GA read tier costs from the same tier definitions.
- Campaign scoring and retry use the same Year reward rule. Epoch retry and advancement share the board reset.
- GA and PSO now have separate responsibilities for formation operators, opponent archive and tactical profiles. Shared difficulty and formation identity no longer sit inside GA. Formation sort order is declared once.
- Combat snapshots and final state use the same unit copy logic. Tactical telemetry initializes both teams from one definition.

## Retained during cleanup

- `BattlePanel.tsx` and `PlanningPanel.tsx` are outside the active application graph and contain pending user edits. Both remain in place. Lucide is their type-check dependency and now sits in `devDependencies`. JSX, TypeScript, Vite, and CSS packages serve the build. Asset Forge still needs its provider, ZIP, PNG and JPEG dependencies.
- Approved Mage attack/passive sheets, six Target Dummy animation files, and Lex level-up/victory sheets share bytes in three groups but have separate runtime names or manifest meanings. Every approved path and its metadata remain intact.
- Vite continues to publish the legacy `/src/assets/` URLs. The copy now uses the actual output directory instead of hard-coding `dist`. Public URLs, legacy browser assets, manually callable procedural generation, metadata files and the archived Studio reference remain available.
- `dist`, installed packages and local workspaces were not pruned. No generated build artifacts were tracked at the baseline. Existing Studio removals in the worktree predate this refactor and are documented in the [Studio migration and recovery notes](../SPRITE_STUDIO_REMOVAL.md).
- Shared stylesheet selectors and procedural drawings can be reached through dynamic class names, rendering paths and tooling. The audit left those uncertain paths in place.
