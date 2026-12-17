import type { Language } from "@besafe/shared";
import { useLanguage } from "../i18n/LanguageProvider";
import "./LanguageSwitcher.css";

// Each option is written in its own language, so it is recognizable whichever language is active.
const OPTIONS: { code: Language; text: string }[] = [
  { code: "he", text: "עברית" },
  { code: "en", text: "English" },
];

/**
 * Two-option HE / EN control (not in the designs): a pill with the current language filled in
 * brand colors. Used on dark surfaces only (sign-in footer and dashboard sidebar). The order
 * follows the page direction, so Hebrew sits on the right in RTL.
 */
export function LanguageSwitcher() {
  const { language, setLanguage, t } = useLanguage();
  return (
    <div className="language-switcher" role="group" aria-label={t.languageSwitcher.label}>
      {OPTIONS.map(({ code, text }) => (
        <button
          key={code}
          type="button"
          lang={code}
          className="language-switcher__option"
          aria-pressed={language === code}
          onClick={() => setLanguage(code)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
