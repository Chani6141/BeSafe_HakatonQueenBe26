import { useSyncExternalStore } from "react";
import { internalError, reportConfirmation } from "./officialMocks";

/**
 * Simulated reporting for the Playground. There is NO backend call anywhere in Stage 6: the
 * component receives an `onReport` callback (contract section 6) and this file plays the role of
 * the content script's answer, with a mode picked in the toolbar. The bodies it answers with are
 * the official mocks: report.confirmation.json on success, error-500.json on failure.
 */
export type SimMode = "success" | "failure" | "slow" | "failOnce";

export const SIM_MODES: { id: SimMode; label: string }[] = [
  { id: "success", label: "Success (after 0.8s)" },
  { id: "failure", label: "Failure (always rejects)" },
  { id: "slow", label: "Slow success (after 4s)" },
  { id: "failOnce", label: "Fails once, then succeeds" },
];

interface SimState {
  mode: SimMode;
  /** How many times the component asked to send a report (proves "no duplicate submissions"). */
  calls: number;
  failedOnce: boolean;
  /** The official mock body of the last answer, summarised for the toolbar. */
  last: string | null;
}

const SUCCESS_BODY = `reported ${reportConfirmation.eventId}`;
const FAILURE_BODY = internalError.error.code;

let state: SimState = { mode: "success", calls: 0, failedOnce: false, last: null };
const listeners = new Set<() => void>();
const emit = (next: SimState) => {
  state = next;
  listeners.forEach((l) => l());
};

export function setSimMode(mode: SimMode) {
  emit({ mode, calls: state.calls, failedOnce: false, last: state.last });
}

export function resetSimCalls() {
  emit({ ...state, calls: 0, failedOnce: false, last: null });
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The simulated `onReport`. Resolves = sent, rejects = failed. */
export async function simulateReport(): Promise<void> {
  const mode = state.mode;
  const alreadyFailed = state.failedOnce;
  emit({ ...state, calls: state.calls + 1 });
  if (mode === "failure") {
    await wait(600);
    emit({ ...state, last: FAILURE_BODY });
    throw new Error(FAILURE_BODY);
  }
  if (mode === "failOnce" && !alreadyFailed) {
    emit({ ...state, failedOnce: true });
    await wait(600);
    emit({ ...state, last: FAILURE_BODY });
    throw new Error(FAILURE_BODY);
  }
  await wait(mode === "slow" ? 4000 : 800);
  emit({ ...state, last: SUCCESS_BODY });
}

export function useSimState(): SimState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
