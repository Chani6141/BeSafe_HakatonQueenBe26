import { vi } from "vitest";

/** The parts of `chrome` that the service worker uses, in memory. Like Chrome, storage keeps copies. */
export function createFakeChrome(tabs: { id?: number }[] = [{ id: 1 }]) {
  const alarms = new Map<string, { name: string; periodInMinutes?: number }>();
  const chrome = {
    storage: { local: createFakeStorage(), session: createFakeStorage() },
    alarms: {
      create: vi.fn(async (name: string, info: { periodInMinutes?: number }) => void alarms.set(name, { name, ...info })),
      clear: vi.fn(async (name: string) => alarms.delete(name)),
      get: vi.fn(async (name: string) => alarms.get(name)),
    },
    tabs: {
      query: vi.fn(async () => tabs),
      sendMessage: vi.fn(async (_tabId: number, _message: unknown): Promise<void> => {}),
    },
  };
  vi.stubGlobal("chrome", chrome);
  return chrome;
}

function createFakeStorage() {
  const values: Record<string, unknown> = {};
  return {
    get: vi.fn(async (defaults: Record<string, unknown>) => structuredClone({ ...defaults, ...values })),
    set: vi.fn(async (changes: Record<string, unknown>) => void Object.assign(values, structuredClone(changes))),
  };
}
