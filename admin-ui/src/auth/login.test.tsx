import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError, createMockApiClient, MOCK_PASSWORD, type ApiClient } from "../api";
import { renderAppReady } from "../test/renderApp";

const passwordField = (name = /password|סיסמה/i) => screen.getByLabelText(name, { selector: "input" });

async function signIn(user: ReturnType<typeof userEvent.setup>, password: string, button = /sign in/i) {
  await user.type(passwordField(), password);
  await user.click(screen.getByRole("button", { name: button }));
}

/** A client whose login stays pending until the test releases it. */
function deferredLoginClient() {
  let release!: (error?: Error) => void;
  const base = createMockApiClient({ latencyMs: 0 });
  const login = vi.fn(
    () =>
      new Promise<void>((resolve, reject) => {
        release = (error) => (error ? reject(error) : resolve());
      }),
  );
  const client: ApiClient = { ...base, login };
  return { client, login, release: (error?: Error) => release(error) };
}

describe("login screen", () => {
  it("shows the sign-in form with an accessible password field", async () => {
    await renderAppReady({ route: "/login" });
    expect(screen.getByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
    expect(passwordField()).toHaveAttribute("type", "password");
    expect(passwordField()).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("signs in with the mock password and shows the protected screen", async () => {
    const user = userEvent.setup();
    await renderAppReady({ route: "/login" });
    await signIn(user, MOCK_PASSWORD);
    expect(await screen.findByRole("heading", { name: "Rules" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Team sign-in" })).not.toBeInTheDocument();
  });

  it("shows a wrong password as an inline error and stays on the sign-in screen", async () => {
    const user = userEvent.setup();
    await renderAppReady({ route: "/login" });
    await signIn(user, "wrongpass1");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Wrong password. Please try again.");
    // No redirect, no reset: same screen, typed value kept, field flagged and described by the error.
    expect(screen.getByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
    expect(passwordField()).toHaveValue("wrongpass1");
    expect(passwordField()).toHaveAttribute("aria-invalid", "true");
    expect(passwordField()).toHaveAccessibleDescription("Wrong password. Please try again.");
    expect(passwordField()).toHaveFocus();
    expect(screen.queryByRole("heading", { name: "Rules" })).not.toBeInTheDocument();
  });

  it("clears the error when the user edits the password, and can then sign in", async () => {
    const user = userEvent.setup();
    await renderAppReady({ route: "/login" });
    await signIn(user, "nope");
    await screen.findByRole("alert");
    await user.clear(passwordField());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await signIn(user, MOCK_PASSWORD);
    expect(await screen.findByRole("heading", { name: "Rules" })).toBeInTheDocument();
  });

  it("disables the button and the field while submitting, then re-enables them", async () => {
    const user = userEvent.setup();
    const { client, login, release } = deferredLoginClient();
    await renderAppReady({ route: "/login", client });
    await user.type(passwordField(), "secret");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    const busy = await screen.findByRole("button", { name: "Signing in…" });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute("aria-busy", "true");
    expect(passwordField()).toBeDisabled();
    await user.keyboard("{Enter}"); // cannot submit twice
    expect(login).toHaveBeenCalledTimes(1);

    release(new ApiError(401, "UNAUTHENTICATED", "Authentication required."));
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong password");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
    expect(passwordField()).toBeEnabled();
  });

  it("does not call the API for a blank password and asks for one inline", async () => {
    const user = userEvent.setup();
    const login = vi.fn();
    const client: ApiClient = { ...createMockApiClient({ latencyMs: 0 }), login };
    await renderAppReady({ route: "/login", client });
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter the password.");
    expect(login).not.toHaveBeenCalled();
  });

  it("shows a generic inline error (not 'wrong password') when the server fails", async () => {
    const user = userEvent.setup();
    const login = vi.fn().mockRejectedValue(new ApiError(500, "INTERNAL_ERROR", "Internal server error."));
    const client: ApiClient = { ...createMockApiClient({ latencyMs: 0 }), login };
    await renderAppReady({ route: "/login", client });
    await signIn(user, "x");
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Please try again.");
    expect(screen.getByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
  });

  it("toggles password visibility without losing the value", async () => {
    const user = userEvent.setup();
    await renderAppReady({ route: "/login" });
    await user.type(passwordField(), "abc");
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(passwordField()).toHaveAttribute("type", "text");
    expect(passwordField()).toHaveValue("abc");
    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(passwordField()).toHaveAttribute("type", "password");
  });

  it("never renders the annotation text that belongs to the design boards", async () => {
    await renderAppReady({ route: "/login" });
    expect(screen.queryByText(/ADM-1|BE-10|Default state|Error state/)).not.toBeInTheDocument();
  });
});

describe("route guard", () => {
  it.each(["/", "/rules", "/reports", "/statistics", "/anything/else"])(
    "renders only the sign-in screen at %s before login, and never calls the rules API",
    async (route) => {
      const listRules = vi.fn();
      const client: ApiClient = { ...createMockApiClient({ latencyMs: 0 }), listRules };
      await renderAppReady({ route, client });
      expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: "Rules" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
      expect(listRules).not.toHaveBeenCalled();
    },
  );

  it("sends a signed-in user from /login to the Rules page", async () => {
    const user = userEvent.setup();
    await renderAppReady({ route: "/login" });
    await signIn(user, MOCK_PASSWORD);
    await screen.findByRole("heading", { name: "Rules" });
  });

  it("returns to the page the user asked for after signing in", async () => {
    const user = userEvent.setup();
    await renderAppReady({ route: "/rules" });
    await screen.findByRole("heading", { name: "Team sign-in" });
    await signIn(user, MOCK_PASSWORD);
    expect(await screen.findByRole("heading", { name: "Rules" })).toBeInTheDocument();
  });
});

describe("sign out", () => {
  it("clears the auth state AND the mock session", async () => {
    const user = userEvent.setup();
    const { api } = await renderAppReady({ route: "/login" });
    await signIn(user, MOCK_PASSWORD);
    await screen.findByRole("heading", { name: "Rules" });
    await expect(api.listRules()).resolves.toBeDefined(); // session is valid

    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Rules" })).not.toBeInTheDocument();
    await expect(api.listRules()).rejects.toMatchObject({ status: 401 }); // server session is gone
  });

  it("does not let the user back into protected content after signing out", async () => {
    const user = userEvent.setup();
    await renderAppReady({ route: "/login" });
    await signIn(user, MOCK_PASSWORD);
    await user.click(await screen.findByRole("button", { name: "Sign out" }));
    await screen.findByRole("heading", { name: "Team sign-in" });
    expect(screen.queryByRole("heading", { name: "Rules" })).not.toBeInTheDocument();
    // The password field is empty again: nothing from the previous session survives.
    expect(passwordField()).toHaveValue("");
  });

  it("still signs the user out locally when the logout request fails", async () => {
    const user = userEvent.setup();
    const base = createMockApiClient({ latencyMs: 0 });
    const client: ApiClient = {
      ...base,
      logout: vi.fn().mockRejectedValue(new ApiError(0, "NETWORK", "The server could not be reached.")),
    };
    await renderAppReady({ route: "/login", client });
    await signIn(user, MOCK_PASSWORD);
    await user.click(await screen.findByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Team sign-in" })).toBeInTheDocument());
  });
});
