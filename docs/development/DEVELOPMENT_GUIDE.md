# Development guide

Use Node.js 22.12 or later. Install the package lock with `npm ci`, then run `npm run dev`. Vite serves on port 3000 by default. The game and offline tools run without service credentials.

```sh
npm ci
npm run dev
npm run lint
npm test
npm run build
npm run preview
```

Use the [project map](../architecture/PROJECT_STRUCTURE.md) to locate the mechanic or feature you are changing. Run the targeted tests first, then the full suite and production build before publishing a structural change. Vite regenerates the default build output. Pass `npm run build -- --outDir <directory>` to build into a separate directory with the legacy raw asset URLs included.

Use the [Asset Forge guide](ASSET_GENERATION.md) for staged requests, approved references, processing, validation and export. The provider credential is used only by the Node-side generator. Keep generated jobs and archives in an ignored workspace.
