# Magic & Machines sprite specification

The [master style guide](../tools/asset-forge/style/STYLE_GUIDE.md) applies to character generation. Use extremely chunky retro pixel art, oversized heads, compact bodies, simple eyes, near-black outlines, broad square color clusters and restrained flat shading. The approved female Mage full-body sprite is the primary reference. The Barbarian's wolf-head hood, muzzle, ears and fangs are part of his established silhouette. The [reference manifest](../tools/asset-forge/references/manifest.json) lists the approved Mage and the Humanity and Machine unit idle and attack images.

Humanity uses medieval leather, fabric, fur, armor, wooden weapons and magic. Machines use mechanical armor, gunmetal, circuitry and their established electronic accents. Share silhouette scale and pixel density across factions. Use limited class palettes with hard edges and keep generated highlights in flat blocks. Render and resize with nearest-neighbor sampling.

## Character sheets

- Direction rows run north, northeast, east, southeast, south, southwest, west and northwest from top to bottom.
- New standard sheets generally use eight frames per row and eight directions. Use the approved asset manifest's actual frame count where the animation uses a shorter or longer sequence.
- Frames advance left to right. Sheet width and height follow the actual frame count, frame dimensions, padding and spacing. Irregular layouts use their recorded frame rectangles.
- Record direction order, frames per direction, frame width and height, sheet dimensions, frame rectangles when used, FPS, loop setting and normalized anchor. Preserve animation-specific metadata used by playback.
- The typical character cell is 100×100 with a ground anchor at `{ "x": 0.5, "y": 0.85 }`. Check the specific asset's metadata, especially for idle props, training assets and effects.
- Move animations show takeoff, an airborne hop between hexes and landing, with visible vertical displacement. Keep the anchor and frame ordering consistent across directions.
- Preserve intentional transparent frames, nonstandard frame counts and timing. Keep the approved originals and preserve the actual artwork instead of forcing the sheet through the generation defaults.

## Processing and identity

Keep the original generated file. During staging, use equal-cell extraction, explicit direction row mapping, edge-connected chroma removal when appropriate, alpha normalization at 128 when requested, and nearest-neighbor or block-majority resizing. Keep native pixel edges and intentional offsets. Verify output against the game manifest before approving it.

Use the faction and class mapping in `src/shared/assets/types.ts` and the existing `src/assets` manifests. Preserve `.exe`, `eq_eq_gt`, `E-403`, `Z4P` and `rzr` as established filesystem names. Match the listed files, playback order and existing asset IDs.
