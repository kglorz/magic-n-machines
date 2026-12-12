# State and persistence

## State ownership

| State | Owner and lifecycle |
| --- | --- |
| Campaign, deployed forces, Year and Epoch records, difficulty and H.I.M. memory | `CampaignState` uses [campaign transitions](../../src/game/campaign/progression.ts) and [persistence](../../src/game/engine/persistence.ts). |
| Settings | `GameSettings` has its own load and save path. |
| Bench and board interaction, hover, modal focus, tutorial and undo | React screen state. Formation edits update the authoritative campaign formation. |
| Worker calculation in flight | The GameApp pipeline and worker client present progress and write completed payloads to campaign state. |
| Animation and playback | Active simulation result and playback cursor in GameApp. Replays use an archival deployment and restore the campaign after playback. |
| Approved asset overrides | Legacy browser asset storage and manifest-backed resolver. Forge workspaces are local developer files. |

`progression.ts` constructs the Year log, applies scored outcomes, resets a Year, advances a Year, and archives or retries an Epoch. The React handlers own sounds, modal and screen transitions. The latest result and derived replay state have different lifetimes. Settings and campaign saves are scoped to the browser origin.

Advancing to the next Epoch requires a completed Epoch that Humanity won. The Chronicle still offers review and retry after a defeat.

## Compatibility

The campaign and settings keys remain `epoch_campaign_save_v1` and `epoch_settings_v1`. `migrateCampaignState` checks the battlefield version, migrates or archives old deployments, normalizes narrative history and preserves recorded outcomes. It queues compatible pre-shared tactical profiles as candidates for the shared search and strips obsolete optimization fields. The old player setting migrates to a toggle that applies the shared profile to the player's army. Import and export use the same migration.

`recordYearChronicle` stores the relevant awards and telemetry. Replay compatibility uses the recorded rules and battlefield versions. When reconstructing a replay, use its saved formation, seed and tactical profiles. A legacy record that cannot replay can still appear in the Chronicle.

Old Sprite Studio libraries retain the original IndexedDB database, localStorage index and origin. The game reads approved overrides, and the developer recovery script can export both approval states. See [Studio removal and recovery](../SPRITE_STUDIO_REMOVAL.md).
