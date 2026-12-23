/**
 * All user-facing strings of the UI kit, in Hebrew and English.
 *
 * Sources, in order of authority:
 *   1. English category names: the Product Spec ("Safety rules taxonomy"), exact.
 *   2. Hebrew wording and every other string: the approved designs (Figma exports and the
 *      original HTML exports).
 * Strings that neither source contains are marked PROPOSED and need team sign-off:
 *   - Hebrew labels of the five categories the designs never show (HEBREW_CATEGORIES_PROPOSED)
 *   - "Show less" (English and Hebrew) and the Hebrew "Show all (N)" wording
 *   - "Hide suggestions" (English and Hebrew)
 * The English "Show all (N)" is NOT proposed: T13 requires it explicitly (the design says
 * "N-1 more reasons"; the Product Spec and T13 win: "Show all (N)" with N = total matched rules).
 * PROPOSED_MESSAGES below lists every unapproved string, so none is forgotten at sign-off.
 * Rule explanations and alternative responses are NOT here: they are rule content (T15).
 * Known wording difference: the Product Spec scenario D1 says "the BeSafe team", the approved
 * designs say "the Warnly team". The approved design wording is used.
 *
 * Deliberately NOT here: internal design notes such as "[Verify numbers, links and hours]".
 * The support links (ERAN, SAHAR) live in support/supportResources.ts. SAHAR's opening hours are
 * unconfirmed (T15), so no hours string exists in this file.
 */
import type { Category, Language, Severity } from "../contract/types";

/**
 * Every string that is NOT in the approved designs or the specs yet, per language. A string
 * leaves this list only when the team (or the spec) approves it. The Hebrew labels of five
 * categories are tracked separately in HEBREW_CATEGORIES_PROPOSED.
 */
export const PROPOSED_MESSAGES: Record<Language, readonly string[]> = {
  en: [
    "popover.showLess", "composer.hideSuggestions", "composer.copyFailed", "support.badgeAria",
    "ai.stronglyRecommend", "ai.privacyNoteWithUsername",
  ],
  he: [
    "popover.showAll", "popover.showLess", "composer.hideSuggestions", "composer.copyFailed",
    "ai.stronglyRecommend", "ai.privacyNoteWithUsername",
  ],
};

export interface SeverityMessages {
  /** Visible badge label: icon shape + this label, never color alone. */
  label: string;
  /** Word used in "Severity: ..." lines. */
  name: string;
  /** aria-label of the badge button. */
  badgeAria: string;
  /** Chip next to the composer title. */
  chip: string;
  /** Composer header title for this severity. */
  composerTitle: string;
}

export interface Messages {
  severity: Record<Severity, SeverityMessages>;
  categories: Record<Category, string>;
  popover: {
    dialogLabel: string;
    heading: string;
    close: string;
    privacyNote: string;
    severityLine: (severityName: string) => string;
    mostSevereRule: string;
    showAll: (total: number) => string;
    showLess: string;
  };
  ai: {
    regionLabel: string;
    title: string;
    subtitle: string;
    checking: string;
    unavailable: string;
    tryAgain: string;
    /** T22: grooming signals or unwanted sexual content, above the Report button. */
    stronglyRecommend: string;
    /** T22: replaces popover.privacyNote when the report carries the sender's username. */
    privacyNoteWithUsername: string;
  };
  report: {
    default: string;
    pending: string;
    alreadyReported: string;
  };
  snackbar: {
    success: string;
    error: string;
    tryAgain: string;
    close: string;
  };
  composer: {
    regionLabel: string;
    dismiss: string;
    otherWays: string;
    copy: string;
    copied: string;
    /** Shown when the clipboard refused the copy (never "Copied" in that case). */
    copyFailed: string;
    seeSuggestions: string;
    hideSuggestions: string;
    neverChanges: string;
  };
  support: {
    badgeLabel: string;
    badgeAria: string;
    dialogLabel: string;
    close: string;
    incoming: { title: string; body: string };
    draft: { title: string; body: string };
    eran: { name: string; description: string; phone: string; action: string };
    sahar: { name: string; description: string; action: string };
    /** A row without a link: a person, not a service. */
    adult: { name: string; description: string };
    /** The last line. PROPOSED, to confirm with T15 like the other numbers. */
    emergency: string;
  };
}

/** Categories whose HEBREW label is not in the approved designs (PROPOSED wording). */
export const HEBREW_CATEGORIES_PROPOSED: readonly Category[] = [
  "hate_speech",
  "grooming_signals",
  "sexual_content",
  "self_harm",
  "scam",
];

const en: Messages = {
  severity: {
    low: {
      label: "Heads-up",
      name: "low",
      badgeAria: "Warnly: heads-up · low severity",
      chip: "Heads-up · low",
      composerTitle: "Maybe say it another way",
    },
    medium: {
      label: "Warning",
      name: "medium",
      badgeAria: "Warnly: warning · medium severity",
      chip: "Warning · medium",
      composerTitle: "Before you send 💜",
    },
    high: {
      label: "Serious warning",
      name: "high",
      badgeAria: "Warnly: serious warning · high severity",
      chip: "Serious warning · high",
      composerTitle: "This message could really hurt",
    },
  },
  categories: {
    // Exact names from the Product Spec taxonomy.
    harassment: "Harassment and bullying",
    hate_speech: "Hate speech",
    threats: "Threats and violence",
    personal_info: "Sharing personal info",
    grooming_signals: "Grooming warning signs",
    sexual_content: "Unwanted sexual content",
    self_harm: "Self-harm and distress",
    scam: "Scams and phishing",
  },
  popover: {
    dialogLabel: "Why this was flagged",
    heading: "Why was this flagged?",
    close: "Close",
    privacyNote:
      "Reports go only to the Warnly team, with no usernames. Nothing is sent to Instagram.",
    severityLine: (severityName) => `Severity: ${severityName}`,
    mostSevereRule: "the most severe rule",
    showAll: (total) => `Show all (${total})`, // required by T13 and the Product Spec: approved
    showLess: "Show less", // PROPOSED
  },
  ai: {
    regionLabel: "Warnly AI context insight",
    title: "Warnly AI",
    subtitle: "AI insight • may be inaccurate",
    checking: "Warnly AI is checking the context…",
    unavailable: "Context analysis isn't available right now. The explanation above still applies.",
    tryAgain: "Try again",
    stronglyRecommend: "We strongly recommend reporting this", // PROPOSED
    privacyNoteWithUsername:
      "This report goes only to the Warnly team, with the sender's username so the team can act. Nothing is sent to Instagram.", // PROPOSED
  },
  report: {
    default: "Report to the Warnly team",
    pending: "Sending…",
    alreadyReported: "You already reported this",
  },
  snackbar: {
    success: "Thanks, the Warnly team got it",
    error: "Couldn't send the report",
    tryAgain: "Try again",
    close: "Close",
  },
  composer: {
    regionLabel: "Warnly warning",
    dismiss: "Dismiss warning",
    otherWays: "Other ways to say it",
    copy: "Copy",
    copied: "Copied",
    copyFailed: "Couldn't copy. Select the text and copy it yourself.", // PROPOSED
    seeSuggestions: "See suggestions",
    hideSuggestions: "Hide suggestions", // PROPOSED
    neverChanges: "Warnly never changes what you wrote. Copy, edit, or send it as is.",
  },
  support: {
    badgeLabel: "Support here",
    // The design says "support available", which does not contain the visible label "Support
    // here". Changed so the accessible name includes the visible label (WCAG 2.5.3). PROPOSED.
    badgeAria: "Warnly: self-harm content, support here",
    dialogLabel: "Support",
    close: "Close",
    incoming: {
      title: "Someone here seems to be going through a hard time",
      body: "If it's someone close to you, you can gently ask how they're feeling and tell an adult you trust. You're allowed to ask for help too.",
    },
    // PROPOSED (Eden, 21 December 2026): shorter and more personal than design 4.
    draft: {
      title: "You're not alone in this",
      body: "It sounds like things are hard right now. It's okay to ask for help.",
    },
    eran: {
      name: "ERAN · 1201",
      description: "Emotional support by phone and chat",
      phone: "1201",
      action: "Call",
    },
    sahar: {
      name: "SAHAR",
      description: "Anonymous emotional support chat",
      action: "Chat",
    },
    adult: {
      name: "Tell an adult you trust",
      description: "A parent, a teacher or a school counselor",
    },
    emergency: "In immediate danger: MDA 101",
  },
};

const he: Messages = {
  severity: {
    low: {
      label: "לתשומת לב",
      name: "נמוכה",
      badgeAria: "Warnly: לתשומת לב · נמוכה",
      chip: "לתשומת לב · נמוכה",
      composerTitle: "אולי כדאי לנסח אחרת",
    },
    medium: {
      label: "אזהרה",
      name: "בינונית",
      badgeAria: "Warnly: אזהרה · בינונית",
      chip: "אזהרה · בינונית",
      composerTitle: "רגע לפני ששולחים 💜",
    },
    high: {
      label: "אזהרה חמורה",
      name: "גבוהה",
      badgeAria: "Warnly: אזהרה חמורה · גבוהה",
      chip: "אזהרה חמורה · גבוהה",
      composerTitle: "ההודעה הזו עלולה לפגוע מאוד",
    },
  },
  categories: {
    harassment: "הטרדה ובריונות",
    threats: "איומים ואלימות",
    personal_info: "שיתוף מידע אישי",
    // PROPOSED Hebrew (not in the designs):
    hate_speech: "דברי שנאה",
    grooming_signals: "סימני אזהרה לפיתוי",
    sexual_content: "תוכן מיני לא רצוי",
    self_harm: "פגיעה עצמית ומצוקה",
    scam: "הונאות ופישינג",
  },
  popover: {
    dialogLabel: "למה זה סומן",
    heading: "למה זה סומן?",
    close: "סגירה",
    privacyNote: "הדיווח נשלח רק לצוות Warnly, בלי שמות משתמש. שום דבר לא נשלח לאינסטגרם.",
    severityLine: (severityName) => `חומרה: ${severityName}`,
    mostSevereRule: "הכלל החמור ביותר",
    showAll: (total) => `הצגת הכול (${total})`, // PROPOSED
    showLess: "הצגת פחות", // PROPOSED
  },
  ai: {
    regionLabel: "תובנת הקשר של Warnly AI",
    title: "Warnly AI",
    subtitle: "תובנת AI • ייתכן שהיא לא מדויקת",
    checking: "Warnly AI בודק את ההקשר…",
    unavailable: "ניתוח ההקשר לא זמין כרגע. ההסבר שלמעלה עדיין נכון.",
    tryAgain: "לנסות שוב",
    stronglyRecommend: "אנחנו ממליצים מאוד לדווח על זה", // PROPOSED
    privacyNoteWithUsername:
      "הדיווח נשלח רק לצוות Warnly, עם שם המשתמש של השולח כדי שהצוות יוכל לטפל. שום דבר לא נשלח לאינסטגרם.", // PROPOSED
  },
  report: {
    default: "דיווח לצוות Warnly",
    pending: "שולחים…",
    alreadyReported: "כבר דיווחת על זה",
  },
  snackbar: {
    success: "תודה, צוות Warnly קיבל את הדיווח",
    error: "הדיווח לא נשלח",
    tryAgain: "לנסות שוב",
    close: "סגירה",
  },
  composer: {
    regionLabel: "אזהרת Warnly",
    dismiss: "סגירת האזהרה",
    otherWays: "ניסוחים אחרים",
    copy: "העתקה",
    copied: "הועתק",
    copyFailed: "ההעתקה נכשלה. אפשר לסמן את הטקסט ולהעתיק בעצמך.", // PROPOSED
    seeSuggestions: "להצעות",
    hideSuggestions: "הסתרת ההצעות", // PROPOSED
    neverChanges: "Warnly לא משנה את מה שכתבת. אפשר להעתיק, לערוך, או לשלוח כמו שזה.",
  },
  support: {
    badgeLabel: "יש כאן תמיכה",
    badgeAria: "Warnly: תוכן על פגיעה עצמית, יש כאן תמיכה",
    dialogLabel: "תמיכה",
    close: "סגירה",
    incoming: {
      title: "נראה שמישהו כאן עובר תקופה קשה",
      body: "אם זה מישהו שקרוב אלייך, אפשר לשאול אותו בעדינות איך הוא מרגיש, ולספר למבוגר שסומכים עליו. גם לך מותר לבקש עזרה.",
    },
    draft: {
      title: "את לא לבד בזה",
      body: "נשמע שקשה לך עכשיו. זה בסדר לבקש עזרה.",
    },
    eran: {
      name: 'ער"ן · 1201',
      description: "עזרה נפשית בטלפון ובצ'אט",
      phone: "1201",
      action: "שיחה",
    },
    sahar: {
      name: 'סה"ר',
      description: "צ'אט רגשי אנונימי",
      action: "צ'אט",
    },
    adult: {
      name: "לספר למבוגר שסומכים עליו",
      description: "הורה, מורה או יועצת",
    },
    emergency: 'בסכנה מיידית: מד"א 101',
  },
};

const ALL: Record<Language, Messages> = { en, he };

export function getMessages(language: Language): Messages {
  return ALL[language];
}
