import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Language } from "../contract/types";
import { closeSnackbar, presentSnackbar } from "../snackbar/snackbarHost";

/**
 * What the Report button shows (design section B). "Failed" is not a resting state: after a
 * failure the button goes back to "idle" ("The button returns to 'Report to the Warnly team'")
 * and the error snackbar carries the retry.
 */
export type ReportStatus = "idle" | "pending" | "reported";

export interface UseReportOptions {
  /**
   * Sends the report. Resolving means "sent"; rejecting (or throwing) means "failed".
   * PROPOSAL: the contract (section 6) only has `onReport: () => Promise<void>`; richer outcomes
   * (such as "already reported" coming back from the server) are an open question with Noa.
   */
  onReport: () => Promise<void>;
  /** Start as "already reported" (ASSUMPTION: who holds this state is still open). */
  alreadyReported: boolean;
  /** Language of the flagged item: the snackbar speaks it. */
  language: Language;
  /**
   * Where keyboard focus goes when the snackbar disappears while IT had focus (Try again, X,
   * timeout). Typically the Report button when the popover is open, else the badge. It is never
   * used when focus is somewhere else.
   */
  getFocusTarget?: () => HTMLElement | null;
}

/**
 * The reporting state machine of one badge. It lives with the badge, not with the popover, so
 * closing the popover while "Sending…" is in flight neither loses the state nor the result.
 *
 *   idle --report--> pending --resolved--> reported (+ success snackbar)
 *                        \--rejected--> idle (+ error snackbar with "Try again")
 *
 * One report per item: only `idle` accepts a new request, and the guard is a ref, so two clicks
 * in the same tick (before React re-renders) still send exactly one report.
 */
export function useReport({ onReport, alreadyReported, language, getFocusTarget }: UseReportOptions) {
  const [status, setStatus] = useState<ReportStatus>(alreadyReported ? "reported" : "idle");
  const statusRef = useRef<ReportStatus>(status);
  const mountedRef = useRef(true);
  const latest = useRef({ onReport, language, getFocusTarget });
  // Refs are updated after the commit, not during render, so an interrupted render can never leave
  // them pointing at uncommitted values. Callers only read them in events and async code.
  useLayoutEffect(() => {
    latest.current = { onReport, language, getFocusTarget };
  });
  // Stable function: the snackbar keeps it for its whole life and calls it at removal time.
  const restoreFocus = useCallback(() => latest.current.getFocusTarget?.() ?? null, []);
  const retryRef = useRef<() => void>(() => {});

  const update = useCallback((next: ReportStatus) => {
    statusRef.current = next;
    if (mountedRef.current) setStatus(next);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // The item turned out to be reported already (late data): reflect it, never undo it.
  useEffect(() => {
    if (alreadyReported && statusRef.current === "idle") update("reported");
  }, [alreadyReported, update]);

  const report = useCallback(async () => {
    if (statusRef.current !== "idle") return;
    update("pending");
    closeSnackbar(); // a retry replaces the old error message
    try {
      await latest.current.onReport();
    } catch {
      update("idle");
      presentSnackbar({
        kind: "error",
        language: latest.current.language,
        onRetry: () => retryRef.current(),
        restoreFocus,
      });
      return;
    }
    update("reported");
    presentSnackbar({ kind: "success", language: latest.current.language, restoreFocus });
  }, [update, restoreFocus]);
  useLayoutEffect(() => {
    retryRef.current = () => void report();
  }, [report]);

  return { status, report };
}
