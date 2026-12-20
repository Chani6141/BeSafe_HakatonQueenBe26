import type { Severity } from "@besafe/shared";
import { useLanguage } from "../../i18n/LanguageProvider";
import { SeverityHighIcon, SeverityLowIcon, SeverityMediumIcon } from "../icons";

const OPTIONS = [
  ["low", SeverityLowIcon],
  ["medium", SeverityMediumIcon],
  ["high", SeverityHighIcon],
] as const;

/** Low / Medium / High as three radio buttons drawn like the design's severity buttons. */
export function SeverityPicker({ value, onChange }: { value: Severity; onChange: (severity: Severity) => void }) {
  const { t } = useLanguage();
  return (
    <fieldset className="ed-field ed-severity">
      <legend className="ed-label">{t.editor.severity}</legend>
      <div className="ed-severity__options">
        {OPTIONS.map(([severity, Icon]) => (
          <label key={severity} className={`ed-severity__option ed-severity__option--${severity}${value === severity ? " is-selected" : ""}`}>
            <input
              type="radio"
              name="severity"
              value={severity}
              checked={value === severity}
              onChange={() => onChange(severity)}
              className="visually-hidden"
            />
            <Icon />
            {t.severity[severity]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
