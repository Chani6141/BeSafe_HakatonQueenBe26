/**
 * The service worker (T12): the only part of the extension that talks to the server.
 *
 * Chrome stops it when it is idle and starts it again for the next event. So listeners must be
 * registered here at the top level, and anything that has to survive goes to chrome.storage.
 */
import { API_MODE, BACKEND_URL } from "../config";
import type { BackgroundMessage } from "../messages";
import { createApi } from "./api";
import { mockApi } from "./mockApi";
import { createWorker, inBackground, REFRESH_ALARM } from "./worker";

const worker = createWorker(API_MODE === "mock" ? mockApi : createApi(BACKEND_URL));

chrome.runtime.onInstalled.addListener(() => inBackground(worker.refreshRules()));
chrome.runtime.onStartup.addListener(() => inBackground(worker.refreshRules()));
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === REFRESH_ALARM) inBackground(worker.refreshRules());
});

chrome.runtime.onMessage.addListener((message: BackgroundMessage, _sender, sendResponse) => {
  worker.answer(message).then(sendResponse, (error: unknown) => {
    console.error("Warnly:", error);
    // An empty answer tells the sender that it failed, instead of leaving it waiting.
    sendResponse();
  });
  return true; // The answer comes later.
});

inBackground(worker.restoreRefreshAlarm());
