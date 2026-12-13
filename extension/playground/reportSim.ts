import { useSyncExternalStore } from "react";

/**
 * Simulated reporting for the Playground. There is NO backend call anywhere in Stage 6: the
 * component receives an `onReport` callback (contract section 6) and this file plays the role of
 * the content script's answer, with a mode picked in the toolbar.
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
}

let state: SimState = { mode: "success", calls: 0, failedOnce: false };
const listeners = new Set<() => void>();
const emit = (next: SimState) => {
  state = next;
  listeners.forEach((l) => l());
};

export function setSimMode(mode: SimMode) {
  emit({ mode, calls: state.calls, failedOnce: false });
}

export function resetSimCalls() {
  emit({ ...state, calls: 0, failedOnce: false });
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The simulated `onReport`. Resolves = sent, rejects = failed. */
export async function simulateReport(): Promise<void> {
  const mode = state.mode;
  const alreadyFailed = state.failedOnce;
  emit({ ...state, calls: state.calls + 1 });
  if (mode === "failure") {
    await wait(600);
    throw new Error("simulated failure");
  }
  if (mode === "failOnce" && !alreadyFailed) {
    emit({ ...state, failedOnce: true });
    await wait(600);
    throw new Error("simulated failure");
  }
  await wait(mode === "slow" ? 4000 : 800);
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
