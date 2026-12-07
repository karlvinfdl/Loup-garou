import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Le disque est en exFAT (pas de liens symboliques) : on relie @lg/shared par un alias.
export default defineConfig({
  resolve: {
    alias: {
      '@lg/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)),
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
    // Certaines suites simulent des parties entières (jusqu'à 18 joueurs) : plus lent sur un PC chargé.
    testTimeout: 30_000,
  },
});
