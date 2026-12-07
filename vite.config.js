import { defineConfig } from 'vite';

// Relative base so the built files work at a domain root or a GitHub Pages project path.
export default defineConfig({
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
});
