import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, 'e2e/**', '.claude/**'],
  },
  resolve: {
    alias: {
      '@': here('.'),
      'server-only': here('./node_modules/server-only/empty.js'),
    },
  },
});
