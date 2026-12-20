import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Shared by vite.config.ts and vitest.config.ts so the app and the tests resolve the official
// contract and the T06 matcher identically. The rule engine is imported from its sources (it has
// no runtime dependencies, so nothing has to be installed or built for it).
export const sharedAlias = {
  "@besafe/shared": fileURLToPath(new URL("../packages/shared/src/index.ts", import.meta.url)),
  "@besafe/rule-engine": fileURLToPath(new URL("../packages/rule-engine/src/index.ts", import.meta.url)),
};

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: sharedAlias,
    // packages/shared brings its own Zod; make sure exactly one copy ends up in the bundle.
    dedupe: ["zod"],
  },
  server: {
    // Allow the dev server to read ../packages/shared (source) and ../docs/mocks (official mocks).
    fs: { allow: [".."] },
  },
});
