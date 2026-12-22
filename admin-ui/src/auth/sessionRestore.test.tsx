import { StrictMode } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { ApiClientProvider, ApiError, createMockApiClient, type ApiClient } from "../api";
import { LanguageProvider } from "../i18n/LanguageProvider";
import { renderApp } from "../test/renderApp";
import { signInThroughUi } from "../test/signIn";
import { AuthProvider, useAuth } from "./AuthProvider";

const signInHeading = { name: "Team sign-in" };

/** A promise the test settles by hand, to decide exactly when an answer "arrives". */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function clientWith(overrides: Partial<ApiClient>, mock: Parameters<typeof createMockApiClient>[0] = {}): ApiClient {
  return { ...createMockApiClient({ latencyMs: 0, ...mock }), ...overrides };
}

describe("restoring a session on start", () => {
  it("keeps a valid session on the page that was asked for, without showing the sign-in screen", async () => {
    renderApp({ route: "/reports", mock: { signedIn: true } });
    expect(await screen.findByRole("heading", { level: 1, name: "Reports" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", signInHeading)).not.toBeInTheDocument();
  });

  it("keeps a valid session on a deep link (the rule editor)", async () => {
    renderApp({ route: "/rules/rule_12", mock: { signedIn: true } });
    // The editor loaded the rule from the URL: a stable field of it, not a heading that the loading state also uses.
    expect(await screen.findByRole("switch")).toBeInTheDocument();
    expect(screen.getByText("rule_12")).toBeInTheDocument();
    expect(screen.queryByRole("heading", signInHeading)).not.toBeInTheDocument();
  });

  it("sends the person to sign-in when there is no session, and brings them back to the page they asked for", async () => {
    const user = userEvent.setup();
    renderApp({ route: "/statistics" });
    expect(await screen.findByRole("heading", signInHeading)).toBeInTheDocument();
    await signInThroughUi(user);
    expect(await screen.findByRole("heading", { level: 1, name: "Statistics" })).toBeInTheDocument();
  });

  it("treats an expired session (401) as signed out", async () => {
    renderApp({ route: "/rules", mock: { signedIn: true, scenario: "unauthorized" } });
    expect(await screen.findByRole("heading", signInHeading)).toBeInTheDocument();
  });

  it("goes to the Rules page from /login when the session is still valid", async () => {
    renderApp({ route: "/login", mock: { signedIn: true } });
    expect(await screen.findByRole("heading", { level: 1, name: "Rules" })).toBeInTheDocument();
  });

  it("shows only a loading state while it checks: no sign-in form, no dashboard", async () => {
    const check = deferred<boolean>();
    const client = clientWith({ checkSession: () => check.promise });
    renderApp({ route: "/rules", client });
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    expect(screen.queryByRole("heading", signInHeading)).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    await act(async () => check.resolve(false));
    expect(await screen.findByRole("heading", signInHeading)).toBeInTheDocument();
  });

  it("shows the same loading state on the sign-in route, so a signed-in person never sees the form flash", async () => {
    const check = deferred<boolean>();
    const client = clientWith({ checkSession: () => check.promise }, { signedIn: true });
    renderApp({ route: "/login", client });
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByLabelText(/password/i, { selector: "input" })).not.toBeInTheDocument();
    await act(async () => check.resolve(true));
    expect(await screen.findByRole("heading", { level: 1, name: "Rules" })).toBeInTheDocument();
  });

  it("does not request any protected data until the session is known", async () => {
    const check = deferred<boolean>();
    const listRules = vi.fn(createMockApiClient({ latencyMs: 0, signedIn: true }).listRules);
    renderApp({ route: "/rules", client: clientWith({ checkSession: () => check.promise, listRules }) });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(listRules).not.toHaveBeenCalled();
    await act(async () => check.resolve(true));
    await waitFor(() => expect(listRules).toHaveBeenCalled());
  });

  it("stores nothing in the browser", async () => {
    renderApp({ route: "/rules", mock: { signedIn: true } });
    await screen.findByRole("heading", { level: 1, name: "Rules" });
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });
});

describe("when the server cannot be asked", () => {
  it.each([
    ["the network fails", new ApiError(0, "NETWORK", "The server could not be reached.")],
    ["the server answers 500", new ApiError(500, "INTERNAL_ERROR", "Internal server error.")],
    ["the server answers 503 with no usable body", new ApiError(503, "INVALID_RESPONSE", "Unexpected error response.")],
  ])("%s: says so with a retry, and does not pretend the session is gone", async (_name, failure) => {
    const user = userEvent.setup();
    const checkSession = vi.fn().mockRejectedValueOnce(failure).mockResolvedValue(true);
    renderApp({ route: "/reports", client: clientWith({ checkSession }, { signedIn: true }) });

    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach the server");
    expect(screen.queryByRole("heading", signInHeading)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Reports" })).toBeInTheDocument();
    expect(checkSession).toHaveBeenCalledTimes(2);
  });

  it("a retry that finds no session goes to sign-in", async () => {
    const user = userEvent.setup();
    const checkSession = vi.fn().mockRejectedValueOnce(new ApiError(0, "NETWORK", "x")).mockResolvedValue(false);
    renderApp({ route: "/rules", client: clientWith({ checkSession }) });
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", signInHeading)).toBeInTheDocument();
  });

  it("shows the loading state again while a retry is running", async () => {
    const user = userEvent.setup();
    const second = deferred<boolean>();
    const checkSession = vi.fn().mockRejectedValueOnce(new ApiError(0, "NETWORK", "x")).mockReturnValueOnce(second.promise);
    renderApp({ route: "/rules", client: clientWith({ checkSession }, { signedIn: true }) });
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    expect(screen.getByRole("status")).toBeInTheDocument();
    await act(async () => second.resolve(true));
    expect(await screen.findByRole("heading", { level: 1, name: "Rules" })).toBeInTheDocument();
  });
});

describe("after the session was restored", () => {
  it("a 401 from any later request still sends the person back to sign-in", async () => {
    const listRules = vi.fn().mockRejectedValue(new ApiError(401, "UNAUTHENTICATED", "Authentication required."));
    renderApp({ route: "/rules", client: clientWith({ listRules }, { signedIn: true }) });
    expect(await screen.findByRole("heading", signInHeading)).toBeInTheDocument();
  });

  it("signing out works, and the next start finds no session", async () => {
    const user = userEvent.setup();
    const { api } = renderApp({ route: "/rules", mock: { signedIn: true } });
    await user.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", signInHeading)).toBeInTheDocument();
    await expect(api.checkSession()).resolves.toBe(false);
  });
});

describe("Hebrew", () => {
  it("shows the checking state and the retry in Hebrew, right to left", async () => {
    const check = deferred<boolean>();
    const checkSession = vi.fn().mockReturnValueOnce(check.promise);
    renderApp({ route: "/rules", language: "he", client: clientWith({ checkSession }) });
    expect(screen.getByRole("status")).toHaveTextContent("טוען…");
    expect(screen.getByRole("main")).toHaveAttribute("dir", "rtl");
    await act(async () => check.reject(new ApiError(0, "NETWORK", "x")));
    expect(await screen.findByRole("alert")).toHaveTextContent("אין חיבור לשרת");
    expect(screen.getByRole("button", { name: "לנסות שוב" })).toBeInTheDocument();
  });
});

// The provider on its own, with a small probe, to test timing that the screens make hard to reach.
function Probe() {
  const { status, login, logout, expireSession } = useAuth();
  return (
    <div>
      <p data-testid="status">{status}</p>
      <button onClick={() => void login("warnly-demo")}>login</button>
      <button onClick={() => void logout()}>logout</button>
      <button onClick={expireSession}>expire</button>
    </div>
  );
}

function renderProbe(client: ApiClient, strict = false) {
  const tree = (
    <MemoryRouter>
      <LanguageProvider initial="en">
        <ApiClientProvider client={client}>
          <AuthProvider>
            <Probe />
          </AuthProvider>
        </ApiClientProvider>
      </LanguageProvider>
    </MemoryRouter>
  );
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
}
const status = () => screen.getByTestId("status").textContent;

describe("stale answers", () => {
  it("an answer that arrives after sign-out cannot bring the session back", async () => {
    const user = userEvent.setup();
    const check = deferred<boolean>();
    renderProbe(clientWith({ checkSession: () => check.promise }, { signedIn: true }));
    expect(status()).toBe("checking");
    await user.click(screen.getByRole("button", { name: "logout" }));
    await waitFor(() => expect(status()).toBe("signedOut"));
    await act(async () => check.resolve(true));
    expect(status()).toBe("signedOut");
  });

  it("an answer that arrives after the session expired (a 401 elsewhere) cannot bring it back", async () => {
    const user = userEvent.setup();
    const check = deferred<boolean>();
    renderProbe(clientWith({ checkSession: () => check.promise }));
    await user.click(screen.getByRole("button", { name: "expire" }));
    expect(status()).toBe("signedOut");
    await act(async () => check.resolve(true));
    expect(status()).toBe("signedOut");
  });

  it("a late 'no session' cannot sign out someone who has just signed in", async () => {
    const user = userEvent.setup();
    const check = deferred<boolean>();
    renderProbe(clientWith({ checkSession: () => check.promise }));
    await user.click(screen.getByRole("button", { name: "login" }));
    await waitFor(() => expect(status()).toBe("signedIn"));
    await act(async () => check.resolve(false));
    expect(status()).toBe("signedIn");
  });

  it("a late failure cannot replace a decided state with the error state", async () => {
    const user = userEvent.setup();
    const check = deferred<boolean>();
    renderProbe(clientWith({ checkSession: () => check.promise }));
    await user.click(screen.getByRole("button", { name: "login" }));
    await waitFor(() => expect(status()).toBe("signedIn"));
    await act(async () => check.reject(new ApiError(0, "NETWORK", "x")));
    expect(status()).toBe("signedIn");
  });

  it("an older check that answers after a newer one cannot overwrite it", async () => {
    const first = deferred<boolean>();
    const second = deferred<boolean>();
    const checkSession = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    // Strict mode runs the start-up effect twice: the first check is stale from the start.
    renderProbe(clientWith({ checkSession }), true);
    await waitFor(() => expect(checkSession).toHaveBeenCalledTimes(2));
    await act(async () => second.resolve(true));
    expect(status()).toBe("signedIn");
    await act(async () => first.resolve(false));
    expect(status()).toBe("signedIn");
  });
});

describe("React StrictMode", () => {
  it("settles on the right state when the start-up check runs twice", async () => {
    renderProbe(createMockApiClient({ latencyMs: 0, signedIn: true }), true);
    await waitFor(() => expect(status()).toBe("signedIn"));
  });

  it("settles on signed out when there is no session", async () => {
    renderProbe(createMockApiClient({ latencyMs: 0 }), true);
    await waitFor(() => expect(status()).toBe("signedOut"));
  });
});

describe("the client", () => {
  it("answers true for a session, false for none, and throws for anything else", async () => {
    await expect(createMockApiClient({ latencyMs: 0, signedIn: true }).checkSession()).resolves.toBe(true);
    await expect(createMockApiClient({ latencyMs: 0 }).checkSession()).resolves.toBe(false);
    await expect(createMockApiClient({ latencyMs: 0, signedIn: true, scenario: "error" }).checkSession()).rejects.toMatchObject({
      status: 500,
    });
  });

  it("does not sign anyone in, and a mock that is signed out stays signed out", async () => {
    const client = createMockApiClient({ latencyMs: 0 });
    await client.checkSession();
    await expect(client.listRules()).rejects.toMatchObject({ status: 401 });
  });
});
