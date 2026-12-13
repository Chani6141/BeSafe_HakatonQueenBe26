import { useSyncExternalStore } from "react";

/**
 * Playground-only switch to see the composer warning's Copy failure without needing a browser
 * that really blocks the clipboard. "real" leaves `navigator.clipboard` alone (it may still be
 * refused by the browser, which is then a real failure); "fail" replaces it with a clipboard
 * whose writeText always rejects. Not part of the UI kit.
 */
export type ClipboardMode = "real" | "fail";

export const CLIPBOARD_MODES: { id: ClipboardMode; label: string }[] = [
  { id: "real", label: "Real clipboard" },
  { id: "fail", label: "Clipboard fails (rejects)" },
];

let mode: ClipboardMode = "real";
const listeners = new Set<() => void>();

export function setClipboardMode(next: ClipboardMode) {
  mode = next;
  if (next === "fail") {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new DOMException("Simulated clipboard failure", "NotAllowedError")) },
    });
  } else {
    // Drop the own property: the browser's real navigator.clipboard shows through again.
    delete (navigator as { clipboard?: unknown }).clipboard;
  }
  listeners.forEach((listener) => listener());
}

export function useClipboardMode(): ClipboardMode {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => mode,
  );
}
