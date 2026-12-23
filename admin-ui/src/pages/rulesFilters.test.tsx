import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AdminRule, Category, Severity } from "@besafe/shared";
import { describe, expect, it, vi } from "vitest";
import { ApiError, createMockApiClient, type ApiClient } from "../api";
import { demoRules } from "../api/demoRules";
import { CATEGORY_OPTIONS } from "../rulesFilters";
import { renderApp } from "../test/renderApp";

const SEVERITIES: Severity[] = ["low", "medium", "high"];
const id = (n: number) => `rule_${String(n).padStart(2, "0")}`;

/** 44 rules in a fixed order. Category, severity and status all vary (every third rule is off). */
function makeRules(count = 44): AdminRule[] {
  return Array.from({ length: count }, (_, index) => ({
    ...demoRules[0]!,
    ruleId: id(index + 1),
    category: CATEGORY_OPTIONS[index % CATEGORY_OPTIONS.length] as Category,
    severity: SEVERITIES[Math.floor(index / 2) % 3]!,
    active: (index + 1) % 3 !== 0,
  }));
}

function serverWith(initial: AdminRule[], override: Partial<ApiClient> = {}) {
  let stored = initial;
  const base = createMockApiClient({ latencyMs: 0, signedIn: true });
  const listRules = vi.fn(async () => ({ items: stored }));
  const updateRule = vi.fn(async (ruleId: string, update: Partial<AdminRule>) => {
    stored = stored.map((rule) => (rule.ruleId === ruleId ? { ...rule, ...update } : rule));
    return stored.find((rule) => rule.ruleId === ruleId)!;
  });
  return { client: { ...base, listRules, updateRule, ...override } as unknown as ApiClient, listRules, updateRule };
}

type Lang = "en" | "he";
const L = {
  en: { search: "Rule ID", category: "Category", severity: "Severity", status: "Status", clear: "Clear filters", noMatch: "No matching rules" },
  he: { search: "מזהה כלל", category: "קטגוריה", severity: "חומרה", status: "מצב", clear: "ניקוי מסננים", noMatch: "לא נמצאו כללים מתאימים" },
};
const field = (name: string) => screen.getByLabelText(name);
const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const shownIds = () => rows().map((row) => within(row).getAllByRole("cell")[0]!.textContent);
const sw = (ruleId: string) => screen.getByRole("switch", { name: `Status of ${ruleId}` });

async function open(server: ReturnType<typeof serverWith>, route = "/rules", language: Lang = "en") {
  const user = userEvent.setup();
  const view = renderApp({ route, language, client: server.client });
  await screen.findByRole("table");
  return { user, ...view };
}

const all = makeRules();
const where = (test: (rule: AdminRule) => boolean) => all.filter(test).map((rule) => rule.ruleId);

describe("Rules filters: each filter", () => {
  it("shows the bar with every control labelled, all filters off, and the count", async () => {
    await open(serverWith(all));
    expect(screen.getByRole("region", { name: "Filter rules" })).toBeInTheDocument();
    expect(field("Rule ID")).toHaveValue("");
    expect(field("Category")).toHaveValue("");
    expect(field("Severity")).toHaveValue("");
    expect(field("Status")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Clear filters" })).toBeDisabled();
    expect(screen.getByText("44 of 44 rules")).toBeInTheDocument();
    expect(shownIds()).toEqual(all.slice(0, 10).map((rule) => rule.ruleId));
    // The header counters keep their meaning: all rules, and how many are on.
    expect(screen.getByText("44 rules · 30 on")).toBeInTheDocument();
  });

  it("searches the rule ID: partial, any case, ignoring surrounding spaces", async () => {
    const { user } = await open(serverWith(all));
    await user.type(field("Rule ID"), "  RULE_1 ");
    expect(shownIds()).toEqual(where((rule) => rule.ruleId.includes("rule_1")));
    expect(screen.getByText(`${where((rule) => rule.ruleId.includes("rule_1")).length} of 44 rules`)).toBeInTheDocument();
  });

  it("lists every supported category, translated, and filters by it", async () => {
    const { user } = await open(serverWith(all));
    const options = within(field("Category")).getAllByRole("option").slice(1);
    expect(options).toHaveLength(CATEGORY_OPTIONS.length);
    expect(options.map((option) => option.getAttribute("value"))).toEqual([...CATEGORY_OPTIONS]);
    await user.selectOptions(field("Category"), "scam");
    expect(shownIds()).toEqual(where((rule) => rule.category === "scam"));
    expect(within(rows()[0]!).getByText("Scams and phishing")).toBeInTheDocument();
  });

  it("filters by severity, and a self-harm rule is found by its real severity (support is not a severity)", async () => {
    const { user } = await open(serverWith(all));
    expect(within(field("Severity")).getAllByRole("option").map((option) => option.textContent)).toEqual(["All severities", "Low", "Medium", "High"]);
    await user.selectOptions(field("Severity"), "high");
    await user.selectOptions(field("Category"), "self_harm");
    expect(shownIds()).toEqual(where((rule) => rule.severity === "high" && rule.category === "self_harm"));
    for (const row of rows()) expect(within(row).getByText(/^High · support$/)).toBeInTheDocument();
    await user.selectOptions(field("Severity"), "low");
    expect(shownIds()).toEqual(where((rule) => rule.severity === "low" && rule.category === "self_harm"));
  });

  it("filters by status", async () => {
    const { user } = await open(serverWith(all));
    await user.selectOptions(field("Status"), "inactive");
    expect(screen.getByText(`${where((rule) => !rule.active).length} of 44 rules`)).toBeInTheDocument();
    for (const row of rows()) expect(within(row).getByText("Off")).toBeInTheDocument();
    await user.selectOptions(field("Status"), "active");
    for (const row of rows()) expect(within(row).getByText("On")).toBeInTheDocument();
  });

  it("combines all filters with AND and clears them in one step", async () => {
    const { user } = await open(serverWith(all));
    await user.type(field("Rule ID"), "rule_");
    await user.selectOptions(field("Category"), "harassment");
    await user.selectOptions(field("Severity"), "high");
    await user.selectOptions(field("Status"), "active");
    const expected = where((rule) => rule.category === "harassment" && rule.severity === "high" && rule.active);
    expect(expected).toHaveLength(2);
    expect(shownIds()).toEqual(expected);
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(field("Rule ID")).toHaveValue("");
    expect(field("Category")).toHaveValue("");
    expect(field("Severity")).toHaveValue("");
    expect(field("Status")).toHaveValue("");
    expect(shownIds()).toEqual(all.slice(0, 10).map((rule) => rule.ruleId));
    expect(screen.getByText("44 of 44 rules")).toBeInTheDocument();
  });
});

describe("Rules filters: pagination", () => {
  const inactive = where((rule) => !rule.active); // 14 rules

  it("filters the whole list first, then pages it 10 at a time in the server's order", async () => {
    const { user } = await open(serverWith(all));
    await user.selectOptions(field("Status"), "inactive");
    expect(shownIds()).toEqual(inactive.slice(0, 10));
    expect(screen.getByText("Showing 1–10 of 14 rules")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Page 2" }));
    expect(shownIds()).toEqual(inactive.slice(10));
    expect(screen.getByText("Showing 11–14 of 14 rules")).toBeInTheDocument();
    // Going to another page keeps the filter.
    expect(field("Status")).toHaveValue("inactive");
  });

  it("returns to the first page when a filter changes", async () => {
    const { user } = await open(serverWith(all));
    await user.click(screen.getByRole("button", { name: "Page 3" }));
    expect(screen.getByText("Showing 21–30 of 44 rules")).toBeInTheDocument();
    await user.selectOptions(field("Severity"), "low");
    expect(screen.getByText(/^Showing 1–/)).toBeInTheDocument();
    expect(shownIds()[0]).toBe(where((rule) => rule.severity === "low")[0]);
  });

  it("restores the filters and the page from the address, and keeps the filters when the page is clamped", async () => {
    await open(serverWith(all), "/rules?status=inactive&page=2");
    expect(field("Status")).toHaveValue("inactive");
    expect(shownIds()).toEqual(inactive.slice(10));
  });

  it("clamps a page that is too high to the last page of the filtered list and keeps the filters", async () => {
    const { user } = await open(serverWith(all), "/rules?status=inactive&page=9");
    await waitFor(() => expect(screen.getByText("Showing 11–14 of 14 rules")).toBeInTheDocument());
    expect(field("Status")).toHaveValue("inactive");
    expect(shownIds()).toEqual(inactive.slice(10));
    // The address was corrected without losing the filter: Previous works within the filtered list.
    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(shownIds()).toEqual(inactive.slice(0, 10));
    expect(field("Status")).toHaveValue("inactive");
  });

  it("ignores invalid filter values in the address", async () => {
    await open(serverWith(all), "/rules?category=bogus&severity=support&status=maybe&page=abc");
    expect(field("Category")).toHaveValue("");
    expect(field("Severity")).toHaveValue("");
    expect(field("Status")).toHaveValue("");
    expect(shownIds()).toEqual(all.slice(0, 10).map((rule) => rule.ruleId));
  });
});

describe("Rules filters: no matches", () => {
  it("shows a translated no-match state with a clear action, distinct from an empty database", async () => {
    const { user } = await open(serverWith(all));
    await user.type(field("Rule ID"), "zzz");
    expect(screen.getByText("No matching rules")).toBeInTheDocument();
    expect(screen.queryByText("No rules yet.")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByText("0 of 44 rules")).toBeInTheDocument();
    const buttons = screen.getAllByRole("button", { name: "Clear filters" });
    await user.click(buttons[buttons.length - 1]!);
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(shownIds()).toEqual(all.slice(0, 10).map((rule) => rule.ruleId));
  });

  it("shows no filter bar for an empty database, and an error is still an error", async () => {
    renderApp({ route: "/rules", client: serverWith([]).client });
    expect(await screen.findByText("No rules yet.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Filter rules" })).not.toBeInTheDocument();
  });

  it("shows the error state, not the filters, when the rules cannot be loaded", async () => {
    const server = serverWith(all, { listRules: vi.fn(async () => { throw new ApiError(0, "NETWORK", "x"); }) as ApiClient["listRules"] });
    renderApp({ route: "/rules?status=active", client: server.client });
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Filter rules" })).not.toBeInTheDocument();
  });
});

describe("Rules filters: the editor and back", () => {
  it("comes back from Cancel, Back and Save to the same filters and page", async () => {
    const server = serverWith(all);
    const { user } = await open(server, "/rules?status=inactive&page=2");
    await user.click(screen.getByRole("link", { name: `Edit ${shownIds()[0]}` }));
    await screen.findByRole("button", { name: "Cancel" });
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await screen.findByRole("table");
    expect(field("Status")).toHaveValue("inactive");
    expect(screen.getByText("Showing 11–14 of 14 rules")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: `Edit ${shownIds()[0]}` }));
    await user.click(await screen.findByRole("link", { name: /Back/ }));
    await screen.findByRole("table");
    expect(field("Status")).toHaveValue("inactive");
    expect(screen.getByText("Showing 11–14 of 14 rules")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: `Edit ${shownIds()[0]}` }));
    await user.selectOptions(await screen.findByRole("combobox", { name: "Category" }), "scam");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/was saved/)).toBeInTheDocument();
    await screen.findByRole("table");
    expect(field("Status")).toHaveValue("inactive");
    expect(screen.getByText(/^Showing 11–/)).toBeInTheDocument();
  });
});

describe("Rules filters: status changes under a filter", () => {
  function gated() {
    let release!: () => void;
    let fail!: (error: unknown) => void;
    const gate = new Promise<void>((resolve, reject) => {
      release = resolve;
      fail = reject;
    });
    gate.catch(() => undefined);
    return { gate, release, fail };
  }

  it("keeps the row while its update is pending, then lets it disappear once the update succeeded", async () => {
    const { gate, release } = gated();
    const server = serverWith(all);
    const real = server.updateRule.getMockImplementation()!;
    server.updateRule.mockImplementation(async (ruleId, update) => {
      await gate;
      return real(ruleId, update);
    });
    const { user } = await open(server, "/rules?status=active");
    const first = shownIds()[0]!;
    await user.click(sw(first));
    // Pending: still listed (now showing Off) with its switch blocked.
    expect(shownIds()).toContain(first);
    expect(sw(first)).toBeDisabled();
    // The count follows the real statuses: the pending rule already counts as off.
    expect(screen.getByText("29 of 44 rules")).toBeInTheDocument();
    release();
    await waitFor(() => expect(shownIds()).not.toContain(first));
    await waitFor(() => expect(screen.getByText("29 of 44 rules")).toBeInTheDocument());
    expect(screen.getByText("44 rules · 29 on")).toBeInTheDocument();
  });

  it("restores the status and keeps the error visible when the update fails under a filter", async () => {
    const { gate, fail } = gated();
    const server = serverWith(all);
    server.updateRule.mockImplementation(async () => {
      await gate;
      return all[0]!;
    });
    const { user } = await open(server, "/rules?status=active");
    const first = shownIds()[0]!;
    await user.click(sw(first));
    fail(new ApiError(500, "INTERNAL_ERROR", "x"));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not change the status. It was restored.");
    expect(shownIds()).toContain(first);
    expect(sw(first)).toHaveAttribute("aria-checked", "true");
    expect(sw(first)).toBeEnabled();
  });

  it("keeps a pending row and its error when the filter changes during the request", async () => {
    const { gate, fail } = gated();
    const server = serverWith(all);
    server.updateRule.mockImplementation(async () => {
      await gate;
      return all[0]!;
    });
    const { user } = await open(server, "/rules?status=active");
    const first = shownIds()[0]!;
    await user.click(sw(first));
    // The reader moves to the inactive rules while the request runs: the pending rule stays on screen.
    await user.selectOptions(field("Status"), "inactive");
    expect(shownIds()).toContain(first);
    fail(new ApiError(0, "NETWORK", "x"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach the server. The status was restored.");
    expect(shownIds()).toContain(first);
    expect(sw(first)).toHaveAttribute("aria-checked", "true");
  });

  it("applies a successful update made while another filter was chosen", async () => {
    const { gate, release } = gated();
    const server = serverWith(all);
    const real = server.updateRule.getMockImplementation()!;
    server.updateRule.mockImplementation(async (ruleId, update) => {
      await gate;
      return real(ruleId, update);
    });
    const { user } = await open(server, "/rules?status=active");
    const first = shownIds()[0]!;
    await user.click(sw(first));
    await user.selectOptions(field("Status"), "");
    release();
    await waitFor(() => expect(sw(first)).toHaveAttribute("aria-checked", "false"));
    expect(screen.getByText("44 rules · 29 on")).toBeInTheDocument();
    expect(shownIds()).toContain(first);
  });

  it("moves to the last page when the last row of a page disappears", async () => {
    const eleven = makeRules(11).map((rule, index) => ({ ...rule, active: index === 10 || index < 10 }));
    const server = serverWith(eleven);
    const { user } = await open(server, "/rules?status=active&page=2");
    expect(shownIds()).toEqual([id(11)]);
    await user.click(sw(id(11)));
    await waitFor(() => expect(shownIds()).toHaveLength(10));
    expect(field("Status")).toHaveValue("active");
    expect(screen.getByText("Showing 1–10 of 10 rules")).toBeInTheDocument();
  });
});

describe("Rules filters: Hebrew (RTL) and accessibility", () => {
  it("shows Hebrew labels, categories and options, and filters in Hebrew", async () => {
    const { user } = await open(serverWith(all), "/rules", "he");
    expect(document.documentElement.dir).toBe("rtl");
    expect(screen.getByRole("region", { name: "סינון כללים" })).toBeInTheDocument();
    expect(field(L.he.search)).toBeInTheDocument();
    // The search box follows the page direction, so its placeholder sits at the right in Hebrew.
    expect(field(L.he.search)).not.toHaveAttribute("dir");
    expect(within(field(L.he.category)).getByRole("option", { name: "הונאות ופישינג" })).toBeInTheDocument();
    expect(within(field(L.he.severity)).getAllByRole("option").map((option) => option.textContent)).toEqual(["כל רמות החומרה", "נמוכה", "בינונית", "גבוהה"]);
    expect(screen.getByText("44 מתוך 44 כללים")).toBeInTheDocument();
    await user.selectOptions(field(L.he.status), "inactive");
    expect(screen.getByText(`${where((rule) => !rule.active).length} מתוך 44 כללים`)).toBeInTheDocument();
    await user.type(field(L.he.search), "zzz");
    expect(screen.getByText(L.he.noMatch)).toBeInTheDocument();
  });

  it("can be used with the keyboard", async () => {
    const { user } = await open(serverWith(all));
    field("Rule ID").focus();
    await user.keyboard("rule_01");
    expect(shownIds()).toEqual(["rule_01"]);
    await user.tab();
    expect(field("Category")).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    await user.tab();
    await user.tab();
    await user.tab();
    expect(screen.getByRole("button", { name: "Clear filters" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(field("Rule ID")).toHaveValue("");
  });
});
