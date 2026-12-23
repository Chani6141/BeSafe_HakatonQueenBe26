import { useEffect, useRef, type RefObject } from "react";
import type { MatchResult } from "../src/ui/contract/types";
import { renderBadge, type BadgeHandle } from "../src/ui/renderBadge";
import { aiHandler } from "./aiSim";
import { simulateReport } from "./reportSim";

/**
 * Renders the REAL production badge (`renderBadge`, the same call T11 will make) into `el`,
 * keeps it in sync with `result`, and removes it on cleanup. The Playground has no second
 * implementation of the badge: this hook is only the React glue around that one call.
 */
export function useBadge(
  elRef: RefObject<HTMLElement | null>,
  result: MatchResult,
  enabled: boolean,
  options: { alreadyReported?: boolean } = {},
) {
  const handle = useRef<BadgeHandle | null>(null);
  const latest = useRef(result);
  latest.current = result;

  useEffect(() => {
    if (!enabled || !elRef.current) return;
    handle.current = renderBadge(elRef.current, latest.current, {
      onReport: simulateReport, // simulated: no backend in Stage 6
      alreadyReported: options.alreadyReported,
      onAnalyze: aiHandler(() => (latest.current.matched ? latest.current.language : "en")), // simulated, only with ?ai=
    });
    return () => {
      handle.current?.unmount();
      handle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elRef, enabled, options.alreadyReported]);

  useEffect(() => {
    handle.current?.update(result);
  }, [result]);
}
