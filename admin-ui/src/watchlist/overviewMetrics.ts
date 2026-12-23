import type { WatchlistEntry } from "./types";

export const RISK_LEVELS = ["suspected", "high_risk", "critical"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];
export type IncidentBucket = "one" | "few" | "many";

export type OverviewKpis = { flagged: number; incidents: number; repeat: number; critical: number };

export function kpisOf(entries: readonly WatchlistEntry[]): OverviewKpis {
  let incidents = 0;
  let repeat = 0;
  let critical = 0;
  for (const entry of entries) {
    incidents += entry.incidentCount;
    if (entry.incidentCount >= 2) repeat += 1;
    if (entry.riskLevel === "critical") critical += 1;
  }
  return { flagged: entries.length, incidents, repeat, critical };
}

export function riskCounts(entries: readonly WatchlistEntry[]): Record<RiskLevel, number> {
  const counts: Record<RiskLevel, number> = { suspected: 0, high_risk: 0, critical: 0 };
  for (const entry of entries) counts[entry.riskLevel] += 1;
  return counts;
}

export function bucketOf(incidentCount: number): IncidentBucket {
  return incidentCount >= 5 ? "many" : incidentCount >= 2 ? "few" : "one";
}

export function incidentBuckets(entries: readonly WatchlistEntry[]): Record<IncidentBucket, number> {
  const counts: Record<IncidentBucket, number> = { one: 0, few: 0, many: 0 };
  for (const entry of entries) counts[bucketOf(entry.incidentCount)] += 1;
  return counts;
}

/** Share of `part` in `total` as a whole percent; 0 when total is 0 (never divides by zero). */
export function percentOf(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}
