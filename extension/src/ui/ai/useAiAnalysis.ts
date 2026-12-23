import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AiOutcome } from "../../messages";

/** What the Warnly AI block shows. "hidden" renders nothing (off, clean result, no handler). */
export type AiState =
  | { kind: "hidden" }
  | { kind: "loading" }
  | { kind: "ready"; explanation: string; whatToDo: string | null }
  /**
   * The AI classified the text as self_harm: the popover shows the local support card instead.
   * Nothing the model wrote (explanation, guidance, contacts, drafts) is carried here.
   */
  | { kind: "support" }
  | { kind: "unavailable" };

const HIDDEN: AiState = { kind: "hidden" };
const LOADING: AiState = { kind: "loading" };
const SUPPORT: AiState = { kind: "support" };
const UNAVAILABLE: AiState = { kind: "unavailable" };

export function toAiState(outcome: AiOutcome): AiState {
  if (outcome.status === "unavailable") return UNAVAILABLE;
  if (outcome.status === "off") return HIDDEN;
  const { detection, guidance } = outcome.analysis;
  // A clean result keeps the original popover. Contacts, resourceIds and drafts are never shown.
  if (!detection) return HIDDEN;
  // self_harm: the model's prose and contacts are never shown; the local support card is.
  if (detection.category === "self_harm") return SUPPORT;
  return { kind: "ready", explanation: detection.explanation, whatToDo: guidance?.whatToDo || null };
}

type Analyze = () => Promise<AiOutcome>;

/**
 * Asks `onAnalyze` once when `enabled` becomes true (the popover opened) and again on `retry()`.
 * The IDENTITY of `onAnalyze` is the identity of the analysis target: a new function means the
 * item changed, so the old answer is discarded at once and (while active) a fresh request starts.
 * Callers must therefore keep `onAnalyze` stable across unrelated re-renders.
 * Answers that arrive after unmount, deactivation, a target change or a newer attempt are ignored.
 * A rejection counts as "unavailable". Without a handler nothing is requested: "hidden".
 */
export function useAiAnalysis(onAnalyze: Analyze | undefined, enabled: boolean) {
  const active = enabled && !!onAnalyze;
  // The state remembers which handler it belongs to, so a stale one is never shown.
  const [stored, setStored] = useState<{ fn: Analyze | undefined; state: AiState } | null>(
    active ? { fn: onAnalyze, state: LOADING } : null,
  );
  const handler = useRef(onAnalyze);
  const attempt = useRef(0);
  useLayoutEffect(() => {
    handler.current = onAnalyze;
  });

  const run = useCallback(() => {
    const fn = handler.current;
    if (!fn) return;
    const id = ++attempt.current;
    setStored({ fn, state: LOADING });
    new Promise<AiOutcome>((resolve) => resolve(fn())).then(
      (outcome) => id === attempt.current && setStored({ fn, state: toAiState(outcome) }),
      () => id === attempt.current && setStored({ fn, state: UNAVAILABLE }),
    );
  }, []);

  useEffect(() => {
    if (!active) {
      attempt.current++; // a pending answer must not resurface later
      setStored(null);
      return;
    }
    run();
    return () => {
      attempt.current++; // invalidate any pending answer
    };
  }, [active, onAnalyze, run]);

  // Derived, so a stale state is never exposed, not even for one render.
  const state = !active ? HIDDEN : stored && stored.fn === onAnalyze ? stored.state : LOADING;
  return { state, retry: run };
}
