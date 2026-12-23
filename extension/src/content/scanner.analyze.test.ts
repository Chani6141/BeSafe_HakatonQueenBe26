import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import type { Rule } from "@besafe/shared";
import { createAnalyzer } from "./analysis";
import { createReporter } from "./reports";
import { createScanner } from "./scanner";

type Handlers = { onAnalyze?: () => Promise<unknown> };
const handlersSeen: Handlers[] = [];
vi.mock("../ui/renderBadge", async (original) => {
  const real = await original<typeof import("../ui/renderBadge")>();
  return {
    ...real,
    renderBadge: (...args: Parameters<typeof real.renderBadge>) => {
      handlersSeen.push(args[2] as Handlers);
      return real.renderBadge(...args);
    },
  };
});

const INSULT: Rule = {
  ruleId: "insult",
  category: "harassment",
  severity: "medium",
  patternsByLanguage: { he: ["מטומטם"], en: ["idiot"] },
  explanationsByLanguage: { he: "עלבון", en: "An insult" },
  alternativesByLanguage: { he: [], en: [] },
};

function open(withAnalyzer: boolean) {
  handlersSeen.length = 0;
  document.body.innerHTML = readFileSync(path.join("test", "fixtures", "post-popup.html"), "utf8");
  document.querySelector('a[href*="/c/1004/"]')!.closest("li")!.querySelector('span[dir="auto"]')!.textContent =
    "you idiot";
  const sendAnalyze = vi.fn(async () => ({ status: "off" }) as const);
  const scanner = createScanner({
    doc: document,
    getPath: () => "/p/DEMOPOST/",
    sendEvent: () => {},
    reports: createReporter(async () => ({ ok: true })),
    ...(withAnalyzer && { analyzer: createAnalyzer(sendAnalyze) }),
  });
  return { scanner, sendAnalyze };
}

afterEach(() => {
  document.body.innerHTML = "";
});

it("passes onAnalyze, sends nothing while scanning, and sends ANALYZE data only when called", async () => {
  const { scanner, sendAnalyze } = open(true);
  await act(async () => scanner.setRules({ version: 1, items: [INSULT] }));
  expect(handlersSeen).toHaveLength(1);
  expect(sendAnalyze).not.toHaveBeenCalled();

  await expect(handlersSeen[0]!.onAnalyze!()).resolves.toEqual({ status: "off" });
  expect(sendAnalyze).toHaveBeenCalledWith({ source: "comment", text: "you idiot", languageHint: "en" });
  await act(async () => scanner.setRules(null));
});

it("does not pass onAnalyze without an analyzer", async () => {
  const { scanner } = open(false);
  await act(async () => scanner.setRules({ version: 1, items: [INSULT] }));
  expect(handlersSeen).toHaveLength(1);
  expect(handlersSeen[0]!.onAnalyze).toBeUndefined();
  await act(async () => scanner.setRules(null));
});

const commentSpan = () =>
  document.querySelector('a[href*="/c/1004/"]')!.closest("li")!.querySelector('span[dir="auto"]')!;

it("keeps the same onAnalyze when nothing changed and gives a new one for a new text", async () => {
  const { scanner, sendAnalyze } = open(true);
  await act(async () => scanner.setRules({ version: 1, items: [INSULT] }));
  const first = handlersSeen.at(-1)!.onAnalyze!;

  await act(async () => scanner.scan());
  expect(handlersSeen.at(-1)!.onAnalyze).toBe(first);

  commentSpan().textContent = "you idiot, again";
  await act(async () => scanner.scan());
  const second = handlersSeen.at(-1)!.onAnalyze!;
  expect(second).not.toBe(first);
  await second();
  expect(sendAnalyze).toHaveBeenLastCalledWith({ source: "comment", text: "you idiot, again", languageHint: "en" });
  await act(async () => scanner.setRules(null));
});

it("resets the analyzer when the page address changes", async () => {
  handlersSeen.length = 0;
  document.body.innerHTML = readFileSync(path.join("test", "fixtures", "post-popup.html"), "utf8");
  commentSpan().textContent = "you idiot";
  const analyzer = createAnalyzer(vi.fn(async () => ({ status: "off" }) as const));
  const reset = vi.spyOn(analyzer, "reset");
  let address = "/p/DEMOPOST/";
  const scanner = createScanner({
    doc: document,
    getPath: () => address,
    sendEvent: () => {},
    reports: createReporter(async () => ({ ok: true })),
    analyzer,
  });
  await act(async () => scanner.setRules({ version: 1, items: [INSULT] }));
  await act(async () => scanner.scan());
  expect(reset).not.toHaveBeenCalled();
  address = "/p/OTHER/";
  await act(async () => scanner.scan());
  expect(reset).toHaveBeenCalledTimes(1);
  await act(async () => scanner.setRules(null));
});
