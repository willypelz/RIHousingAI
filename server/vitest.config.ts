import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'url';

// Tests run against an in-memory store by default, so `npm test` never touches the live
// Firestore. Set TEST_FIRESTORE=live to run them against the database in .env instead.
const live = process.env.TEST_FIRESTORE === 'live';

export default defineConfig({
  test: {
    env: { JWT_SECRET: process.env.JWT_SECRET || 'test-secret' },
    alias: live ? [] : [{
      find: /^(?:\.\.?\/)+(?:src\/)?(?:db\/)?firestore\.js$/,
      replacement: fileURLToPath(new URL('./src/db/memoryStore.ts', import.meta.url)),
    }],
  },
});
