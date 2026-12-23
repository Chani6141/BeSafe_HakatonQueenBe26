import type { WatchlistEntry } from "./types";

export type AccountSort = "incidents" | "risk" | "confidence" | "lastSeen";
export const ACCOUNT_SORTS: readonly AccountSort[] = ["incidents", "risk", "confidence", "lastSeen"];

const RISK_ORDER: Record<WatchlistEntry["riskLevel"], number> = { suspected: 0, high_risk: 1, critical: 2 };

/** The search text as compared: trimmed, a leading "@" dropped, lower case. */
export function normalizeSearch(text: string): string {
  return text.trim().replace(/^@+/, "").trim().toLowerCase();
}

/** Accounts whose username contains the search text (case-insensitive). Empty search keeps everything. */
export function searchAccounts(entries: readonly WatchlistEntry[], text: string): WatchlistEntry[] {
  const needle = normalizeSearch(text);
  return needle === "" ? [...entries] : entries.filter((entry) => entry.username.toLowerCase().includes(needle));
}

/** The shown percentage of a confidence, rounded down so 0.949 never reads as 95%. */
export function confidencePercent(confidence: number): number {
  // + 1e-9 absorbs binary noise such as 0.97 * 100 = 96.99999999999999.
  return Math.floor(confidence * 100 + 1e-9);
}

function primary(sort: AccountSort, a: WatchlistEntry, b: WatchlistEntry): number {
  switch (sort) {
    case "incidents":
      return b.incidentCount - a.incidentCount;
    case "risk":
      return RISK_ORDER[b.riskLevel] - RISK_ORDER[a.riskLevel];
    case "confidence":
      return b.confidence - a.confidence;
    case "lastSeen":
      return Date.parse(b.lastSeen) - Date.parse(a.lastSeen);
  }
}

/** A sorted copy, highest first. Ties: last detected (newest first), then username. */
export function sortAccounts(entries: readonly WatchlistEntry[], sort: AccountSort): WatchlistEntry[] {
  return [...entries].sort(
    (a, b) =>
      primary(sort, a, b) ||
      Date.parse(b.lastSeen) - Date.parse(a.lastSeen) ||
      (a.username < b.username ? -1 : a.username > b.username ? 1 : 0),
  );
}

export function queryAccounts(entries: readonly WatchlistEntry[], text: string, sort: AccountSort): WatchlistEntry[] {
  return sortAccounts(searchAccounts(entries, text), sort);
}
