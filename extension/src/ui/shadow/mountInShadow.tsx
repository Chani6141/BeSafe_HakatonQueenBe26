import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import tokensCss from "../styles/tokens.css?inline";
import baseCss from "../styles/base.css?inline";
import { loadRubik } from "../fonts/loadRubik";
import type { Language } from "@besafe/shared";
import { dirFor } from "./direction";

export interface MountOptions {
  /** Sets lang and dir (rtl for Hebrew, ltr for English) on the Warnly root. */
  language: Language;
  /** Insert the host before this node. Default: append at the end of `parent`. */
  before?: Node | null;
  /** Extra CSS strings for the shadow tree, added after the shared tokens/base. */
  extraCss?: string[];
}

export interface ShadowMount {
  /** The only element added to the host page (a <warnly-ui> custom element). */
  host: HTMLElement;
  shadowRoot: ShadowRoot;
  /** Re-render with new content, keeping the same host and React root. */
  update(node: ReactNode): void;
  /** Unmount React and remove the host. Safe to call more than once. */
  unmount(): void;
}

/**
 * Renders React content inside a Shadow DOM so Instagram's CSS cannot reach it
 * and ours cannot leak out. Adds exactly one child (the host) to `parent` and
 * never touches the existing Instagram nodes.
 */
export function mountInShadow(
  parent: Element,
  node: ReactNode,
  options: MountOptions,
): ShadowMount {
  // Fire and forget: the font stack falls back to system-ui until Rubik is ready.
  void loadRubik();

  const host = document.createElement("warnly-ui");
  const shadowRoot = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = [tokensCss, baseCss, ...(options.extraCss ?? [])].join("\n");

  const rootEl = document.createElement("div");
  rootEl.className = "warnly-root";
  rootEl.lang = options.language;
  rootEl.dir = dirFor(options.language);

  shadowRoot.append(style, rootEl);
  parent.insertBefore(host, options.before ?? null);

  const root: Root = createRoot(rootEl);
  root.render(node);

  let mounted = true;
  return {
    host,
    shadowRoot,
    update(next) {
      if (mounted) root.render(next);
    },
    unmount() {
      if (!mounted) return;
      mounted = false;
      // Remove from the page right away so the UI disappears immediately.
      host.remove();
      // React must not unmount a root synchronously while another React tree is
      // rendering (this happens when the caller is a useEffect cleanup, e.g. in
      // the Playground). Deferring to a microtask is always safe.
      queueMicrotask(() => root.unmount());
    },
  };
}
