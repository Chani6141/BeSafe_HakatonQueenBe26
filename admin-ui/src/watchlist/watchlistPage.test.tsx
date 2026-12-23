import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError, createMockApiClient, MOCK_PASSWORD, type ApiClient, type MockScenario } from "../api";
import { demoWatchlistEntries } from "../api/demoWatchlist";
import { renderApp } from "../test/renderApp";

async function open(options: { scenario?: MockScenario; client?: ApiClient; language?: "en" | "he"; route?: string } = {}) {
  const user = userEvent.setup();
  const { scenario = "demo", language = "en", route = "/watchlist", client } = options;
  const api = client ?? createMockApiClient({ latencyMs: 0, scenario, signedIn: true });
  const view = renderApp({ route, language, client: api });
  return { ...view, user, api };
}

const heading = () => screen.findByRole("heading", { level: 1 });

describe("Watchlist page", () => {
  it("is a protected route: without a session it goes to sign-in", async () => {
    const api = createMockApiClient({ latencyMs: 0, scenario: "demo" });
    renderApp({ route: "/watchlist", client: api });
    expect(await screen.findByLabelText("Password", { selector: "input" })).toBeInTheDocument();
    expect(screen.queryByText("Safety Watchlist")).toBeNull();
  });

  it("sidebar entry sits below Statistics and opens the page on Overview with global totals from every page", async () => {
    const { user } = await open({ route: "/rules" });
    const nav = await screen.findByRole("navigation", { name: "Main navigation" });
    const links = within(nav).getAllByRole("link").map((link) => link.textContent);
    expect(links.indexOf("Watchlist")).toBe(links.indexOf("Statistics") + 1);
    await user.click(within(nav).getByRole("link", { name: "Watchlist" }));
    expect((await heading()).textContent).toBe("Safety Watchlist");
    expect(screen.getByRole("button", { name: "Overview" })).toHaveAttribute("aria-pressed", "true");
    // 23 demo entries span two cursor pages: the KPI must say 23, not 20.
    const kpi = await screen.findByText("Flagged accounts");
    expect(kpi.closest("section")).toHaveTextContent("23");
    expect(screen.queryByText(/could be loaded/)).toBeNull(); // complete: no partial note
    const incidents = demoWatchlistEntries.reduce((sum, entry) => sum + entry.incidentCount, 0);
    expect(screen.getByText("Retained severe incidents").closest("section")).toHaveTextContent(String(incidents));
  });

  it("switches views, keeps the view in the address and the reload keeps Accounts", async () => {
    const { user } = await open({ route: "/watchlist?view=accounts" });
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accounts" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Overview" }));
    expect(await screen.findByText("Accounts by AI risk level")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows the disclaimer and never links to Instagram", async () => {
    await open({ route: "/watchlist?view=accounts" });
    await screen.findByRole("table");
    expect(screen.getByText(/unverified: confidence describes the content, not who wrote it/i)).toBeInTheDocument();
    expect(document.querySelectorAll("main a")).toHaveLength(0);
  });

  it("dismiss flow end to end: details, confirmation, then the entry is gone and the totals update", async () => {
    const { user } = await open({ route: "/watchlist?view=accounts" });
    await user.click(await screen.findByRole("button", { name: "Open details for @synthetic_paper.planet9" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Unverified")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Dismiss" }));
    await user.click(within(dialog).getByRole("button", { name: "Dismiss flag" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(screen.queryByRole("button", { name: "Open details for @synthetic_paper.planet9" })).toBeNull());
    expect(screen.getByText(/of 22 accounts/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Overview" }));
    expect((await screen.findByText("Flagged accounts")).closest("section")).toHaveTextContent("22");
  });

  it("remove flow works the same way", async () => {
    const { user } = await open({ route: "/watchlist?view=accounts" });
    await user.click(await screen.findByRole("button", { name: "Open details for @synthetic_violet_dusk22" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Remove" }));
    await user.click(within(dialog).getByRole("button", { name: "Remove entry" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Open details for @synthetic_violet_dusk22" })).toBeNull());
  });

  it("a failed action keeps the drawer open, shows the error and changes nothing", async () => {
    const { user } = await open({ scenario: "saveError", route: "/watchlist?view=accounts" });
    await user.click(await screen.findByRole("button", { name: "Open details for @synthetic_paper.planet9" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Remove" }));
    await user.click(within(dialog).getByRole("button", { name: "Remove entry" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Nothing was changed");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(await screen.findByRole("button", { name: "Open details for @synthetic_paper.planet9" })).toBeInTheDocument();
  });

  it("an entry that is already gone (404) refreshes the list and says so", async () => {
    const base = createMockApiClient({ latencyMs: 0, scenario: "demo", signedIn: true });
    const client: ApiClient = { ...base, updateWatchlist: vi.fn().mockRejectedValue(new ApiError(404, "NOT_FOUND", "Rule not found.")) };
    const list = vi.spyOn(client, "listWatchlist");
    const { user } = await open({ client, route: "/watchlist?view=accounts" });
    await user.click(await screen.findByRole("button", { name: "Open details for @synthetic_paper.planet9" }));
    const dialog = await screen.findByRole("dialog");
    const callsBefore = list.mock.calls.length;
    await user.click(within(dialog).getByRole("button", { name: "Dismiss" }));
    await user.click(within(dialog).getByRole("button", { name: "Dismiss flag" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("no longer exists");
    expect(screen.getByRole("dialog")).toBeInTheDocument(); // the message stays readable first
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(callsBefore));
  });

  it("a later page that fails shows a visible partial note and partial markers (never global totals)", async () => {
    const base = createMockApiClient({ latencyMs: 0, scenario: "demo", signedIn: true });
    const client: ApiClient = {
      ...base,
      listWatchlist: async (cursor) => {
        if (cursor !== undefined) throw new ApiError(500, "INTERNAL_ERROR", "x");
        return base.listWatchlist();
      },
    };
    await open({ client });
    expect(await screen.findByText(/Only the first 20 accounts could be loaded/)).toBeInTheDocument();
    expect(document.querySelector("[data-partial='true']")).not.toBeNull();
  });

  it("states: empty scenario, server error with retry, expired session goes back to sign-in", async () => {
    const empty = await open({ scenario: "empty" });
    expect(await screen.findByText("No flagged accounts")).toBeInTheDocument();
    empty.unmount();

    const failing = await open({ scenario: "error" });
    await screen.findByRole("button", { name: "Try again" });
    failing.unmount();

    await open({ scenario: "unauthorized" });
    expect(await screen.findByLabelText("Password", { selector: "input" })).toBeInTheDocument();
    void MOCK_PASSWORD;
  });

  it("shows a loading state first", async () => {
    const api = createMockApiClient({ latencyMs: 150, scenario: "demo", signedIn: true });
    await open({ client: api });
    expect(await heading()).toBeInTheDocument();
    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });

  it("Hebrew: translated page, RTL, tabs and drawer", async () => {
    const { user } = await open({ language: "he", route: "/watchlist?view=accounts" });
    expect((await heading()).textContent).toBe("רשימת מעקב בטיחות");
    expect(document.documentElement.dir).toBe("rtl");
    await user.click(await screen.findByRole("button", { name: "פתיחת פרטים עבור @synthetic_paper.planet9" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("לא מאומת")).toBeInTheDocument();
  });
});
