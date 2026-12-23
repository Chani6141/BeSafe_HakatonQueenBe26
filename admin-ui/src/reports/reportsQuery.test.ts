import { describe, expect, it } from "vitest";
import { INITIAL_FORM, PAGE_SIZE, buildQuery, dateProblem, dateRange, pageCount, pageWindow } from "./reportsQuery";

const HOUR = 3_600_000;

describe("dateRange (local days -> the contract's UTC boundaries)", () => {
  it("sends nothing for empty dates", () => {
    expect(dateRange({ from: "", to: "" })).toEqual({});
  });

  it("'from' is the start of that local day, in UTC with a Z", () => {
    const range = dateRange({ from: "2026-12-20", to: "" }) as { from: string };
    expect(range.from).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00Z$/);
    expect(Date.parse(range.from)).toBe(new Date(2026, 11, 20).getTime());
  });

  it("'to' is EXCLUSIVE: the start of the day after the chosen last day", () => {
    const range = dateRange({ from: "", to: "2026-12-20" }) as { to: string };
    expect(Date.parse(range.to)).toBe(new Date(2026, 11, 21).getTime());
  });

  it("one chosen day covers that whole local day (about 24 hours, DST aside)", () => {
    const range = dateRange({ from: "2026-12-20", to: "2026-12-20" }) as { from: string; to: string };
    const span = Date.parse(range.to) - Date.parse(range.from);
    expect(span).toBeGreaterThanOrEqual(23 * HOUR);
    expect(span).toBeLessThanOrEqual(25 * HOUR);
  });

  it("rolls over month and year ends correctly", () => {
    const range = dateRange({ from: "", to: "2026-12-31" }) as { to: string };
    expect(Date.parse(range.to)).toBe(new Date(2027, 0, 1).getTime());
  });

  it("rejects dates that are not real, or out of a sane range", () => {
    for (const bad of ["2026-02-31", "2026-13-01", "20261220", "abc", "0001-01-01", "2200-01-01", "2026-12-2"]) {
      expect(dateProblem({ from: bad, to: "" })).toBe("invalid");
      expect(dateProblem({ from: "", to: bad })).toBe("invalid");
    }
  });

  it("accepts a leap day only in a leap year", () => {
    expect(dateProblem({ from: "2028-02-29", to: "" })).toBeNull();
    expect(dateProblem({ from: "2027-02-29", to: "" })).toBe("invalid");
  });

  it("a 'from' day after the 'to' day is a range problem; the same day is fine", () => {
    expect(dateProblem({ from: "2026-12-21", to: "2026-12-20" })).toBe("range");
    expect(dateProblem({ from: "2026-12-20", to: "2026-12-20" })).toBeNull();
    expect(dateProblem({ from: "2026-12-19", to: "2026-12-20" })).toBeNull();
  });
});

describe("buildQuery", () => {
  it("defaults to user reports, newest page, with no filters", () => {
    expect(buildQuery(INITIAL_FORM, 0)).toEqual({ reportedOnly: true, limit: PAGE_SIZE, offset: 0 });
  });

  it("all flags asks for reportedOnly=false explicitly", () => {
    expect(buildQuery({ ...INITIAL_FORM, view: "all" }, 0)?.reportedOnly).toBe(false);
  });

  it("includes only the chosen filters and the page offset", () => {
    const query = buildQuery({ view: "user", ruleId: "rule_01", severity: "high", source: "comment", from: "", to: "" }, 2);
    expect(query).toEqual({ reportedOnly: true, limit: 10, offset: 20, ruleId: "rule_01", severity: "high", source: "comment" });
  });

  it("is null while the dates are wrong, so nothing is requested", () => {
    expect(buildQuery({ ...INITIAL_FORM, from: "2026-12-21", to: "2026-12-20" }, 0)).toBeNull();
  });
});

describe("pagination helpers (from the real total)", () => {
  it("counts pages from the total", () => {
    expect(pageCount(0)).toBe(0);
    expect(pageCount(1)).toBe(1);
    expect(pageCount(10)).toBe(1);
    expect(pageCount(11)).toBe(2);
    expect(pageCount(44)).toBe(5);
    expect(pageCount(47)).toBe(5);
  });

  it("shows every page when there are few, and gaps when there are many", () => {
    expect(pageWindow(0, 3)).toEqual([0, 1, 2]);
    expect(pageWindow(0, 10)).toEqual([0, 1, null, 9]);
    expect(pageWindow(5, 10)).toEqual([0, null, 4, 5, 6, null, 9]);
    expect(pageWindow(9, 10)).toEqual([0, null, 8, 9]);
    expect(pageWindow(0, 0)).toEqual([]);
  });
});
