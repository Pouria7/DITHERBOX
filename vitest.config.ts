import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'packages/engine/src/**/*.test.ts',
      'packages/mcp/src/**/*.test.ts',
      'apps/ditherbox/src/**/*.test.ts',
    ],
  },
});
