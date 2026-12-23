/** Every text of the popup, in Hebrew and English. */
import type { Language } from "@besafe/shared";

export interface PrivacySection {
  title: string;
  body: string;
}

export interface PopupTexts {
  switchLabel: string;
  aiSwitchLabel: string;
  aiSubtitle: string;
  /** The subtitle while protection is off. */
  aiUnavailable: string;
  /** The line with the lock under the "Warnly AI" card. */
  aiPrivacy: string;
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
  aiSwitchLabel: "Warnly AI",
  aiSubtitle: "Context analysis for complex cases",
  aiUnavailable: "Available when protection is on",
  aiPrivacy:
    "When on, a model on this computer checks texts first. Only texts it is not sure about are sent to Warnly for analysis, with phone numbers, emails and @usernames hidden.",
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
      body: "Only text on instagram.com: posts, comments and messages open on screen, and the DM you are typing. Never images. The check happens inside your browser.",
    },
    {
      title: "What is saved",
      body: "Each match saves only the rule, severity, source, language and time. The text itself is not sent.",
    },
    {
      title: 'Only when you press "Report"',
      body: "The text is sent to the Warnly server. Phone numbers, emails and @usernames are replaced before saving, and at most 200 characters are saved. Other details in the text stay as they are.",
    },
    {
      title: "When Warnly AI is on",
      body: "A model on this computer checks texts first. Only texts it is not sure about are sent to the Warnly server, after phone numbers, emails and @usernames are replaced. The server checks them and does not save them. If it finds a severe sexual offense in a text someone sent you, the sender's username is saved for the Warnly team to review.",
    },
  ],
  privacyPoints: [
    "While protection is off, nothing is checked or sent",
    "Matches and reports are kept for up to 30 days",
    "The text you type in a DM is never sent to us",
    "Warnly never blocks, never reports on its own, and sends nothing to Instagram",
  ],
};

const he: PopupTexts = {
  switchLabel: "ההגנה של Warnly",
  aiSwitchLabel: "Warnly AI",
  aiSubtitle: "ניתוח הקשר במקרים מורכבים",
  aiUnavailable: "זמין כשההגנה פעילה",
  aiPrivacy:
    "כשהאפשרות פעילה, מודל במחשב הזה בודק קודם את הטקסטים. רק טקסטים שהוא לא בטוח לגביהם נשלחים לניתוח ב־Warnly, אחרי שמספרי טלפון, מיילים ו־@שמות משתמש מוסתרים.",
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
      body: "רק טקסט ב־instagram.com: פוסטים, תגובות והודעות שפתוחים על המסך, והודעה שכותבים ב־DM. לא תמונות. הבדיקה נעשית בתוך הדפדפן.",
    },
    {
      title: "מה נשמר",
      body: "בכל סימון נשמרים רק הכלל, החומרה, המקור, השפה והשעה. הטקסט עצמו לא נשלח.",
    },
    {
      title: 'רק כשלוחצים "דיווח"',
      body: "הטקסט נשלח לשרת של Warnly. מספרי טלפון, כתובות מייל ו־@שמות משתמש מוחלפים לפני השמירה, ונשמרים עד 200 תווים. פרטים אחרים בטקסט נשארים כמו שהם.",
    },
    {
      title: "כש־Warnly AI פעיל",
      body: "מודל במחשב הזה בודק קודם את הטקסטים. רק טקסטים שהוא לא בטוח לגביהם נשלחים לשרת של Warnly, אחרי שמספרי טלפון, מיילים ו־@שמות משתמש מוחלפים. השרת בודק אותם ולא שומר אותם. אם נמצאת בטקסט שמישהו שלח לך עבירת מין חמורה, שם המשתמש של מי ששלח אותו נשמר לבדיקה של צוות Warnly.",
    },
  ],
  privacyPoints: [
    "כשההגנה כבויה, שום דבר לא נבדק ולא נשלח",
    "סימונים ודיווחים נשמרים עד 30 יום",
    "הטקסט שכותבים ב־DM אף פעם לא נשלח אלינו",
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
