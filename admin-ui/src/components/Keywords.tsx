import type { AdminRule } from "@besafe/shared";
import "./Keywords.css";

/**
 * The rule's patterns in both languages, read-only. Each language is its own run with its own
 * `lang` and `dir`, so Hebrew reads right-to-left and English left-to-right inside any page
 * direction; the runs wrap onto several lines when a rule has many patterns.
 */
export function Keywords({ patterns }: { patterns: AdminRule["patternsByLanguage"] }) {
  return (
    <div className="keywords">
      <span className="keywords__run" lang="he" dir="rtl">
        {patterns.he.join(", ")}
      </span>
      <span className="keywords__sep" aria-hidden="true">
        /
      </span>
      <span className="keywords__run" lang="en" dir="ltr">
        {patterns.en.join(", ")}
      </span>
    </div>
  );
}
