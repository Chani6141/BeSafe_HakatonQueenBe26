import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Vite serves and builds the local Playground page (extension/playground).
// The extension itself has its own build: vite.extension.config.ts.
export default defineConfig({
  root: "playground",
  plugins: [react()],
  build: {
    outDir: "../dist",
    emptyOutDir: true,
  },
});
