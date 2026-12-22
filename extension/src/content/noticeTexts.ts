/**
 * The texts of Warnly's notices in the Instagram page (rulesNotice.ts). In their own file, with
 * no imports, so the browser tests can read them too.
 */
import type { Language } from "@besafe/shared";

export interface NoticeTexts {
  title: string;
  text: string;
  /** The main button. */
  action: string;
  /** The second button. Without it: the usual "Close". */
  close?: string;
}

/** It says what matters to the user: nothing is checked. Not only that the server is offline. */
export const NOTICE_TEXTS: Record<Language, NoticeTexts> = {
  he: {
    title: "Warnly עדיין לא בודק",
    text: "לא הצלחנו לקבל את הכללים מהשרת, ולכן כרגע לא נבדק דבר בעמוד הזה. אינסטגרם עובד כרגיל.",
    action: "לנסות שוב",
  },
  en: {
    title: "Warnly isn't checking yet",
    text: "We couldn't get the rules from the server, so nothing on this page is checked for now. Instagram works as usual.",
    action: "Try again",
  },
};

/** Once per browser session, when Instagram opens while protection is off. */
export const OFF_REMINDER_TEXTS: Record<Language, NoticeTexts> = {
  he: {
    title: "ההגנה של Warnly כבויה",
    text: "אינסטגרם פתוח בלי בדיקה. הודעות ותגובות פוגעות לא יסומנו, וטיוטות לא ייבדקו.",
    action: "להפעיל הגנה",
    close: "לא עכשיו",
  },
  en: {
    title: "Warnly protection is off",
    text: "Instagram is open without checks. Hurtful messages and comments won't be marked, and drafts won't be checked.",
    action: "Turn on protection",
    close: "Not now",
  },
};
