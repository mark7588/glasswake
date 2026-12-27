import { defineConfig } from 'vite';

// Relative paths, so the built game works from any folder or host.
export default defineConfig({ base: './', build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 } });
