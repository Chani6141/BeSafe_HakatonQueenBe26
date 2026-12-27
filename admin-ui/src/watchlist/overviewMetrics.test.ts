import { describe, expect, it } from "vitest";
import { demoWatchlistEntries } from "../api/demoWatchlist";
import { bucketOf, incidentBuckets, kpisOf, percentOf, riskCounts } from "./overviewMetrics";
import type { WatchlistEntry } from "./types";

const entry = (incidentCount: number, riskLevel: WatchlistEntry["riskLevel"] = "suspected"): WatchlistEntry => ({
  ...demoWatchlistEntries[0]!,
  incidentCount,
  riskLevel,
});

describe("overviewMetrics", () => {
  it("handles an empty list without NaN", () => {
    expect(kpisOf([])).toEqual({ flagged: 0, incidents: 0, repeat: 0, critical: 0 });
    expect(riskCounts([])).toEqual({ suspected: 0, high_risk: 0, critical: 0 });
    expect(incidentBuckets([])).toEqual({ one: 0, few: 0, many: 0 });
    expect(percentOf(0, 0)).toBe(0);
  });
  it("derives KPIs from one dataset", () => {
    const list = [entry(1), entry(2, "critical"), entry(5, "critical"), entry(4, "high_risk")];
    expect(kpisOf(list)).toEqual({ flagged: 4, incidents: 12, repeat: 3, critical: 2 });
    expect(riskCounts(list)).toEqual({ suspected: 1, high_risk: 1, critical: 2 });
  });
  it("buckets on the boundaries 1 / 2 / 4 / 5", () => {
    expect([1, 2, 4, 5].map(bucketOf)).toEqual(["one", "few", "few", "many"]);
    expect(incidentBuckets([entry(1), entry(2), entry(4), entry(5), entry(30)])).toEqual({ one: 1, few: 2, many: 2 });
  });
  it("demo data is consistent across metrics", () => {
    const k = kpisOf(demoWatchlistEntries);
    const r = riskCounts(demoWatchlistEntries);
    const b = incidentBuckets(demoWatchlistEntries);
    expect(r.suspected + r.high_risk + r.critical).toBe(k.flagged);
    expect(b.one + b.few + b.many).toBe(k.flagged);
    expect(k.repeat).toBe(b.few + b.many);
  });
  it("rounds percentages", () => {
    expect(percentOf(1, 3)).toBe(33);
    expect(percentOf(2, 3)).toBe(67);
  });
});
