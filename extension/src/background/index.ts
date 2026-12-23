/**
 * The service worker (T12): the only part of the extension that talks to the server.
 *
 * Chrome stops it when it is idle and starts it again for the next event. So listeners must be
 * registered here at the top level, and anything that has to survive goes to chrome.storage.
 */
import { API_MODE, BACKEND_URL, LOCAL_DASHBOARD, LOCAL_MODEL } from "../config";
import type { BackgroundMessage } from "../messages";
import { createFakeModel } from "../ai/fakeModel";
import { createApi } from "./api";
import { mockApi } from "./mockApi";
import { createOffscreenModel } from "./offscreenModel";
import { readSaved } from "./storage";
import { createWorker, inBackground, REFRESH_ALARM } from "./worker";

const worker = createWorker(
  API_MODE === "mock" ? mockApi : createApi(BACKEND_URL),
  LOCAL_MODEL === "fake" ? createFakeModel() : createOffscreenModel(),
);

chrome.runtime.onInstalled.addListener(() => inBackground(worker.refreshRules()));
chrome.runtime.onStartup.addListener(() => inBackground(worker.refreshRules()));
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === REFRESH_ALARM) inBackground(worker.refreshRules());
});

chrome.runtime.onMessage.addListener((message: BackgroundMessage | { type: "CHECK_DASHBOARD_CONNECTION" } | { target: "offscreen" }, sender, sendResponse) => {
  // For the model's hidden page (T22), not for the service worker.
  if ("target" in message) return false;
  if (message.type === "CHECK_DASHBOARD_CONNECTION") {
    if (sender.frameId !== 0 || !sender.url ||
        !["http://127.0.0.1:5188/app/", "https://warnly.onrender.com/app/"].some(prefix => sender.url!.startsWith(prefix))) {
      return false;
    }
    const server = API_MODE === "mock" ? "demo" : new URL(BACKEND_URL).origin;
    worker.refreshRules().then(async (verified) => {
      const { enabled, rules } = await readSaved();
      sendResponse({ server, state: !enabled ? "off" : verified ? "connected" : "failed", version: rules?.rulesVersion ?? null });
    }).catch(() => sendResponse());
    return true;
  }
  // Recheck local edits on Instagram reload without waiting for the periodic alarm.
  if (LOCAL_DASHBOARD && message.type === "GET_RULES") inBackground(worker.refreshRules());
  worker.answer(message).then(sendResponse, (error: unknown) => {
    console.error("Warnly:", error);
    // An empty answer tells the sender that it failed, instead of leaving it waiting.
    sendResponse();
  });
  return true; // The answer comes later.
});

inBackground(worker.restoreRefreshAlarm());
