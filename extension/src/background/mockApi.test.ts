import { describe, expect, it } from "vitest";
import { mockApi } from "./mockApi";

describe("mockApi.analyze", () => {
  it("answers like the contract for normal text", async () => {
    await expect(mockApi.analyze({ source: "comment", text: "hello", languageHint: "en" })).resolves.toHaveProperty("confidence");
  });

  it.each(["", "   \n\t"])("rejects blank text %j like the real api", async (text) => {
    await expect(mockApi.analyze({ source: "comment", text, languageHint: "en" })).rejects.toMatchObject({
      name: "ApiError",
      status: 400,
      message: "/analyze: blank text",
    });
  });

  it("answers a draft too (T22)", async () => {
    await expect(mockApi.analyze({ source: "dm_draft", text: "hello", languageHint: "en" })).resolves.toMatchObject({ confidence: expect.any(Number) });
  });
});
