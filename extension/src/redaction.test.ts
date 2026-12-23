import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MASK, redactPersonalInfo } from "./redaction";

const norm = (s: string) => s.replace(/\r\n/g, "\n");

describe("redaction (copy of backend/src/redaction.ts)", () => {
  it("stays identical to the backend helper, so both sides mask the same way", () => {
    const backend = norm(readFileSync(resolve(__dirname, "../../backend/src/redaction.ts"), "utf8"));
    const local = norm(readFileSync(resolve(__dirname, "redaction.ts"), "utf8"));
    expect(local).toBe(backend);
  });

  it("masks emails, phone numbers and @usernames, also in Hebrew and RTL text", () => {
    expect(redactPersonalInfo("כתבי לי dana@example.com עכשיו")).toBe(`כתבי לי ${MASK} עכשיו`);
    expect(redactPersonalInfo("טלפון: 050-1234567!")).toBe(`טלפון: ${MASK}!`);
    expect(redactPersonalInfo("hi @dana_k you")).toBe(`hi ${MASK} you`);
    expect(redactPersonalInfo("‏@דנה_כהן‏ שלום")).toContain(MASK);
    expect(redactPersonalInfo("just words 😀")).toBe("just words 😀");
  });
});
