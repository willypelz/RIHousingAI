import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config';

// Research evaluation (see evaluation/README.md). Uses the same in-memory store as the
// tests, so it never touches the live Firestore. Run with: npm run evaluate
export default mergeConfig(base, defineConfig({
  test: {
    include: ['evaluation/**/*.eval.ts'],
    testTimeout: 900_000,
    fileParallelism: false,
  },
}));
