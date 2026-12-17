import { describe, expect, expectTypeOf, it } from "vitest";
import type { Category, MatchResult as OfficialMatchResult, Severity } from "@besafe/shared";
import type { DisplayCategory, MatchResult } from "./types";

// Source files, read as text. Vite resolves the globs at build time, so no Node typings are needed.
const sources = {
  ...import.meta.glob("/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }),
  ...import.meta.glob("/playground/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }),
} as Record<string, string>;

describe("official shared types integration", () => {
  it("MatchResult is exactly the official type (two-way compatible, no local additions)", () => {
    expectTypeOf<MatchResult>().toEqualTypeOf<OfficialMatchResult>();
    expectTypeOf<MatchResult>().toExtend<OfficialMatchResult>();
    expectTypeOf<OfficialMatchResult>().toExtend<MatchResult>();
  });

  it("the official MatchResult carries language, hasSelfHarm and displayCategories", () => {
    expectTypeOf<OfficialMatchResult["language"]>().toEqualTypeOf<"he" | "en">();
    expectTypeOf<OfficialMatchResult["hasSelfHarm"]>().toEqualTypeOf<boolean>();
    expectTypeOf<OfficialMatchResult["displayCategories"][number]>().toEqualTypeOf<{
      category: Category;
      severity: Severity;
      explanations: string[];
    }>();
    expectTypeOf<DisplayCategory>().toEqualTypeOf<OfficialMatchResult["displayCategories"][number]>();
  });

  it("every import of @besafe/shared is type-only (Zod must never reach the bundle)", () => {
    const offenders = Object.entries(sources)
      .filter(([path]) => !path.endsWith("types.test.ts"))
      // `import type {...} from "@besafe/shared"` and `export type {...}` are fine; a plain
      // `import {...}` or `export {...}` from it would be a runtime import.
      .filter(([, text]) => /^\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+["']@besafe\/shared["']/ms.test(text))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
    // Side-effect imports (`import "@besafe/shared"`) would also pull it in.
    const sideEffect = Object.entries(sources).filter(([, text]) => /^\s*import\s+["']@besafe\/shared["']/m.test(text));
    expect(sideEffect).toEqual([]);
  });

  it("the guard itself can see the sources it is checking", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(30);
    expect(Object.keys(sources).some((path) => path.endsWith("/contract/types.ts"))).toBe(true);
  });
});
