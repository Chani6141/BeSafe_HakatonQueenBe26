import type { Category, Language, Severity } from "@besafe/shared";

export type { Language };

/** UI strings. Hebrew and English are both required (product spec); wording follows the designs. */
export type Messages = {
  languageSwitcher: { label: string };
  brand: { name: string; footer: string };
  login: {
    headline: [string, string, string];
    intro: string;
    navRules: string;
    navReports: string;
    navStats: string;
    title: string;
    subtitle: string;
    passwordLabel: string;
    showPassword: string;
    hidePassword: string;
    submit: string;
    submitting: string;
    hint: string;
    errorWrong: string;
    errorEmpty: string;
    errorFailed: string;
  };
  nav: {
    main: string;
    admin: string;
    rules: string;
    reports: string;
    statistics: string;
    team: string;
    signOut: string;
  };
  rules: {
    title: string;
    /** "8 rules · 7 on" */
    count: (total: number, active: number) => string;
    tableLabel: string;
    columns: { rule: string; category: string; severity: string; keywords: string; status: string };
    /** Accessible name of the read-only status switch of one rule. */
    statusLabel: (ruleId: string) => string;
    on: string;
    off: string;
    emptyTitle: string;
    emptyHint: string;
  };
  severity: Record<Severity, string> & { support: string };
  categories: Record<Category, string>;
  placeholder: { reports: string; statistics: string; body: string };
  states: {
    loading: string;
    emptyTitle: string;
    errorGeneric: string;
    errorNetwork: string;
    retry: string;
  };
};

export const messages: Record<Language, Messages> = {
  en: {
    languageSwitcher: { label: "Language" },
    brand: { name: "Warnly", footer: "Warnly · BeSafe 2026 · QueenB Hackathon" },
    login: {
      headline: ["Detect.", "Explain.", "Protect."],
      intro:
        "This is where the Warnly team updates detection rules, reviews anonymous reports and follows what teens run into on Instagram.",
      navRules: "Rules",
      navReports: "Reports",
      navStats: "Stats",
      title: "Team sign-in",
      subtitle: "Enter the shared Warnly team password.",
      passwordLabel: "Password",
      showPassword: "Show password",
      hidePassword: "Hide password",
      submit: "Sign in",
      submitting: "Signing in…",
      hint: "Don't have the password? Ask your team lead.",
      errorWrong: "Wrong password. Please try again.",
      // Not in the designs (proposed): blank submit and non-401 failures.
      errorEmpty: "Enter the password.",
      errorFailed: "Something went wrong. Please try again.",
    },
    nav: {
      main: "Main navigation",
      admin: "Admin",
      rules: "Rules",
      reports: "Reports",
      statistics: "Statistics",
      team: "Warnly team",
      signOut: "Sign out",
    },
    rules: {
      title: "Rules",
      count: (total, active) => `${total} ${total === 1 ? "rule" : "rules"} · ${active} on`,
      tableLabel: "Detection rules",
      columns: { rule: "Rule", category: "Category", severity: "Severity", keywords: "Keywords (HE / EN)", status: "Status" },
      statusLabel: (ruleId) => `Status of ${ruleId}`,
      on: "On",
      off: "Off",
      emptyTitle: "No rules yet.",
      emptyHint: "Rules will appear here once they are added.",
    },
    severity: { low: "Low", medium: "Medium", high: "High", support: "support" },
    categories: {
      harassment: "Harassment and bullying",
      hate_speech: "Hate speech",
      threats: "Threats and violence",
      personal_info: "Sharing personal info",
      grooming_signals: "Grooming warning signs",
      sexual_content: "Unwanted sexual content",
      self_harm: "Self-harm and distress",
      scam: "Scams and phishing",
    },
    placeholder: { reports: "Reports", statistics: "Statistics", body: "This screen is built in a follow-up task." },
    // Shared loading / empty / error copy (not in the designs: proposed wording).
    states: {
      loading: "Loading…",
      emptyTitle: "Nothing here yet.",
      errorGeneric: "Something went wrong while loading. Please try again.",
      errorNetwork: "Can't reach the server. Check your connection and try again.",
      retry: "Try again",
    },
  },
  he: {
    languageSwitcher: { label: "שפה" },
    brand: { name: "Warnly", footer: "Warnly · BeSafe 2026 · QueenB Hackathon" },
    login: {
      headline: ["מזהים.", "מסבירים.", "מגינים."],
      intro:
        "כאן צוות Warnly מעדכן את כללי הזיהוי, רואה דיווחים אנונימיים ועוקב אחרי מה שבני נוער פוגשים באינסטגרם.",
      navRules: "כללים",
      navReports: "דיווחים",
      navStats: "סטטיסטיקה",
      title: "כניסה לצוות",
      subtitle: "הזינו את הסיסמה המשותפת של צוות Warnly.",
      passwordLabel: "סיסמה",
      showPassword: "הצגת סיסמה",
      hidePassword: "הסתרת סיסמה",
      submit: "כניסה",
      submitting: "נכנסים…",
      hint: "אין לך סיסמה? אפשר לבקש מראש הצוות.",
      errorWrong: "הסיסמה לא נכונה. אפשר לנסות שוב.",
      errorEmpty: "יש להזין סיסמה.",
      errorFailed: "משהו השתבש. אפשר לנסות שוב.",
    },
    nav: {
      main: "ניווט ראשי",
      admin: "ניהול",
      rules: "כללים",
      reports: "דיווחים",
      statistics: "סטטיסטיקה",
      team: "צוות Warnly",
      signOut: "יציאה",
    },
    rules: {
      title: "כללים",
      count: (total, active) =>
        `${total === 1 ? "כלל אחד" : `${total} כללים`} · ${active === 1 ? "פעיל אחד" : `${active} פעילים`}`,
      tableLabel: "כללי זיהוי",
      columns: { rule: "כלל", category: "קטגוריה", severity: "חומרה", keywords: "מילות מפתח (עב׳ / EN)", status: "מצב" },
      statusLabel: (ruleId) => `מצב של ${ruleId}`,
      on: "פעיל",
      off: "כבוי",
      emptyTitle: "אין כללים עדיין.",
      emptyHint: "הכללים יופיעו כאן אחרי שיתווספו.",
    },
    severity: { low: "נמוכה", medium: "בינונית", high: "גבוהה", support: "תמיכה" },
    categories: {
      harassment: "הטרדה ובריונות",
      hate_speech: "שיח שנאה",
      threats: "איומים ואלימות",
      personal_info: "שיתוף מידע אישי",
      grooming_signals: "סימני אזהרה לפיתוי",
      sexual_content: "תוכן מיני לא רצוי",
      self_harm: "פגיעה עצמית ומצוקה",
      scam: "הונאות ופישינג",
    },
    placeholder: { reports: "דיווחים", statistics: "סטטיסטיקה", body: "המסך הזה ייבנה במשימת ההמשך." },
    states: {
      loading: "טוען…",
      emptyTitle: "אין כאן עדיין כלום.",
      errorGeneric: "משהו השתבש בטעינה. אפשר לנסות שוב.",
      errorNetwork: "אין חיבור לשרת. כדאי לבדוק את החיבור ולנסות שוב.",
      retry: "לנסות שוב",
    },
  },
};

/** Browser language → UI language: any Hebrew locale ("he", "he-IL", legacy "iw") → he, else en. */
export function detectLanguage(browserLanguage: string | undefined): Language {
  const primary = (browserLanguage ?? "").toLowerCase().split("-")[0];
  return primary === "he" || primary === "iw" ? "he" : "en";
}

export function directionOf(language: Language): "rtl" | "ltr" {
  return language === "he" ? "rtl" : "ltr";
}
