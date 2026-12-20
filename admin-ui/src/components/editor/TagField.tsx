import { useId, useState } from "react";
import type { Language } from "@besafe/shared";
import { addKeyword } from "../../editor/ruleDraft";
import { useLanguage } from "../../i18n/LanguageProvider";
import { Segments } from "./Segments";

/**
 * The keywords of one language as removable chips plus an input with an Add button. Enter adds
 * (it never submits anything). A keyword that is empty, too long, repeated or over the limit is
 * refused with a visible message: nothing is cut or dropped silently.
 */
export function TagField({
  language,
  keywords,
  onChange,
  error,
}: {
  language: Language;
  keywords: string[];
  onChange: (keywords: string[]) => void;
  error?: string;
}) {
  const { t } = useLanguage();
  const [input, setInput] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const id = useId();
  const dir = language === "he" ? "rtl" : "ltr";
  const shown = problem ?? error ?? null;

  function add() {
    const result = addKeyword(keywords, input);
    if (!result.ok) {
      setProblem(t.editor.keywordProblem[result.reason]);
      return;
    }
    setProblem(null);
    setInput("");
    onChange(result.keywords);
  }

  return (
    <div className="ed-field">
      <h3 className="ed-label" id={`${id}-label`}>
        {t.editor.keywordsHeading[language]}
      </h3>
      <ul className="ed-chips" aria-labelledby={`${id}-label`}>
        {keywords.map((keyword, index) => (
          <li key={`${index}-${keyword}`} className="ed-chip" dir={dir} lang={language}>
            <span>{keyword}</span>
            <button
              type="button"
              className="ed-chip__remove"
              aria-label={t.editor.removeKeyword(keyword)}
              onClick={() => {
                setProblem(null);
                onChange(keywords.filter((_, position) => position !== index));
              }}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="ed-addrow">
        <input
          type="text"
          className="ed-input"
          dir={dir}
          lang={language}
          value={input}
          aria-label={t.editor.addKeywordLabel[language]}
          aria-invalid={shown ? true : undefined}
          aria-describedby={shown ? `${id}-error` : undefined}
          onChange={(event) => {
            setInput(event.target.value);
            setProblem(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="ed-button ed-button--secondary" onClick={add}>
          {t.editor.add}
        </button>
      </div>
      {shown && (
        <p className="ed-error" id={`${id}-error`}>
          {shown}
        </p>
      )}
      <ul className="ed-notes">
        {t.editor.keywordNotes[language].map((parts, index) => (
          <li key={index}>
            <Segments parts={parts} />
          </li>
        ))}
      </ul>
    </div>
  );
}
