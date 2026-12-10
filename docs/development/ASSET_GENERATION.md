# M&M Asset Forge

Run the toolkit from the repository checkout with Node.js 22.12 or later and `npm ci`. It uses the same procedural sprite drawings, metadata and pixel export routines that supplied Sprite Studio. The command-line entry is `npm run asset-forge -- --help`.

| Module | Responsibility |
| --- | --- |
| `request.ts`, `prompt.ts`, `style/`, `references/` | Parse request manifests, apply the master style, select approved reference files and record their hashes |
| `providers/gemini.ts` | Adapt Google Gen AI image requests and return the original image bytes |
| `processing/` | Read PNG/JPEG, segment and normalize sheets, slice frames, validate metadata and provide the existing procedural canvas |
| `export/` | Register explicitly approved output, create procedural archives and recover old browser libraries |
| `workspace/` | Hold local jobs, originals, processed PNGs, metadata and backups outside the bundled asset tree |

## Character and animation jobs

Use [the character request](../../tools/asset-forge/examples/mage-portrait.json) for a portrait or [the animation request](../../tools/asset-forge/examples/knight-hop.json) for an eight-direction sheet. Copy an example to a local JSON file and give the request a unique ID. The portrait example is a development prompt and its output should be reviewed against existing approved art before any registration.

```sh
npm run asset-forge -- prompt tools/asset-forge/examples/mage-portrait.json
npm run asset-forge -- prompt tools/asset-forge/examples/knight-hop.json
```

The request names a category, subject, appearance, animation, frame grid, provider configuration, processing settings and optional game destination. The [reference manifest](../../tools/asset-forge/references/manifest.json) links approved artwork to its original metadata. Character requests attach the master Mage and, for a known unit, its idle reference. Animation requests also attach the same unit's attack reference. Use `references` to add entries from the library. Effects, environment and interface requests use references from their own category.

For the Gemini command, set `GEMINI_API_KEY` in the shell or in the ignored `.env.local`. Use an image-generation model available to your API project. The examples choose `gemini-2.5-flash-image` and the request can select a different compatible model and supported image size or aspect ratio. The game and offline Forge commands run without credentials. Check provider access and billing before invoking generation. [Gemini image generation documentation](https://ai.google.dev/gemini-api/docs/image-generation)

```sh
npm run asset-forge -- generate tools/asset-forge/examples/knight-hop.json
```

The command prints a new job directory under `tools/asset-forge/workspace/`. It saves the effective prompt, normalized request, reference IDs and SHA-256 hashes, and the original response images. If Gemini returns multiple images, the first is the default input and the other originals remain in the job. To try a different one, import it into its own job with the same request.

For Google AI Studio or another approved generation environment, use `prompt` to print the complete prompt and ordered reference paths. Attach those files to the request in that environment, save the resulting PNG or JPEG and import it locally.

```sh
npm run asset-forge -- import tools/asset-forge/examples/knight-hop.json path/to/original.png
npm run asset-forge -- process path/to/job
npm run asset-forge -- validate path/to/job
npm run asset-forge -- frame path/to/job 4 0 south-hop-frame.png
```

`process` derives equal source cell sizes from the sheet dimensions, grid, optional outer padding and spacing. It can reorder direction rows, remove an explicitly selected edge-connected background color, convert alpha at threshold 128, resize by nearest neighbor or block-majority sampling, and optionally align the opaque bounds to the specified anchor. A request can keep original alpha using `alphaThreshold: null`. Alignment is opt-in because auto-aligning feet can flatten a hop or remove a deliberate offset. The processed PNG and metadata are written beside the unchanged original. Frame extraction uses zero-based indices. Validation checks dimensions, direction and anchor declarations, transparency requirements, and reports indices of empty frames for review.

## Review and register

Inspect the original, the processed sheet, frames and validation metadata together. Check silhouettes, direction poses, movement, alignment, empty frames and any source margin assumptions before approval. Run `approve` only after choosing a job for the game.

```sh
npm run asset-forge -- approve path/to/job
npm run asset-forge -- approve path/to/job --replace
```

The default registration path for a known unit animation comes from the game's faction/class mapping. A character request can register a portrait with `target.portrait` set to `icon`, `bust` or `full_body`. Static targets can name `target.manifest` and `target.key` for the existing effect, battlefield or interface registries. New unit classes need their game class, unit folder, registry entry and manifest added in a normal code change before Forge can register their sheets. Other asset categories can be staged and exported for review while their registry adapters are developed.

Replacing a registered asset requires `--replace`. Each approval saves the previous manifest, target path and any previous PNG in the job's `approval-backup-*` folder. Review the changed game PNG and manifest in version control before shipping. To roll back, restore the saved manifest and previous PNG to the paths recorded in `target.json`. For a newly added image, remove the added file after restoring the manifest.

## Procedural sources and legacy artwork

```sh
npm run asset-forge -- bake tools/asset-forge/workspace/procedural-build
npm run asset-forge -- procedural-zip svg tools/asset-forge/workspace/procedural-sheet-suite.zip
```

`bake` renders the existing procedural source into a new directory of PNGs and manifests. The destination must be new. `procedural-zip` retains the old combined Studio export with SVG or native and 4× PNG output. Make the destination's parent directory first and choose a new filename. The shared procedural drawings stay in `src/engine/` because the game still uses a number of them for rendering and fallbacks.

Legacy browser-only files can be exported at their original origin and extracted with `recover-browser`. See the [browser recovery instructions](../SPRITE_STUDIO_REMOVAL.md#recover-a-legacy-browser-library).

## Troubleshooting and extension

If generation fails before producing an image, check the development credential, model availability, quota, reference size and provider response. The staged prompt and reference hashes remain available. Provider images in formats other than PNG or JPEG are saved as original bytes with a `.bin` extension. Convert those images to PNG and import them for local processing. If processing rejects the grid, inspect the original and correct the row ordering, spacing or crop in a new request. For a transparent silhouette with clipping, turn off feet alignment or revise the anchor and cell size. Existing approved images can be used as offline fixtures without calling Gemini.

Add future categories by extending the request type, relevant style and references, processing options and a registry adapter when needed. Keep category-specific requirements in the request and its references so a character sprite layout does not apply to scenery or UI art.
