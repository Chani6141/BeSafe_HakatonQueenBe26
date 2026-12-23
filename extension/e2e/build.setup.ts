import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { expect, test as setup } from "@playwright/test";
import { EXTENSION_DIST, EXTENSION_ROOT, SERVER_URL } from "./settings";

// Runs once, before the extension tests. If the build fails, they do not run.
setup("build the extension for the fake server", async () => {
  const vite = path.join(EXTENSION_ROOT, "node_modules", "vite", "bin", "vite.js");
  await promisify(execFile)(
    process.execPath,
    [vite, "build", "-c", "vite.extension.config.ts", "--outDir", EXTENSION_DIST, "--emptyOutDir"],
    // "fake": the browser's model is a small stand-in, so the tests never download the real one.
    { cwd: EXTENSION_ROOT, env: { ...process.env, VITE_BACKEND_URL: SERVER_URL, VITE_LOCAL_MODEL: "fake" } },
  );

  const manifest = JSON.parse(readFileSync(path.join(EXTENSION_DIST, "manifest.json"), "utf8"));
  expect(manifest.host_permissions).toContain(`${SERVER_URL}/*`);
});
