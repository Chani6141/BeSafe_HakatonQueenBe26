/** The model in the browser (T22), as the service worker sees it. */
import type { Rule } from "@besafe/shared";
import type { LocalVerdict } from "./semanticMatcher";

export interface LocalModel {
  /**
   * Judges one text that was already masked. `rules` gives the phrases to compare with, and
   * `rulesVersion` says when they changed. Rejects when the model cannot run: then the server decides.
   */
  judge(text: string, rules: readonly Rule[], rulesVersion: number): Promise<LocalVerdict>;
}

/** The message from the service worker to the offscreen document, where the model runs. */
export interface JudgeMessage {
  target: "offscreen";
  type: "LOCAL_JUDGE";
  text: string;
  rules: Rule[];
  rulesVersion: number;
}

/** The offscreen document's answer: a verdict, or why there is none. */
export type JudgeAnswer = { ok: true; verdict: LocalVerdict } | { ok: false; error: string };
