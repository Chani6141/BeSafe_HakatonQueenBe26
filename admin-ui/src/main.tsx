import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import { ApiClientProvider, createMockApiClient, parseScenario } from "./api";
import { AuthProvider } from "./auth/AuthProvider";
import { LanguageProvider } from "./i18n/LanguageProvider";
import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";

// MOCK ONLY: T14 always talks to an in-memory fake Admin API. Its sign-in ("warnly-demo") is a visible
// demo value in this bundle, not real authentication. Do NOT deploy this build as a live admin app;
// the follow-up task replaces it with a real transport and server-side sessions.
// `?scenario=` (see api/scenarios.ts) picks the mock's behavior.
const client = createMockApiClient({ scenario: parseScenario(window.location.search) });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <LanguageProvider>
        <ApiClientProvider client={client}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ApiClientProvider>
      </LanguageProvider>
    </BrowserRouter>
  </StrictMode>,
);
