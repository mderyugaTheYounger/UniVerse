import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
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
