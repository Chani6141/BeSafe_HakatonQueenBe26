import { useEffect, useRef, type RefObject } from "react";
import type { MatchResult } from "../src/ui/contract/types";
import { renderComposerWarning, type ComposerWarningHandle } from "../src/ui/renderComposerWarning";

/**
 * Renders the REAL production warning (`renderComposerWarning`, the same call T11 will make)
 * into `el`, keeps it in sync with `result`, and removes it on cleanup. No second
 * implementation lives in the Playground.
 */
export function useComposerWarning(
  elRef: RefObject<HTMLElement | null>,
  result: MatchResult,
  enabled: boolean,
  handlers: { onCopy: (value: string) => void; onDismiss: () => void },
) {
  const handle = useRef<ComposerWarningHandle | null>(null);
  const latest = useRef(result);
  latest.current = result;
  const latestHandlers = useRef(handlers);
  latestHandlers.current = handlers;

  useEffect(() => {
    if (!enabled || !elRef.current) return;
    handle.current = renderComposerWarning(elRef.current, latest.current, {
      onCopy: (value) => latestHandlers.current.onCopy(value),
      onDismiss: () => latestHandlers.current.onDismiss(),
    });
    return () => {
      handle.current?.unmount();
      handle.current = null;
    };
  }, [elRef, enabled]);

  useEffect(() => {
    handle.current?.update(result);
  }, [result]);
}
