import { copyFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { build, defineConfig, loadEnv, type Plugin } from "vite";
import { DEFAULT_BACKEND_URL } from "./src/defaultBackendUrl.ts";

// Builds the extension itself into dist-extension/ (load this folder in chrome://extensions).
// The Playground has its own config, vite.config.ts.
//
// The content script (T11) has a second build, started by the contentScript plugin below:
// Chrome runs it as a classic script, so it has to be one file without imports.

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
        // offscreen: the hidden page where the model runs (T22).
        permissions: ["storage", "alarms", "offscreen"],
        // The model's runtime is WebAssembly, which an extension page may run only with this.
        content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" },
        background: { service_worker: "background.js", type: "module" },
        action: { default_title: "Warnly", default_popup: "popup/popup.html" },
        // The scanner (T11). Instagram changes pages without loading them again, so one run per tab is enough.
        content_scripts: [
          { matches: [INSTAGRAM], js: ["content.js"], run_at: "document_idle" },
          {
            matches: ["http://127.0.0.1/app/*", "https://warnly.onrender.com/app/*"],
            include_globs: ["http://127.0.0.1:5188/app/*", "https://warnly.onrender.com/app/*"],
            js: ["dashboard.js"], run_at: "document_start",
          },
        ],
      };
      this.emitFile({ type: "asset", fileName: "manifest.json", source: JSON.stringify(source, null, 2) });
    },
  };
}

/**
 * Builds src/content/index.ts into content.js, in the same folder, after the main build.
 * One file with everything inside (React, the UI kit, the rule engine), and no import or export.
 */
function contentScript(mode: string): Plugin {
  let outDir = "";
  return {
    name: "warnly-content-script",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      await build({
        configFile: false,
        mode,
        logLevel: "warn",
        plugins: [react()],
        // React reads it, and Chrome has no "process". Library builds do not replace it by themselves.
        define: { "process.env.NODE_ENV": JSON.stringify("production") },
        build: {
          outDir,
          emptyOutDir: false,
          lib: {
            entry: path.resolve(import.meta.dirname, "src/content/index.ts"),
            formats: ["iife"],
            name: "WarnlyContent",
            fileName: () => "content.js",
          },
        },
      });
    },
  };
}

/**
 * The WebAssembly runtime of the model (T22), copied to ort/. Transformers.js would load it from
 * a CDN, and an extension may run only its own code. Only the plain CPU build is used.
 */
function modelRuntime(): Plugin {
  let outDir = "";
  // The build that Transformers.js asks for when it runs on the CPU.
  const files = ["ort-wasm-simd-threaded.asyncify.mjs", "ort-wasm-simd-threaded.asyncify.wasm"];
  return {
    name: "warnly-model-runtime",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const from = path.resolve(import.meta.dirname, "node_modules/onnxruntime-web/dist");
      mkdirSync(path.join(outDir, "ort"), { recursive: true });
      for (const file of files) copyFileSync(path.join(from, file), path.join(outDir, "ort", file));
      // Vite also copies the .wasm next to the code, but wasmPaths points to ort/: drop the
      // unused copy (27 MB).
      const assets = path.join(outDir, "assets");
      for (const file of readdirSync(assets)) {
        if (/^ort-wasm.*\.wasm$/.test(file)) rmSync(path.join(assets, file));
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "VITE_");
  return {
    root: "src",
    envDir: "..",
    base: "./",
    plugins: [manifest(env.VITE_BACKEND_URL || DEFAULT_BACKEND_URL), contentScript(mode), modelRuntime()],
    build: {
      outDir: "../dist-extension",
      emptyOutDir: true,
      rollupOptions: {
        input: {
          background: "src/background/index.ts",
          dashboard: "src/dashboard.ts",
          popup: "src/popup/popup.html",
          offscreen: "src/offscreen/offscreen.html",
        },
        output: { entryFileNames: "[name].js" },
      },
    },
  };
});
