import type { Rule } from "@besafe/shared";

// Only for old caches and servers that predate separate reader explanations.
const readerCopy = new Map<string, Rule["explanationsByLanguage"]>([
  ["harassment_insults", {
    he: "יש כאן ביטוי שעלול להעליב, גם אם נאמר בצחוק. אם זה פוגע בך, מותר לקחת רגע ולא להגיב.",
    en: "This wording can hurt, even as a joke. If it upsets you, it’s okay to take a moment and not reply.",
  }],
  ["harassment_profanity", {
    he: "יש כאן שפה בוטה שעלולה לפגוע. אין חובה להגיב.",
    en: "This contains strong language that may feel hurtful. You don’t have to respond.",
  }],
  ["harassment_body_shaming", {
    he: "יש כאן הערה על מראה חיצוני שעלולה לפגוע. המראה שלך לא קובע את הערך שלך.",
    en: "This comment about appearance could be hurtful. Your looks don’t define your worth.",
  }],
  ["harassment_exclusion", {
    he: "המילים האלה עלולות לגרום לתחושה של דחייה. אם זה קרה לך, אפשר לשתף מישהו שסומכים עליו.",
    en: "These words can make someone feel left out. If that happened to you, it may help to talk to someone you trust.",
  }],
  ["harassment_mockery", {
    he: "המילים האלה עלולות להישמע כמו לעג. גם אם הכוונה הייתה להצחיק, מותר להיפגע.",
    en: "This may come across as mocking. It’s okay to feel hurt even if it was meant as a joke.",
  }],
]);

export function forReader(rule: Rule): Rule {
  if (rule.readerExplanationsByLanguage) return rule;
  const copy = readerCopy.get(rule.ruleId);
  return copy && rule.category === "harassment" ? { ...rule, readerExplanationsByLanguage: copy } : rule;
}
