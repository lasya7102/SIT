import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// In development, requests to /api are forwarded to the Express server,
// so the browser sees one origin and the HTTP-only cookie works without CORS trouble.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Component tests: `npm test` (Vitest + React Testing Library, simulated browser). No network is used.
  test: { environment: 'jsdom', globals: true, setupFiles: './src/test/setup.js', css: false },
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://localhost:5000', changeOrigin: true } },
  },
});
