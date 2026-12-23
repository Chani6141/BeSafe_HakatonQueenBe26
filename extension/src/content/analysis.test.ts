import type { AnalyzeRequest } from "@besafe/shared";
import type { MatchResult } from "@besafe/shared";
import type { AiOutcome } from "../messages";
import { createAnalyzer } from "./analysis";
import type { PageText } from "./pageTexts";
import type { CheckedText } from "./resultMemory";

const item = (text: string, source: string = "comment") => ({ text, source }) as unknown as PageText;
const checked = (language: "he" | "en" = "en") =>
  ({ result: { matched: true, language } as MatchResult, eventId: "e", newEvent: null }) as CheckedText;
const OK = { status: "ok", analysis: { detection: null, guidance: { whatToDo: "x", resourceIds: [] } } };

function setup(answer: () => Promise<unknown> = async () => OK) {
  const send = vi.fn(async (_request: AnalyzeRequest) => (await answer()) as AiOutcome);
  return { send, analyzer: createAnalyzer(send) };
}

it("sends exactly source, trimmed text and the language of the match", async () => {
  const { send, analyzer } = setup();
  expect(await analyzer.analyze(item("  you idiot \n"), checked("en"))).toEqual(OK);
  await analyzer.analyze(item("מטומטם", "dm_incoming"), checked("he"));
  expect(send.mock.calls).toEqual([
    [{ source: "comment", text: "you idiot", languageHint: "en" }],
    [{ source: "dm_incoming", text: "מטומטם", languageHint: "he" }],
  ]);
});

it("never sends a draft or a blank text", async () => {
  const { send, analyzer } = setup();
  expect(await analyzer.analyze(item("you idiot", "dm_draft"), checked())).toEqual({ status: "off" });
  expect(await analyzer.analyze(item("  \n "), checked())).toEqual({ status: "off" });
  expect(send).not.toHaveBeenCalled();
});

it("cuts a long text to 5000 code points, not UTF-16 units", async () => {
  const { send, analyzer } = setup();
  await analyzer.analyze(item("😀".repeat(5200)), checked());
  expect(Array.from(send.mock.calls[0]![0].text)).toHaveLength(5000);
});

it("maps a failure or an invalid answer to unavailable", async () => {
  for (const answer of [
    async () => {
      throw new Error("Extension context invalidated");
    },
    async () => undefined,
    async () => ({ status: "ok" }),
    async () => ({ status: "weird" }),
  ]) {
    expect(await setup(answer).analyzer.analyze(item("you idiot"), checked())).toEqual({ status: "unavailable" });
  }
  expect(await setup(async () => ({ status: "off" })).analyzer.analyze(item("x"), checked())).toEqual({ status: "off" });
});

it("shares one message between identical requests in flight, and asks again afterwards", async () => {
  const { send, analyzer } = setup();
  await Promise.all([analyzer.analyze(item("you idiot"), checked()), analyzer.analyze(item("you idiot"), checked())]);
  expect(send).toHaveBeenCalledTimes(1);
  await analyzer.analyze(item("you idiot"), checked());
  expect(send).toHaveBeenCalledTimes(2);
});
