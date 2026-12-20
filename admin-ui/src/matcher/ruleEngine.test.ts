import { buildPattern, compileRules, detectLanguage, matchText, normalize } from "@besafe/rule-engine";
import { describe, expect, it } from "vitest";
import officialRules from "../../../docs/mocks/admin.rules.response.json";
import { demoRules } from "../api/demoRules";

// Compatibility proof for the T06 matcher inside admin-ui: it is imported from its sources through
// the `@besafe/rule-engine` alias (same approach as `@besafe/shared`), with no copy and no changes.
// The editor's local test box (a later phase) is built on exactly these exports.

describe("@besafe/rule-engine inside admin-ui", () => {
  it("accepts the admin rules (AdminRule is structurally a rule-engine Rule)", () => {
    const compiled = compileRules(officialRules.items as Parameters<typeof compileRules>[0]);
    expect(compiled).toHaveLength(1);
    expect(compiled[0]).toMatchObject({ ruleId: "rule_12", category: "harassment", severity: "medium" });
  });

  it("matchText flags a keyword of the official rule in English and in Hebrew with a prefix", () => {
    const compiled = compileRules(officialRules.items as Parameters<typeof compileRules>[0]);
    expect(matchText("you are an idiot", compiled, "comment")).toMatchObject({
      matched: true,
      matchedRuleIds: ["rule_12"],
      severity: "medium",
      language: "en",
    });
    // "והמטומטמת": two prefixes (ו, ה) + the keyword + the feminine ending.
    expect(matchText("והמטומטמת הזאת שוב כתבה עלי", compiled, "comment")).toMatchObject({
      matched: true,
      matchedRuleIds: ["rule_12"],
      language: "he",
    });
  });

  it("matchText does not flag a word that only contains a keyword", () => {
    const compiled = compileRules(officialRules.items as Parameters<typeof compileRules>[0]);
    expect(matchText("idiotic", compiled, "comment").matched).toBe(false);
  });

  it("matchText ranks the demo rules by severity, then by rule order", () => {
    const compiled = compileRules(demoRules);
    const result = matchText("don't tell anyone, you loser", compiled, "comment");
    expect(result.matchedRuleIds).toEqual(["rule_05", "rule_01"]);
    expect(result.severity).toBe("high");
  });

  it("exports the helpers that find which keyword matched (normalize + buildPattern, per language)", () => {
    expect(normalize("IDIOT")).toBe("idiot");
    expect(buildPattern("idiot", "en").test(normalize("what an idiot"))).toBe(true);
    expect(buildPattern("מטומטם", "he").test(normalize("המטומטמת"))).toBe(true);
    expect(detectLanguage("שלום")).toBe("he");
  });
});
