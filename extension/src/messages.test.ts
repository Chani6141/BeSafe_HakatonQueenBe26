import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import type { EventRequest } from "@besafe/shared";
import { sendToBackground, type ExtensionStatus, type ReportResult, type ResponseTo, type RulesState } from "./messages";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sendToBackground", () => {
  it("passes the message on unchanged and returns the answer", async () => {
    const answer: RulesState = { status: "off" };
    const sendMessage = vi.fn().mockResolvedValue(answer);
    vi.stubGlobal("chrome", { runtime: { sendMessage } });

    await expect(sendToBackground({ type: "GET_RULES" })).resolves.toEqual(answer);
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: "GET_RULES" });
  });

  it("gives each message its own answer type", () => {
    expectTypeOf<ResponseTo<"GET_RULES">>().toEqualTypeOf<RulesState>();
    expectTypeOf<ResponseTo<"GET_STATUS">>().toEqualTypeOf<ExtensionStatus>();
    expectTypeOf<ResponseTo<"SEND_REPORT">>().toEqualTypeOf<ReportResult>();
  });

  it("has no place for text in a match event", () => {
    expectTypeOf<keyof EventRequest>().toEqualTypeOf<"eventId" | "source" | "language" | "matchedRuleIds">();
  });
});
