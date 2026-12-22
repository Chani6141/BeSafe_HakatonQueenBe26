import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import { ApiClientProvider, createMockApiClient, createRealApiClient, parseScenario } from "./api";
import { AuthProvider } from "./auth/AuthProvider";
import { LanguageProvider } from "./i18n/LanguageProvider";
import { routerBasename } from "./routing";
import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";

// Which API the app talks to:
//  - the production build (`npm run build`) always uses the real Admin API on the same origin, with
//    the server's HttpOnly session cookie. `import.meta.env.DEV` is a build-time constant (false),
//    so the mock branch below and the mock data are removed from the production bundle.
//  - `npm run dev` uses the in-memory mock, whose sign-in ("warnly-demo") is a visible demo value
//    and not authentication. `?scenario=` (see api/scenarios.ts) picks its behavior.
const client =
  import.meta.env.DEV
    ? createMockApiClient({ scenario: parseScenario(window.location.search) })
    : createRealApiClient();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter basename={routerBasename(import.meta.env.BASE_URL)}>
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
