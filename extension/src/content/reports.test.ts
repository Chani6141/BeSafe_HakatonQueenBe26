import type { ReportRequest } from "@besafe/shared";
import type { ReportResult } from "../messages";
import type { PageText } from "./pageTexts";
import { createReporter, MAX_REPORT_TEXT } from "./reports";
import type { CheckedText } from "./resultMemory";

const item = (text = "you idiot"): PageText => {
  const element = document.createElement("span");
  return { element, text, source: "comment", key: "comment:111", badgeSpot: element, badgePosition: "beforebegin" };
};

const checked = (eventId = "evt_1", matchedRuleIds = ["insult"]): CheckedText => ({
  eventId,
  newEvent: null,
  result: {
    matched: true,
    language: "en",
    hasSelfHarm: false,
    displayCategories: [{ category: "harassment", severity: "medium", explanations: ["An insult"] }],
    severity: "medium",
    category: "harassment",
    matchedRuleIds,
    explanations: ["An insult"],
    alternatives: [],
  },
});

let answers: boolean[];
let sent: ReportRequest[];
const reporter = () =>
  createReporter(async (report): Promise<ReportResult> => {
    sent.push(report);
    return { ok: answers.shift() ?? true };
  });

beforeEach(() => {
  answers = [];
  sent = [];
});

it("sends the text only when asked, with the contract's 5 fields", async () => {
  const reports = reporter();
  expect(sent).toEqual([]);

  await reports.send(item(), checked());
  expect(sent).toEqual([
    {
      submissionId: expect.stringMatching(/^[A-Za-z0-9_-]{1,64}$/),
      eventId: "evt_1",
      source: "comment",
      text: "you idiot",
      matchedRuleIds: ["insult"],
    },
  ]);
  expect(reports.isReported("evt_1")).toBe(true);
});

it("fails when the server did not confirm, so the user can try again", async () => {
  answers = [false];
  const reports = reporter();
  await expect(reports.send(item(), checked())).rejects.toThrow();
  expect(reports.isReported("evt_1")).toBe(false);
});

it("tries again with the same submissionId and the same data", async () => {
  answers = [false, true];
  const reports = reporter();
  await expect(reports.send(item(), checked())).rejects.toThrow();
  // The text on the page changed in between: the retry still sends what the first try sent.
  await reports.send(item("you idiot, and more"), checked());
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
  expect(reports.isReported("evt_1")).toBe(true);
});

it("reports an item once", async () => {
  const reports = reporter();
  await reports.send(item(), checked());
  await reports.send(item(), checked());
  expect(sent).toHaveLength(1);
});

it("gives a new submissionId to another detection", async () => {
  const reports = reporter();
  await reports.send(item(), checked("evt_1"));
  await reports.send(item(), checked("evt_2"));
  expect(sent[1]!.submissionId).not.toBe(sent[0]!.submissionId);
});

it("fails when the service worker cannot be reached", async () => {
  const reports = createReporter(async () => {
    throw new Error("Could not establish connection");
  });
  await expect(reports.send(item(), checked())).rejects.toThrow();
});

it("never reports a text without a match", async () => {
  const reports = reporter();
  await expect(reports.send(item(), { ...checked(), eventId: null })).rejects.toThrow();
  expect(sent).toEqual([]);
});

it("cuts a text that is longer than the contract allows, without breaking an emoji", async () => {
  const reports = reporter();
  await reports.send(item("😀".repeat(MAX_REPORT_TEXT + 10)), checked());
  expect(Array.from(sent[0]!.text)).toHaveLength(MAX_REPORT_TEXT);
  expect(sent[0]!.text.endsWith("😀")).toBe(true);
});
