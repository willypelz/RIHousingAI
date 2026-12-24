import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config';

// Language-model evaluation (E5, evaluation/llm). Uses the in-memory store, like the tests.
// Needs ANTHROPIC_API_KEY, or OPENAI_API_KEY with OPENAI_MODEL (or LLM_EVAL_DRY=1 for a free dry run). Run with: npm run evaluate:llm
export default mergeConfig(base, defineConfig({
  test: {
    include: ['evaluation/llm/**/*.llm.ts', 'evaluation/sources/**/*.llm.ts'],
    testTimeout: 6 * 60 * 60 * 1000,
    fileParallelism: false,
  },
}));
