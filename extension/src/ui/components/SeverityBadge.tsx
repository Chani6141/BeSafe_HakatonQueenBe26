import type { KeyboardEvent, MouseEvent, Ref } from "react";
import { getMessages } from "../i18n/messages";
import type { BadgeViewModel } from "../viewModels";
import { HeartIcon, InfoCircleIcon, OctagonAlertIcon, TriangleAlertIcon } from "./icons";

export interface SeverityBadgeProps {
  view: BadgeViewModel;
  /** True while the explanation popover is open. Drives aria-expanded. */
  expanded?: boolean;
  /** Called on click, Enter or Space. */
  onActivate?: () => void;
  /** Called when Escape is pressed on the badge while the popover is open. */
  onEscape?: () => void;
  /** id of the popover this button controls. */
  controlsId?: string;
  /**
   * False when the badge does not open a popover (the self_harm support variant until its
   * card exists): aria-haspopup / aria-expanded / aria-controls are then left out, so the
   * button never announces a popup that does not open.
   */
  hasPopup?: boolean;
  /** Ref to the underlying <button> (the popover anchors to it and returns focus to it). */
  ref?: Ref<HTMLButtonElement>;
}

const ICONS = {
  low: InfoCircleIcon,
  medium: TriangleAlertIcon,
  high: OctagonAlertIcon,
} as const;

/**
 * The small badge next to a flagged Instagram item.
 * Severity is communicated by icon SHAPE and a text LABEL, never by color alone. The
 * self_harm variant is a separate purple heart ("Support here").
 */
export function SeverityBadge({
  view,
  expanded = false,
  onActivate,
  onEscape,
  controlsId,
  hasPopup = true,
  ref,
}: SeverityBadgeProps) {
  const messages = getMessages(view.language);
  const support = view.variant === "support";

  const Icon = support ? HeartIcon : ICONS[view.severity];
  // The same text as the chip of the draft warning ("אזהרה · בינונית"), so a word gets the same
  // label in a message she received and in a message she is writing (Eden, 21 December 2026).
  const label = support ? messages.support.badgeLabel : messages.severity[view.severity].chip;
  const ariaLabel = support ? messages.support.badgeAria : messages.severity[view.severity].badgeAria;
  const modifier = support ? "support" : view.severity;

  // Instagram rows have their own click/keyboard handlers (and sometimes sit inside a link).
  // The badge handles its own activation and keeps those events from reaching Instagram.
  // Stopping propagation inside the shadow tree also stops it before it leaves the host.
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    event.preventDefault();
    onActivate?.();
  };
  const handleKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") event.stopPropagation();
    // Escape closes OUR popover only: Instagram must not also react to it (it closes dialogs).
    if (event.key === "Escape" && event.type === "keydown" && expanded && onEscape) {
      event.stopPropagation();
      onEscape();
    }
  };

  return (
    <button
      type="button"
      className={`badge badge--${modifier}`}
      aria-label={ariaLabel}
      ref={ref}
      aria-haspopup={hasPopup ? "dialog" : undefined}
      aria-expanded={hasPopup ? expanded : undefined}
      aria-controls={hasPopup ? controlsId : undefined}
      onClick={handleClick}
      onKeyDown={handleKey}
      onKeyUp={handleKey}
    >
      <Icon className="badge__icon" size={16} />
      {label}
    </button>
  );
}
