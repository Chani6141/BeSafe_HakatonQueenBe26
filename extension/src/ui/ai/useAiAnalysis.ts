import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AiOutcome } from "../../messages";

/** What the Warnly AI block shows. "hidden" renders nothing (off, clean result, no handler). */
export type AiState =
  | { kind: "hidden" }
  | { kind: "loading" }
  | { kind: "ready"; explanation: string; whatToDo: string | null }
  | { kind: "unavailable" };

const HIDDEN: AiState = { kind: "hidden" };
const LOADING: AiState = { kind: "loading" };
const UNAVAILABLE: AiState = { kind: "unavailable" };

export function toAiState(outcome: AiOutcome): AiState {
  if (outcome.status === "unavailable") return UNAVAILABLE;
  if (outcome.status === "off") return HIDDEN;
  const { detection, guidance } = outcome.analysis;
  // A clean result keeps the original popover. Contacts, resourceIds and drafts are never shown.
  if (!detection) return HIDDEN;
  return { kind: "ready", explanation: detection.explanation, whatToDo: guidance?.whatToDo || null };
}

/**
 * Asks `onAnalyze` once when `enabled` becomes true (the popover opened) and again on `retry()`.
 * Answers that arrive after unmount or after a newer attempt are ignored. A rejection counts as
 * "unavailable". Without a handler nothing is requested and the state stays "hidden".
 */
export function useAiAnalysis(onAnalyze: (() => Promise<AiOutcome>) | undefined, enabled: boolean) {
  const active = enabled && !!onAnalyze;
  const [state, setState] = useState<AiState>(active ? LOADING : HIDDEN);
  const handler = useRef(onAnalyze);
  const attempt = useRef(0);
  useLayoutEffect(() => {
    handler.current = onAnalyze;
  });

  const run = useCallback(() => {
    const fn = handler.current;
    if (!fn) return;
    const id = ++attempt.current;
    setState(LOADING);
    new Promise<AiOutcome>((resolve) => resolve(fn())).then(
      (outcome) => id === attempt.current && setState(toAiState(outcome)),
      () => id === attempt.current && setState(UNAVAILABLE),
    );
  }, []);

  useEffect(() => {
    if (!active) return;
    run();
    return () => {
      attempt.current++; // invalidate any pending answer
    };
  }, [active, run]);

  return { state, retry: run };
}
