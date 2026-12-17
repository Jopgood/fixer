import path from "node:path";
import { defineConfig } from "vitest/config";

/** Tests cover the pure logic in src/lib and src/stores; no DOM, no Tauri. */
export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: { include: ["src/**/*.test.ts"] },
});
