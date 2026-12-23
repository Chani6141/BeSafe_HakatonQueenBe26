/**
 * Build-time settings of the extension.
 *
 * - `npm run build:ext` talks to the backend. `npm run build:ext:mock` answers from docs/mocks.
 * - Set VITE_BACKEND_URL to use a backend that is not on this computer. The manifest gets
 *   permission for exactly this address (see vite.extension.config.ts).
 */
import { DEFAULT_BACKEND_URL } from "./defaultBackendUrl";

export const BACKEND_URL: string = import.meta.env.VITE_BACKEND_URL || DEFAULT_BACKEND_URL;

export const API_MODE: "mock" | "real" = import.meta.env.MODE === "mock" ? "mock" : "real";

// The local editor and Render can issue the same version for different rule sets.
export const LOCAL_DASHBOARD = API_MODE === "real" && BACKEND_URL === "http://127.0.0.1:5188";

/**
 * The model in the browser (T22). "fake" (the e2e tests and the mock build) uses the rules in
 * place of the real model, which downloads about 120 MB the first time.
 */
export const LOCAL_MODEL: "real" | "fake" =
  import.meta.env.VITE_LOCAL_MODEL === "fake" || API_MODE === "mock" ? "fake" : "real";
