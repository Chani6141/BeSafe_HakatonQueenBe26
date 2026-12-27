import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { getMessages } from "../i18n/messages";
import { getSnackbarBox } from "../snackbar/snackbarHost";
import { isSnackbarHost } from "../snackbar/snackbarMarker";
import { subscribeSnackbar } from "../snackbar/snackbarStore";
import { computePopoverPosition, isOutsideViewport } from "../popover/position";
import type { Ref } from "react";
import type { ReportStatus } from "../reporting/useReport";
import type { BadgeViewModel } from "../viewModels";
import {
  ChevronIcon,
  CloseIcon,
  InfoCircleIcon,
  OctagonAlertIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
} from "./icons";
import { useAiAnalysis } from "../ai/useAiAnalysis";
import type { AiOutcome } from "../../messages";
import { AiInsight } from "./AiInsight";
import { ReportButton } from "./ReportButton";
import { SelfHarmCard } from "./SelfHarmCard";

const SEVERITY_ICON = {
  low: InfoCircleIcon,
  medium: TriangleAlertIcon,
  high: OctagonAlertIcon,
} as const;

export interface ExplanationPopoverProps {
  /** Id the badge points to with aria-controls. */
  id: string;
  view: BadgeViewModel;
  /** The badge button: the popover is positioned next to it and treats clicks on it as "inside". */
  anchor: HTMLElement;
  /**
   * Ask the owner to close the popover. `restoreFocus` is true for Escape and the close button
   * (focus goes back to the badge) and false when the user moved on by clicking or tabbing
   * somewhere else (their focus is not stolen).
   */
  onClose: (restoreFocus: boolean) => void;
  /**
   * Reporting. Omitted = no Report button and no privacy note (nothing to report with).
   * The state lives in the owner (WarnlyBadge), so it survives the popover closing.
   */
  report?: { status: ReportStatus; onReport: () => void; buttonRef?: Ref<HTMLButtonElement> };
  /** Warnly AI: see BadgeHandlers.onAnalyze. Omitted = no AI block and no request. */
  onAnalyze?: () => Promise<AiOutcome>;
  /** T22: see BadgeHandlers.stronglyRecommendReport. */
  stronglyRecommendReport?: boolean;
  /** T22: the report carries the sender's username: the privacy note says so. */
  reportWithUsername?: boolean;
}

/**
 * The explanation popover: category, severity and the first explanation of the first category.
 *
 * Layout safety: it is `position: fixed` and shown in the browser's TOP LAYER (popover API), so
 * it neither takes space in Instagram's layout nor gets clipped by an `overflow: hidden` or
 * `transform` ancestor. Where the popover API does not exist it falls back to plain fixed
 * positioning with a very high z-index.
 *
 * It also holds "Show all (N)" (every explanation of every category, in the matcher's order) and
 * the Report button with its privacy note.
 */
/** The popover API (top layer) exists in current Chrome; jsdom and old browsers lack it. */
const supportsPopoverApi = () =>
  typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.showPopover === "function";

export function ExplanationPopover({ id, view, anchor, onClose, report, onAnalyze, stronglyRecommendReport, reportWithUsername }: ExplanationPopoverProps) {
  const messages = getMessages(view.language);
  const ref = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  // The support card never shows the AI block, so it never asks.
  const ai = useAiAnalysis(onAnalyze, view.variant !== "support");
  // The AI block turned into the support card: the focused retry/region may be gone, so keep focus
  // inside the dialog (the dialog itself, like on open).
  const aiSupport = ai.state.kind === "support";
  useEffect(() => {
    if (aiSupport) ref.current?.focus({ preventScroll: true });
  }, [aiSupport]);
  // Latest props in refs so the long-lived listeners below never go stale.
  const onCloseRef = useRef(onClose);
  // Updated after the commit (not during render); declared first so every effect below sees it.
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });

  const reposition = () => {
    const el = ref.current;
    if (!el) return;
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const anchorBox = anchor.getBoundingClientRect();
    if (isOutsideViewport(anchorBox, viewport)) {
      // The badge scrolled away: close, and leave focus where the user is.
      onCloseRef.current(false);
      return;
    }
    // Cap the height first, so the measurement already reflects the inner scrolling.
    el.style.maxHeight = `${Math.max(0, viewport.height - 16)}px`;
    el.style.paddingBottom = ""; // drop the previous inset before measuring
    const { top, left, maxHeight, bottomInset } = computePopoverPosition({
      anchor: anchorBox,
      popover: { width: el.offsetWidth, height: el.offsetHeight },
      viewport,
      dir: view.dir,
      // The report snackbar sits at the bottom of the window: the popover keeps clear of it.
      avoid: getSnackbarBox() ?? undefined,
    });
    el.style.maxHeight = `${maxHeight}px`;
    // Very short window: the snackbar overlaps the popover, so leave room to scroll past it.
    if (bottomInset) el.style.paddingBottom = `${16 + bottomInset}px`;
    el.style.top = `${top}px`;
    el.style.left = `${left}px`;
  };

  // Show in the top layer, then position, before the first paint (no flash in a wrong place).
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && typeof el.showPopover === "function") {
      try {
        el.showPopover();
      } catch {
        // Already open or unsupported state: the fixed-position fallback still works.
      }
    }
    reposition();
    // Re-measure when the content (language, explanations) or its height (Show all) changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, expanded, ai.state]);

  // Keep it attached to the badge while the page scrolls or resizes.
  useEffect(() => {
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(reposition);
    };
    // capture: scroll does not bubble, and any scrollable ancestor of the badge can scroll.
    window.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule);
    // A snackbar appearing or disappearing changes where the popover may be. The snackbar is
    // rendered by its own React root a moment after the store changes, so measure twice.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeSnackbar(() => {
      schedule();
      clearTimeout(timer);
      timer = setTimeout(schedule, 60);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor, view.dir]);

  // Outside click. The click happens in the host page's DOM or in another Shadow root, so the
  // event target is retargeted; composedPath() still lists every element it crossed, including
  // those inside OUR shadow tree.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const path = event.composedPath();
      if (ref.current && path.includes(ref.current)) return;
      if (path.includes(anchor)) return; // the badge toggles the popover itself
      if (path.some(isSnackbarHost)) return; // "Try again" / close on our snackbar: stay open
      onCloseRef.current(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [anchor]);

  // Move focus into the dialog when it opens (the dialog itself, so a screen reader reads its
  // name and content first; the next Tab reaches the close button).
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  // No key press made inside the popover may reach Instagram's own shortcuts (Escape closes
  // Instagram dialogs, Space scrolls, Enter activates things). This does not affect Tab
  // navigation, which is the browser's default action, not an event listener.
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      onClose(true);
    }
  };
  const stopKeyUp = (event: ReactKeyboardEvent<HTMLDivElement>) => event.stopPropagation();

  // Focus left the popover for somewhere else (Tab, or a click on another control): close it.
  // Going to the badge (Shift+Tab) keeps it open; relatedTarget null (window blur, click on
  // plain page background) is handled by the outside-click listener instead.
  const handleBlur = (event: React.FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null;
    if (!next) return;
    if (event.currentTarget.contains(next) || next === anchor || isSnackbarHost(next)) return;
    onClose(false);
  };

  const severityName = messages.severity[view.severity].name;
  const severityLine =
    messages.popover.severityLine(severityName) +
    (view.totalExplanations > 1 ? ` · ${messages.popover.mostSevereRule}` : "");
  const rulesId = `${id}-rules`;

  // self_harm: the support card replaces the explanation, inside the same popover shell
  // (placement, top layer, Esc, outside click and focus handling are identical).
  // It also takes over when the AI classified the text as self_harm (even if the local rules
  // matched something else): the card is built from the local catalog, never from model output.
  const support = view.variant === "support" || ai.state.kind === "support";

  // "Show all (N)": N counts every explanation of every category (not categories), so the count
  // always matches what can be opened. Regular popover: the first explanation is already shown
  // above, so the list holds the other N-1. Support card: its text is the supportive message, not
  // an explanation, so the list holds all N, including the self_harm group's own.
  // Groups come in the order the matcher supplied; nothing is sorted here.
  const sections = view.groups
    .map((group, index) => ({
      group,
      explanations: !support && index === 0 ? group.explanations.slice(1) : group.explanations,
      // The first group of a regular popover is the one in the header: no repeated category line.
      showMeta: support || index > 0,
    }))
    .filter((section) => section.explanations.length > 0);

  const moreReasons =
    view.totalExplanations > 1 ? (
      <div className="popover__more">
        <button
          type="button"
          className="popover__more-toggle"
          aria-expanded={expanded}
          aria-controls={rulesId}
          onClick={() => setExpanded((open) => !open)}
        >
          <span>{expanded ? messages.popover.showLess : messages.popover.showAll(view.totalExplanations)}</span>
          <ChevronIcon open={expanded} />
        </button>
        {expanded && (
          <ul id={rulesId} className="popover__rules">
            {sections.map(({ group, explanations, showMeta }, index) => {
              const GroupIcon = SEVERITY_ICON[group.severity];
              return (
                <li key={`${group.category}-${index}`} className="popover__rule">
                  {showMeta && (
                    <div className="popover__rule-meta" style={{ color: `var(--w-${group.severity}-fg)` }}>
                      <GroupIcon />
                      <span>
                        {messages.categories[group.category]} · {messages.severity[group.severity].name}
                      </span>
                    </div>
                  )}
                  {explanations.map((text, i) => (
                    <div key={i} className="popover__rule-text">
                      {text}
                    </div>
                  ))}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    ) : null;

  return (
    <div
      ref={ref}
      id={id}
      className={support ? "popover popover--support" : "popover"}
      // "manual": no browser light-dismiss; closing is ours (Esc, outside click, close button).
      popover={supportsPopoverApi() ? "manual" : undefined}
      role="dialog"
      aria-label={support ? messages.support.dialogLabel : messages.popover.dialogLabel}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      onKeyUp={stopKeyUp}
      onBlur={handleBlur}
    >
      {support ? (
        <SelfHarmCard
          language={view.language}
          variant="incoming"
          onClose={() => onClose(true)}
          report={report}
          more={moreReasons}
        />
      ) : (
        <>
          <div className="popover__header">
            <span className="popover__brand" dir="ltr">
              <ShieldCheckIcon className="popover__brand-icon" />
              <span>
                Warnly<span className="popover__brand-dot">.</span>
              </span>
            </span>
            <button
              type="button"
              className="popover__close"
              aria-label={messages.popover.close}
              onClick={() => onClose(true)}
            >
              <CloseIcon />
            </button>
          </div>

          <div className="popover__category">
            <div className="popover__category-name">{messages.categories[view.category]}</div>
            <div className="popover__severity">{severityLine}</div>
          </div>

          {view.primaryExplanation && (
            <div className="popover__why">
              <div className="popover__why-title">{messages.popover.heading}</div>
              <div className="popover__why-text">{view.primaryExplanation}</div>
            </div>
          )}

          {moreReasons}

          <AiInsight state={ai.state} primaryExplanation={view.primaryExplanation} language={view.language} onRetry={ai.retry} />

          {/* Shown also when there is no Report button, so the severe warning is never hidden. */}
          {stronglyRecommendReport && (
            <div className="popover__strong" role="note">
              <OctagonAlertIcon />
              <span>{messages.ai.stronglyRecommend}</span>
            </div>
          )}

          {report && (
            <>
              <ReportButton
                status={report.status}
                language={view.language}
                onReport={report.onReport}
                buttonRef={report.buttonRef}
              />
              <div className="popover__note">
                {reportWithUsername ? messages.ai.privacyNoteWithUsername : messages.popover.privacyNote}
              </div>
        </>
      )}
        </>
      )}
    </div>
  );
}
