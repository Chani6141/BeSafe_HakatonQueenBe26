import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Vite serves and builds the local Playground page (extension/playground).
// The real extension bundle (content script, service worker) belongs to T11/T12.
export default defineConfig({
  root: "playground",
  plugins: [react()],
  build: {
    outDir: "../dist",
    emptyOutDir: true,
  },
});
