import { useCallback, useId, useRef, useState } from "react";
import type { AiOutcome } from "../../messages";
import { useReport } from "../reporting/useReport";
import type { BadgeViewModel } from "../viewModels";
import { ExplanationPopover } from "./ExplanationPopover";
import { SeverityBadge } from "./SeverityBadge";

export interface WarnlyBadgeProps {
  view: BadgeViewModel;
  /**
   * Sends a report for this item (contract section 6: `onReport`). Resolve = sent, reject =
   * failed. Without it the popover has no Report button.
   */
  onReport?: () => Promise<void>;
  /** Warnly AI: see BadgeHandlers.onAnalyze. Omitted = the popover has no AI block. */
  onAnalyze?: () => Promise<AiOutcome>;
  /** T22: see BadgeHandlers.stronglyRecommendReport. */
  stronglyRecommendReport?: boolean;
  reportWithUsername?: boolean;
}

const NOTHING_TO_REPORT = async () => {};

/**
 * The badge together with its explanation popover: what `renderBadge` puts on the page.
 * It owns the open/closed state, so the badge (aria-expanded) and the popover cannot disagree,
 * and the reporting state, so it survives the popover closing while a report is in flight.
 */
export function WarnlyBadge({ view, onReport, onAnalyze, stronglyRecommendReport, reportWithUsername }: WarnlyBadgeProps) {
  const reportButtonRef = useRef<HTMLButtonElement | null>(null);
  const badgeRef = useRef<HTMLButtonElement | null>(null);
  const { status, report } = useReport({
    onReport: onReport ?? NOTHING_TO_REPORT,
    alreadyReported: view.alreadyReported,
    language: view.language,
    // If the snackbar goes away while it had focus: the Report button when the popover is open
    // (the user is working there), else the badge. Never used when focus is elsewhere.
    getFocusTarget: () => reportButtonRef.current ?? badgeRef.current,
  });
  const [open, setOpen] = useState(false);
  // The badge element is state, not a ref: the popover needs it as soon as it is mounted.
  const [anchor, setAnchorState] = useState<HTMLButtonElement | null>(null);
  // Stable, so React does not detach and re-attach the ref (null, then el) on every render.
  const setAnchor = useCallback((el: HTMLButtonElement | null) => {
    badgeRef.current = el;
    setAnchorState(el);
  }, []);
  const popoverId = useId();

  // Both variants open a popover: the explanation, or (self_harm "support") the support card.
  const isOpen = open && anchor !== null;

  const close = (restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) anchor?.focus();
  };

  return (
    <>
      <SeverityBadge
        ref={setAnchor}
        view={view}
        expanded={isOpen}
        controlsId={isOpen ? popoverId : undefined}
        onActivate={() => {
          if (isOpen) close(true);
          else setOpen(true);
        }}
        onEscape={() => close(true)}
      />
      {isOpen && (
        <ExplanationPopover
          id={popoverId}
          view={view}
          anchor={anchor}
          onClose={close}
          onAnalyze={onAnalyze}
          stronglyRecommendReport={stronglyRecommendReport}
          reportWithUsername={reportWithUsername}
          report={
            onReport || view.alreadyReported
              ? { status, onReport: () => void report(), buttonRef: reportButtonRef }
              : undefined
          }
        />
      )}
    </>
  );
}
