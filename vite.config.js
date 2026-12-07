import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Writes dist/version.json with the commit Render is building (null locally),
// so the Deploy workflow can tell when the static site serves a new release.
function versionFile() {
  return {
    name: 'version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ commit: process.env.RENDER_GIT_COMMIT || null }),
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), versionFile()],
  server: {
    // In dev, the Express server (npm run server) handles every /api route.
    // In production, the Render static site rewrites /api/* to the backend.
    proxy: {
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
      },
      '/api/roommates': {
        target: 'http://localhost:5001',
        changeOrigin: true,
      },
      '/api/forum': {
        target: 'http://localhost:5001',
        changeOrigin: true,
      },
    },
  },
});
