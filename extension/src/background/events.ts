import type { EventRequest } from "@besafe/shared";
import { ApiError, type Api } from "./api";
import { readSaved, readUnsentEvents, saveUnsentEvents } from "./storage";

const MAX_UNSENT = 50;

/**
 * Sends match events one by one. An event stays in the unsent list until the server accepts it, so
 * when the server is down it waits for the next sendAll().
 */
export function createEventQueue(sendEvent: Api["sendEvent"]) {
  let sending: Promise<void> | null = null;
  let sendAgain = false;
  let lastChange: Promise<void> = Promise.resolve();

  // One change at a time: two changes at once would both start from the same old list.
  function changeList(change: (events: EventRequest[]) => EventRequest[]): Promise<void> {
    lastChange = lastChange
      .catch(() => {})
      .then(async () => saveUnsentEvents(change(await readUnsentEvents())));
    return lastChange;
  }

  async function sendWaiting(): Promise<void> {
    while ((await readSaved()).enabled) {
      const [event] = await readUnsentEvents();
      if (!event) return;
      try {
        await sendEvent(event);
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        if (error.canRetry) return;
        // The server will never accept this event: drop it, so it does not block the others.
      }
      await changeList((events) => events.filter((other) => other.eventId !== event.eventId));
    }
  }

  function sendAll(): Promise<void> {
    // An event that is added while the last one is being sent needs another round.
    sendAgain = true;
    sending ??= (async () => {
      while (sendAgain) {
        sendAgain = false;
        await sendWaiting();
      }
    })().finally(() => {
      sending = null;
    });
    return sending;
  }

  return {
    sendAll,
    async add(event: EventRequest): Promise<void> {
      await changeList((events) => [...events, event].slice(-MAX_UNSENT));
      await sendAll();
    },
    clear: () => changeList(() => []),
  };
}
