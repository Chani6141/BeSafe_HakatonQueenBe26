import { describe, expect, expectTypeOf, it } from "vitest";
import type { Category, MatchResult as OfficialMatchResult, Severity } from "@besafe/shared";
import type { MatchResult } from "./types";

// Source files, read as text. Vite resolves the globs at build time, so no Node typings are needed.
const sources = {
  ...import.meta.glob("/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }),
  ...import.meta.glob("/playground/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }),
} as Record<string, string>;

describe("official shared types integration", () => {
  // TEMPORARY, because the official contract on `development` (packages/shared) does NOT contain
  // `language`, `hasSelfHarm` and `displayCategories` yet: they exist only on Noa's branch
  // (dev/T05/backend-db-schema). So the check below is "official + exactly these three fields".
  //
  // AFTER the official contract is merged, replace the first two tests with the full two-way
  // check and delete AgreedMatchFields from contract/types.ts:
  //   expectTypeOf<MatchResult>().toEqualTypeOf<OfficialMatchResult>();
  // (mutual assignability if toEqualTypeOf is too strict), and remove the "not yet official" test.
  const LOCAL_FIELDS = ["language", "hasSelfHarm", "displayCategories"] as const;

  it("MatchResult is the official type plus exactly the three agreed local fields", () => {
    expectTypeOf<Omit<MatchResult, (typeof LOCAL_FIELDS)[number]>>().toEqualTypeOf<OfficialMatchResult>();
    expectTypeOf<MatchResult>().toExtend<OfficialMatchResult>();
    expectTypeOf<MatchResult["language"]>().toEqualTypeOf<"he" | "en">();
    expectTypeOf<MatchResult["hasSelfHarm"]>().toEqualTypeOf<boolean>();
    expectTypeOf<MatchResult["displayCategories"][number]>().toEqualTypeOf<{
      category: Category;
      severity: Severity;
      explanations: string[];
    }>();
  });

  it("the official contract does not contain the three agreed fields yet (this fails the day it does)", () => {
    // When this fails, the official package now has them: restore the full check (see above).
    for (const field of LOCAL_FIELDS) {
      expectTypeOf<OfficialMatchResult>().not.toHaveProperty(field);
    }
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
