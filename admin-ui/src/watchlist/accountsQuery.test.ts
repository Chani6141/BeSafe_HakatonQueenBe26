import { describe, expect, it } from "vitest";
import { demoWatchlistEntries } from "../api/demoWatchlist";
import { confidencePercent, normalizeSearch, queryAccounts, searchAccounts, sortAccounts } from "./accountsQuery";
import type { WatchlistEntry } from "./types";

const base = demoWatchlistEntries[0]!;
const make = (over: Partial<WatchlistEntry>): WatchlistEntry => ({ ...base, ...over });

describe("accountsQuery", () => {
  it("searches case-insensitively, trimmed, ignoring a leading @", () => {
    expect(searchAccounts(demoWatchlistEntries, "  PAPER ").map((e) => e.username)).toEqual(["synthetic_paper.planet9"]);
    expect(searchAccounts(demoWatchlistEntries, "@paper.planet9")).toHaveLength(1);
    expect(searchAccounts(demoWatchlistEntries, "@")).toHaveLength(23);
    expect(searchAccounts(demoWatchlistEntries, "")).toHaveLength(23);
    expect(searchAccounts(demoWatchlistEntries, "zzzz")).toEqual([]);
    expect(normalizeSearch("@@Foo ")).toBe("foo");
  });

  it("floors confidence so 0.949 never shows 95%", () => {
    expect(confidencePercent(0.949)).toBe(94);
    expect(confidencePercent(0.97)).toBe(97);
    expect(confidencePercent(1)).toBe(100);
    expect(confidencePercent(0.75)).toBe(75);
  });

  it("sorts by incidents, risk, confidence and last seen, all descending", () => {
    const a = make({ id: "a", username: "a", incidentCount: 1, confidence: 0.8, riskLevel: "suspected", lastSeen: "2026-01-03T00:00:00Z" });
    const b = make({ id: "b", username: "b", incidentCount: 5, confidence: 0.96, riskLevel: "critical", lastSeen: "2026-01-01T00:00:00Z" });
    const c = make({ id: "c", username: "c", incidentCount: 3, confidence: 0.91, riskLevel: "high_risk", lastSeen: "2026-01-02T00:00:00Z" });
    const ids = (sort: Parameters<typeof sortAccounts>[1]) => sortAccounts([a, b, c], sort).map((e) => e.id);
    expect(ids("incidents")).toEqual(["b", "c", "a"]);
    expect(ids("risk")).toEqual(["b", "c", "a"]);
    expect(ids("confidence")).toEqual(["b", "c", "a"]);
    expect(ids("lastSeen")).toEqual(["a", "c", "b"]);
  });

  it("breaks ties by last seen (newest first), then username, without mutating the input", () => {
    const x = make({ id: "x", username: "zed", incidentCount: 2, lastSeen: "2026-01-01T00:00:00Z" });
    const y = make({ id: "y", username: "amy", incidentCount: 2, lastSeen: "2026-01-02T00:00:00Z" });
    const z = make({ id: "z", username: "bob", incidentCount: 2, lastSeen: "2026-01-02T00:00:00Z" });
    const input = [x, z, y];
    expect(sortAccounts(input, "incidents").map((e) => e.id)).toEqual(["y", "z", "x"]);
    expect(input.map((e) => e.id)).toEqual(["x", "z", "y"]);
  });

  it("queryAccounts searches then sorts", () => {
    const result = queryAccounts(demoWatchlistEntries, "_", "incidents");
    expect(result.every((e) => e.username.includes("_"))).toBe(true);
    const counts = result.map((e) => e.incidentCount);
    expect(counts).toEqual([...counts].sort((p, q) => q - p));
  });
});
