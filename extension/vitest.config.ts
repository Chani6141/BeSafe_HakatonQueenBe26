import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Component tests run in jsdom (a simulated browser) with Testing Library.
// Run them with `npm test` (see scripts/run-vitest.mjs for why it is not plain `vitest`).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    // Process CSS files so "?inline" imports contain real CSS in tests
    // (by default Vitest replaces CSS with an empty string).
    css: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.mjs"],
  },
});
