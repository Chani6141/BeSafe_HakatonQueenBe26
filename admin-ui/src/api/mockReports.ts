import type {
  AdminEvent,
  AdminReportsQuery,
  AdminReportsResponse,
  AdminStatsQuery,
  AdminStatsResponse,
} from "@besafe/shared";

/**
 * The mock Admin API's reports and statistics logic: pure functions over ONE list of events, so
 * the reports list and the statistics can never disagree. They follow the contract
 * (docs/api-contract.md, section 4): filters combine with AND, `from` is inclusive and `to`
 * exclusive on createdAt, newest first with ascending eventId for equal times, total counted before
 * paging, one hit per linked rule per event, ties on the top rule broken by ascending ruleId.
 */

// Plain code-unit comparison: ascending ASCII for the ids the contract allows.
function ascending(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function inRange(createdAt: string, range: AdminStatsQuery): boolean {
  const time = Date.parse(createdAt);
  if (range.from !== undefined && time < Date.parse(range.from)) return false;
  if (range.to !== undefined && time >= Date.parse(range.to)) return false;
  return true;
}

function newestFirst(a: AdminEvent, b: AdminEvent): number {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt) || ascending(a.eventId, b.eventId);
}

export function queryReports(events: readonly AdminEvent[], query: AdminReportsQuery): AdminReportsResponse {
  const matching = events
    .filter((event) => inRange(event.createdAt, query))
    .filter((event) => !query.reportedOnly || event.reportedAt !== null)
    .filter((event) => query.ruleId === undefined || event.matchedRuleIds.includes(query.ruleId))
    .filter((event) => query.severity === undefined || event.severity === query.severity)
    .filter((event) => query.source === undefined || event.source === query.source)
    .sort(newestFirst);
  return { total: matching.length, items: matching.slice(query.offset, query.offset + query.limit) };
}

export function computeStats(events: readonly AdminEvent[], range: AdminStatsQuery): AdminStatsResponse {
  const inWindow = events.filter((event) => inRange(event.createdAt, range));
  const bySeverity = { low: 0, medium: 0, high: 0 };
  const hits = new Map<string, number>();
  for (const event of inWindow) {
    bySeverity[event.severity] += 1;
    for (const ruleId of event.matchedRuleIds) hits.set(ruleId, (hits.get(ruleId) ?? 0) + 1);
  }
  const [top] = [...hits.entries()].sort(([idA, countA], [idB, countB]) => countB - countA || ascending(idA, idB));
  return {
    flagCount: inWindow.length,
    reportCount: inWindow.filter((event) => event.reportedAt !== null).length,
    bySeverity,
    topRule: top ? { ruleId: top[0], count: top[1] } : null,
  };
}
