import { useLayoutEffect, useRef, type FocusEvent } from "react";
import { getMessages } from "../i18n/messages";
import type { SnackbarMessage } from "../snackbar/snackbarStore";
import { AlertCircleIcon, CheckIcon, CloseIcon } from "./icons";

export interface SnackbarProps {
  message: SnackbarMessage;
  onClose: () => void;
}

/** The popover API (top layer) exists in current Chrome; jsdom and old browsers lack it. */
const supportsPopoverApi = () =>
  typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.showPopover === "function";

/**
 * The result of a report, at the bottom of the window (design section D).
 *   - success: role="status" (polite live region), closed by X or after 5 seconds
 *   - error:   role="alert", with "Try again", stays until the user acts
 * It never takes focus. Like the popover it lives in the browser's top layer when possible, so
 * Instagram's own dialogs cannot cover it.
 */
export function Snackbar({ message, onClose }: SnackbarProps) {
  const messages = getMessages(message.language).snackbar;
  const ref = useRef<HTMLDivElement>(null);
  const isError = message.kind === "error";

  // Does keyboard focus currently sit inside the snackbar? Only then may it be moved when the
  // snackbar goes away: a snackbar must never take focus from someone working elsewhere.
  const hadFocus = useRef(false);
  const handleFocus = () => {
    hadFocus.current = true;
  };
  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    const target = event.target;
    if (event.relatedTarget && event.currentTarget.contains(event.relatedTarget as Node)) return;
    // Focus left. If the button itself was removed from the page (the snackbar closing), some
    // browsers also report a blur: in that case focus is NOT somewhere else, it is just lost.
    queueMicrotask(() => {
      if (target.isConnected) hadFocus.current = false;
    });
  };
  // When this message goes away (closed, timed out, replaced, host removed) while it had focus,
  // hand focus to the owner's chosen element (the Report button, or the badge).
  useLayoutEffect(() => {
    const restoreFocus = message.restoreFocus;
    return () => {
      if (!hadFocus.current) return;
      hadFocus.current = false;
      const target = restoreFocus?.();
      if (target && target.isConnected) target.focus({ preventScroll: true });
    };
  }, [message.id, message.restoreFocus]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && typeof el.showPopover === "function") {
      try {
        el.showPopover();
      } catch {
        // Already shown: nothing to do.
      }
    }
  }, []);

  return (
    <div
      ref={ref}
      className={`snackbar snackbar--${message.kind}`}
      popover={supportsPopoverApi() ? "manual" : undefined}
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      onFocus={handleFocus}
      onBlur={handleBlur}
    >
      {isError ? <AlertCircleIcon className="snackbar__icon" /> : <CheckIcon className="snackbar__icon" strokeWidth={2.6} />}
      <span className="snackbar__text">{isError ? messages.error : messages.success}</span>
      {isError && message.onRetry && (
        <button type="button" className="snackbar__retry" onClick={message.onRetry}>
          {messages.tryAgain}
        </button>
      )}
      <button type="button" className="snackbar__close" aria-label={messages.close} onClick={onClose}>
        <CloseIcon size={16} strokeWidth={2.2} />
      </button>
    </div>
  );
}
