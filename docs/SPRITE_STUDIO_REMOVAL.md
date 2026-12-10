# Sprite Studio removal

Magic & Machines launches from the normal app entry directly into the game. The shell mode switch, Studio routes and panels, canvas inspectors, generation and export controls, and Studio CSS are removed from the player surface. Legacy `?mode=studio` bookmarks open the game. The old standalone reference HTML is archived under `tools/asset-forge/references/` outside the public directory.

## Dependency audit

| Classification | Files and role |
| --- | --- |
| Game runtime | `src/game/`, `src/assets/`, and `AssetRegistry`, `AssetResolver`, `AssetLoader`, `GameAssetAdapter` in `src/shared/assets/`. The game resolves its approved static art, animation metadata, audio and UI assets independently. |
| Shared | `src/engine/` supplies procedural sprites and pixel helpers used by both rendering and Forge. The shared registry mappings and sprite metadata types are used by approval. `AssetStorage` continues to resolve approved legacy overrides from the original browser profile. |
| Asset generation | The existing Node baker, canvas compatibility layer, SVG/PNG export, browser asset-bundle exporter and procedural approval utilities are preserved under `scripts/` and `tools/asset-forge/`. PNG/JPEG processing and the Gemini adapter live in the developer toolkit. |
| Studio UI only | `src/StudioApp.tsx`, the inspector, art panels and arena preview under the former `src/components/`, and `studio.css`. The player route and browser mode preference have no readers in the new app. |
| Obsolete | Express, dotenv, Motion, the JSZip type stub, the direct esbuild dependency and unused autoprefixer dependency. JSZip and Google Gen AI are developer dependencies. The game has no provider credential requirement. |

The checked-in Studio was procedural. The source and available repository history did not contain a previous image generation provider wrapper, master prompt constant, or generated-image cleanup pipeline to extract. The Forge keeps the real procedural generation and export code, uses the approved Mage as the master reference, and adds a Node-side prompt, Gemini and image-processing workflow for future artwork. The Gemini request and response handling are verified with mock responses. No live paid generation was run.

## Recover a legacy browser library

Asset storage uses IndexedDB database `sprite_suite_asset_store_v1`, store `assets`, and localStorage index `sprite_suite_asset_index_v1`. Browser storage is tied to the browser profile and the exact scheme, host and port. Campaign and settings keys are separate. The migration does not clear or reinitialize existing browser data.

1. Open Magic & Machines on the **original origin in the original browser profile**. If the original app was local, serve the checkout at its exact old host and port.
2. Open browser DevTools for that page. Run the repository's read-only [legacy export script](../tools/asset-forge/export/legacy-browser-export.js) in the console. It downloads `mm-legacy-asset-library.json` with the saved blobs, approval flags and metadata, plus the raw local index. Keep the archive private.
3. Extract the saved files into a new Forge workspace. Review `recovery-report.json` for localStorage entries with missing blobs or records whose paths need manual handling.

```sh
npm run asset-forge -- recover-browser path/to/mm-legacy-asset-library.json
```

4. Compare the recovered files and metadata with the checked-in manifests. Commit only reviewed approvals. Save a copy of the original archive and use the approved replacement workflow when changing existing game assets.

The export works with both approved and unapproved stored files. The game can still load an approved legacy override on its original origin. Unapproved records remain recoverable. Files that existed only in temporary in-memory canvases, another browser or origin, or a disconnected profile cannot be recovered from this checkout. A stale localStorage index entry preserves metadata only. Look for the original profile or previous exported ZIPs for the image bytes.

## Validation

The approved source PNGs and manifests were retained in place. The runtime registry checks the Vite environment before reading its compile-time globs and resolves the checked-in sheets. A fresh Edge profile loaded 160 registered Humanity and Machine animation sheets and portraits, plus battlefield artwork and a Codex Training Grounds preview. A battle replay exercised both factions' passive and super effects. A seeded legacy profile continued its campaign, loaded an approved override, and exported both approval states from IndexedDB.

Asset Forge's offline tests cover the approved unit image and metadata inventory, Gemini request assembly with a mock response, normalization, direction mapping, frame extraction, approval backups and legacy archive recovery. The procedural bake produced 279 files in a separate directory. The full SVG and PNG exports produced archives with 577 and 1,091 entries, respectively.

TypeScript and the production build passed. The production module inventory contained 431 game and asset modules and excluded Asset Forge, Google Gen AI, JSZip and the image codecs. The full regression run passed 202 of 203 entries. The existing `combatAssets.test.ts` failed to load because it imports the missing `getUnitAnimationCues` export from `battlePlayback`. The browser checks covered sprite resolution and replay independently.
