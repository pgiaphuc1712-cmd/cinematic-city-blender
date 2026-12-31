import { defineConfig } from 'vite';

/**
 * MIDNIGHT CIRCUIT dev server.
 *
 * publicDir = 'assets' so `game/assets/cars/*.glb` is served at `/cars/*.glb`.
 * Those GLBs are COPIES of the user's originals and are gitignored — never committed,
 * and `car_extract/` is never written to by anything in this project.
 *
 * allowedHosts covers the Arena preview host ({port}-{sandboxId}.e2b.app) so the dev server
 * answers the proxy instead of 403-ing it.
 */
export default defineConfig({
  publicDir: 'assets',
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: false,
    allowedHosts: ['.e2b.app', 'localhost'],
  },
  preview: { host: '0.0.0.0', allowedHosts: ['.e2b.app'] },
  build: { target: 'es2022', outDir: 'dist', assetsInlineLimit: 0 },
  // three is a single ESM bundle; letting esbuild pre-bundle it twice (root + webgpu entry)
  // is exactly how the "two copies of three" silent rendering break happens
  optimizeDeps: { exclude: ['three'] },
});
