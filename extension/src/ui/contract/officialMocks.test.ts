import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixtureFor } from "../../../playground/fixtures";
import {
  OFFICIAL_MOCK_COVERAGE,
  OFFICIAL_RULE,
  OFFICIAL_SAMPLE_TEXT,
  internalError,
  reportConfirmation,
  rulesResponse,
} from "../../../playground/officialMocks";
import { resetSimCalls, setSimMode, simulateReport, useSimState } from "../../../playground/reportSim";
import { toBadgeViewModel, toComposerViewModel } from "./adapters";

// docs/mocks lives at the repository root, four levels above this folder.
const mockFiles = Object.keys(import.meta.glob("../../../../docs/mocks/*.json")).map((path) => path.split("/").pop());

describe("official mocks (docs/mocks) in the Playground", () => {
  it("every official mock file is classified, and nothing is classified that does not exist", () => {
    // Fails when the team adds or renames a mock: decide how the Playground treats it.
    expect([...mockFiles].sort()).toEqual(Object.keys(OFFICIAL_MOCK_COVERAGE).sort());
    expect(mockFiles).toHaveLength(24);
  });

  it("accounts for UI fixtures, outgoing requests, AI analysis and dashboard mocks", () => {
    const uses = Object.values(OFFICIAL_MOCK_COVERAGE).map(({ use }) => use);
    const count = (...wanted: string[]) => uses.filter((use) => wanted.includes(use)).length;
    expect(count("ui-input", "ui-sample-text", "simulated-response")).toBe(5);
    expect(count("same-ui-as-another")).toBe(1);
    expect(count("extension-to-backend")).toBe(2);
    expect(count("analysis-contract")).toBe(4);
    expect(count("admin-only")).toBe(12);
  });

  it("every classified mock explains its role", () => {
    for (const [file, { note }] of Object.entries(OFFICIAL_MOCK_COVERAGE)) {
      expect(note.length, file).toBeGreaterThan(20);
    }
  });

  it("the official rule is the one the Playground derives a MatchResult from", () => {
    expect(rulesResponse.items).toHaveLength(1);
    expect(OFFICIAL_RULE.ruleId).toBe("rule_12");
  });

  for (const language of ["he", "en"] as const) {
    it(`the official fixture (${language}) carries the rule's own data and nothing invented`, () => {
      const result = fixtureFor("official", language);
      expect(result).toEqual({
        matched: true,
        severity: OFFICIAL_RULE.severity,
        category: OFFICIAL_RULE.category,
        language,
        hasSelfHarm: false,
        displayCategories: [
          {
            category: OFFICIAL_RULE.category,
            severity: OFFICIAL_RULE.severity,
            explanations: [OFFICIAL_RULE.explanationsByLanguage[language]],
          },
        ],
        matchedRuleIds: [OFFICIAL_RULE.ruleId],
        explanations: [OFFICIAL_RULE.explanationsByLanguage[language]],
        alternatives: OFFICIAL_RULE.alternativesByLanguage[language],
      });
    });

    it(`the official sample text (${language}) contains one of the rule's own patterns`, () => {
      const text = OFFICIAL_SAMPLE_TEXT[language].toLowerCase();
      expect(OFFICIAL_RULE.patternsByLanguage[language].some((pattern) => text.includes(pattern.toLowerCase()))).toBe(true);
    });

    it(`the official fixture (${language}) goes through both adapters as a normal medium warning`, () => {
      const result = fixtureFor("official", language);
      expect(toBadgeViewModel(result)).toMatchObject({ variant: "severity", severity: "medium", category: "harassment", totalExplanations: 1 });
      expect(toComposerViewModel(result)).toMatchObject({ variant: "warning", alternatives: OFFICIAL_RULE.alternativesByLanguage[language] });
    });
  }
});

describe("simulated report answers with the official bodies", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetSimCalls();
  });
  afterEach(() => {
    vi.useRealTimers();
    act(() => {
      setSimMode("success");
      resetSimCalls();
    });
  });

  it("success resolves and records report.confirmation.json", async () => {
    const { result } = renderHook(() => useSimState());
    act(() => setSimMode("success"));
    let pending!: Promise<void>;
    act(() => {
      pending = simulateReport();
    });
    await act(() => vi.advanceTimersByTimeAsync(900));
    await expect(pending).resolves.toBeUndefined();
    expect(reportConfirmation.reported).toBe(true);
    expect(result.current.last).toBe(`reported ${reportConfirmation.eventId}`);
    expect(result.current.calls).toBe(1);
  });

  it("failure rejects with the INTERNAL_ERROR code of error-500.json", async () => {
    const { result } = renderHook(() => useSimState());
    act(() => setSimMode("failure"));
    let assertion!: Promise<void>;
    act(() => {
      assertion = expect(simulateReport()).rejects.toThrow(internalError.error.code);
    });
    await act(() => vi.advanceTimersByTimeAsync(700));
    await assertion;
    expect(result.current.last).toBe("INTERNAL_ERROR");
  });
});
