import { describe, expect, it } from "vitest";
import * as shared from "../../packages/shared/src/redaction";
import { MASK, redactPersonalInfo, redactWithFocus } from "./redaction";

describe("redaction (the shared code of packages/shared/src/redaction.ts)", () => {
  it("is the same code the backend runs, so both sides mask the same way", () => {
    // backend/src/redaction.ts re-exports the same module.
    expect(redactPersonalInfo).toBe(shared.redactPersonalInfo);
    expect(redactWithFocus).toBe(shared.redactWithFocus);
    expect(MASK).toBe(shared.MASK);
  });

  it("masks emails, phone numbers and @usernames, also in Hebrew and RTL text", () => {
    expect(redactPersonalInfo("כתבי לי dana@example.com עכשיו")).toBe(`כתבי לי ${MASK} עכשיו`);
    expect(redactPersonalInfo("טלפון: 050-1234567!")).toBe(`טלפון: ${MASK}!`);
    expect(redactPersonalInfo("hi @dana_k you")).toBe(`hi ${MASK} you`);
    expect(redactPersonalInfo("‏@דנה_כהן‏ שלום")).toContain(MASK);
    expect(redactPersonalInfo("just words 😀")).toBe("just words 😀");
  });
});
