import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: {
      // A guard for the bundler. Tests call route handlers directly.
      "server-only": new URL("./node_modules/server-only/empty.js", import.meta.url).pathname, "@": fileURLToPath(new URL(".", import.meta.url)) } },
  // Each file gets its own database (tests/setup.ts), so files can run in parallel.
  test: { include: ["tests/**/*.test.ts"], testTimeout: 30_000, hookTimeout: 30_000 },
});
