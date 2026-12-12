import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { cp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
const wasmHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

// Reference optimizers remain available to parity tests. Reject executable
// imports from either production entry point, including dynamic chunks.
function checkComputationBoundary(): Plugin {
  const reference = /\/game\/engine\/(?:ga|pso|simulator|fitness|optimization\/(?:sharedPso|epochValidation|intelligenceEvaluation))\.ts$/;
  return {
    name: 'check-computation-boundary',
    apply: 'build',
    generateBundle(_, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type !== 'chunk') continue;
        for (const id of Object.keys(file.modules)) {
          if (reference.test(id.replaceAll('\\', '/'))) this.error(`Reference computation in ${file.fileName}: ${id}`);
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      checkComputationBoundary(),
      // Keep direct /src/assets URLs available for legacy consumers.
      {
        name: 'copy-unbundled-src-assets',
        apply: (config, {command}) => command === 'build' && !config.build?.ssr,
        async writeBundle({ dir }) {
          if (!dir) return;
          await cp(resolve(projectRoot, 'src/assets'), resolve(dir, 'src/assets'), { recursive: true });
        },
      },
    ],
    worker: { plugins: () => [checkComputationBoundary()] },
    resolve: {
      alias: {
        '@': projectRoot,
      },
    },
    server: {
      headers: wasmHeaders,
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: { headers: wasmHeaders },
  };
});
