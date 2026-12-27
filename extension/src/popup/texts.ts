/** Every text of the popup, in Hebrew and English. */
import type { Language } from "@besafe/shared";

export interface PrivacySection {
  title: string;
  body: string;
}

export interface PopupTexts {
  switchLabel: string;
  aiTitle: string;
  aiDescription: string;
  aiPrivacyLine: string;
  aiNeedsProtection: string;
  aiSwitchLabel: string;
  aiOn: string;
  aiOff: string;
  loading: string;
  statusOn: string;
  statusOff: string;
  statusUnknown: string;
  scopeOn: string;
  scopeOff: string;
  scopeUnknown: string;
  connected: string;
  /** On, but there was no request yet, so we do not say "connected". */
  checking: string;
  waitingForRules: string;
  paused: string;
  offlineTitle: string;
  offlineText: string;
  offlineNoRules: string;
  actionFailed: string;
  retry: string;
  lastUpdated: (when: string) => string;
  neverUpdated: string;
  openPrivacy: string;
  privacyTitle: string;
  back: string;
  privacySections: readonly PrivacySection[];
  privacyPoints: readonly string[];
}

const en: PopupTexts = {
  switchLabel: "Warnly protection",
  aiTitle: "Warnly AI",
  aiDescription: "AI checks the texts instead of the rules",
  aiPrivacyLine: "When on, every text is sent for analysis, with phone numbers, emails and @usernames hidden.",
  aiNeedsProtection: "Available when protection is on",
  aiSwitchLabel: "Warnly AI",
  aiOn: "Warnly AI is on",
  aiOff: "Warnly AI is off",
  loading: "Loading…",
  statusOn: "Protection is on",
  statusOff: "Protection is off",
  statusUnknown: "Warnly is not responding",
  scopeOn: "On instagram.com only",
  scopeOff: "No text is checked or sent",
  scopeUnknown: "We can't tell if protection is on",
  connected: "Connected • checking posts, comments and messages",
  checking: "Checking posts, comments and messages",
  waitingForRules: "Waiting for the rules. Nothing is checked yet",
  paused: "Paused until you turn it back on",
  offlineTitle: "Can't reach the server (offline)",
  offlineText: "Instagram keeps working as usual. We'll try again automatically.",
  offlineNoRules: "There are no saved rules yet, so nothing is checked for now.",
  actionFailed: "That didn't work. Please try again.",
  retry: "Try again",
  lastUpdated: (when) => `Rules last updated: ${when}`,
  neverUpdated: "Rules not updated yet",
  openPrivacy: "What is checked and saved?",
  privacyTitle: "What is checked and saved",
  back: "Back",
  privacySections: [
    {
      title: "What is checked",
      body: "Only text on instagram.com: posts, comments and messages open on screen, and the DM you are typing. Never images. The check happens inside your browser, unless Warnly AI is on.",
    },
    {
      title: "What is saved",
      body: "Each match saves only the rule, severity, source, language and time. The text itself is not sent.",
    },
    {
      title: 'Only when you press "Report"',
      body: "The text is sent to the Warnly server. The sender's username is sent only when Warnly AI found grooming signals or unwanted sexual content. Phone numbers, emails and @usernames are replaced before saving, and at most 200 characters are saved. Other details in the text stay as they are.",
    },
    {
      title: "Warnly AI (optional)",
      body: "Off by default. When it is on, every new text on Instagram (posts, comments and messages) and the DM you are typing, after a short pause, are sent to the Warnly server for analysis. Phone numbers, emails and @usernames are hidden first. The text is not saved, and nothing is sent to Instagram. If the AI finds grooming signals or unwanted sexual content in a post, comment or message someone else wrote, that person's username is sent to the Warnly team automatically. If the server does not answer, the regular rules check instead. AI can be wrong.",
    },
  ],
  privacyPoints: [
    "Warnly AI is off unless you turn it on",
    "While protection is off, nothing is checked or sent",
    "Matches and reports are kept for up to 30 days",
    "The text you type in a DM is never sent to us, unless Warnly AI is on",
    "Warnly never blocks, never reports on its own, and sends nothing to Instagram",
  ],
};

const he: PopupTexts = {
  switchLabel: "ההגנה של Warnly",
  aiTitle: "Warnly AI",
  aiDescription: "AI בודק את הטקסטים במקום הכללים",
  aiPrivacyLine: "כשהוא פועל, כל טקסט נשלח לניתוח, אחרי שמספרי טלפון, מיילים ו־@שמות משתמש מוסתרים.",
  aiNeedsProtection: "זמין כשההגנה פועלת",
  aiSwitchLabel: "Warnly AI",
  aiOn: "Warnly AI פועל",
  aiOff: "Warnly AI כבוי",
  loading: "טוען…",
  statusOn: "ההגנה פעילה",
  statusOff: "ההגנה כבויה",
  statusUnknown: "Warnly לא מגיב",
  scopeOn: "ב־instagram.com בלבד",
  scopeOff: "שום טקסט לא נבדק ולא נשלח",
  scopeUnknown: "אי אפשר לדעת אם ההגנה פעילה",
  connected: "מחובר • בודק פוסטים, תגובות והודעות",
  checking: "בודק פוסטים, תגובות והודעות",
  waitingForRules: "ממתין לכללים. עדיין לא נבדק דבר",
  paused: "מושהה עד שמפעילים שוב",
  offlineTitle: "אין חיבור לשרת (offline)",
  offlineText: "אינסטגרם ממשיך לעבוד כרגיל. ננסה להתחבר שוב לבד.",
  offlineNoRules: "עדיין אין כללים שמורים, ולכן כרגע לא נבדק דבר.",
  actionFailed: "הפעולה לא הצליחה. אפשר לנסות שוב.",
  retry: "לנסות שוב",
  lastUpdated: (when) => `הכללים עודכנו לאחרונה: ${when}`,
  neverUpdated: "הכללים עוד לא עודכנו",
  openPrivacy: "מה נבדק ומה נשמר?",
  privacyTitle: "מה נבדק ומה נשמר",
  back: "חזרה",
  privacySections: [
    {
      title: "מה נבדק",
      body: "רק טקסט ב־instagram.com: פוסטים, תגובות והודעות שפתוחים על המסך, והודעה שכותבים ב־DM. לא תמונות. הבדיקה נעשית בתוך הדפדפן, אלא אם Warnly AI פועל.",
    },
    {
      title: "מה נשמר",
      body: "בכל סימון נשמרים רק הכלל, החומרה, המקור, השפה והשעה. הטקסט עצמו לא נשלח.",
    },
    {
      title: 'רק כשלוחצים "דיווח"',
      body: "הטקסט נשלח לשרת של Warnly. שם המשתמש של השולח נשלח רק כש־Warnly AI זיהה סימני פיתוי או תוכן מיני לא רצוי. מספרי טלפון, כתובות מייל ו־@שמות משתמש מוחלפים לפני השמירה, ונשמרים עד 200 תווים. פרטים אחרים בטקסט נשארים כמו שהם.",
    },
    {
      title: "Warnly AI (אופציונלי)",
      body: "כבוי כברירת מחדל. כשהוא פועל, כל טקסט חדש באינסטגרם (פוסטים, תגובות והודעות) והודעה שכותבים ב־DM, אחרי הפסקה קצרה בהקלדה, נשלחים לשרת של Warnly לניתוח. מספרי טלפון, מיילים ו־@שמות משתמש מוסתרים קודם. הטקסט לא נשמר ולא נשלח לאינסטגרם. אם ה־AI מזהה סימני פיתוי או תוכן מיני לא רצוי בפוסט, בתגובה או בהודעה שמישהו אחר כתב, שם המשתמש שלו נשלח לצוות Warnly אוטומטית. אם השרת לא עונה, הכללים הרגילים בודקים במקומו. ה־AI יכול לטעות.",
    },
  ],
  privacyPoints: [
    "Warnly AI כבוי, אלא אם מפעילים אותו",
    "כשההגנה כבויה, שום דבר לא נבדק ולא נשלח",
    "סימונים ודיווחים נשמרים עד 30 יום",
    "הטקסט שכותבים ב־DM לא נשלח אלינו, אלא אם Warnly AI פועל",
    "Warnly לא חוסם, לא מדווח לבד ולא שולח דבר לאינסטגרם",
  ],
};

export const TEXTS: Record<Language, PopupTexts> = { he, en };

/** Chrome may still use "iw", the old code for Hebrew. */
export function languageOf(uiLanguage: string): Language {
  return /^(he|iw)\b/i.test(uiLanguage) ? "he" : "en";
}

export function lastUpdatedText(rulesCheckedAt: number | null, language: Language): string {
  if (rulesCheckedAt === null) return TEXTS[language].neverUpdated;
  const format = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" });
  return TEXTS[language].lastUpdated(format.format(rulesCheckedAt));
}
