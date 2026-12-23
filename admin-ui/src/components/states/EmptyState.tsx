import type { ReactNode } from "react";
import { useLanguage } from "../../i18n/LanguageProvider";
import "./states.css";

/** "There is nothing to show" (a successful but empty result): not an error, so no alert role. */
export function EmptyState({ title, description, action }: { title?: string; description?: ReactNode; action?: ReactNode }) {
  const { t } = useLanguage();
  return (
    <div className="state state--empty">
      <span className="state__title">{title ?? t.states.emptyTitle}</span>
      {description && <span className="state__hint">{description}</span>}
      {action}
    </div>
  );
}
