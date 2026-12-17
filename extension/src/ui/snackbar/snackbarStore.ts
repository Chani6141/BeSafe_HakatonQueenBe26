import type { Language } from "../contract/types";

/**
 * The one snackbar of the page (design section D: "One snackbar at a time").
 *
 * It is a tiny framework-free store because the message outlives the component that caused it:
 * the popover can close, or the badge can be removed, while "Sending…" is still in flight.
 * Nothing here touches the DOM; `snackbarHost.tsx` renders whatever is current.
 */
export type SnackbarKind = "success" | "error";

export interface SnackbarMessage {
  /** Increases with every message, so a stale timer or a stale close click can be ignored. */
  id: number;
  kind: SnackbarKind;
  /** Language of the item that was reported ("Language follows the flagged text"). */
  language: Language;
  /** Only for errors: sends the report again ("Try again"). */
  onRetry?: () => void;
  /**
   * Where keyboard focus should go if the snackbar disappears WHILE it has focus (the user
   * pressed Try again or X, or it timed out under their cursor of focus). Return null to leave
   * focus alone. Never used when focus is somewhere else: the snackbar must not steal it.
   */
  restoreFocus?: () => HTMLElement | null;
}

/** Design: the success snackbar disappears after 5 seconds. */
export const SUCCESS_VISIBLE_MS = 5000;

export type ShowSnackbarInput = Omit<SnackbarMessage, "id">;

type Listener = () => void;

let current: SnackbarMessage | null = null;
let counter = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((listener) => listener());
}

function clearTimer() {
  if (timer !== undefined) clearTimeout(timer);
  timer = undefined;
}

/**
 * Shows a snackbar, replacing the current one. Success disappears by itself after
 * SUCCESS_VISIBLE_MS; an error stays until the user closes it or retries ("stays until clicked").
 */
export function showSnackbar(input: ShowSnackbarInput): number {
  clearTimer();
  const id = ++counter;
  current = { ...input, id };
  if (input.kind === "success") {
    timer = setTimeout(() => dismissSnackbar(id), SUCCESS_VISIBLE_MS);
  }
  notify();
  return id;
}

/** Closes the snackbar. With an id, only if that message is still the current one. */
export function dismissSnackbar(id?: number): void {
  if (current === null) return;
  if (id !== undefined && current.id !== id) return;
  clearTimer();
  current = null;
  notify();
}

export function getSnackbar(): SnackbarMessage | null {
  return current;
}

export function subscribeSnackbar(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test helper: back to "no snackbar, no listeners". */
export function resetSnackbarForTests(): void {
  clearTimer();
  current = null;
  counter = 0;
  listeners.clear();
}
