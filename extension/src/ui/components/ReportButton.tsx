import type { Ref } from "react";
import { getMessages } from "../i18n/messages";
import type { Language } from "../contract/types";
import type { ReportStatus } from "../reporting/useReport";
import { CheckIcon, FlagIcon, SpinnerIcon } from "./icons";

export interface ReportButtonProps {
  status: ReportStatus;
  language: Language;
  onReport: () => void;
  /** The owner needs the element to hand focus back to it (see the snackbar). */
  buttonRef?: Ref<HTMLButtonElement>;
  /** "quiet": the outlined look of the support card (idle only). Default "primary". */
  tone?: "primary" | "quiet";
}

/**
 * "Report to the Warnly team" in its three resting looks (design section B):
 *   idle      dark primary button with a flag
 *   pending   lighter purple, spinner, "Sending…", the popover stays open
 *   reported  quiet button with a check, "You already reported this"
 *
 * pending and reported use `aria-disabled` instead of `disabled`: a really disabled button drops
 * keyboard focus, and the person who just pressed it would lose their place. Clicks are ignored
 * while it is not idle, so a report can never be sent twice from here.
 */
export function ReportButton({ status, language, onReport, buttonRef, tone = "primary" }: ReportButtonProps) {
  const messages = getMessages(language).report;
  const idle = status === "idle";
  return (
    <button
      ref={buttonRef}
      type="button"
      className={`report report--${status}${tone === "quiet" ? " report--quiet" : ""}`}
      aria-disabled={idle ? undefined : true}
      aria-busy={status === "pending" ? true : undefined}
      onClick={() => {
        if (idle) onReport();
      }}
    >
      {status === "idle" && <FlagIcon />}
      {status === "pending" && <SpinnerIcon className="report__spinner" />}
      {status === "reported" && <CheckIcon />}
      <span>
        {status === "idle" ? messages.default : status === "pending" ? messages.pending : messages.alreadyReported}
      </span>
    </button>
  );
}
