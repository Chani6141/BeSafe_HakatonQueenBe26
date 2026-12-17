import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { App } from "../App";
import { ApiClientProvider, createMockApiClient, type ApiClient, type MockOptions } from "../api";
import { AuthProvider } from "../auth/AuthProvider";
import { LanguageProvider } from "../i18n/LanguageProvider";
import type { Language } from "../i18n/messages";

/** Renders the whole app (router + language + auth) the way main.tsx does, with an in-memory router. */
export function renderApp({
  route = "/",
  language = "en",
  client,
  mock,
}: {
  route?: string;
  language?: Language;
  client?: ApiClient;
  mock?: MockOptions;
} = {}) {
  const api = client ?? createMockApiClient({ latencyMs: 0, ...mock });
  const view = render(
    <MemoryRouter initialEntries={[route]}>
      <LanguageProvider initial={language}>
        <ApiClientProvider client={api}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ApiClientProvider>
      </LanguageProvider>
    </MemoryRouter>,
  );
  return { ...view, api };
}
