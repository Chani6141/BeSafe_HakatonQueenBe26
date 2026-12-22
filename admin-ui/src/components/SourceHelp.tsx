import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Source } from "@besafe/shared";
import { InfoIcon } from "./icons";
import { useLanguage } from "../i18n/LanguageProvider";
import "./SourceHelp.css";

const SOURCES: Source[] = ["post", "comment", "dm_incoming", "dm_draft"];

/**
 * The ⓘ next to the "Source" column: what each source means. It opens on hover and on focus from
 * the keyboard, a click or tap keeps it open or closes it, and Esc closes it (Eden, 22 December 2026).
 * "DM draft" is explained here as everything the user wrote and did not send: a DM, a comment or
 * the caption of her post.
 */
export function SourceHelp() {
  const { t } = useLanguage();
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const panelId = useId();
  const open = pinned || hovered || focused;
  // Fixed to the screen under the button: the table card scrolls sideways and would cut it off.
  const [position, setPosition] = useState<CSSProperties>({});

  useLayoutEffect(() => {
    if (!open || !root.current) return;
    const place = () => {
      const rect = root.current!.getBoundingClientRect();
      const rtl = getComputedStyle(root.current!).direction === "rtl";
      setPosition(
        rtl
          ? { top: rect.bottom + 8, right: Math.max(16, window.innerWidth - rect.right - 12) }
          : { top: rect.bottom + 8, left: Math.max(16, rect.left - 12) },
      );
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setPinned(false);
      setHovered(false);
      setFocused(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setPinned(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <span
      ref={root}
      className="source-help"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        className="source-help__button"
        aria-label={t.reports.sourceHelp.button}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          // The mouse is over it on a click, so it is already open: a click pins it, a second one closes it.
          setPinned((value) => !value);
          setFocused(false);
          setHovered(false);
        }}
        // Only focus from the keyboard opens it: a click focuses too, and is handled by onClick.
        onFocus={(event) => setFocused(focusVisible(event.currentTarget))}
        onBlur={() => setFocused(false)}
      >
        <InfoIcon size={16} />
      </button>
      {open && (
        <span id={panelId} role="tooltip" className="source-help__panel" style={position}>
          <strong className="source-help__title">{t.reports.sourceHelp.title}</strong>
          <dl className="source-help__list">
            {SOURCES.map((source) => (
              <div key={source} className="source-help__item">
                <dt>{t.reports.sources[source]}</dt>
                <dd>{t.reports.sourceHelp.items[source]}</dd>
              </div>
            ))}
          </dl>
        </span>
      )}
    </span>
  );
}

function focusVisible(element: Element): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return false;
  }
}
