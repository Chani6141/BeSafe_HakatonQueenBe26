import type { AdminEvent, AdminReportsResponse } from "@besafe/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError, createMockApiClient, type ApiClient, type MockScenario } from "../api";
import { demoEvents } from "../api/demoReports";
import { renderApp } from "../test/renderApp";
import { signInThroughUi } from "../test/signIn";

type Lang = "en" | "he";
type Query = Parameters<ApiClient["listReports"]>[0];

function watched(scenario: MockScenario = "demo", replace?: ApiClient["listReports"]) {
  const base = createMockApiClient({ latencyMs: 0, scenario });
  const listReports = vi.fn(replace ?? base.listReports);
  return { base, listReports, client: { ...base, listReports } as ApiClient };
}

async function openReports(client: ApiClient, language: Lang = "en") {
  const user = userEvent.setup();
  const view = renderApp({ language, client });
  await signInThroughUi(user, language);
  await user.click(await screen.findByRole("link", { name: language === "en" ? "Reports" : "דיווחים" }));
  return { user, ...view };
}

const lastQuery = (spy: ReturnType<typeof watched>["listReports"]) => spy.mock.calls.at(-1)![0] as NonNullable<Query>;
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const reportedEvents = demoEvents.filter((event) => event.reportedAt !== null);

/** A fake server for many pages: `total` events, ids evt_0.., newest first, all reported. */
function paged(total: number): ApiClient["listReports"] {
  return async (query) => {
    const offset = query?.offset ?? 0;
    const limit = query?.limit ?? 20;
    const items = Array.from({ length: Math.max(0, Math.min(limit, total - offset)) }, (_, index): AdminEvent => ({
      eventId: `evt_${offset + index}`,
      createdAt: "2026-12-20T09:00:00Z",
      source: "comment",
      language: "en",
      severity: "medium",
      matchedRuleIds: ["rule_01"],
      reportedAt: "2026-12-20T09:01:00Z",
      excerpt: `text ${offset + index}`,
    }));
    return { total, items };
  };
}

describe("Reports: the default view", () => {
  it("asks for user reports only, newest page first, and shows them newest first", async () => {
    const { client, listReports } = watched();
    await openReports(client);
    await screen.findByRole("table", { name: "Reported events" });
    expect(listReports).toHaveBeenCalledTimes(1);
    expect(lastQuery(listReports)).toEqual({ reportedOnly: true, limit: 10, offset: 0 });
    expect(screen.getByText("User reports · newest first")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "User reports" })).toHaveAttribute("aria-pressed", "true");

    const rows = bodyRows();
    expect(rows).toHaveLength(reportedEvents.length);
    // newest first: the first row is the newest reported event (evt_d01 was created 2026-12-16 09:00 UTC)
    expect(within(rows[0]!).getByText("rule_01")).toBeInTheDocument();
    expect(within(rows[rows.length - 1]!).getByText("rule_04")).toBeInTheDocument();
    for (const row of rows) expect(within(row).getByText(/^Reported · \d\d:\d\d$/)).toBeInTheDocument();
    expect(screen.getByText(`Showing 1–${reportedEvents.length} of ${reportedEvents.length}`)).toBeInTheDocument();
  });

  it("shows no page buttons when everything fits on one page", async () => {
    const { client } = watched();
    await openReports(client);
    await screen.findByRole("table");
    expect(screen.queryByRole("navigation", { name: "Pages" })).not.toBeInTheDocument();
  });

  it("official mock (default scenario): its one reported event, and all flags adds the other", async () => {
    const { client } = watched("default");
    const { user } = await openReports(client);
    await screen.findByRole("table");
    expect(bodyRows()).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "All flags" }));
    await screen.findByText("Showing 1–2 of 2");
  });
});

describe("Reports: all flags", () => {
  it("switches to reportedOnly=false, resets to the first page and shows automatic flags as metadata only", async () => {
    const { client, listReports } = watched();
    const { user } = await openReports(client);
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "All flags" }));
    await waitFor(() => expect(lastQuery(listReports).reportedOnly).toBe(false));
    await screen.findByText(`Showing 1–10 of ${demoEvents.length}`);
    expect(screen.getByText("All flags · newest first")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "All flags" })).toHaveAttribute("aria-pressed", "true");

    const rows = bodyRows();
    // The demo set has 12 flags: the first page holds the ten newest.
    expect(rows).toHaveLength(10);
    const automatic = rows.filter((row) => within(row).queryByText("Automatic flag"));
    expect(automatic.length).toBeGreaterThan(0);
    for (const row of automatic) {
      expect(within(row).getByText("Metadata only, no text")).toBeInTheDocument();
      expect(within(row).queryByRole("button")).not.toBeInTheDocument(); // nothing to expand
    }
    expect(reportedEvents.length).toBeGreaterThan(0);
  });

  it("goes back to user reports", async () => {
    const { client, listReports } = watched();
    const { user } = await openReports(client);
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "All flags" }));
    await screen.findByText(`Showing 1–10 of ${demoEvents.length}`);
    await user.click(screen.getByRole("button", { name: "User reports" }));
    await waitFor(() => expect(lastQuery(listReports).reportedOnly).toBe(true));
    await screen.findByText(`Showing 1–${reportedEvents.length} of ${reportedEvents.length}`);
  });
});

describe("Reports: excerpts (reported events only)", () => {
  it("expands and collapses the masked excerpt of a reported event", async () => {
    const { client } = watched();
    const { user } = await openReports(client);
    await screen.findByRole("table");
    expect(screen.queryByText("את מטומטמת [REDACTED]")).not.toBeInTheDocument(); // collapsed by default
    const [first] = screen.getAllByRole("button", { name: /^Show excerpt/ });
    expect(first).toHaveAttribute("aria-expanded", "false");
    await user.click(first!);
    expect(screen.getByText("את מטומטמת [REDACTED]")).toBeInTheDocument();
    expect(screen.getByText(/Reported excerpt \(identifying details replaced with/)).toBeInTheDocument();
    const hide = screen.getByRole("button", { name: /^Hide excerpt/ });
    expect(hide).toHaveAttribute("aria-expanded", "true");
    await user.click(hide);
    expect(screen.queryByText("את מטומטמת [REDACTED]")).not.toBeInTheDocument();
  });

  it("never shows text for an unreported event, even if the data carries some", async () => {
    const leaked = { eventId: "evt_x", createdAt: "2026-12-20T09:00:00Z", source: "comment", language: "en", severity: "medium", matchedRuleIds: ["rule_01"], reportedAt: null, excerpt: "SECRET TEXT" } as unknown as AdminEvent;
    const { client } = watched("demo", async () => ({ total: 1, items: [leaked] }));
    const { user } = await openReports(client);
    await screen.findByRole("table");
    expect(screen.getByText("Automatic flag")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /excerpt/i })).not.toBeInTheDocument();
    expect(screen.queryByText("SECRET TEXT")).not.toBeInTheDocument();
    await user.click(screen.getByRole("row", { name: /Automatic flag/ }));
    expect(screen.queryByText("SECRET TEXT")).not.toBeInTheDocument();
  });

  it("shows excerpt as plain text, not as HTML", async () => {
    const event: AdminEvent = { eventId: "evt_h", createdAt: "2026-12-20T09:00:00Z", source: "comment", language: "en", severity: "medium", matchedRuleIds: ["rule_01"], reportedAt: "2026-12-20T09:01:00Z", excerpt: "<img src=x onerror=alert(1)> hi" };
    const { client } = watched("demo", async () => ({ total: 1, items: [event] }));
    const { user, container } = await openReports(client);
    await user.click(await screen.findByRole("button", { name: /^Show excerpt/ }));
    expect(screen.getByText("<img src=x onerror=alert(1)> hi")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });
});

describe("Reports: filters", () => {
  it("sends the chosen rule, severity and source, and returns to the first page", async () => {
    const { client, listReports } = watched();
    const { user } = await openReports(client);
    await screen.findByRole("table");
    await user.selectOptions(await screen.findByRole("combobox", { name: "Rule" }), "rule_01");
    await waitFor(() => expect(lastQuery(listReports).ruleId).toBe("rule_01"));
    await user.selectOptions(screen.getByRole("combobox", { name: "Severity" }), "High");
    await waitFor(() => expect(lastQuery(listReports).severity).toBe("high"));
    await user.selectOptions(screen.getByRole("combobox", { name: "Source" }), "Incoming DM");
    await waitFor(() => expect(lastQuery(listReports)).toEqual({ reportedOnly: true, limit: 10, offset: 0, ruleId: "rule_01", severity: "high", source: "dm_incoming" }));
  });

  it("the rule list comes from the real rules", async () => {
    const { client } = watched();
    await openReports(client);
    const select = await screen.findByRole("combobox", { name: "Rule" });
    await waitFor(() => expect(within(select).getAllByRole("option")).toHaveLength(9)); // All rules + rule_01..08
  });

  it("filters really change the rows (rule_05 only)", async () => {
    const { client } = watched();
    const { user } = await openReports(client);
    await screen.findByRole("table");
    await user.selectOptions(await screen.findByRole("combobox", { name: "Rule" }), "rule_05");
    await screen.findByText("Showing 1–1 of 1");
    expect(bodyRows()).toHaveLength(1);
  });

  it("sends the date range as UTC: from = start of the day, to = start of the NEXT day (exclusive)", async () => {
    const { client, listReports } = watched();
    await openReports(client);
    await screen.findByRole("table");
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-14" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-15" } });
    await waitFor(() => expect(lastQuery(listReports).to).toBeDefined());
    const query = lastQuery(listReports);
    expect(query.from).toMatch(/Z$/);
    expect(query.to).toMatch(/Z$/);
    expect(Date.parse(query.from!)).toBe(new Date(2026, 11, 14).getTime());
    expect(Date.parse(query.to!)).toBe(new Date(2026, 11, 16).getTime());
  });

  it("does not request anything while 'from' is after 'to', explains it, and keeps the old results", async () => {
    const { client, listReports } = watched();
    await openReports(client);
    await screen.findByRole("table");
    const before = listReports.mock.calls.length;
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-20" } });
    await waitFor(() => expect(listReports.mock.calls.length).toBe(before + 1)); // "from" alone is a valid range
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-10" } });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("“From” must not be after “To”.");
    expect(screen.getByLabelText("To")).toHaveAttribute("aria-invalid", "true");
    expect(listReports.mock.calls.length).toBe(before + 1);
    // fixing the dates sends the request again
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-21" } });
    await waitFor(() => expect(listReports.mock.calls.length).toBe(before + 2));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("an impossible date (what a browser reports as empty is not sent) is explained", async () => {
    const { client, listReports } = watched();
    await openReports(client);
    await screen.findByRole("table");
    const before = listReports.mock.calls.length;
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "0001-01-01" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a valid date.");
    expect(listReports.mock.calls.length).toBe(before);
  });

  it("Clear filters resets every filter (and the dates problem) but keeps the chosen view", async () => {
    const { client, listReports } = watched();
    const { user } = await openReports(client);
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "All flags" }));
    await user.selectOptions(await screen.findByRole("combobox", { name: "Rule" }), "rule_01");
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-20" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-01" } });
    await screen.findByRole("alert");
    await user.click(screen.getAllByRole("button", { name: "Clear filters" })[0]!);
    await waitFor(() => expect(lastQuery(listReports)).toEqual({ reportedOnly: false, limit: 10, offset: 0 }));
    expect(screen.getByRole("combobox", { name: "Rule" })).toHaveValue("");
    expect(screen.getByLabelText("From")).toHaveValue("");
    expect(screen.getByLabelText("To")).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "All flags" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("Reports: pagination follows the response", () => {
  it("shows the range, total and page buttons from the response, and asks for the right offset", async () => {
    const { client, listReports } = watched("demo", paged(47));
    const { user } = await openReports(client);
    await screen.findByText("Showing 1–10 of 47");
    const pages = screen.getByRole("navigation", { name: "Pages" });
    expect(within(pages).getAllByRole("button").map((button) => button.textContent)).toEqual(["Previous", "1", "2", "3", "4", "5", "Next"]);
    expect(within(pages).getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(within(pages).getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");

    await user.click(within(pages).getByRole("button", { name: "Next" }));
    await screen.findByText("Showing 11–20 of 47");
    expect(lastQuery(listReports).offset).toBe(10);
    await user.click(screen.getByRole("button", { name: "Page 5" }));
    await screen.findByText("Showing 41–47 of 47");
    expect(lastQuery(listReports).offset).toBe(40);
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(bodyRows()).toHaveLength(7);
    await user.click(screen.getByRole("button", { name: "Previous" }));
    await screen.findByText("Showing 31–40 of 47");
  });

  it("moves focus to the results after changing page, and resets to page 1 when a filter changes", async () => {
    const { client, listReports } = watched("demo", paged(47));
    const { user } = await openReports(client);
    await screen.findByText("Showing 1–10 of 47");
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Showing 11–20 of 47");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("table").closest(".reports-results")));
    await user.selectOptions(await screen.findByRole("combobox", { name: "Severity" }), "High");
    await screen.findByText("Showing 1–10 of 47");
    expect(lastQuery(listReports)).toMatchObject({ offset: 0, severity: "high" });
  });

  it("page focus is used up once: a later filter change leaves focus on the control the person used", async () => {
    const { client } = watched("demo", paged(47));
    const { user } = await openReports(client);
    await screen.findByText("Showing 1–10 of 47");
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Showing 11–20 of 47");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("table").closest(".reports-results")));
    const severity = await screen.findByRole("combobox", { name: "Severity" });
    await user.selectOptions(severity, "High");
    await screen.findByText("Showing 1–10 of 47");
    expect(document.activeElement).not.toBe(screen.getByRole("table").closest(".reports-results"));
    expect(document.activeElement).toBe(severity);
  });

  it("the first results do not take focus on their own", async () => {
    const { client } = watched("demo", paged(47));
    await openReports(client);
    await screen.findByText("Showing 1–10 of 47");
    expect(document.activeElement).not.toBe(screen.getByRole("table").closest(".reports-results"));
  });

  it("if the requested page no longer exists, shows the last real page", async () => {
    let total = 47;
    const replace: ApiClient["listReports"] = (query) => paged(total)(query);
    const { client } = watched("demo", replace);
    const { user } = await openReports(client);
    await screen.findByText("Showing 1–10 of 47");
    await user.click(screen.getByRole("button", { name: "Page 5" }));
    await screen.findByText("Showing 41–47 of 47");
    total = 25; // data shrank; the next page change asks for an offset beyond the end
    await user.click(screen.getByRole("button", { name: "Page 4" }));
    await screen.findByText("Showing 21–25 of 25");
  });

  it("many pages collapse into a window with gaps", async () => {
    const { client } = watched("demo", paged(400));
    await openReports(client);
    await screen.findByText("Showing 1–10 of 400");
    const pages = screen.getByRole("navigation", { name: "Pages" });
    expect(within(pages).getAllByRole("button").map((button) => button.textContent)).toEqual(["Previous", "1", "2", "40", "Next"]);
  });
});

describe("Reports: stale responses", () => {
  it("an older, slower answer never overwrites the newest one", async () => {
    const gates: Array<{ query: Query; resolve: (r: AdminReportsResponse) => void }> = [];
    const replace: ApiClient["listReports"] = (query) => new Promise((resolve) => gates.push({ query, resolve }));
    const { client } = watched("demo", replace);
    const { user } = await openReports(client);
    await waitFor(() => expect(gates).toHaveLength(1));
    await user.selectOptions(await screen.findByRole("combobox", { name: "Severity" }), "High");
    await waitFor(() => expect(gates).toHaveLength(2));
    await user.selectOptions(screen.getByRole("combobox", { name: "Severity" }), "Low");
    await waitFor(() => expect(gates).toHaveLength(3));

    const answer = (text: string): AdminReportsResponse => ({
      total: 1,
      items: [{ eventId: `evt_${text}`, createdAt: "2026-12-20T09:00:00Z", source: "comment", language: "en", severity: "medium", matchedRuleIds: [text], reportedAt: "2026-12-20T09:01:00Z", excerpt: "x" }],
    });
    gates[2]!.resolve(answer("rule_newest"));
    expect(await screen.findByText("rule_newest")).toBeInTheDocument();
    gates[0]!.resolve(answer("rule_first"));
    gates[1]!.resolve(answer("rule_second"));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.getByText("rule_newest")).toBeInTheDocument();
    expect(screen.queryByText("rule_first")).not.toBeInTheDocument();
    expect(screen.queryByText("rule_second")).not.toBeInTheDocument();
  });

  it("a slow page does not overwrite a newer filter's results", async () => {
    const gates: Array<{ query: Query; resolve: (r: AdminReportsResponse) => void }> = [];
    const first = paged(47);
    let calls = 0;
    const replace: ApiClient["listReports"] = (query) => {
      calls += 1;
      if (calls === 1) return first(query);
      return new Promise((resolve) => gates.push({ query, resolve }));
    };
    const { client } = watched("demo", replace);
    const { user } = await openReports(client);
    await screen.findByText("Showing 1–10 of 47");
    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(gates).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "All flags" }));
    await waitFor(() => expect(gates).toHaveLength(2));
    gates[1]!.resolve({ total: 0, items: [] });
    await screen.findByText("No reports to show");
    gates[0]!.resolve(await first({ offset: 10, limit: 10 }));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.getByText("No reports to show")).toBeInTheDocument();
    expect(screen.queryByText(/Showing 11/)).not.toBeInTheDocument();
  });
});

describe("Reports: loading, empty, error, session", () => {
  it("shows Loading while waiting, with the filters still usable", async () => {
    const { client } = watched("demo", () => new Promise(() => undefined));
    await openReports(client);
    expect(await screen.findByRole("status")).toHaveTextContent("Loading…");
    expect(screen.getByRole("combobox", { name: "Severity" })).toBeEnabled();
  });

  it("empty: explains it and offers Clear filters, which brings the data back", async () => {
    const { client, listReports } = watched();
    const { user } = await openReports(client);
    await screen.findByRole("table");
    await user.selectOptions(await screen.findByRole("combobox", { name: "Severity" }), "Low"); // no reported low events
    expect(await screen.findByText("No reports to show")).toBeInTheDocument();
    expect(screen.getByText("No events match the selected view and filters.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    const buttons = screen.getAllByRole("button", { name: "Clear filters" });
    await user.click(buttons[buttons.length - 1]!);
    await screen.findByRole("table");
    expect(lastQuery(listReports)).toEqual({ reportedOnly: true, limit: 10, offset: 0 });
  });

  it("empty scenario: no reports at all", async () => {
    const { client } = watched("empty");
    await openReports(client);
    expect(await screen.findByText("No reports to show")).toBeInTheDocument();
  });

  it("error: shows the error and Try again fixes it", async () => {
    let fail = true;
    const base = createMockApiClient({ latencyMs: 0 });
    const replace: ApiClient["listReports"] = (query) => (fail ? Promise.reject(new ApiError(500, "INTERNAL_ERROR", "boom")) : base.listReports(query));
    const { client, listReports } = watched("default", replace);
    // the watched() base has its own session: use the matching base for the rest
    const shared = { ...client, listRules: base.listRules, login: base.login, logout: base.logout } as ApiClient;
    const user = userEvent.setup();
    renderApp({ client: { ...shared, listReports } as ApiClient });
    await signInThroughUi(user);
    await user.click(await screen.findByRole("link", { name: "Reports" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong while loading");
    fail = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("error scenario of the mock", async () => {
    const { client } = watched("error");
    await openReports(client);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("a 401 sends the person back to sign-in, not to an error", async () => {
    const { client } = watched("demo", () => Promise.reject(new ApiError(401, "UNAUTHENTICATED", "no")));
    await openReports(client);
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("the rules list failing does not break the screen (the rule filter just has 'All rules')", async () => {
    const base = createMockApiClient({ latencyMs: 0, scenario: "demo" });
    const client = { ...base, listRules: vi.fn().mockRejectedValue(new ApiError(500, "INTERNAL_ERROR", "x")) } as unknown as ApiClient;
    const user = userEvent.setup();
    renderApp({ client });
    await signInThroughUi(user);
    // the rules page (landing) fails; go to Reports
    await user.click(await screen.findByRole("link", { name: "Reports" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(within(screen.getByRole("combobox", { name: "Rule" })).getAllByRole("option")).toHaveLength(1);
  });
});

describe("Reports: the rule filter recovers when the rule list failed", () => {
  it("asks for the rules again after the next successful reports answer, and then lists them", async () => {
    const base = createMockApiClient({ latencyMs: 0, scenario: "demo" });
    let failRules = true;
    const listRules = vi.fn(() => (failRules ? Promise.reject(new ApiError(500, "INTERNAL_ERROR", "x")) : base.listRules()));
    const client = { ...base, listRules } as unknown as ApiClient;
    const user = userEvent.setup();
    renderApp({ client });
    await signInThroughUi(user);
    await user.click(await screen.findByRole("link", { name: "Reports" }));
    await screen.findByRole("table");
    const select = screen.getByRole("combobox", { name: "Rule" });
    expect(within(select).getAllByRole("option")).toHaveLength(1);
    const before = listRules.mock.calls.length;
    failRules = false;
    await user.click(screen.getByRole("button", { name: "All flags" })); // a new, successful reports answer
    await waitFor(() => expect(within(screen.getByRole("combobox", { name: "Rule" })).getAllByRole("option")).toHaveLength(9));
    expect(listRules.mock.calls.length).toBeGreaterThan(before);
  });

  it("while the rules keep failing it asks exactly once more per successful reports answer", async () => {
    const base = createMockApiClient({ latencyMs: 0, scenario: "demo" });
    const listRules = vi.fn(() => Promise.reject(new ApiError(500, "INTERNAL_ERROR", "x")));
    const client = { ...base, listRules } as unknown as ApiClient;
    const user = userEvent.setup();
    renderApp({ client });
    await signInThroughUi(user);
    await user.click(await screen.findByRole("link", { name: "Reports" }));
    await screen.findByRole("table");
    await new Promise((resolve) => setTimeout(resolve, 150));
    const before = listRules.mock.calls.length;
    await user.click(screen.getByRole("button", { name: "All flags" }));
    await waitFor(() => expect(listRules.mock.calls.length).toBe(before + 1));
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(listRules.mock.calls.length).toBe(before + 1);
  });

  it("does not keep asking when the rules keep failing and nothing else changes", async () => {
    const base = createMockApiClient({ latencyMs: 0, scenario: "demo" });
    const listRules = vi.fn(() => Promise.reject(new ApiError(500, "INTERNAL_ERROR", "x")));
    const client = { ...base, listRules } as unknown as ApiClient;
    const user = userEvent.setup();
    renderApp({ client });
    await signInThroughUi(user);
    await user.click(await screen.findByRole("link", { name: "Reports" }));
    await screen.findByRole("table");
    await new Promise((resolve) => setTimeout(resolve, 150));
    const settled = listRules.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(listRules.mock.calls.length).toBe(settled);
  });
});

describe("Reports in Hebrew", () => {
  it("is translated, with the Hebrew view names, dates and excerpt caption", async () => {
    const { client } = watched();
    const { user } = await openReports(client, "he");
    expect(await screen.findByRole("heading", { level: 1, name: "דיווחים" })).toBeInTheDocument();
    await screen.findByRole("table", { name: "אירועים שדווחו" });
    expect(screen.getByText("דיווחים של משתמשים · מהחדש לישן")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "דיווחי משתמשים" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("combobox", { name: "חומרה" })).toBeInTheDocument();
    expect(bodyRows()[0]).toHaveTextContent(/\d\d\/\d\d\/2026, \d\d:\d\d/);
    expect(bodyRows()[0]).toHaveTextContent(/דווח · \d\d:\d\d/);
    await user.click(screen.getAllByRole("button", { name: /^הצגת קטע/ })[0]!);
    expect(screen.getByText(/קטע מדווח \(פרטים מזהים הוחלפו ב־/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "כל הזיהויים" }));
    expect((await screen.findAllByText("סימון אוטומטי")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("מטא־דאטה בלבד, ללא טקסט").length).toBeGreaterThan(0);
  });

  it("empty state and date error in Hebrew", async () => {
    const { client } = watched("empty");
    await openReports(client, "he");
    expect(await screen.findByText("אין דיווחים להצגה")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("מתאריך"), { target: { value: "2026-12-20" } });
    fireEvent.change(screen.getByLabelText("עד תאריך"), { target: { value: "2026-12-10" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("תאריך ההתחלה לא יכול להיות אחרי תאריך הסיום.");
  });
});
