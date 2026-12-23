import { describe, expect, it } from "vitest";
import type { Category, Severity } from "../contract/types";
import { HEBREW_CATEGORIES_PROPOSED, PROPOSED_MESSAGES, getMessages, type Messages } from "./messages";

const SEVERITIES: Severity[] = ["low", "medium", "high"];
const CATEGORIES: Category[] = [
  "harassment",
  "hate_speech",
  "threats",
  "personal_info",
  "grooming_signals",
  "sexual_content",
  "self_harm",
  "scam",
];

/** Flattens a messages object to "path" -> value, calling functions with a sample argument. */
function flatten(value: unknown, path = ""): Record<string, string> {
  if (typeof value === "function") return { [path]: String((value as (x: unknown) => unknown)(3)) };
  if (typeof value === "string") return { [path]: value };
  return Object.entries(value as object).reduce(
    (acc, [key, child]) => ({ ...acc, ...flatten(child, path ? `${path}.${key}` : key) }),
    {} as Record<string, string>,
  );
}

const he = getMessages("he");
const en = getMessages("en");
const hebrewLetters = /[֐-׿]/;

describe("messages", () => {
  it("English and Hebrew have exactly the same keys", () => {
    expect(Object.keys(flatten(he)).sort()).toEqual(Object.keys(flatten(en)).sort());
  });

  it("has no empty strings", () => {
    for (const messages of [he, en]) {
      for (const [path, text] of Object.entries(flatten(messages))) {
        expect(text.trim(), path).not.toBe("");
      }
    }
  });

  it("Hebrew text is Hebrew and English text is not (brand names and phone numbers aside)", () => {
    const brandOrNumber = /^(?:Warnly|Warnly AI|1201)$/;
    for (const [path, text] of Object.entries(flatten(he))) {
      // ".chip", badgeAria and similar contain the brand name next to Hebrew.
      if (!brandOrNumber.test(text)) expect(hebrewLetters.test(text), `he ${path}`).toBe(true);
    }
    for (const [path, text] of Object.entries(flatten(en))) {
      expect(hebrewLetters.test(text), `en ${path}`).toBe(false);
    }
  });

  it("every category has a label in both languages", () => {
    for (const category of CATEGORIES) {
      expect(en.categories[category], category).toBeTruthy();
      expect(he.categories[category], category).toBeTruthy();
    }
  });

  it("uses the exact English category names of the Product Spec", () => {
    expect(en.categories).toEqual({
      harassment: "Harassment and bullying",
      hate_speech: "Hate speech",
      threats: "Threats and violence",
      personal_info: "Sharing personal info",
      grooming_signals: "Grooming warning signs",
      sexual_content: "Unwanted sexual content",
      self_harm: "Self-harm and distress",
      scam: "Scams and phishing",
    });
  });

  it("keeps the approved Hebrew wording and flags exactly the Hebrew labels the designs do not show", () => {
    expect(he.categories.harassment).toBe("הטרדה ובריונות");
    expect(he.categories.threats).toBe("איומים ואלימות");
    expect(he.categories.personal_info).toBe("שיתוף מידע אישי");
    const inDesign = CATEGORIES.filter((c) => !HEBREW_CATEGORIES_PROPOSED.includes(c));
    expect(inDesign.sort()).toEqual(["harassment", "personal_info", "threats"]);
  });

  it("severity is distinguishable by label text, not only by color", () => {
    for (const messages of [he, en]) {
      const labels = SEVERITIES.map((s) => messages.severity[s].label);
      expect(new Set(labels).size).toBe(3);
      const arias = SEVERITIES.map((s) => messages.severity[s].badgeAria);
      expect(new Set(arias).size).toBe(3);
    }
  });

  it("uses the exact design labels for the three levels", () => {
    expect(SEVERITIES.map((s) => en.severity[s].label)).toEqual([
      "Heads-up",
      "Warning",
      "Serious warning",
    ]);
    expect(SEVERITIES.map((s) => he.severity[s].label)).toEqual([
      "לתשומת לב",
      "אזהרה",
      "אזהרה חמורה",
    ]);
  });

  it('"Show all (N)" carries the total number of rules (Product Spec wording)', () => {
    expect(en.popover.showAll(3)).toBe("Show all (3)");
    expect(he.popover.showAll(3)).toContain("3");
    expect(en.popover.severityLine("high")).toBe("Severity: high");
    expect(he.popover.severityLine("גבוהה")).toBe("חומרה: גבוהה");
  });

  it('English "Show all (N)" is required by T13, so it is not on the PROPOSED list', () => {
    expect(PROPOSED_MESSAGES.en).not.toContain("popover.showAll");
    // The Hebrew wording and the "Show less" label are still unapproved and stay marked.
    expect(PROPOSED_MESSAGES.he).toContain("popover.showAll");
    expect(PROPOSED_MESSAGES.en).toContain("popover.showLess");
    expect(PROPOSED_MESSAGES.he).toContain("popover.showLess");
  });

  it("every PROPOSED key points at a real string", () => {
    for (const language of ["en", "he"] as const) {
      for (const key of PROPOSED_MESSAGES[language]) {
        const [group, name] = key.split(".") as [keyof Messages, string];
        const value = (getMessages(language)[group] as unknown as Record<string, unknown>)[name];
        expect(value, `${language}:${key}`).toBeTruthy();
      }
    }
  });

  it("report button and snackbar use the design wording", () => {
    expect(en.report).toEqual({
      default: "Report to the Warnly team",
      pending: "Sending…",
      alreadyReported: "You already reported this",
    });
    expect(en.snackbar.success).toBe("Thanks, the Warnly team got it");
    expect(en.snackbar.error).toBe("Couldn't send the report");
    expect(he.report.default).toBe("דיווח לצוות Warnly");
    expect(he.snackbar.tryAgain).toBe("לנסות שוב");
  });

  it("confirms ERAN 1201 and never exposes links, unconfirmed opening hours or design notes", () => {
    expect(en.support.eran.phone).toBe("1201");
    expect(he.support.eran.phone).toBe("1201");
    const everything = JSON.stringify([flatten(he), flatten(en)]);
    expect(everything).not.toMatch(/https?:\/\//i); // links live in support/supportResources.ts
    expect(everything).not.toMatch(/verify|לאמת/i); // internal design note is not user text
    expect(everything).not.toMatch(/\d{1,2}:\d{2}/); // no invented opening hours
  });

  it("returns the same object for the same language (cheap to call on every render)", () => {
    const a: Messages = getMessages("en");
    expect(getMessages("en")).toBe(a);
  });
});
