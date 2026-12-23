import type { AdminRule } from "@besafe/shared";

/**
 * LOCAL DEMO DATA, not an official mock. Mirrors the eight rows of the approved rules-list
 * design so the screen can be seen full. The official mock (docs/mocks) has a single rule and
 * stays the default; nothing here is ever written to docs/mocks. Severity is plain data on each
 * rule: the UI must display it from here, never derive it from the category.
 */
function rule(
  n: number,
  category: AdminRule["category"],
  severity: AdminRule["severity"],
  active: boolean,
  he: { patterns: string[]; explanation: string; alternative?: string },
  en: { patterns: string[]; explanation: string; alternative?: string },
): AdminRule {
  return {
    ruleId: `rule_${String(n).padStart(2, "0")}`,
    category,
    severity,
    patternsByLanguage: { he: he.patterns, en: en.patterns },
    explanationsByLanguage: { he: he.explanation, en: en.explanation },
    alternativesByLanguage: {
      he: he.alternative ? [he.alternative] : [],
      en: en.alternative ? [en.alternative] : [],
    },
    active,
  };
}

export const demoRules: AdminRule[] = [
  rule(1, "harassment", "medium", true,
    { patterns: ["מטומטם", "דביל"], explanation: "התגובה כוללת עלבון אישי.", alternative: "אני לא מסכימה עם מה שכתבת." },
    { patterns: ["loser", "idiot"], explanation: "This contains a personal insult.", alternative: "I disagree with what you wrote." }),
  rule(2, "hate_speech", "high", true,
    { patterns: ["דוגמה לשיח שנאה"], explanation: "התוכן מכיל שיח שנאה.", alternative: "אפשר להביע דעה בלי לפגוע בקבוצה." },
    { patterns: ["example hate phrase"], explanation: "This contains hate speech.", alternative: "You can share a view without targeting a group." }),
  rule(3, "threats", "high", true,
    { patterns: ["דוגמה לאיום"], explanation: "התוכן כולל איום.", alternative: "אפשר להגיד שאת כועסת בלי לאיים." },
    { patterns: ["example threat"], explanation: "This contains a threat.", alternative: "You can say you are upset without threatening." }),
  rule(4, "personal_info", "medium", true,
    { patterns: ["מה הכתובת שלך"], explanation: "התוכן מבקש או חושף מידע אישי.", alternative: "עדיף לא לשתף פרטים אישיים כאן." },
    { patterns: ["what is your address"], explanation: "This asks for or shares personal information.", alternative: "It is better not to share personal details here." }),
  rule(5, "grooming_signals", "high", true,
    { patterns: ["אל תספרי", "סוד"], explanation: "זה סימן אזהרה לפיתוי.", alternative: "אפשר לספר למבוגר שאת סומכת עליו." },
    { patterns: ["don't tell", "our secret"], explanation: "This is a warning sign of grooming.", alternative: "You can tell an adult you trust." }),
  rule(6, "sexual_content", "high", true,
    { patterns: ["דוגמה לתוכן מיני"], explanation: "התוכן מיני ולא רצוי.", alternative: "אפשר לשנות נושא." },
    { patterns: ["example sexual phrase"], explanation: "This is unwanted sexual content.", alternative: "You can change the subject." }),
  rule(7, "self_harm", "high", true,
    { patterns: ["דוגמה לפגיעה עצמית"], explanation: "את לא לבד. אפשר לפנות לעזרה." },
    { patterns: ["example self-harm phrase"], explanation: "You are not alone. Help is available." }),
  rule(8, "scam", "medium", false,
    { patterns: ["זכית בפרס"], explanation: "זה עלול להיות הונאה.", alternative: "כדאי לבדוק לפני שלוחצים." },
    { patterns: ["you won a prize"], explanation: "This may be a scam.", alternative: "Check before you click." }),
];
