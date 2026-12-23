import { useId } from "react";
import type { Language } from "@besafe/shared";
import { LIMITS, textLength } from "../../editor/ruleDraft";
import { useLanguage } from "../../i18n/LanguageProvider";

/**
 * The numbered rewrites of one language. When `locked` (self_harm) nothing can be added, but
 * existing rows stay visible and removable: the editor never deletes the user's text by itself.
 */
export function RewriteList({
  language,
  rewrites,
  locked,
  onChange,
}: {
  language: Language;
  rewrites: string[];
  locked: boolean;
  onChange: (rewrites: string[]) => void;
}) {
  const { t } = useLanguage();
  const id = useId();
  const dir = language === "he" ? "rtl" : "ltr";
  const full = rewrites.length >= LIMITS.rewritesMax;
  return (
    <div className="ed-field">
      <h3 className="ed-label">{t.editor.languageName[language]}</h3>
      <ol className="ed-rewrites">
        {rewrites.map((rewrite, index) => {
          const invalid = rewrite.trim() === "" || textLength(rewrite) > LIMITS.rewriteLength;
          return (
            <li key={index} className="ed-rewrite">
              <span className="ed-rewrite__n" aria-hidden="true">
                {index + 1}
              </span>
              <input
                type="text"
                className="ed-input"
                dir={dir}
                lang={language}
                value={rewrite}
                aria-label={t.editor.rewriteLabel(language, index + 1)}
                aria-invalid={invalid ? true : undefined}
                id={`${id}-${index}`}
                onChange={(event) => onChange(rewrites.map((value, position) => (position === index ? event.target.value : value)))}
              />
              <button
                type="button"
                className="ed-chip__remove ed-rewrite__remove"
                aria-label={t.editor.removeRewrite(language, index + 1)}
                onClick={() => onChange(rewrites.filter((_, position) => position !== index))}
              >
                ×
              </button>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className="ed-button ed-button--secondary ed-button--small"
        disabled={locked || full}
        onClick={() => onChange([...rewrites, ""])}
      >
        {t.editor.addRewrite}
      </button>
    </div>
  );
}
