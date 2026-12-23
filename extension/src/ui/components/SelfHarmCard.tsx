import type { ReactNode } from "react";
import type { ExplanationPopoverProps } from "./ExplanationPopover";
import type { Language } from "../contract/types";
import { getMessages } from "../i18n/messages";
import { EMERGENCY_HREF, ERAN_HREF, SAHAR_HREF } from "../support/supportResources";
import { ChatIcon, CloseIcon, HeartIcon, PeopleIcon, PhoneIcon } from "./icons";
import { ReportButton } from "./ReportButton";

export interface SelfHarmCardProps {
  language: Language;
  /**
   * incoming: someone else's text (comment, post, incoming DM), opened from the purple badge.
   * draft: the person's own outgoing DM, shown above the message box.
   */
  variant: "incoming" | "draft";
  /** The X button. */
  onClose: () => void;
  /** Report button (incoming only). Omitted = no Report button. */
  report?: ExplanationPopoverProps["report"];
  /**
   * "Show all (N)" with the matched explanations (incoming only), placed below the support
   * links. Omitted when there is nothing more to show.
   */
  more?: ReactNode;
}

/**
 * The self_harm support content: a heart, a short gentle message, and a list of ways to get help.
 * It never judges, never offers rewrites ("we never suggest rephrasing pain"), and the draft
 * variant has no Report (it is the person's own text, and outgoing text is never stored).
 *
 * CHANGED FROM DESIGN 4 (Eden, 21 December 2026, from a simulation): one compact list in both
 * variants, like a help sheet. ERAN (Call), SAHAR (Chat), "tell an adult you trust" (no link),
 * and a quiet emergency line. Smaller than design 4, so it does not feel aggressive.
 *
 * It renders the card's CONTENT only; the owner provides the frame:
 * the explanation popover shell for "incoming", `SelfHarmComposerCard` for "draft".
 * Nothing here blocks sending or touches Instagram's elements.
 */
export function SelfHarmCard({ language, variant, onClose, report, more }: SelfHarmCardProps) {
  const messages = getMessages(language);
  const text = messages.support;
  const copy = text[variant];
  const incoming = variant === "incoming";

  return (
    <>
      <div className="support__header">
        <div className="support__title">
          <HeartIcon size={18} className="support__heart" />
          <span>{copy.title}</span>
        </div>
        <button type="button" className="support__close" aria-label={text.close} onClick={onClose}>
          <CloseIcon size={16} />
        </button>
      </div>

      <div className="support__body">{copy.body}</div>

      <div className="support__list">
        {/* The whole row is the link, so its name says where it leads, not only "Call". */}
        <a className="support__row" href={ERAN_HREF}>
          <span className="support__icon">
            <PhoneIcon size={14} />
          </span>
          <span className="support__row-text">
            <span className="support__row-name">{text.eran.name}</span>
            <span className="support__row-description">{text.eran.description}</span>
          </span>
          <span className="support__action">{text.eran.action}</span>
        </a>
        <a className="support__row" href={SAHAR_HREF} target="_blank" rel="noopener noreferrer">
          <span className="support__icon">
            <ChatIcon size={14} />
          </span>
          <span className="support__row-text">
            <span className="support__row-name">{text.sahar.name}</span>
            <span className="support__row-description">{text.sahar.description}</span>
          </span>
          <span className="support__action">{text.sahar.action}</span>
        </a>
        <div className="support__row">
          <span className="support__icon">
            <PeopleIcon size={14} />
          </span>
          <span className="support__row-text">
            <span className="support__row-name">{text.adult.name}</span>
            <span className="support__row-description">{text.adult.description}</span>
          </span>
        </div>
      </div>

      <a className="support__emergency" href={EMERGENCY_HREF}>
        {text.emergency}
      </a>

      {incoming && (
        <>
          {more}
          {report && (
            <ReportButton
              status={report.status}
              language={language}
              onReport={report.onReport}
              buttonRef={report.buttonRef}
              tone="quiet"
            />
          )}
        </>
      )}
    </>
  );
}

/**
 * The frame of the draft variant: sits above Instagram's message box, like the composer warning.
 * It is a region, not a dialog, and it never takes focus: the person is typing.
 */
export function SelfHarmComposerCard({ language, onDismiss }: { language: Language; onDismiss?: () => void }) {
  return (
    <section
      className="support support--draft"
      aria-label={getMessages(language).support.dialogLabel}
      data-testid="self-harm-card"
    >
      <SelfHarmCard language={language} variant="draft" onClose={() => onDismiss?.()} />
    </section>
  );
}
