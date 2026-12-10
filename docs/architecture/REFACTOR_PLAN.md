# Magic & Machines refactor plan

The baseline is the working tree at the start of this refactor, including the existing Studio removal, Asset Forge, Codex, Chronicle and H.I.M. work. The scope is structural. Keep the rules version, save format, tick order, RNG sequence, optimizer budgets, artwork, and player workflows stable.

## Dependency map

```mermaid
flowchart TD
  Entry[main.tsx and App.tsx] --> Game[GameApp and its feature screens]
  Game --> Progress[Campaign progression and persistence]
  Game --> Workers[AI worker client and fallback]
  Workers --> Opt[GA and PSO]
  Opt --> Sim[Combat simulator]
  Game --> Sim
  Codex[Codex and Training Grounds] --> Sim
  Game --> Codex
  Game --> Replay[Playback and battle reports]
  Game --> HIM[H.I.M. battle explanations and history]
  Sim --> Rules[Class definitions, casting, board geometry and RNG]
  Replay --> Records[Battle result, snapshots and telemetry]
  HIM --> Records
  Sim --> Records
  Game --> Render[Sprite, canvas and audio presentation]
  Render --> Assets[Registry, manifests, cache and legacy overrides]
  Forge[Asset Forge and bake scripts] --> Assets
  Forge --> Art[Shared procedural drawing primitives]
  Render --> Art
```

## Findings and order of work

| Priority | Finding | Change and verification |
| --- | --- | --- |
| 1 | The 3,459-line simulator owns search, damage math, combat ticks, telemetry, and replay snapshots. | Extract path search, damage math, and recording in place. Compare complete JSON battle results over recorded seeds after each extraction. Keep action ordering in the simulator. |
| 2 | GA owns configuration and cache keys shared by PSO and Codex. GA interleaves formation operators with the search. | Give shared tuning and formation identity an independent module. Extract the GA formation operators and retain the existing worker contract, evaluation ordering, and deadlines. |
| 3 | Combat and the synergy UI separately count contributors. Synergy descriptions repeat rule values. | Use the authoritative class rules for counts, thresholds, and displayed bonuses. Preserve rank ordering in combat snapshots and activation ordering in the UI. |
| 4 | GameApp mixes navigation, resolved-battle persistence, progression, preparation, and playback. | Extract domain transitions with no UI dependencies. Review report and feature boundaries while preserving mounted state, timers, modal focus and presentation. |
| 5 | Four sprite renderer dependencies point back to their dispatcher for a type. Four unused screens hold the only Lucide imports. | Make renderer imports type-only and remove screens only after checking static, dynamic, test, and string references. Check the lockfile, build output, and browser paths. |
| 6 | The base test suite has no package command and excludes a stale asset test from type checking. | Repair obsolete assertions against current asset and combat contracts, bring the test back into type checking, and add repeatable local test and comparison commands. |
| 7 | Approved assets can share bytes but use different manifest entries. Generated editor logs duplicate two public images. Vite copies the entire raw asset tree into `dist`. | Compare content hashes and check published paths, manifests, CSS, dynamic lookup, Forge references, and browser storage. Preserve approved files and legacy overrides. Remove confirmed generated copies and build duplication when public URL use is accounted for. |
| 8 | The ordinary game startup includes code for an optional Codex. Canvas renderers and the balance tables are also large. | Measure production chunks and defer feature code where workflow and focus can be preserved. Leave the approved drawing routines intact. |

## Baseline

- Vite 8 production build and `tsc --noEmit` passed. The build reported 1,869.67 kB of entry JavaScript (601.08 kB gzip), 135.16 kB of CSS (24.54 kB gzip) and a 102.91 kB AI worker. Vite reported 6.77 seconds while the full suite ran concurrently.
- The full test discovery returned 204 passes and one file-load failure in `combatAssets.test.ts`. Its removed `getUnitAnimationCues` import prevents that file's assertions from running.
- The source inventory covered 171 TypeScript, JavaScript and CSS files under `src`, totaling 115,703 lines. The import audit included static imports, dynamic imports, worker entry, scripts, tests, procedural archives, and documentation references. There are 298 surveyed media files and five groups of exact duplicate contents.
- Campaign and settings use existing localStorage keys. Sprite overrides use a legacy IndexedDB database and localStorage index. No migration or clearing is needed for structural changes.

The game and tool asset systems share the approved art tree. `import.meta.glob`, manifests, the asset resolver and the Forge reference registry define different kinds of reachability. A source file or asset with uncertain external use stays in the repository with its reason recorded in the cleanup report.
