import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AdminRule } from "@besafe/shared";
import { describe, expect, it, vi } from "vitest";
import { createMockApiClient, type ApiClient } from "../api";
import { demoRules } from "../api/demoRules";
import { renderApp, renderAppReady } from "../test/renderApp";

const id = (n: number) => `rule_${String(n).padStart(2, "0")}`;

/** `count` rules in a fixed server order (rule_01, rule_02, ...); every third one is off. */
function makeRules(count: number): AdminRule[] {
  return Array.from({ length: count }, (_, index) => ({ ...demoRules[0]!, ruleId: id(index + 1), active: (index + 1) % 3 !== 0 }));
}
const activeCount = (rules: AdminRule[]) => rules.filter((rule) => rule.active).length;

/** A signed-in app whose Admin API holds `rules`; updates are stored, so a refresh returns them. */
function serverWith(initial: AdminRule[]) {
  let stored = initial;
  const base = createMockApiClient({ latencyMs: 0, signedIn: true });
  const listRules = vi.fn(async () => ({ items: stored }));
  const updateRule = vi.fn(async (ruleId: string, update: Partial<AdminRule>) => {
    stored = stored.map((rule) => (rule.ruleId === ruleId ? { ...rule, ...update } : rule));
    return stored.find((rule) => rule.ruleId === ruleId)!;
  });
  return {
    client: { ...base, listRules, updateRule } as unknown as ApiClient,
    listRules,
    updateRule,
    replace: (next: AdminRule[]) => {
      stored = next;
    },
  };
}

const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const shownIds = () => rows().map((row) => within(row).getAllByRole("cell")[0]!.textContent);
const pagesNav = (name = "Pages") => screen.getByRole("navigation", { name });
const summary = (text: string) => screen.findByText(text);

async function openRules(server: ReturnType<typeof serverWith>, route = "/rules", language: "en" | "he" = "en") {
  const user = userEvent.setup();
  const view = renderApp({ route, language, client: server.client });
  await screen.findByRole("table");
  return { user, ...view };
}

describe("Rules pagination: 44 rules", () => {
  const all = makeRules(44);

  it("shows 10 rules a page in the server's order, with 5 pages and 4 rules on the last", async () => {
    const { user } = await openRules(serverWith(all));
    expect(rows()).toHaveLength(10);
    expect(shownIds()).toEqual(all.slice(0, 10).map((rule) => rule.ruleId));
    await summary("Showing 1–10 of 44 rules");
    expect(within(pagesNav()).getAllByRole("button").map((button) => button.textContent)).toEqual(["Previous", "1", "2", "3", "4", "5", "Next"]);

    await user.click(screen.getByRole("button", { name: "Page 2" }));
    expect(shownIds()).toEqual(all.slice(10, 20).map((rule) => rule.ruleId));
    await summary("Showing 11–20 of 44 rules");

    await user.click(screen.getByRole("button", { name: "Page 5" }));
    expect(rows()).toHaveLength(4);
    expect(shownIds()).toEqual(all.slice(40).map((rule) => rule.ruleId));
    await summary("Showing 41–44 of 44 rules");
  });

  it("keeps the overall counts (all rules, all active ones) on every page", async () => {
    const { user } = await openRules(serverWith(all));
    const text = `44 rules · ${activeCount(all)} on`;
    expect(screen.getByText(text)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("Previous and Next move one page, and are disabled at the ends", async () => {
    const { user } = await openRules(serverWith(all));
    const nav = pagesNav();
    expect(within(nav).getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(within(nav).getByRole("button", { name: "Next" })).toBeEnabled();
    await user.click(within(nav).getByRole("button", { name: "Next" }));
    await summary("Showing 11–20 of 44 rules");
    await user.click(within(pagesNav()).getByRole("button", { name: "Previous" }));
    await summary("Showing 1–10 of 44 rules");
    await user.click(within(pagesNav()).getByRole("button", { name: "Page 5" }));
    expect(within(pagesNav()).getByRole("button", { name: "Next" })).toBeDisabled();
    expect(within(pagesNav()).getByRole("button", { name: "Previous" })).toBeEnabled();
  });

  it("marks the current page with aria-current, and only that one", async () => {
    const { user } = await openRules(serverWith(all));
    expect(screen.getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
    await user.click(screen.getByRole("button", { name: "Page 3" }));
    expect(screen.getByRole("button", { name: "Page 3" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Page 1" })).not.toHaveAttribute("aria-current");
    expect(within(pagesNav()).getAllByRole("button").filter((button) => button.hasAttribute("aria-current"))).toHaveLength(1);
  });

  it("works from the keyboard and moves focus to the list when the pressed button turns off", async () => {
    const { user } = await openRules(serverWith(all));
    await user.click(screen.getByRole("button", { name: "Page 4" }));
    const next = screen.getByRole("button", { name: "Next" });
    next.focus();
    await user.keyboard("{Enter}");
    await summary("Showing 41–44 of 44 rules");
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("table").closest(".rules-results")));
  });

  it("keeps the page in the address: opening ?page=3 shows it, and moving updates it", async () => {
    const { user } = await openRules(serverWith(all), "/rules?page=3");
    await summary("Showing 21–30 of 44 rules");
    expect(screen.getByRole("button", { name: "Page 3" })).toHaveAttribute("aria-current", "page");
    await user.click(screen.getByRole("button", { name: "Page 4" }));
    await summary("Showing 31–40 of 44 rules");
  });

  it.each(["?page=abc", "?page=0", "?page=-2", "?page=1.5", "?page=", "?other=1"])("a bad page in the address (%s) shows the first page", async (search) => {
    await openRules(serverWith(all), `/rules${search}`);
    await summary("Showing 1–10 of 44 rules");
  });

  it("a page past the end shows the last page", async () => {
    await openRules(serverWith(all), "/rules?page=99");
    await summary("Showing 41–44 of 44 rules");
    expect(shownIds()).toHaveLength(4);
  });
});

describe("Rules pagination: few, none, and changes", () => {
  it("one page: the range is shown and there are no page controls", async () => {
    await openRules(serverWith(makeRules(8)));
    await summary("Showing 1–8 of 8 rules");
    expect(screen.queryByRole("navigation", { name: "Pages" })).not.toBeInTheDocument();
    expect(rows()).toHaveLength(8);
  });

  it("exactly 10 rules is one page; 11 makes a second page with one rule", async () => {
    const ten = await openRules(serverWith(makeRules(10)));
    await summary("Showing 1–10 of 10 rules");
    expect(screen.queryByRole("navigation", { name: "Pages" })).not.toBeInTheDocument();
    ten.unmount();
    const { user } = await openRules(serverWith(makeRules(11)));
    await user.click(screen.getByRole("button", { name: "Page 2" }));
    await summary("Showing 11–11 of 11 rules");
    expect(rows()).toHaveLength(1);
  });

  it("no rules: the empty state, with no range and no page controls", async () => {
    renderApp({ client: serverWith([]).client });
    expect(await screen.findByText("No rules yet.")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Pages" })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Showing/)).not.toBeInTheDocument();
  });

  it("switching a rule on or off stays on the same page and updates only the active count", async () => {
    const all = makeRules(44);
    const server = serverWith(all);
    const { user } = await openRules(server, "/rules?page=3");
    await summary("Showing 21–30 of 44 rules");
    const target = id(21);
    const before = activeCount(all);
    const row = screen.getByText(target).closest("tr")!;
    const wasOn = all.find((rule) => rule.ruleId === target)!.active;
    await user.click(within(row).getByRole("switch", { name: `Status of ${target}` }));
    await waitFor(() => expect(server.updateRule).toHaveBeenCalledWith(target, { active: !wasOn }));
    await waitFor(() => expect(screen.getByText(`44 rules · ${wasOn ? before - 1 : before + 1} on`)).toBeInTheDocument());
    // After the refresh that follows the update: still page 3, same rules, same order.
    await waitFor(() => expect(server.listRules.mock.calls.length).toBeGreaterThanOrEqual(2));
    await summary("Showing 21–30 of 44 rules");
    expect(shownIds()).toEqual(all.slice(20, 30).map((rule) => rule.ruleId));
  });

  it("if fewer rules remain than the page needs, the last page that exists is shown", async () => {
    const server = serverWith(makeRules(44));
    const { user } = await openRules(server, "/rules?page=5");
    await summary("Showing 41–44 of 44 rules");
    server.replace(makeRules(34)); // the next read returns 34 rules: only 4 pages are left
    await user.click(within(screen.getByText(id(41)).closest("tr")!).getByRole("switch", { name: `Status of ${id(41)}` }));
    await summary("Showing 31–34 of 34 rules");
    expect(shownIds()).toEqual(makeRules(34).slice(30).map((rule) => rule.ruleId));
  });
});

describe("Rules pagination: editing", () => {
  it("opens the editor from a later page and comes back to that page on Cancel", async () => {
    const user = userEvent.setup();
    renderApp({ route: "/rules?page=3", client: serverWith(makeRules(44)).client });
    await summary("Showing 21–30 of 44 rules");
    await user.click(screen.getByRole("link", { name: `Edit ${id(25)}` }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await summary("Showing 21–30 of 44 rules");
    expect(screen.getByRole("button", { name: "Page 3" })).toHaveAttribute("aria-current", "page");
  });

  it("the Back link of the editor also returns to the same page", async () => {
    const user = userEvent.setup();
    renderApp({ route: "/rules?page=4", client: serverWith(makeRules(44)).client });
    await summary("Showing 31–40 of 44 rules");
    await user.click(screen.getByRole("link", { name: `Edit ${id(33)}` }));
    await user.click(await screen.findByRole("link", { name: "Back to rules" }));
    await summary("Showing 31–40 of 44 rules");
  });

  it("an editor opened directly goes back to the first page", async () => {
    const user = userEvent.setup();
    renderApp({ route: `/rules/${id(25)}`, client: serverWith(makeRules(44)).client });
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await summary("Showing 1–10 of 44 rules");
  });
});

describe("Rules pagination: Hebrew (RTL)", () => {
  it("shows the range, the controls and the page names in Hebrew, with the page direction right to left", async () => {
    const { user } = await openRules(serverWith(makeRules(44)), "/rules", "he");
    await summary("מציג 1–10 מתוך 44 כללים");
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    const nav = pagesNav("דפדוף");
    expect(within(nav).getByRole("button", { name: "הקודם" })).toBeDisabled();
    expect(within(nav).getByRole("button", { name: "עמוד 1" })).toHaveAttribute("aria-current", "page");
    await user.click(within(nav).getByRole("button", { name: "הבא" }));
    await summary("מציג 11–20 מתוך 44 כללים");
  });
});

describe("Rules pagination and session restoration", () => {
  it("a reload on a later page keeps that page when the session is still valid", async () => {
    const server = serverWith(makeRules(44));
    renderApp({ route: "/rules?page=2", client: server.client });
    await summary("Showing 11–20 of 44 rules");
    expect(screen.queryByRole("heading", { name: "Team sign-in" })).not.toBeInTheDocument();
  });

  it("with no session, signing in brings the person back to the same page", async () => {
    const user = userEvent.setup();
    const { client } = serverWith(makeRules(44));
    const signedOut = { ...client, checkSession: async () => false, login: async () => undefined } as ApiClient;
    await renderAppReady({ route: "/rules?page=3", client: signedOut });
    await user.type(screen.getByLabelText("Password", { selector: "input" }), "any-password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await summary("Showing 21–30 of 44 rules");
  });
});
