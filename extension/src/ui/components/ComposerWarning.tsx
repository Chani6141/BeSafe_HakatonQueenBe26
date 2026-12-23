import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { copyToClipboard } from "../composer/copyToClipboard";
import { getMessages } from "../i18n/messages";
import type { ComposerViewModel } from "../viewModels";
import { SelfHarmComposerCard } from "./SelfHarmCard";
import { CheckIcon, CloseIcon, CopyIcon, InfoCircleIcon, OctagonAlertIcon, TriangleAlertIcon } from "./icons";

/** "Copied" stays this long, then the button returns to "Copy" (design: "~2 seconds"). */
export const COPIED_VISIBLE_MS = 2000;
/** The failure note stays longer: it carries an instruction, and nothing else changes. */
export const COPY_FAILED_VISIBLE_MS = 5000;

const ICONS = {
  low: InfoCircleIcon,
  medium: TriangleAlertIcon,
  high: OctagonAlertIcon,
} as const;

export interface ComposerWarningProps {
  view: ComposerViewModel;
  /** Called after a rewrite was really copied (never when the clipboard refused). */
  onCopy?: (value: string) => void;
  /**
   * Called when the person presses X. The warning does not hide itself: the owner removes it
   * (renderComposerWarning does, until the text changes) and, if it wants, moves focus to the
   * message box. Warnly never focuses or edits Instagram's own elements.
   */
  onDismiss?: () => void;
}

type CopyFeedback = { index: number; status: "copied" | "failed" } | null;

/**
 * The DM composer warning (design 3, EXT-7): header by severity, the reason, 1 to 3 rewrites
 * with Copy, and a note that nothing is ever changed.
 *
 *  - low: collapsed by default, "See suggestions" opens the reason and the rewrites.
 *  - medium, high: open. High has a red border around the warning (not around the message).
 *  - The support variant (self_harm) shows the support card (SelfHarmCard) and never rewrites.
 *
 * It only offers text to copy. It never writes into the message box, never sends and never
 * blocks sending.
 */
export function ComposerWarning({ view, onCopy, onDismiss }: ComposerWarningProps) {
  const messages = getMessages(view.language);
  const text = messages.composer;
  const bodyId = useId();
  const [expanded, setExpanded] = useState(view.severity !== "low");
  const [feedback, setFeedback] = useState<CopyFeedback>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const alive = useRef(true);
  // Latest props for the async copy, which can finish after a re-render.
  const onCopyRef = useRef(onCopy);
  // Updated after the commit, not during render.
  useLayoutEffect(() => {
    onCopyRef.current = onCopy;
  });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  // self_harm: the support card instead of a warning. No rewrites, whatever the result carries.
  if (view.variant === "support") return <SelfHarmComposerCard language={view.language} onDismiss={onDismiss} />;

  const Icon = ICONS[view.severity];
  const severity = messages.severity[view.severity];
  const collapsible = view.severity === "low";
  // Rewrites are never shown without a rewrite to show: the section simply is not there.
  const rewrites = view.alternatives.slice(0, 3);

  const copy = async (index: number) => {
    const value = rewrites[index];
    const ok = await copyToClipboard(value);
    if (!alive.current) return;
    clearTimeout(timer.current);
    setFeedback({ index, status: ok ? "copied" : "failed" });
    timer.current = setTimeout(
      () => alive.current && setFeedback(null),
      ok ? COPIED_VISIBLE_MS : COPY_FAILED_VISIBLE_MS,
    );
    if (ok) onCopyRef.current?.(value);
  };

  return (
    <section
      className={`composer composer--${view.severity}`}
      aria-label={text.regionLabel}
      data-testid="composer-warning"
    >
      <div className="composer__header">
        <div className="composer__title-group">
          <span className={`composer__icon composer__icon--${view.severity}`}>
            <Icon size={20} />
          </span>
          <span className="composer__title">{severity.composerTitle}</span>
          <span className={`composer__chip composer__chip--${view.severity}`}>{severity.chip}</span>
        </div>
        <button type="button" className="composer__close" aria-label={text.dismiss} onClick={() => onDismiss?.()}>
          <CloseIcon />
        </button>
      </div>

      {collapsible && (
        <button
          type="button"
          className="composer__toggle"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? text.hideSuggestions : text.seeSuggestions}
        </button>
      )}

      <div id={bodyId} className="composer__body" hidden={!expanded}>
        {view.reason && <p className="composer__reason" dir="auto">{view.reason}</p>}

        {rewrites.length > 0 && (
          <>
            <div className="composer__heading">{text.otherWays}</div>
            <ul className="composer__rewrites">
              {rewrites.map((rewrite, index) => {
                const state = feedback?.index === index ? feedback.status : "idle";
                const textId = `${bodyId}-r${index}`;
                return (
                  <li key={index} className="composer__rewrite">
                    <span id={textId} className="composer__rewrite-text">
                      {rewrite}
                    </span>
                    {/* The slot is a live region that exists before its content changes, so
                        "Copied" and the failure note are announced. */}
                    <span className="composer__slot" role="status">
                      <button
                        type="button"
                        className={`composer__copy composer__copy--${state}`}
                        aria-describedby={textId}
                        // Kept focusable (not disabled): the person who just pressed it keeps
                        // their place. While it shows a result, a press does nothing new.
                        aria-disabled={state === "copied" ? true : undefined}
                        onClick={() => {
                          if (state !== "copied") void copy(index);
                        }}
                      >
                        {state === "copied" ? <CheckIcon size={15} strokeWidth={2.4} /> : <CopyIcon />}
                        <span>{state === "copied" ? text.copied : text.copy}</span>
                      </button>
                    </span>
                    {state === "failed" && <span className="composer__copy-error" role="alert">{text.copyFailed}</span>}
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <p className="composer__note">{text.neverChanges}</p>
      </div>
    </section>
  );
}
