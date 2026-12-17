/**
 * Marks the snackbar's host element, so the popover can tell "the user clicked our own
 * snackbar" (for example "Try again") from "the user clicked somewhere else on the page".
 * Clicking the snackbar must NOT close the popover: the design's retry flow puts the popover's
 * button back to "Sending…", which only makes sense if the popover is still open.
 */
export const SNACKBAR_HOST_ATTRIBUTE = "data-warnly-snackbar";

export function isSnackbarHost(node: EventTarget | null): boolean {
  return node instanceof Element && node.hasAttribute(SNACKBAR_HOST_ATTRIBUTE);
}
