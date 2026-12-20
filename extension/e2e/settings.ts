import path from "node:path";

/** The tests build the extension for this address, and the fake server listens on it. */
export const SERVER_PORT = Number(process.env.E2E_PORT || 43117);
export const SERVER_URL = `http://127.0.0.1:${SERVER_PORT}`;

/**
 * The installed Microsoft Edge. To use Playwright's own Chromium, run
 * `npx playwright install chromium` once and set E2E_CHANNEL=chromium.
 */
export const BROWSER_CHANNEL = process.env.E2E_CHANNEL || "msedge";

export const EXTENSION_ROOT = path.resolve(import.meta.dirname, "..");
export const EXTENSION_DIST = path.join(EXTENSION_ROOT, "dist-e2e");
