import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' keeps dist/ relocatable: the Signal Party server serves it at /, and a static copy
// (no phones, scores typed by the host) works from any folder. Two pages: the host screen and
// the team phone.
export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: { index: 'index.html', phone: 'phone.html' } },
  },
  // `npm run dev` with `npm run server` beside it: the dev page talks to the real server.
  server: { proxy: { '/api': 'http://localhost:8080', '/ping': 'http://localhost:8080' } },
});
