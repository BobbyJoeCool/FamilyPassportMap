/** Registers the fresh SQLite test fixture and test timeout for the Express API. */
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    setupFiles: ["./tests/setup.ts"],
    testTimeout: 15000,
  },
});
