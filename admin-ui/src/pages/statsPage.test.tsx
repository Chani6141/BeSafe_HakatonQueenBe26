import type { AdminStatsResponse } from "@besafe/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError, createMockApiClient, type ApiClient, type MockScenario } from "../api";
import { renderApp } from "../test/renderApp";
import { signInThroughUi } from "../test/signIn";

type Lang = "en" | "he";
type Query = Parameters<ApiClient["getStats"]>[0];

function watched(scenario: MockScenario = "demo", replace?: ApiClient["getStats"]) {
  const base = createMockApiClient({ latencyMs: 0, scenario });
  const getStats = vi.fn(replace ?? base.getStats);
  return { base, getStats, client: { ...base, getStats } as ApiClient };
}

async function openStats(client: ApiClient, language: Lang = "en") {
  const user = userEvent.setup();
  const view = renderApp({ language, client });
  await signInThroughUi(user, language);
  await user.click(await screen.findByRole("link", { name: language === "en" ? "Statistics" : "סטטיסטיקה" }));
  return { user, ...view };
}

const answer = (overrides: Partial<AdminStatsResponse> = {}): AdminStatsResponse => ({
  flagCount: 10,
  reportCount: 4,
  bySeverity: { low: 2, medium: 8, high: 4 },
  topRule: { ruleId: "rule_09", count: 6 },
  ...overrides,
});
const row = (name: "High" | "Medium" | "Low" | "גבוהה" | "בינונית" | "נמוכה") => screen.getByText(name).closest("li") as HTMLElement;
const widthOf = (li: HTMLElement) => (li.querySelector(".stats-bar__fill") as HTMLElement).style.width;
const lastQuery = (spy: ReturnType<typeof watched>["getStats"]) => spy.mock.calls.at(-1)![0] as NonNullable<Query>;

describe("Statistics: values come from the API response", () => {
  it("official mock (default scenario): 2 flags, 1 report, rule_12 x2, all medium", async () => {
    const { client, getStats } = watched("default");
    await openStats(client);
    expect(await screen.findByText("Total flags")).toBeInTheDocument();
    expect(getStats).toHaveBeenCalledWith({});
    const flags = screen.getByText("Total flags").closest("section")!;
    expect(within(flags).getByText("2")).toBeInTheDocument();
    expect(within(screen.getByText("Total user reports").closest("section")!).getByText("1")).toBeInTheDocument();
    const top = screen.getByText("Top matched rule").closest("section")!;
    expect(within(top).getByText("rule_12")).toBeInTheDocument();
    expect(within(top).getByText("2 matches")).toBeInTheDocument();
    expect(within(row("Medium")).getByText("2")).toBeInTheDocument();
    expect(widthOf(row("Medium"))).toBe("100%");
    expect(widthOf(row("High"))).toBe("0%");
    expect(widthOf(row("Low"))).toBe("0%");
  });

  it("demo scenario: totals and proportional bars (largest = full width)", async () => {
    const { client } = watched("demo");
    await openStats(client);
    await screen.findByText("Total flags");
    expect(within(screen.getByText("Total flags").closest("section")!).getByText("12")).toBeInTheDocument();
    expect(within(screen.getByText("Total user reports").closest("section")!).getByText("5")).toBeInTheDocument();
    expect(within(screen.getByText("Top matched rule").closest("section")!).getByText("rule_01")).toBeInTheDocument();
    expect(within(row("High")).getByText("5")).toBeInTheDocument();
    expect(within(row("Medium")).getByText("6")).toBeInTheDocument();
    expect(within(row("Low")).getByText("1")).toBeInTheDocument();
    expect(widthOf(row("Medium"))).toBe("100%");
    expect(parseFloat(widthOf(row("High")))).toBeCloseTo((5 / 6) * 100, 1);
    expect(parseFloat(widthOf(row("Low")))).toBeCloseTo((1 / 6) * 100, 1);
  });

  it("shows whatever numbers the response has, formatted, not fixed values", async () => {
    const { client } = watched("demo", async () => answer({ flagCount: 1234567, reportCount: 890, bySeverity: { low: 0, medium: 1000000, high: 500000 }, topRule: { ruleId: "rule_77", count: 1 } }));
    await openStats(client);
    expect(await screen.findByText("1,234,567")).toBeInTheDocument();
    expect(screen.getByText("890")).toBeInTheDocument();
    expect(screen.getByText("rule_77")).toBeInTheDocument();
    expect(screen.getByText("1 match")).toBeInTheDocument();
    expect(widthOf(row("High"))).toBe("50%");
    expect(widthOf(row("Low"))).toBe("0%");
  });

  it("a null topRule says no rule matched (no chip, no count)", async () => {
    const { client } = watched("demo", async () => answer({ topRule: null }));
    await openStats(client);
    const top = (await screen.findByText("Top matched rule")).closest("section")!;
    expect(within(top).getByText("No rule matched")).toBeInTheDocument();
    expect(top.querySelector("code")).toBeNull();
    expect(top).not.toHaveTextContent(/match(es)?$/);
  });

  it("zero counts show 0 and empty bars, never NaN", async () => {
    const { client } = watched("demo", async () => answer({ flagCount: 3, reportCount: 0, bySeverity: { low: 0, medium: 0, high: 0 }, topRule: null }));
    const { container } = await openStats(client);
    await screen.findByText("Total user reports");
    expect(within(screen.getByText("Total user reports").closest("section")!).getByText("0")).toBeInTheDocument();
    for (const name of ["High", "Medium", "Low"] as const) {
      expect(widthOf(row(name))).toBe("0%");
      expect(within(row(name)).getByText("0")).toBeInTheDocument();
    }
    expect(container.textContent).not.toMatch(/NaN/);
  });
});

describe("Statistics: date range", () => {
  it("sends nothing at first, then the UTC range: from = start of day, to = start of the NEXT day", async () => {
    const { client, getStats } = watched();
    await openStats(client);
    await screen.findByText("Total flags");
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-14" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-15" } });
    await waitFor(() => expect(lastQuery(getStats).to).toBeDefined());
    const query = lastQuery(getStats);
    expect(query.from).toMatch(/Z$/);
    expect(Date.parse(query.from!)).toBe(new Date(2026, 11, 14).getTime());
    expect(Date.parse(query.to!)).toBe(new Date(2026, 11, 16).getTime());
  });

  it("the range really changes the numbers (only 2026-12-15 in the demo data)", async () => {
    const { client } = watched();
    await openStats(client);
    await screen.findByText("Total flags");
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-15" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-15" } });
    await waitFor(() => expect(screen.getByText("Total flags").closest("section")).not.toHaveTextContent("12"));
    expect(screen.getByText("Total flags").closest("section")).toHaveTextContent(/\d/);
  });

  it("does not request while 'from' is after 'to'; explains it; Refresh is off; fixing it requests again", async () => {
    const { client, getStats } = watched();
    await openStats(client);
    await screen.findByText("Total flags");
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-20" } });
    await waitFor(() => expect(getStats).toHaveBeenCalledTimes(2));
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-10" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("“From” must not be after “To”.");
    expect(screen.getByRole("button", { name: "Refresh" })).toBeDisabled();
    expect(screen.getByLabelText("To")).toHaveAttribute("aria-invalid", "true");
    expect(getStats).toHaveBeenCalledTimes(2);
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-21" } });
    await waitFor(() => expect(getStats).toHaveBeenCalledTimes(3));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeEnabled();
  });

  it("an impossible date is explained and not sent", async () => {
    const { client, getStats } = watched();
    await openStats(client);
    await screen.findByText("Total flags");
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "0001-01-01" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a valid date.");
    expect(getStats).toHaveBeenCalledTimes(1);
  });

  it("Refresh asks again for the same range and shows new data", async () => {
    let n = 0;
    const { client, getStats } = watched("demo", async () => answer({ flagCount: 10 + n++ }));
    const { user } = await openStats(client);
    expect(await screen.findByText("10")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText("11")).toBeInTheDocument();
    expect(getStats).toHaveBeenCalledTimes(2);
    expect(getStats.mock.calls[1]![0]).toEqual(getStats.mock.calls[0]![0]);
  });
});

describe("Statistics: loading, empty, error, session, stale answers", () => {
  it("loading", async () => {
    const { client } = watched("demo", () => new Promise(() => undefined));
    await openStats(client);
    expect(await screen.findByRole("status")).toHaveTextContent("Loading…");
    expect(screen.getByLabelText("From")).toBeEnabled();
  });

  it("empty (no flags in the range) keeps the filters so another range can be picked", async () => {
    const { client } = watched("demo", async () => answer({ flagCount: 0, reportCount: 0, bySeverity: { low: 0, medium: 0, high: 0 }, topRule: null }));
    await openStats(client);
    expect(await screen.findByText("No data for this range")).toBeInTheDocument();
    expect(screen.getByText("No flags were found between the selected dates. Try a different range.")).toBeInTheDocument();
    expect(screen.queryByText("Total flags")).not.toBeInTheDocument();
    expect(screen.getByLabelText("From")).toBeInTheDocument();
  });

  it("empty scenario of the mock", async () => {
    const { client } = watched("empty");
    await openStats(client);
    expect(await screen.findByText("No data for this range")).toBeInTheDocument();
  });

  it("error shows Try again, which recovers", async () => {
    let fail = true;
    const { client } = watched("demo", () => (fail ? Promise.reject(new ApiError(500, "INTERNAL_ERROR", "x")) : Promise.resolve(answer())));
    const { user } = await openStats(client);
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong while loading");
    fail = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Total flags")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("error scenario of the mock", async () => {
    const { client } = watched("error");
    await openStats(client);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("a 401 returns to sign-in, not to an error", async () => {
    const { client } = watched("demo", () => Promise.reject(new ApiError(401, "UNAUTHENTICATED", "x")));
    await openStats(client);
    expect(await screen.findByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("an older, slower answer never overwrites the newest one", async () => {
    const gates: Array<(r: AdminStatsResponse) => void> = [];
    const { client } = watched("demo", () => new Promise((resolve) => gates.push(resolve)));
    await openStats(client);
    await waitFor(() => expect(gates).toHaveLength(1));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-01" } });
    await waitFor(() => expect(gates).toHaveLength(2));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-02" } });
    await waitFor(() => expect(gates).toHaveLength(3));
    gates[2]!(answer({ flagCount: 333 }));
    expect(await screen.findByText("333")).toBeInTheDocument();
    gates[0]!(answer({ flagCount: 111 }));
    gates[1]!(answer({ flagCount: 222 }));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.getByText("333")).toBeInTheDocument();
    expect(screen.queryByText("111")).not.toBeInTheDocument();
    expect(screen.queryByText("222")).not.toBeInTheDocument();
  });
});

describe("Statistics in Hebrew", () => {
  it("is translated, with Hebrew counts", async () => {
    const { client } = watched();
    await openStats(client, "he");
    expect(await screen.findByRole("heading", { level: 1, name: "סטטיסטיקה" })).toBeInTheDocument();
    expect(await screen.findByText("סה״כ זיהויים")).toBeInTheDocument();
    expect(screen.getByText("סה״כ דיווחי משתמשים")).toBeInTheDocument();
    expect(screen.getByText("הכלל שזוהה הכי הרבה")).toBeInTheDocument();
    expect(screen.getByText("5 זיהויים")).toBeInTheDocument();
    expect(screen.getByText("זיהויים לפי חומרה")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "רענון" })).toBeInTheDocument();
    expect(within(row("גבוהה")).getByText("5")).toBeInTheDocument();
    expect(screen.getByLabelText("מתאריך")).toBeInTheDocument();
  });

  it("empty state and date error in Hebrew", async () => {
    const { client } = watched("empty");
    await openStats(client, "he");
    expect(await screen.findByText("אין נתונים בטווח הזה")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("מתאריך"), { target: { value: "2026-12-20" } });
    fireEvent.change(screen.getByLabelText("עד תאריך"), { target: { value: "2026-12-10" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("תאריך ההתחלה לא יכול להיות אחרי תאריך הסיום.");
  });
});
