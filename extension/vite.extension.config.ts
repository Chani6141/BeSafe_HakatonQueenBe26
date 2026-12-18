import { defineConfig, loadEnv, type Plugin } from "vite";
import { DEFAULT_BACKEND_URL } from "./src/defaultBackendUrl.ts";

// Builds the extension itself into dist-extension/ (load this folder in chrome://extensions).
// The Playground has its own config, vite.config.ts.
//
// The content script (T11) is not here: Chrome runs it as a classic script, so it has to be one
// file without imports and needs its own build.

const INSTAGRAM = "https://www.instagram.com/*";

function manifest(backendUrl: string): Plugin {
  return {
    name: "warnly-manifest",
    generateBundle() {
      const source = {
        manifest_version: 3,
        name: "Warnly",
        version: "0.1.0",
        description: "Warns about harmful text on Instagram, before you read it or send it.",
        // Instagram: to tell open tabs that the rules changed. Backend: rules, events, reports.
        host_permissions: [INSTAGRAM, `${new URL(backendUrl).origin}/*`],
        permissions: ["storage", "alarms"],
        background: { service_worker: "background.js", type: "module" },
        action: { default_title: "Warnly", default_popup: "popup/popup.html" },
      };
      this.emitFile({ type: "asset", fileName: "manifest.json", source: JSON.stringify(source, null, 2) });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "VITE_");
  return {
    root: "src",
    envDir: "..",
    base: "./",
    plugins: [manifest(env.VITE_BACKEND_URL || DEFAULT_BACKEND_URL)],
    build: {
      outDir: "../dist-extension",
      emptyOutDir: true,
      rollupOptions: {
        input: { background: "src/background/index.ts", popup: "src/popup/popup.html" },
        output: { entryFileNames: "[name].js" },
      },
    },
  };
});
