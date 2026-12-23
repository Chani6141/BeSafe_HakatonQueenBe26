import { useId, useState } from "react";
import type { AdminRule } from "@besafe/shared";
import { useLanguage } from "../i18n/LanguageProvider";
import "./Keywords.css";

/** How many keywords of each language the list shows before "Show more". */
export const VISIBLE_KEYWORDS = 3;

type KeywordLanguage = "he" | "en";

/**
 * The rule's patterns in both languages, read-only. Each language is its own run with its own
 * `lang` and `dir`, so Hebrew reads right-to-left and English left-to-right inside any page
 * direction. A language with more than three keywords shows the first three and a "Show more (+N)"
 * button that reveals the rest (and "Show less" folds them again). The data itself is never cut: the
 * full list is what is given here, and the editor reads it from the rule, not from this display.
 */
export function Keywords({ patterns }: { patterns: AdminRule["patternsByLanguage"] }) {
  return (
    <div className="keywords">
      <KeywordRun language="he" keywords={patterns.he} />
      <span className="keywords__sep" aria-hidden="true">
        /
      </span>
      <KeywordRun language="en" keywords={patterns.en} />
    </div>
  );
}

// Each run keeps its own open/closed state, inside its row (rows are keyed by rule id), so opening
// one rule or one language never opens another, and a row that leaves the page starts folded again.
function KeywordRun({ language, keywords }: { language: KeywordLanguage; keywords: readonly string[] }) {
  const { t, language: uiLanguage, dir: uiDir } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const runId = useId();
  const hidden = Math.max(keywords.length - VISIBLE_KEYWORDS, 0);
  const shown = expanded ? keywords : keywords.slice(0, VISIBLE_KEYWORDS);
  const copy = t.rules.keywordsToggle;
  const languageName = copy.languageName[language];

  return (
    <span className="keywords__group">
      <span id={runId} className="keywords__run" lang={language} dir={language === "he" ? "rtl" : "ltr"}>
        {shown.join(", ")}
      </span>
      {hidden > 0 && (
        <button
          type="button"
          className="keywords__toggle"
          lang={uiLanguage}
          dir={uiDir}
          aria-expanded={expanded}
          aria-controls={runId}
          aria-label={expanded ? copy.showLessLabel(languageName) : copy.showMoreLabel(hidden, languageName)}
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? copy.showLess : copy.showMore(hidden)}
        </button>
      )}
    </span>
  );
}
