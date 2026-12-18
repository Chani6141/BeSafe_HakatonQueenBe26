import { AdminRulesResponseSchema } from "@besafe/shared";
import { describe, expect, it } from "vitest";
import { demoRules } from "./demoRules";
import { MOCK_SCENARIOS, parseScenario } from "./scenarios";

describe("demo rules fixture", () => {
  it("passes the official admin schema", () => {
    expect(AdminRulesResponseSchema.safeParse({ items: demoRules }).success).toBe(true);
  });

  it("covers all eight categories once with unique ids", () => {
    expect(new Set(demoRules.map((rule) => rule.category)).size).toBe(8);
    expect(new Set(demoRules.map((rule) => rule.ruleId)).size).toBe(8);
  });

  it("gives self_harm no alternatives", () => {
    const selfHarm = demoRules.find((rule) => rule.category === "self_harm")!;
    expect(selfHarm.alternativesByLanguage).toEqual({ he: [], en: [] });
  });
});

describe("parseScenario", () => {
  it("reads ?scenario= and falls back to default", () => {
    expect(parseScenario("?scenario=demo")).toBe("demo");
    expect(parseScenario("?x=1&scenario=error")).toBe("error");
    expect(parseScenario("?scenario=nope")).toBe("default");
    expect(parseScenario("")).toBe("default");
  });

  it("accepts every declared scenario", () => {
    for (const scenario of MOCK_SCENARIOS) expect(parseScenario(`?scenario=${scenario}`)).toBe(scenario);
  });
});
