/**
 * The two notices of Warnly in the Instagram page (T11, step 6). Both have Warnly's light
 * purple, like the popup, and sit where the report snackbar sits (bottom center), so they do not
 * cover Instagram's menu. They never take focus, and the user can close them.
 *
 * NOT IN THE DESIGNS:
 *   no rules      the extension is on, but there was never a saved copy of the rules and the
 *                 server did not answer. "Try again" asks for the rules again. Contract: "show a
 *                 retry notice and keep the composer usable".
 *   off reminder  Instagram opened while protection is off. "Turn on protection" turns it on.
 *                 When it may appear is decided by the service worker (OFF_REMINDER).
 */
import type { Language } from "@besafe/shared";
import { languageOf } from "../popup/texts";
import { loadRubik } from "../ui/fonts/loadRubik";
import { getMessages } from "../ui/i18n/messages";
import { NOTICE_TEXTS, OFF_REMINDER_TEXTS, type NoticeTexts } from "./noticeTexts";

export const NOTICE_ATTRIBUTE = "data-warnly-notice";
export const OFF_REMINDER_ATTRIBUTE = "data-warnly-off-reminder";

// Warnly's own colors (src/ui/styles/tokens.css), like the popup and the badge.
const CSS = `
  .notice { position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); z-index: 2147483647;
    width: max-content; max-width: min(420px, calc(100vw - 48px)); box-sizing: border-box;
    padding: 14px 16px; border-radius: 16px; border: 1px solid #e6ddee; background: #f6f1fa;
    color: #33283d; font: 14px/1.5 Rubik, system-ui, sans-serif; box-shadow: 0 6px 22px rgba(46, 12, 70, 0.12); }
  .title { margin: 0 0 4px; font-size: 15px; font-weight: 600; color: #3e1158; display: flex; align-items: center; gap: 6px; }
  .title svg { flex: none; }
  .text { margin: 0 0 12px; }
  .actions { display: flex; gap: 8px; }
  button { font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; height: 32px; padding: 0 14px;
    border-radius: 9px; border: 1px solid #d6cce0; background: #ffffff; color: #4a3d55; }
  button[data-action] { border-color: #3e1158; background: #3e1158; color: #ffffff; }
  button:disabled { cursor: default; background: #5e3a80; border-color: #5e3a80; }
  button:focus-visible { outline: none; box-shadow: 0 0 0 3px rgba(94, 58, 128, 0.45); }
`;

// A shield with a line through it: protection is off. Decoration only, the title says it.
const SHIELD_OFF = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#3e1158" stroke-width="2"
  stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M4 4l16 16"/></svg>`;

export interface PageNotice {
  show(): void;
  hide(): void;
}

interface NoticeOptions {
  attribute: string;
  texts: Record<Language, NoticeTexts>;
  icon?: string;
  /** The main button. The notice stays until the page state changes (or the user closes it). */
  action: () => Promise<void>;
}

function createPageNotice(doc: Document, { attribute, texts: allTexts, icon, action }: NoticeOptions): PageNotice {
  let host: HTMLElement | null = null;
  // Closed by the user: do not show it again on this page.
  let closed = false;

  function build(language: Language): HTMLElement {
    const texts = allTexts[language];
    const element = doc.createElement("warnly-ui");
    element.setAttribute(attribute, "");
    const shadow = element.attachShadow({ mode: "open" });
    shadow.innerHTML = `<style>${CSS}</style>
      <div class="notice" role="status" lang="${language}" dir="${language === "he" ? "rtl" : "ltr"}">
        <p class="title">${icon ?? ""}<span></span></p><p class="text"></p>
        <div class="actions"><button type="button" data-action></button><button type="button" data-close></button></div>
      </div>`;
    // Texts are set as text, never as HTML.
    shadow.querySelector(".title span")!.textContent = texts.title;
    shadow.querySelector(".text")!.textContent = texts.text;
    const actionButton = shadow.querySelector<HTMLButtonElement>("[data-action]")!;
    actionButton.textContent = texts.action;
    shadow.querySelector("[data-close]")!.textContent = texts.close ?? getMessages(language).snackbar.close;

    actionButton.addEventListener("click", async () => {
      actionButton.disabled = true;
      try {
        await action();
      } finally {
        actionButton.disabled = false;
      }
    });
    shadow.querySelector("[data-close]")!.addEventListener("click", () => {
      closed = true;
      hide();
    });
    return element;
  }

  function hide(): void {
    host?.remove();
    host = null;
  }

  return {
    show() {
      if (host || closed) return;
      // Warnly's font. Without a badge on the page, nothing else has loaded it yet.
      void loadRubik();
      // The language of Instagram's interface, not of a text.
      host = build(languageOf(doc.documentElement.lang));
      doc.body.append(host);
    },
    hide,
  };
}

/** `retry` asks the service worker for the rules again. The notice stays until rules arrive. */
export function createRulesNotice(doc: Document, retry: () => Promise<void>): PageNotice {
  return createPageNotice(doc, { attribute: NOTICE_ATTRIBUTE, texts: NOTICE_TEXTS, action: retry });
}

/** `turnOn` turns the extension on. The reminder goes away when the page gets the new state. */
export function createOffReminder(doc: Document, turnOn: () => Promise<void>): PageNotice {
  return createPageNotice(doc, {
    attribute: OFF_REMINDER_ATTRIBUTE,
    texts: OFF_REMINDER_TEXTS,
    icon: SHIELD_OFF,
    action: turnOn,
  });
}
