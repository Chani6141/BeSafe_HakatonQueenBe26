import type { RulesChangedMessage, RulesState } from "../messages";

/** Tells every open Instagram tab what it should scan with from now on. */
export async function tellInstagramTabs(state: RulesState): Promise<void> {
  const message: RulesChangedMessage = { type: "RULES_CHANGED", state };
  const tabs = await chrome.tabs.query({ url: "https://www.instagram.com/*" });
  // A tab that was open before the extension was installed has no content script, and sending to it fails.
  await Promise.allSettled(tabs.map((tab) => (tab.id === undefined ? null : chrome.tabs.sendMessage(tab.id, message))));
}
