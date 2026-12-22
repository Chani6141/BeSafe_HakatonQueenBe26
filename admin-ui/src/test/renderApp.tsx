import { expect } from "vitest";
import { render, waitFor } from "@testing-library/react";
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

/**
 * Like renderApp, but resolves once the app has decided whether there is a session to restore (the
 * full-page checking state is gone and the next screen is showing), so the sign-in screen or the dashboard
 * can be queried at once.
 */
export async function renderAppReady(options: Parameters<typeof renderApp>[0] = {}) {
  const view = renderApp(options);
  // Gone from the gate, and a screen is on the page (a redirect to /login renders nothing for a moment).
  await waitFor(() => {
    expect(document.querySelector(".session-gate")).toBeNull();
    expect(document.body.textContent?.trim()).not.toBe("");
  });
  return view;
}
