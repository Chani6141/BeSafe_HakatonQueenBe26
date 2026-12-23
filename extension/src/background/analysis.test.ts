import { afterEach, expect, it, vi } from "vitest";
import type { AnalyzeResponse } from "@besafe/shared";
import finding from "../../../docs/mocks/analyze.response.json";
import { analyzeText, LOCAL_TIMEOUT_MS } from "./analysis";

afterEach(() => vi.useRealTimers());

it("a model that is still loading does not hold the page: the server decides after a few seconds", async () => {
  vi.useFakeTimers();
  const model = { judge: vi.fn(() => new Promise<never>(() => {})) };
  const server = vi.fn(async () => finding as AnalyzeResponse);
  const answer = analyzeText({ source: "comment", text: "hi", languageHint: "en" }, { version: 1, items: [] }, { model, server });
  await vi.advanceTimersByTimeAsync(LOCAL_TIMEOUT_MS - 1);
  expect(server).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  await expect(answer).resolves.toMatchObject({ origin: "server" });
});
