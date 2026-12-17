import { useSyncExternalStore } from "react";
import snackbarCss from "../components/Snackbar.css?inline";
import { Snackbar } from "../components/Snackbar";
import { mountInShadow, type ShadowMount } from "../shadow/mountInShadow";
import type { Language } from "../contract/types";
import { SNACKBAR_HOST_ATTRIBUTE } from "./snackbarMarker";
import {
  dismissSnackbar,
  getSnackbar,
  showSnackbar,
  subscribeSnackbar,
  type ShowSnackbarInput,
} from "./snackbarStore";

/** Renders whatever message is current, or nothing. */
function SnackbarView() {
  const message = useSyncExternalStore(subscribeSnackbar, getSnackbar, getSnackbar);
  if (!message) return null;
  return <Snackbar message={message} onClose={() => dismissSnackbar(message.id)} />;
}

let mount: ShadowMount | null = null;
let mountedLanguage: Language | null = null;
let unsubscribe: (() => void) | null = null;

/**
 * Keeps one `<warnly-ui>` host in `document.body` while a snackbar is on screen, and removes
 * it afterwards. This is the ONE place where Warnly adds something outside the element it was
 * given: the snackbar is a window-level message (design: "24px above the bottom of the browser
 * window, centered, above Instagram's content"), so it cannot live inside a badge's host.
 * lang/dir are set when a host is created, so a message in the other language gets a new host.
 */
function syncHost() {
  const message = getSnackbar();
  if (!message) {
    mount?.unmount();
    mount = null;
    mountedLanguage = null;
    return;
  }
  if (mount && mountedLanguage === message.language) return;
  mount?.unmount();
  mount = mountInShadow(document.body, <SnackbarView />, {
    language: message.language,
    extraCss: [snackbarCss],
  });
  mount.host.setAttribute(SNACKBAR_HOST_ATTRIBUTE, "");
  // The host itself must take no space: as an inline-block child of <body> it would add an empty
  // line box and make Instagram's page taller while the snackbar is shown. The snackbar inside is
  // fixed to the window, so a zero-size fixed host changes nothing but removes it from the flow.
  mount.host.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;";
  mountedLanguage = message.language;
}

function ensureConnected() {
  if (!unsubscribe) unsubscribe = subscribeSnackbar(syncHost);
}

/** Show a snackbar on the page (replacing the current one). Returns its id. */
export function presentSnackbar(input: ShowSnackbarInput): number {
  ensureConnected();
  return showSnackbar(input);
}

/**
 * The snackbar's current box in viewport coordinates, or null when there is none (or it has no
 * layout yet). The popover uses it to stay clear of the snackbar.
 */
export function getSnackbarBox(): { top: number; left: number; right: number; bottom: number } | null {
  const el = mount?.shadowRoot.querySelector(".snackbar");
  if (!el) return null;
  const { top, left, right, bottom, width, height } = el.getBoundingClientRect();
  return width > 0 && height > 0 ? { top, left, right, bottom } : null;
}

/** Close the snackbar (only the given one, when an id is passed). */
export function closeSnackbar(id?: number): void {
  dismissSnackbar(id);
}

/** Test helper: remove the host and forget the subscription. */
export function disposeSnackbarHost(): void {
  unsubscribe?.();
  unsubscribe = null;
  mount?.unmount();
  mount = null;
  mountedLanguage = null;
}
