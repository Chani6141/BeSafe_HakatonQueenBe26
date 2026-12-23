import { AdminWatchlistResponseSchema } from "@besafe/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError, createMockApiClient, type ApiClient, type MockScenario } from "../api";
import { demoWatchlist } from "../api/demoWatchlist";
import { renderApp } from "../test/renderApp";
import { signInThroughUi } from "../test/signIn";

type Lang = "en" | "he";

function watched(scenario: MockScenario = "demo", makeOverrides: (base: ApiClient) => Partial<ApiClient> = () => ({})) {
  const base = createMockApiClient({ latencyMs: 0, scenario });
  const overrides = makeOverrides(base);
  const listWatchlist = vi.fn(overrides.listWatchlist ?? base.listWatchlist);
  const updateWatchlist = vi.fn(overrides.updateWatchlist ?? base.updateWatchlist);
  return { listWatchlist, updateWatchlist, client: { ...base, listWatchlist, updateWatchlist } as ApiClient };
}

async function openWatchlist(client: ApiClient, language: Lang = "en") {
  const user = userEvent.setup();
  const view = renderApp({ language, client });
  await signInThroughUi(user, language);
  await user.click(await screen.findByRole("link", { name: language === "en" ? "Watchlist" : "רשימת מעקב" }));
  return { user, ...view };
}

const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);

describe("Watchlist: the demo data", () => {
  it("is valid contract data in two pages", () => {
    expect(AdminWatchlistResponseSchema.safeParse({ entries: demoWatchlist.slice(0, 20), nextCursor: "wl_20" }).success).toBe(true);
    expect(AdminWatchlistResponseSchema.safeParse({ entries: demoWatchlist.slice(20), nextCursor: null }).success).toBe(true);
    expect(new Set(demoWatchlist.map((entry) => entry.username)).size).toBe(demoWatchlist.length);
  });
});

describe("Watchlist: the accounts list", () => {
  it("shows the first page, every row marked as an AI suspicion with an unverified author, usernames as plain text", async () => {
    const { client, listWatchlist } = watched();
    await openWatchlist(client);
    expect(await screen.findByRole("table", { name: "Flagged accounts" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Safety Watchlist" })).toBeInTheDocument();
    expect(listWatchlist).toHaveBeenCalledWith();

    const rows = bodyRows();
    expect(rows).toHaveLength(20);
    for (const row of rows) expect(within(row).getByText("AI suspicion · author not verified")).toBeInTheDocument();

    const first = rows[0]!;
    expect(within(first).getByText("@paper.planet9")).toBeInTheDocument();
    expect(within(first).getByText("Critical")).toBeInTheDocument();
    expect(within(first).getByText("97%")).toBeInTheDocument();
    expect(within(first).getByText("4")).toBeInTheDocument();
    expect(within(first).getByText("Dec 22, 2026")).toBeInTheDocument();
    // Never a link to Instagram (or anywhere else) inside the list.
    expect(within(screen.getByRole("table")).queryAllByRole("link")).toHaveLength(0);
    expect(document.querySelector('a[href*="instagram"]')).toBeNull();
    expect(screen.getByText("Showing 20 accounts")).toBeInTheDocument();
  });

  it("loads the next page with the cursor and appends it", async () => {
    const { client, listWatchlist } = watched();
    const { user } = await openWatchlist(client);
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "Load more" }));
    await waitFor(() => expect(bodyRows()).toHaveLength(23));
    expect(listWatchlist).toHaveBeenLastCalledWith("wl_20");
    expect(screen.getByText("Showing 23 accounts")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("explains a failed next page and keeps what is already shown", async () => {
    const { client } = watched("demo", (base) => ({
      listWatchlist: (cursor) => (cursor ? Promise.reject(new ApiError(500, "INTERNAL_ERROR", "x")) : base.listWatchlist()),
    }));
    const { user } = await openWatchlist(client);
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load more accounts.");
    expect(bodyRows()).toHaveLength(20);
  });

  it("shows the empty state", async () => {
    const { client } = watched("empty");
    await openWatchlist(client);
    expect(await screen.findByText("No flagged accounts right now.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows a calm 'not available' screen on 403, not an error", async () => {
    const { client } = watched("watchlistDenied");
    await openWatchlist(client);
    expect(await screen.findByText("The watchlist isn't available")).toBeInTheDocument();
    expect(screen.getByText(/turned off on this server, or your sign-in doesn't have reviewer access/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows the retryable error state for other failures", async () => {
    const { client } = watched("error");
    await openWatchlist(client);
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong while loading");
  });
});

describe("Watchlist: the details drawer", () => {
  async function openDrawer(client: ApiClient, username = "paper.planet9") {
    const view = await openWatchlist(client);
    await screen.findByRole("table");
    await view.user.click(screen.getByRole("button", { name: `Details for \u2068@${username}\u2069` }));
    return { ...view, dialog: screen.getByRole("dialog") };
  }

  it("shows only what the API returns, says it is not proof, and has no profile link", async () => {
    const { client } = watched();
    const { dialog } = await openDrawer(client);
    expect(within(dialog).getByRole("heading", { level: 2, name: "@paper.planet9" })).toBeInTheDocument();
    expect(within(dialog).getByText("AI suspicion · not proof")).toBeInTheDocument();
    expect(within(dialog).getByText(/The confidence describes the text only/)).toBeInTheDocument();
    expect(within(dialog).getByText("97%")).toBeInTheDocument();
    expect(within(dialog).getByText("Dec 10, 2026")).toBeInTheDocument();
    expect(within(dialog).getByText(demoWatchlist[0]!.maskedExcerpt)).toBeInTheDocument();
    expect(within(dialog).queryAllByRole("link")).toHaveLength(0);
    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();
  });

  it("closes with Esc and returns focus to the row's Details button", async () => {
    const { client } = watched();
    const { user } = await openDrawer(client);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Details for \u2068@paper.planet9\u2069" })).toHaveFocus();
  });

  it("dismiss needs a confirmation; Cancel sends nothing", async () => {
    const { client, updateWatchlist } = watched();
    const { user, dialog } = await openDrawer(client);
    await user.click(within(dialog).getByRole("button", { name: "Dismiss as a false positive" }));
    expect(within(dialog).getByText("Dismiss \u2068@paper.planet9\u2069 as a false positive?")).toBeInTheDocument();
    expect(updateWatchlist).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(updateWatchlist).not.toHaveBeenCalled();
    expect(within(dialog).getByRole("button", { name: "Dismiss as a false positive" })).toBeInTheDocument();
  });

  it("dismiss, once confirmed, sends PATCH and takes the account off the list", async () => {
    const { client, updateWatchlist } = watched();
    const { user, dialog } = await openDrawer(client);
    await user.click(within(dialog).getByRole("button", { name: "Dismiss as a false positive" }));
    await user.click(within(dialog).getByRole("button", { name: "Yes, dismiss" }));
    expect(updateWatchlist).toHaveBeenCalledWith("wl_01", "dismiss");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("status")).toHaveTextContent("\u2068@paper.planet9\u2069 was dismissed as a false positive.");
    expect(screen.queryByText("@paper.planet9")).not.toBeInTheDocument();
    expect(bodyRows()).toHaveLength(19);
  });

  it("remove, once confirmed, sends PATCH with remove", async () => {
    const { client, updateWatchlist } = watched();
    const { user, dialog } = await openDrawer(client, "violet_dusk22");
    await user.click(within(dialog).getByRole("button", { name: "Remove from the list" }));
    expect(within(dialog).getByText(/This can't be undone/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Yes, remove" }));
    expect(updateWatchlist).toHaveBeenCalledWith("wl_02", "remove");
    expect(await screen.findByText("@violet_dusk22 was removed from the list.", { normalizer: (text) => text.replace(/[\u2068\u2069]/g, "") })).toBeInTheDocument();
  });

  it("a 404 means it is already gone: it leaves the list with an explanation", async () => {
    const { client } = watched("demo", () => ({ updateWatchlist: () => Promise.reject(new ApiError(404, "INVALID_RESPONSE", "x")) }));
    const { user, dialog } = await openDrawer(client);
    await user.click(within(dialog).getByRole("button", { name: "Remove from the list" }));
    await user.click(within(dialog).getByRole("button", { name: "Yes, remove" }));
    expect(await screen.findByText(/no longer on the list/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(bodyRows()).toHaveLength(19);
  });

  it("a 403 or a server error keeps the drawer open with a message", async () => {
    const { client } = watched("demo", () => ({ updateWatchlist: () => Promise.reject(new ApiError(403, "INVALID_RESPONSE", "x")) }));
    const { user, dialog } = await openDrawer(client);
    await user.click(within(dialog).getByRole("button", { name: "Dismiss as a false positive" }));
    await user.click(within(dialog).getByRole("button", { name: "Yes, dismiss" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("You don't have access to change the watchlist.");
    expect(bodyRows()).toHaveLength(20);
  });
});

describe("Watchlist in Hebrew (RTL)", () => {
  it("renders the Hebrew copy and keeps the handles left-to-right", async () => {
    const { client } = watched();
    await openWatchlist(client, "he");
    expect(await screen.findByRole("table", { name: "חשבונות מסומנים" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "רשימת מעקב בטיחות" })).toBeInTheDocument();
    const first = bodyRows()[0]!;
    expect(within(first).getByText("חשד של AI · זהות הכותב לא אומתה")).toBeInTheDocument();
    expect(within(first).getByText("קריטי")).toBeInTheDocument();
    expect(within(first).getByText("22/12/2026")).toBeInTheDocument();
    expect(within(first).getByText("@paper.planet9")).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("מוצגים 20 חשבונות")).toBeInTheDocument();
  });

  it("shows the Hebrew 'not available' screen on 403", async () => {
    const { client } = watched("watchlistDenied");
    await openWatchlist(client, "he");
    expect(await screen.findByText("רשימת המעקב לא זמינה")).toBeInTheDocument();
  });
});
