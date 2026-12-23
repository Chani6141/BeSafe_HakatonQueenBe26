import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrowserRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "./App";
import { ApiClientProvider, createMockTransport, createRealApiClient, MOCK_PASSWORD, type Transport } from "./api";
import { AuthProvider } from "./auth/AuthProvider";
import { LanguageProvider } from "./i18n/LanguageProvider";
import { routerBasename } from "./routing";

// The whole app wired the way the production build is: the real fetch transport and a
// BrowserRouter with the "/app" basename. The "server" behind fetch is the in-memory Admin API,
// so no network is used, but every request really goes through createFetchTransport.
function fetchFrom(server: Transport, seen: string[]): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "https://dashboard.example");
    seen.push(`${init?.method} ${url.pathname}${url.search}`);
    const query = Object.fromEntries(url.searchParams);
    const answer = await server({
      method: init?.method as "GET" | "POST" | "PATCH" | "DELETE",
      path: url.pathname,
      query: Object.keys(query).length > 0 ? query : undefined,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    });
    if (answer.status === 204 || answer.body === undefined) return new Response(null, { status: answer.status });
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
}

function renderAt(path: string, baseUrl: string, seen: string[] = []) {
  window.history.pushState({}, "", path);
  const server = createMockTransport({ latencyMs: 0, scenario: "demo" });
  const client = createRealApiClient({ fetch: fetchFrom(server, seen) });
  render(
    <BrowserRouter basename={routerBasename(baseUrl)}>
      <LanguageProvider initial="en">
        <ApiClientProvider client={client}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ApiClientProvider>
      </LanguageProvider>
    </BrowserRouter>,
  );
  return seen;
}

describe("routerBasename", () => {
  it.each([
    ["/", "/"],
    ["", "/"],
    ["/app/", "/app"],
    ["/app", "/app"],
    ["/app//", "/app"],
  ])("%j -> %j", (base, expected) => expect(routerBasename(base)).toBe(expected));
});

describe("the dashboard under /app with the real transport", () => {
  beforeEach(() => window.history.pushState({}, "", "/"));
  afterEach(() => window.history.pushState({}, "", "/"));

  it("sends a reload on a deep link to the sign-in screen and keeps the /app prefix in every URL", async () => {
    renderAt("/app/reports", "/app/");
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/app/login");
  });

  it("signs in, navigates, and signs out through the real transport", async () => {
    const user = userEvent.setup();
    const seen = renderAt("/app/rules", "/app/");
    await user.type(await screen.findByLabelText(/password/i, { selector: "input" }), MOCK_PASSWORD);
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Rules" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/app/rules");
    await user.click(screen.getByRole("link", { name: "Reports" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Reports" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/app/reports");
    await user.click(screen.getByRole("link", { name: "Statistics" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Statistics" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/app/statistics");

    // The API calls are plain, same-origin, un-prefixed paths: the /app prefix is only for pages.
    // On start the app asks whether a session exists (none yet), then signs in.
    expect(seen.slice(0, 2)).toEqual(["GET /admin/session", "POST /admin/session"]);
    expect(seen.some((line) => line.startsWith("GET /admin/rules"))).toBe(true);
    expect(seen.some((line) => line.startsWith("GET /admin/reports?"))).toBe(true);
    expect(seen.some((line) => line.startsWith("GET /admin/stats"))).toBe(true);
    expect(seen.every((line) => / \/admin\//.test(line))).toBe(true);

    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
    expect(seen).toContain("DELETE /admin/session");
    await waitFor(() => expect(window.location.pathname).toBe("/app/login"));
  });

  it("shows a wrong password as the inline error, without leaving the sign-in screen", async () => {
    const user = userEvent.setup();
    renderAt("/app/login", "/app/");
    await user.type(await screen.findByLabelText(/password/i, { selector: "input" }), "not-the-password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong password. Please try again.");
    expect(window.location.pathname).toBe("/app/login");
  });

  it("opens a rule editor URL after signing in", async () => {
    const user = userEvent.setup();
    renderAt("/app/login", "/app/");
    await user.type(await screen.findByLabelText(/password/i, { selector: "input" }), MOCK_PASSWORD);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByRole("heading", { level: 1, name: "Rules" });
    await user.click((await screen.findAllByRole("link", { name: /^Edit rule_/ }))[0]);
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/app\/rules\/.+/));
  });

  it("works the same at the root, as in the dev server and in the other tests", async () => {
    renderAt("/rules", "/");
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");
  });
});
