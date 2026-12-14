import type { ExplanationPopoverProps } from "./ExplanationPopover";
import type { Language } from "../contract/types";
import { getMessages } from "../i18n/messages";
import { getSupportResources } from "../support/supportResources";
import { ChatIcon, CloseIcon, HeartIcon, PhoneIcon } from "./icons";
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
}

/**
 * The self_harm support content (design 4): a heart, a gentle message, and ways to reach help.
 * It never judges, never offers rewrites ("we never suggest rephrasing pain"), and the draft
 * variant has no Report (it is the person's own text, and outgoing text is never stored).
 *
 * It renders the card's CONTENT only; the owner provides the frame:
 * the explanation popover shell for "incoming", `SelfHarmComposerCard` for "draft".
 * Nothing here blocks sending or touches Instagram's elements.
 */
export function SelfHarmCard({ language, variant, onClose, report }: SelfHarmCardProps) {
  const messages = getMessages(language);
  const text = messages.support;
  const copy = text[variant];
  const resources = getSupportResources();
  const saharHref = resources.sahar.href;
  const incoming = variant === "incoming";

  return (
    <>
      <div className="support__header">
        <div className="support__title">
          <HeartIcon size={incoming ? 22 : 20} className="support__heart" />
          <span>{copy.title}</span>
        </div>
        <button type="button" className="support__close" aria-label={text.close} onClick={onClose}>
          <CloseIcon />
        </button>
      </div>

      <div className="support__body">{copy.body}</div>

      {incoming ? (
        <>
          <a className="support__row support__row--primary" href={resources.eran.href}>
            <span className="support__row-text">
              <span className="support__row-name">{text.eran.name}</span>
              <span className="support__row-description">{text.eran.description}</span>
            </span>
            <PhoneIcon />
          </a>
          {saharHref && (
            <a
              className="support__row support__row--secondary"
              href={saharHref}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="support__row-text">
                <span className="support__row-name">{text.sahar.name}</span>
                <span className="support__row-description">{text.sahar.description}</span>
              </span>
              <ChatIcon />
            </a>
          )}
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
      ) : (
        <div className="support__actions">
          <a className="support__button support__button--primary" href={resources.eran.href}>
            {text.eran.name}
          </a>
          {saharHref && (
            <a
              className="support__button support__button--secondary"
              href={saharHref}
              target="_blank"
              rel="noopener noreferrer"
            >
              {text.sahar.chatLabel}
            </a>
          )}
        </div>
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
