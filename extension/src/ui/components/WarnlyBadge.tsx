import { useId, useRef, useState } from "react";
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
}

const NOTHING_TO_REPORT = async () => {};

/**
 * The badge together with its explanation popover: what `renderBadge` puts on the page.
 * It owns the open/closed state, so the badge (aria-expanded) and the popover cannot disagree,
 * and the reporting state, so it survives the popover closing while a report is in flight.
 */
export function WarnlyBadge({ view, onReport }: WarnlyBadgeProps) {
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
  const setAnchor = (el: HTMLButtonElement | null) => {
    badgeRef.current = el;
    setAnchorState(el);
  };
  const popoverId = useId();

  // TODO(Stage 8): the self_harm support variant opens the support card instead of this
  // popover. Until that card exists the support badge opens nothing and does not announce a popup.
  const hasPopup = view.variant === "severity";
  const isOpen = open && hasPopup && anchor !== null;

  const close = (restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) anchor?.focus();
  };

  return (
    <>
      <SeverityBadge
        ref={setAnchor}
        view={view}
        hasPopup={hasPopup}
        expanded={isOpen}
        controlsId={isOpen ? popoverId : undefined}
        onActivate={() => {
          if (!hasPopup) return;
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
