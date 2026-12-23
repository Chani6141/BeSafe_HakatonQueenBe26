import type { EventRequest, Rule } from "@besafe/shared";
import { LOCAL_DASHBOARD } from "../config";

export interface SavedRules {
  rulesVersion: number;
  items: Rule[];
  /** When the server last confirmed this copy, in ms since 1970. */
  checkedAt: number;
}

/** Kept on the computer, also after the browser closes. */
interface Saved {
  enabled: boolean;
  /** The user opted in to sending text to the server for AI analysis. */
  aiEnabled: boolean;
  online: boolean | null;
  rules: SavedRules | null;
}

// Off until the user turns the extension on.
const DEFAULTS: Saved = { enabled: false, aiEnabled: false, online: null, rules: null };

export async function readSaved(): Promise<Saved> {
  if (LOCAL_DASHBOARD) {
    const { enabled, localAiEnabled, localOnline, localRules } = await chrome.storage.local.get<{
      enabled: boolean; localAiEnabled: boolean; localOnline: Saved["online"]; localRules: Saved["rules"];
    }>({ enabled: false, localAiEnabled: false, localOnline: null, localRules: null });
    return { enabled, aiEnabled: localAiEnabled, online: localOnline, rules: localRules };
  }
  return chrome.storage.local.get<Saved>({ ...DEFAULTS });
}

export function save(values: Partial<Saved>): Promise<void> {
  if (LOCAL_DASHBOARD) {
    return chrome.storage.local.set({
      ...("enabled" in values && { enabled: values.enabled }),
      ...("aiEnabled" in values && { localAiEnabled: values.aiEnabled }),
      ...("online" in values && { localOnline: values.online }),
      ...("rules" in values && { localRules: values.rules }),
    });
  }
  return chrome.storage.local.set(values);
}

// Events that were not sent yet. storage.session is in memory only: it outlives the service
// worker, which Chrome stops after about 30 seconds, but is gone when the browser closes.

const queueKey = LOCAL_DASHBOARD ? "localUnsentEvents" : "unsentEvents";

export async function readUnsentEvents(): Promise<EventRequest[]> {
  const saved = await chrome.storage.session.get<Record<string, EventRequest[]>>({ [queueKey]: [] });
  return saved[queueKey] ?? [];
}

export function saveUnsentEvents(unsentEvents: EventRequest[]): Promise<void> {
  return chrome.storage.session.set({ [queueKey]: unsentEvents });
}

// The "protection is off" reminder in Instagram: shown, or not needed, until the browser closes.

export async function readOffReminderDone(): Promise<boolean> {
  const { offReminderDone } = await chrome.storage.session.get<{ offReminderDone: boolean }>({ offReminderDone: false });
  return offReminderDone;
}

export function saveOffReminderDone(): Promise<void> {
  return chrome.storage.session.set({ offReminderDone: true });
}
