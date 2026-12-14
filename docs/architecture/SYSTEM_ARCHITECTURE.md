# System architecture

```mermaid
flowchart LR
  App[GameApp] --> Campaign[Campaign transitions and persistence]
  App --> Worker[AI worker client]
  App --> Sim[Simulator]
  App --> Codex[On-demand Codex]
  Worker --> Optimizers[GA and PSO]
  Optimizers --> Sim
  Codex --> Sim
  Sim --> Rules[Rules and board geometry]
  Sim --> Record[Snapshots, logs and telemetry]
  Record --> Render[Battlefield, replay and reports]
  Record --> HIM[H.I.M. evidence and narrative]
  Render --> Registry[Runtime asset registry and browser overrides]
  Forge[Asset Forge] --> Files[Approved images and manifests]
  Registry --> Files
```

The React entry renders `GameApp`. It owns navigation, UI state, user inputs and the asynchronous path from army preparation through worker optimization and playback. Campaign transitions consume complete records and return a new state. `src/game/engine` supplies gameplay, optimization and analysis. [Audio playback](../development/AUDIO_FORGE.md) lives under `src/game/audio` and follows the displayed snapshots. Core combat has no dependency on playback or pixel styling.

The worker and its on-demand main-thread fallback call the same simulator. The result schema supports full snapshots for presentation and a lighter path for optimizer fitness. H.I.M. reads evidence, previous deployments and optimizer summaries after combat. Narrative text and drawing code do not decide damage, target selection, campaign rewards or optimizer ranking.

Vite builds the React entry, worker and on-demand Codex. The runtime registry indexes approved files from Vite globs and reads the existing browser override store. Forge reads and writes the approved files through its Node command, which owns the provider, ZIP exporter and image codecs. Shared procedural drawings still render game UI and fallback art. The sprite dispatcher owns composition. Individual renderers import its animation type without adding a runtime dependency.

Use the [dependency findings](REFACTOR_PLAN.md), [combat guide](COMBAT_ENGINE.md) and [state guide](STATE_AND_PERSISTENCE.md) when adding a dependency or new rule.
