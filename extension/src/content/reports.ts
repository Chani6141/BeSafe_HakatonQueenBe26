/**
 * Reports (T11): the only time a text leaves the page, and only after the user pressed Report.
 *
 * - One report per detection: after the server confirmed it, the item stays "reported", also
 *   when Instagram builds it again.
 * - A failed report is kept in the page's memory (never on disk). Trying again sends the same
 *   submissionId with the same data, as the contract asks.
 */
import type { ReportRequest } from "@besafe/shared";
import type { ReportResult } from "../messages";
import { withoutMentions, type PageText } from "./pageTexts";
import { findReportUsername, readText } from "./selectors";
import type { CheckedText } from "./resultMemory";

/** The contract's limit for the text of a report, in characters as people count them. */
export const MAX_REPORT_TEXT = 5000;

export interface Reporter {
  /** Resolves when the server confirmed the report. Rejects when it did not, so the user can try again. */
  /**
   * `withUsername`: only for grooming signals or unwanted sexual content in AI mode (`namesSender`) (T22, Eden 23 Dec 2026). Then the
   * author's username is added when it can be read for sure (findReportUsername). Every other
   * report stays without usernames.
   */
  send(item: PageText, checked: CheckedText, withUsername?: boolean): Promise<void>;
  isReported(eventId: string): boolean;
}

/** `sendReport` gives the report to the service worker (T12), which sends it to the server. */
export function createReporter(sendReport: (report: ReportRequest) => Promise<ReportResult>): Reporter {
  const reported = new Set<string>();
  /** Reports that failed, by eventId, to send again exactly as they were. */
  const failed = new Map<string, ReportRequest>();

  return {
    async send(item, { eventId, result }, withUsername = false) {
      if (!eventId || !result.matched) throw new Error("Nothing to report");
      if (reported.has(eventId)) return;

      let report = failed.get(eventId);
      if (!report) {
        // Instagram may recycle an element between detection and the click.
        const username = withUsername && withoutMentions(readText(item.element)) === item.text
          ? findReportUsername(item.element, item.badgeSpot, item.source)
          : undefined;
        report = {
          submissionId: crypto.randomUUID(),
          eventId,
          source: item.source,
          ...(username ? { username } : {}),
          text: limitText(item.text),
          matchedRuleIds: result.matchedRuleIds,
        };
        failed.set(eventId, report);
      }

      const answer = await sendReport(report);
      if (!answer.ok) throw new Error("The report was not confirmed");
      failed.delete(eventId);
      reported.add(eventId);
    },

    isReported: (eventId) => reported.has(eventId),
  };
}

/**
 * Instagram does not allow texts this long, so this should not happen. If it does, keep the start.
 * Array.from counts emoji as one character, like the server does.
 */
export function limitText(text: string): string {
  const characters = Array.from(text);
  return characters.length > MAX_REPORT_TEXT ? characters.slice(0, MAX_REPORT_TEXT).join("") : text;
}
