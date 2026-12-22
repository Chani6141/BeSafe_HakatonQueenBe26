/**
 * The content script: Chrome runs it in every instagram.com page (see vite.extension.config.ts).
 * Everything it does is in contentScript.ts. This file only connects it to the real Chrome.
 */
import { sendToBackground, type RulesChangedMessage } from "../messages";
import { startContentScript } from "./contentScript";

startContentScript({
  doc: document,
  getPath: () => location.pathname,
  runtime: {
    send: sendToBackground,
    onRulesChanged(listener) {
      chrome.runtime.onMessage.addListener((message: RulesChangedMessage) => {
        if (message?.type === "RULES_CHANGED") listener(message.state);
      });
    },
  },
});
