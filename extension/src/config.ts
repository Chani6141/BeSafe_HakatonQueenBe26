/**
 * Build-time settings of the extension.
 *
 * - `npm run build:ext` talks to the backend. `npm run build:ext:mock` answers from docs/mocks.
 * - Set VITE_BACKEND_URL to use a backend that is not on this computer. The manifest gets
 *   permission for exactly this address (see vite.extension.config.ts).
 * - Set VITE_WATCHLIST_TOKEN to the Bearer token of a watchlist:incident grant (see
 *   docs/ai-mode.md). Without a valid token the extension sends no watchlist incident at all.
 */
import { DEFAULT_BACKEND_URL } from "./defaultBackendUrl";

export const BACKEND_URL: string = import.meta.env.VITE_BACKEND_URL || DEFAULT_BACKEND_URL;

export const API_MODE: "mock" | "real" = import.meta.env.MODE === "mock" ? "mock" : "real";

// The local editor and Render can issue the same version for different rule sets.
export const LOCAL_DASHBOARD = API_MODE === "real" && BACKEND_URL === "http://127.0.0.1:5188";

/** 32 random bytes as base64url (43 characters), the format the server accepts (backend/src/watchlist.ts). */
const WATCHLIST_TOKEN_FORMAT = /^[A-Za-z0-9_-]{43,128}$/;

/** The token, or null when it is missing or has the wrong format. Never log it. */
export function readWatchlistToken(value: unknown): string | null {
  const token = typeof value === "string" ? value.trim() : "";
  return WATCHLIST_TOKEN_FORMAT.test(token) ? token : null;
}

export const WATCHLIST_TOKEN: string | null = readWatchlistToken(import.meta.env.VITE_WATCHLIST_TOKEN);
