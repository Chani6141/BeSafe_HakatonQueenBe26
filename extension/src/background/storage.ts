import type { EventRequest, Rule } from "@besafe/shared";

export interface SavedRules {
  rulesVersion: number;
  items: Rule[];
  /** When the server last confirmed this copy, in ms since 1970. */
  checkedAt: number;
}

/** Kept on the computer, also after the browser closes. */
interface Saved {
  enabled: boolean;
  online: boolean | null;
  rules: SavedRules | null;
}

// Off until the user turns the extension on.
const DEFAULTS: Saved = { enabled: false, online: null, rules: null };

export function readSaved(): Promise<Saved> {
  return chrome.storage.local.get<Saved>({ ...DEFAULTS });
}

export function save(values: Partial<Saved>): Promise<void> {
  return chrome.storage.local.set(values);
}

// Events that were not sent yet. storage.session is in memory only: it outlives the service
// worker, which Chrome stops after about 30 seconds, but is gone when the browser closes.

export async function readUnsentEvents(): Promise<EventRequest[]> {
  const { unsentEvents } = await chrome.storage.session.get<{ unsentEvents: EventRequest[] }>({ unsentEvents: [] });
  return unsentEvents;
}

export function saveUnsentEvents(unsentEvents: EventRequest[]): Promise<void> {
  return chrome.storage.session.set({ unsentEvents });
}

// The "protection is off" reminder in Instagram: shown, or not needed, until the browser closes.

export async function readOffReminderDone(): Promise<boolean> {
  const { offReminderDone } = await chrome.storage.session.get<{ offReminderDone: boolean }>({ offReminderDone: false });
  return offReminderDone;
}

export function saveOffReminderDone(): Promise<void> {
  return chrome.storage.session.set({ offReminderDone: true });
}
