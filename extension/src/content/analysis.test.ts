import type { AnalyzeRequest } from "@besafe/shared";
import type { MatchResult } from "@besafe/shared";
import type { AiOutcome } from "../messages";
import { ANALYSIS_TTL_MS, MAX_CACHED_ANALYSES, createAnalyzer } from "./analysis";
import { MASK } from "../redaction";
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

describe("masking personal details before sending", () => {
  const RAW = ["jane.doe@example.com", "052-123-4567", "@jane_doe"];
  it("never sends a raw email, phone or @username, and masks before limiting", async () => {
    const { send, analyzer } = setup();
    await analyzer.analyze(item("you idiot jane.doe@example.com call 052-123-4567 or @jane_doe"), checked());
    const sent = send.mock.calls[0]![0].text;
    for (const raw of RAW) expect(sent).not.toContain(raw);
    expect(sent).toContain(MASK);
    expect(sent).toContain("you idiot");
  });

  it("masks Hebrew/RTL text with bidi marks and keeps emoji", async () => {
    const { send, analyzer } = setup();
    await analyzer.analyze(item("מטומטם ‏052‏-123‏-4567 😀 jane.doe@example.com"), checked("he"));
    const sent = send.mock.calls[0]![0].text;
    expect(sent).not.toMatch(/052|123|4567|jane\.doe/);
    expect(sent).toContain("מטומטם");
    expect(sent).toContain("😀");
  });

  it("a detail at the 5000 boundary is masked whole, not cut in half", async () => {
    const { send, analyzer } = setup();
    await analyzer.analyze(item(`${"😀".repeat(4995)} jane.doe@example.com`), checked());
    const sent = send.mock.calls[0]![0].text;
    expect(Array.from(sent).length).toBeLessThanOrEqual(5000);
    expect(sent).not.toContain("jane");
    expect(sent).not.toContain("example");
  });

  it("a text that is only personal details is still masked; blank after trim is off", async () => {
    const { send, analyzer } = setup();
    await analyzer.analyze(item("@jane_doe"), checked());
    expect(send.mock.calls[0]![0].text).toBe(MASK);
    expect(await analyzer.analyze(item(" ‏ "), checked())).toEqual({ status: "off" });
  });

  it("does not keep the raw text in any cache key", async () => {
    const { analyzer } = setup();
    await analyzer.analyze(item("hi jane.doe@example.com"), checked());
    // Same masked text from a different raw address is the same request: served from the cache.
    const { send, analyzer: other } = setup();
    await other.analyze(item("hi a@b.co"), checked());
    await other.analyze(item("hi c@d.co"), checked());
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("cache and deduplication", () => {
  afterEach(() => vi.useRealTimers());

  it("caches an ok answer, so reopening does not send again", async () => {
    const { send, analyzer } = setup();
    await analyzer.analyze(item("you idiot"), checked());
    expect(await analyzer.analyze(item("you idiot"), checked())).toEqual(OK);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("keys on source, language and text", async () => {
    const { send, analyzer } = setup();
    await analyzer.analyze(item("x1"), checked("en"));
    await analyzer.analyze(item("x1"), checked("he"));
    await analyzer.analyze(item("x1", "dm_incoming"), checked("en"));
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("never caches unavailable or off, so Retry asks again", async () => {
    for (const status of ["unavailable", "off"]) {
      const { send, analyzer } = setup(async () => ({ status }));
      await analyzer.analyze(item("you idiot"), checked());
      await analyzer.analyze(item("you idiot"), checked());
      expect(send).toHaveBeenCalledTimes(2);
    }
  });

  it("shares one in-flight request", async () => {
    const { send, analyzer } = setup();
    await Promise.all([analyzer.analyze(item("you idiot"), checked()), analyzer.analyze(item("you idiot"), checked())]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("is bounded: the oldest answer is evicted", async () => {
    const { send, analyzer } = setup();
    for (let i = 0; i < MAX_CACHED_ANALYSES + 1; i++) await analyzer.analyze(item(`text ${i}`), checked());
    expect(send).toHaveBeenCalledTimes(MAX_CACHED_ANALYSES + 1);
    await analyzer.analyze(item("text 1"), checked()); // still cached
    expect(send).toHaveBeenCalledTimes(MAX_CACHED_ANALYSES + 1);
    await analyzer.analyze(item("text 0"), checked()); // evicted
    expect(send).toHaveBeenCalledTimes(MAX_CACHED_ANALYSES + 2);
  });

  it("expires after the TTL", async () => {
    vi.useFakeTimers();
    const { send, analyzer } = setup();
    await analyzer.analyze(item("you idiot"), checked());
    vi.advanceTimersByTime(ANALYSIS_TTL_MS - 1);
    await analyzer.analyze(item("you idiot"), checked());
    expect(send).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2);
    await analyzer.analyze(item("you idiot"), checked());
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("reset clears the cache", async () => {
    const { send, analyzer } = setup();
    await analyzer.analyze(item("you idiot"), checked());
    analyzer.reset();
    await analyzer.analyze(item("you idiot"), checked());
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("a late answer from before reset is returned but not cached, and not shared", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let first = true;
    const { send, analyzer } = setup(async () => {
      if (first) {
        first = false;
        await gate;
      }
      return OK;
    });
    const old = analyzer.analyze(item("you idiot"), checked());
    analyzer.reset();
    const fresh = analyzer.analyze(item("you idiot"), checked());
    expect(send).toHaveBeenCalledTimes(2); // not joined to the old generation's request
    await fresh;
    release();
    expect(await old).toEqual(OK);
    send.mockClear();
    await analyzer.analyze(item("you idiot"), checked());
    expect(send).not.toHaveBeenCalled(); // the fresh one is cached
    analyzer.reset();
    const late = setup(async () => OK);
    const p = late.analyzer.analyze(item("z"), checked());
    late.analyzer.reset();
    await p;
    await late.analyzer.analyze(item("z"), checked());
    expect(late.send).toHaveBeenCalledTimes(2); // the old generation did not populate the cache
  });
});
