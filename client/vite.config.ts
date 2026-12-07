import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const SERVER = `http://localhost:${process.env.SERVER_PORT ?? 3001}`;

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@lg/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)) },
  },
  server: {
    // host: true → les téléphones du même Wi-Fi peuvent ouvrir la page.
    host: true,
    port: 5173,
    proxy: {
      '/socket.io': { target: SERVER, ws: true },
      '/api': SERVER,
    },
  },
});
