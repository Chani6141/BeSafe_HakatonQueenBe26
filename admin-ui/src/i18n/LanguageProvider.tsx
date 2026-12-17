import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { detectLanguage, directionOf, messages, type Language, type Messages } from "./messages";

type LanguageContextValue = {
  language: Language;
  dir: "rtl" | "ltr";
  t: Messages;
  setLanguage: (language: Language) => void;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

/**
 * Holds the UI language (default from the browser, switchable on every screen) and mirrors it to
 * <html lang dir> so the whole page, including native controls, follows RTL/LTR. The choice is
 * in memory only, like the rest of T14's state.
 */
export function LanguageProvider({ children, initial }: { children: ReactNode; initial?: Language }) {
  const [language, setLanguage] = useState<Language>(
    () => initial ?? detectLanguage(typeof navigator === "undefined" ? undefined : navigator.language),
  );
  const dir = directionOf(language);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = dir;
  }, [language, dir]);

  const value = useMemo(() => ({ language, dir, t: messages[language], setLanguage }), [language, dir]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used inside <LanguageProvider>");
  return value;
}
