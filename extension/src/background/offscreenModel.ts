/**
 * The real model in the browser (T22). It runs in an offscreen document, a hidden page of the
 * extension: a service worker cannot load the model's WebAssembly, and Chrome stops it after
 * 30 seconds, which would load the model again and again.
 */
import type { JudgeAnswer, JudgeMessage, LocalModel } from "../ai/localModel";

const OFFSCREEN_PATH = "offscreen/offscreen.html";

export function createOffscreenModel(): LocalModel {
  let opening: Promise<void> | null = null;

  async function open(): Promise<void> {
    const url = chrome.runtime.getURL(OFFSCREEN_PATH);
    const open = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [url] });
    if (open.length > 0) return;
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_PATH,
      reasons: ["WORKERS"],
      justification: "Runs Warnly's text model on this computer, so most texts never leave it.",
    });
  }

  return {
    async judge(text, rules, rulesVersion) {
      opening ??= open().finally(() => {
        opening = null;
      });
      await opening;
      const message: JudgeMessage = { target: "offscreen", type: "LOCAL_JUDGE", text, rules: [...rules], rulesVersion };
      const answer: JudgeAnswer | undefined = await chrome.runtime.sendMessage(message);
      if (!answer) throw new Error("The offscreen document did not answer");
      if (!answer.ok) throw new Error(answer.error);
      return answer.verdict;
    },
  };
}
