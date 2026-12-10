# Magic & Machines

Magic & Machines is a single-player hex-grid auto-battler. Lead Humanity against H.I.M., a Machine Overlord that adapts to your deployments.

Use Node.js 22.12 or later to install, run, and build the game.

```sh
npm ci
npm run dev
npm run lint
npm test
npm run build
```

The normal app opens directly to the game. Browser saves remain on the origin where they were created.

Start with the [project map](docs/architecture/PROJECT_STRUCTURE.md), [development guide](docs/development/DEVELOPMENT_GUIDE.md), and [testing guide](docs/development/TESTING_GUIDE.md). The [refactor implementation report](docs/maintenance/REFACTOR_CHANGELOG.md) records the measured baseline and final verification.

M&M Asset Forge is an internal developer toolkit. See the [generation workflow](docs/development/ASSET_GENERATION.md), [sprite specification](docs/SPRITE_SPECIFICATION.md), and [Studio removal and recovery notes](docs/SPRITE_STUDIO_REMOVAL.md).
