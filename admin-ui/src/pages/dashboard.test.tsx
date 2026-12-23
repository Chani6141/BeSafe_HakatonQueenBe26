import type { AdminRule } from "@besafe/shared";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import officialRules from "../../../docs/mocks/admin.rules.response.json";
import { ApiError, createMockApiClient, useApiClient, type ApiClient, type MockScenario } from "../api";
import { renderApp } from "../test/renderApp";
import { signInThroughUi } from "../test/signIn";
import { renderHook } from "@testing-library/react";

async function openDashboard(options: { scenario?: MockScenario; client?: ApiClient; language?: "en" | "he"; route?: string } = {}) {
  const user = userEvent.setup();
  const { language = "en", route = "/login", scenario, client } = options;
  const view = renderApp({ route, language, client, mock: scenario ? { scenario } : undefined });
  await signInThroughUi(user, language);
  return { user, ...view };
}

const rows = () => screen.getAllByRole("row").slice(1); // without the header row

describe("dashboard layout and navigation", () => {
  it("lands on Rules after sign-in, with the four sidebar entries", async () => {
    await openDashboard();
    expect(await screen.findByRole("heading", { level: 1, name: "Rules" })).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["Rules", "Reports", "Statistics", "Watchlist"]);
    expect(within(nav).getByRole("link", { name: "Rules" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Reports" })).not.toHaveAttribute("aria-current");
  });

  it("opens the Reports and Statistics screens", async () => {
    const base = createMockApiClient({ latencyMs: 0 });
    const { user } = await openDashboard({ client: base });
    await screen.findByRole("heading", { level: 1, name: "Rules" });

    await user.click(screen.getByRole("link", { name: "Reports" }));
    expect(screen.getByRole("heading", { level: 1, name: "Reports" })).toBeInTheDocument();
    expect(screen.queryByText("This screen is built in a follow-up task.")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Reports" })).toHaveAttribute("aria-current", "page");

    await user.click(screen.getByRole("link", { name: "Statistics" }));
    expect(screen.getByRole("heading", { level: 1, name: "Statistics" })).toBeInTheDocument();
    expect(screen.queryByText("This screen is built in a follow-up task.")).not.toBeInTheDocument();
    expect(await screen.findByText("Total flags")).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Rules" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Rules" })).toBeInTheDocument();
  });

  it("keeps Reports and Statistics behind the guard", async () => {
    renderApp({ route: "/reports" });
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("signs out from the sidebar", async () => {
    const { user, api } = await openDashboard();
    await screen.findByRole("heading", { level: 1, name: "Rules" });
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
    await expect(api.listRules()).rejects.toMatchObject({ status: 401 });
  });
});

describe("rules list (official mock, the default)", () => {
  it("renders the official mock rule from the shared client session", async () => {
    const { api } = await openDashboard();
    const rule = officialRules.items[0]!;
    expect(await screen.findByText(rule.ruleId)).toBeInTheDocument();
    expect(rows()).toHaveLength(1);
    const row = within(rows()[0]!);
    expect(row.getByText("Harassment and bullying")).toBeInTheDocument();
    expect(row.getByText("Medium")).toBeInTheDocument();
    expect(row.getByText("On")).toBeInTheDocument();
    expect(screen.getByText("1 rule · 1 on")).toBeInTheDocument();
    // Signing in through the UI created the session on the very client the screen uses.
    await expect(api.listRules()).resolves.toEqual(officialRules);
  });

  it("has an Edit link per rule, no New rule, and an interactive switch per rule", async () => {
    await openDashboard({ scenario: "demo" });
    await screen.findAllByRole("row");
    expect(screen.queryByRole("button", { name: /new rule/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/ADM-2|BE-8|M4/)).not.toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Rule",
      "Category",
      "Severity",
      "Keywords (HE / EN)",
      "Status",
      "Actions",
    ]);
    const edits = screen.getAllByRole("link", { name: /^Edit rule_/ });
    expect(edits).toHaveLength(8);
    expect(edits[0]).toHaveAttribute("href", "/rules/rule_01");
    expect(edits[0]).toHaveTextContent("Edit");
    // Every switch is a live control (what it does is covered in rulesSwitch.test.tsx).
    const switches = screen.getAllByRole("switch");
    expect(switches).toHaveLength(8);
    for (const toggle of switches) expect(toggle).toBeEnabled();
  });

  it("opens the editor from Edit and returns with the Back link", async () => {
    const { user } = await openDashboard({ scenario: "demo" });
    await user.click(await screen.findByRole("link", { name: "Edit rule_02" }));
    expect(screen.getByRole("heading", { level: 1, name: "Edit rule" })).toBeInTheDocument();
    expect(screen.getByText("rule_02")).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Back to rules" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Rules" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Edit rule_02" })).toBeInTheDocument();
  });

  it("uses Hebrew labels for the Edit link and the editor", async () => {
    const { user } = await openDashboard({ scenario: "demo", language: "he" });
    const link = await screen.findByRole("link", { name: "עריכת rule_01" });
    expect(link).toHaveTextContent("עריכה");
    await user.click(link);
    expect(screen.getByRole("heading", { level: 1, name: "עריכת כלל" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "חזרה לכללים" })).toBeInTheDocument();
  });

  it("keeps the editor route behind the guard", async () => {
    renderApp({ route: "/rules/rule_01" });
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
  });

  it("shows each rule state as a labelled switch next to the On/Off text", async () => {
    await openDashboard({ scenario: "demo" });
    await screen.findByText("rule_08");
    const on = screen.getByRole("switch", { name: "Status of rule_01" });
    expect(on).toHaveAttribute("aria-checked", "true");
    expect(within(rows()[0]!).getByText("On")).toBeInTheDocument();
    const off = screen.getByRole("switch", { name: "Status of rule_08" });
    expect(off).toHaveAttribute("aria-checked", "false");
    expect(within(rows()[7]!).getByText("Off")).toBeInTheDocument();
  });

  it("shows keywords in both languages, each with its own language and direction", async () => {
    await openDashboard();
    const row = within((await screen.findAllByRole("row"))[1]!);
    const he = row.getByText("מטומטם, מטומטמת");
    const en = row.getByText("idiot");
    expect(he).toHaveAttribute("lang", "he");
    expect(he).toHaveAttribute("dir", "rtl");
    expect(en).toHaveAttribute("lang", "en");
    expect(en).toHaveAttribute("dir", "ltr");
  });

  it("a rule with many keywords starts compact (three per language) and can show every one of them", async () => {
    const base = createMockApiClient({ latencyMs: 0 });
    const many = officialRules.items[0] as AdminRule;
    const he = Array.from({ length: 12 }, (_, n) => `מילה${n + 1}`);
    const en = Array.from({ length: 12 }, (_, n) => `word${n + 1}`);
    const client: ApiClient = {
      ...base,
      listRules: async () => ({ items: [{ ...many, patternsByLanguage: { he, en } }] }),
    };
    const { user } = await openDashboard({ client });
    expect(await screen.findByText(he.slice(0, 3).join(", "))).toBeInTheDocument();
    expect(screen.getByText(en.slice(0, 3).join(", "))).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Show more \(\+9\), English keywords/ }));
    expect(screen.getByText(en.join(", "))).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Show more \(\+9\), Hebrew keywords/ }));
    expect(screen.getByText(he.join(", "))).toBeInTheDocument();
  });

  it("demo scenario: eight rules, seven on, one off, matching the design", async () => {
    await openDashboard({ scenario: "demo" });
    await screen.findByText("rule_08");
    expect(rows()).toHaveLength(8);
    expect(screen.getByText("8 rules · 7 on")).toBeInTheDocument();
    const scam = within(rows()[7]!);
    expect(scam.getByText("Scams and phishing")).toBeInTheDocument();
    expect(scam.getByText("Off")).toBeInTheDocument();
    expect(within(rows()[6]!).getByText("High · support")).toBeInTheDocument();
  });

  it("shows severity from the data, never from the category", async () => {
    const base = createMockApiClient({ latencyMs: 0 });
    const mismatched = officialRules.items[0]!;
    const client: ApiClient = {
      ...base,
      listRules: async () => ({
        items: [
          { ...mismatched, ruleId: "rule_1", category: "hate_speech", severity: "low", active: true },
          { ...mismatched, ruleId: "rule_2", category: "harassment", severity: "high", active: true },
          { ...mismatched, ruleId: "rule_3", category: "self_harm", severity: "medium", active: false, alternativesByLanguage: { he: [], en: [] } },
        ],
      }),
    };
    await openDashboard({ client });
    await screen.findByText("rule_1");
    expect(within(rows()[0]!).getByText("Low")).toBeInTheDocument();
    expect(within(rows()[1]!).getByText("High")).toBeInTheDocument();
    // Self-harm keeps its real severity and only adds the support tag.
    expect(within(rows()[2]!).getByText("Medium · support")).toBeInTheDocument();
  });
});

describe("rules list states (all mock scenarios)", () => {
  it("loading: announces a status while the request is pending", async () => {
    const base = createMockApiClient({ latencyMs: 0 });
    let release!: () => void;
    const client: ApiClient = {
      ...base,
      listRules: () => new Promise((resolve) => (release = () => resolve(base.listRules()))),
    };
    await openDashboard({ client });
    expect(await screen.findByRole("status")).toHaveTextContent("Loading…");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    release();
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("empty: shows the empty state instead of a table", async () => {
    await openDashboard({ scenario: "empty" });
    expect(await screen.findByText("No rules yet.")).toBeInTheDocument();
    expect(screen.getByText("Rules will appear here once they are added.")).toBeInTheDocument();
    expect(screen.queryByText(/0 rules/)).not.toBeInTheDocument(); // no "0 rules · 0 on" next to the empty state
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("error: shows an alert with Try again, and retrying loads the rules", async () => {
    const base = createMockApiClient({ latencyMs: 0 });
    const listRules = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(500, "INTERNAL_ERROR", "Internal server error."))
      .mockImplementation(() => base.listRules());
    const { user } = await openDashboard({ client: { ...base, listRules } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong while loading");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("rule_12")).toBeInTheDocument();
    expect(listRules).toHaveBeenCalledTimes(2);
  });

  it("error scenario: the mock's official 500 keeps failing and stays retryable", async () => {
    const { user } = await openDashboard({ scenario: "error" });
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("navigation")).toBeInTheDocument(); // still signed in
  });

  it("unauthorized scenario: an expired session returns to sign-in (not an error state)", async () => {
    await openDashboard({ scenario: "unauthorized" });
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("slow scenario: loading is visible first, then the official rule", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderApp({ route: "/login", mock: { scenario: "slow", latencyMs: 2500 } });
      await signInThroughUi(user);
      // login itself waits for the same simulated delay
      await act(async () => { await vi.advanceTimersByTimeAsync(2600); });
      expect(await screen.findByRole("status")).toHaveTextContent("Loading…");
      await act(async () => { await vi.advanceTimersByTimeAsync(2600); });
      expect(await screen.findByText("rule_12")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Hebrew dashboard (RTL)", () => {
  it("renders the Hebrew design copy, RTL, with localized categories, severity and status", async () => {
    await openDashboard({ language: "he", scenario: "demo" });
    expect(await screen.findByRole("heading", { level: 1, name: "כללים" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    const nav = screen.getByRole("navigation", { name: "ניווט ראשי" });
    expect(within(nav).getAllByRole("link").map((link) => link.textContent)).toEqual(["כללים", "דיווחים", "סטטיסטיקה", "רשימת מעקב"]);
    expect(await screen.findByText("8 כללים · 7 פעילים")).toBeInTheDocument();
    expect(within(rows()[0]!).getByText("הטרדה ובריונות")).toBeInTheDocument();
    expect(within(rows()[0]!).getByText("בינונית")).toBeInTheDocument();
    expect(within(rows()[6]!).getByText("גבוהה · תמיכה")).toBeInTheDocument();
    expect(within(rows()[7]!).getByText("כבוי")).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "כלל",
      "קטגוריה",
      "חומרה",
      "מילות מפתח (עב׳ / EN)",
      "מצב",
      "פעולות",
    ]);
    expect(screen.getByRole("switch", { name: "מצב של rule_01" })).toBeEnabled();
    expect(within(rows()[0]!).getByText("מטומטם, דביל")).toHaveAttribute("dir", "rtl");
    expect(within(rows()[0]!).getByText("loser, idiot")).toHaveAttribute("dir", "ltr");
    expect(screen.getByRole("button", { name: "יציאה" })).toBeInTheDocument();
  });

  it("uses Hebrew singular forms for a single rule", async () => {
    await openDashboard({ language: "he" });
    expect(await screen.findByText("כלל אחד · פעיל אחד")).toBeInTheDocument();
  });

  it("shows the Hebrew states", async () => {
    await openDashboard({ language: "he", scenario: "empty" });
    expect(await screen.findByText("אין כללים עדיין.")).toBeInTheDocument();
  });

  it("switching language on the dashboard keeps the route and the loaded data", async () => {
    const { user } = await openDashboard({ scenario: "demo" });
    await screen.findByText("rule_08");
    await user.click(screen.getByRole("button", { name: "עברית" }));
    expect(screen.getByRole("heading", { level: 1, name: "כללים" })).toBeInTheDocument();
    expect(rows()).toHaveLength(8);
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});

describe("useApiClient", () => {
  it("requires an ApiClientProvider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useApiClient())).toThrow(/ApiClientProvider/);
    spy.mockRestore();
  });
});
