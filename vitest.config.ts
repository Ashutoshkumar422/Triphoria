import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@hotel-rate-comparator/shared/comparison': path.resolve(
        __dirname,
        'packages/shared/src/utils/rateComparison.ts',
      ),
      '@hotel-rate-comparator/shared': path.resolve(__dirname, 'packages/shared/src/index.ts'),
      '@hotel-rate-comparator/temporal': path.resolve(__dirname, 'packages/temporal/src/index.ts'),
    },
  },
  test: {
    globals: true,
    testTimeout: 60000,
    hookTimeout: 60000,
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    environment: 'node',
    pool: 'forks',
  },
});

