# Project structure

| To change | Start here |
| --- | --- |
| Unit stats, tiers, ability numbers and class eligibility | [classes.ts](../../src/game/engine/classes.ts) and [casting.ts](../../src/game/engine/casting.ts) |
| Synergy bonuses, contributor counts and rank | [classes.ts](../../src/game/engine/classes.ts), with activation order in [synergyOrder.ts](../../src/game/engine/synergyOrder.ts) and display copy in [synergyPresentation.ts](../../src/game/components/synergyPresentation.ts) |
| Board size, deployment zones, area geometry | [hex.ts](../../src/game/engine/hex.ts) |
| Combat behavior, targeting and predictions | [C++ combat](../../framework/src/magic_machines/combat.cpp), [targeting](../../framework/src/magic_machines/targeting.cpp), reference [simulator.ts](../../src/game/engine/simulator.ts) and [combat/](../../src/game/engine/combat/) |
| GA search and population | [C++ GA](../../framework/src/magic_machines/genetic_search.cpp), reference [ga.ts](../../src/game/engine/ga.ts), [formation operators](../../src/game/engine/optimization/formationOperators.ts), and [opponent archive](../../src/game/engine/optimization/opponentArchive.ts) |
| PSO search and tactical parameters | [C++ unified PSO](../../framework/src/magic_machines/shared_pso.cpp), reference [sharedPso.ts](../../src/game/engine/optimization/sharedPso.ts), [tacticalProfile.ts](../../src/game/engine/optimization/tacticalProfile.ts), and [shared memory](SHARED_TACTICAL_INTELLIGENCE.md) |
| H.I.M. observations and dialogue | [explainer.ts](../../src/game/engine/explainer.ts) and [narrative/](../../src/game/engine/narrative/) |
| Economy, campaigns and saves | [economy.ts](../../src/game/engine/economy.ts), [progression.ts](../../src/game/campaign/progression.ts), and [persistence.ts](../../src/game/engine/persistence.ts) |
| Campaign GA and PSO handoff | [combinedSearch.ts](../../src/game/campaign/combinedSearch.ts) and [cooperation study](../research/GA_PSO_COOPERATION.md) |
| Army preparation | [GameApp.tsx](../../src/game/GameApp.tsx), [TarotPrepFooter.tsx](../../src/game/components/TarotPrepFooter.tsx), [SpriteBench.tsx](../../src/game/components/SpriteBench.tsx), and deployment validation in [economy.ts](../../src/game/engine/economy.ts) |
| Battlefield, replay and report | [HexBoardCanvas.tsx](../../src/game/components/HexBoardCanvas.tsx), [battlePlayback.ts](../../src/game/components/battlePlayback.ts), [ResultPanel.tsx](../../src/game/components/ResultPanel.tsx), and [EpochSummaryScreen.tsx](../../src/game/components/EpochSummaryScreen.tsx) |
| Codex, ability previews and world map | [Codex data and scenario fixtures](../../src/game/codex/) and [Codex screens](../../src/game/components/codex/) |
| Main menu, settings and dialogs | [TitleScreen.tsx](../../src/game/components/TitleScreen.tsx), [Modals.tsx](../../src/game/components/Modals.tsx), and [CampaignSummary.tsx](../../src/game/components/CampaignSummary.tsx) |
| Approved assets and runtime loading | [src/assets/](../../src/assets/), [runtime registry](../../src/shared/assets/), and [public assets](../../public/) |
| Sound effects, music and mixer | [Audio Forge guide](../development/AUDIO_FORGE.md), [generator](../../tools/audio-forge/) and [playback](../../src/game/audio/) |
| Asset generation and export | [Asset Forge](../../tools/asset-forge/) and the [generation guide](../development/ASSET_GENERATION.md) |
| Headless experiments | [C++ study](../../framework/benchmarks/study.cpp), [experiment settings](../../tools/benchmarks/study.v1.json) and [results](../research/FRAMEWORK_EVALUATION.md) |
| Tests and benchmarks | Colocated `*.test.ts` files, [Asset Forge tests](../../tools/asset-forge/assetForge.test.ts), and [combat benchmark](../../tools/benchmarks/combat.ts) |
| C++ computational framework migration | [Migration audit and build guide](CPP_MIGRATION.md), [native framework](../../framework/), and [parity comparison](../../tools/benchmarks/frameworkParity.ts) |

For new mechanics, start in the gameplay module that owns the rule and add a deterministic engine test. Wire UI, simulations, telemetry or persisted state only where the feature uses them. A new feature can live in its own directory when it has several related modules and a stable entry point.
