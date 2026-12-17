import { useEffect, useRef } from "react";
import { useLanguage } from "../../i18n/LanguageProvider";
import "./states.css";

/**
 * Loading indicator announced to screen readers (role="status"). `focusOnMount` is used after a
 * retry: the Retry button disappears, so focus moves here instead of falling back to <body>.
 */
export function LoadingState({ focusOnMount = false }: { focusOnMount?: boolean }) {
  const { t } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusOnMount) ref.current?.focus();
  }, [focusOnMount]);

  return (
    <div ref={ref} className="state state--loading" role="status" tabIndex={-1}>
      <span className="state__spinner" aria-hidden="true" />
      <span className="state__title">{t.states.loading}</span>
    </div>
  );
}
