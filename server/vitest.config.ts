import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'url';

// Tests run against an in-memory store by default, so `npm test` never touches the live
// Firestore. Set TEST_FIRESTORE=live to run them against the database in .env instead.
const live = process.env.TEST_FIRESTORE === 'live';
// npm run test:emulator sets REQUIRE_EMULATOR=1: refuse to run unless the Firestore emulator is the target,
// so a missing emulator can never send test writes to the live database.
if (live && process.env.REQUIRE_EMULATOR === '1' && !process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error('REQUIRE_EMULATOR=1 but FIRESTORE_EMULATOR_HOST is not set: refusing to run against a live database.');
}

export default defineConfig({
  test: {
    env: { JWT_SECRET: process.env.JWT_SECRET || 'test-secret' },
    alias: live ? [] : [{
      find: /^(?:\.\.?\/)+(?:src\/)?(?:db\/)?firestore\.js$/,
      replacement: fileURLToPath(new URL('./src/db/memoryStore.ts', import.meta.url)),
    }],
  },
});
