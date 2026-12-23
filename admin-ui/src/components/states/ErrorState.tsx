import { AlertCircleIcon } from "../icons";
import { useLanguage } from "../../i18n/LanguageProvider";
import "./states.css";

/** A failed load, announced as an alert, with a Retry button the caller wires to its reload. */
export function ErrorState({ message, onRetry }: { message?: string; onRetry: () => void }) {
  const { t } = useLanguage();
  return (
    <div className="state state--error" role="alert">
      <span className="state__title">
        <AlertCircleIcon />
        {message ?? t.states.errorGeneric}
      </span>
      <button type="button" className="state__retry" onClick={onRetry}>
        {t.states.retry}
      </button>
    </div>
  );
}
