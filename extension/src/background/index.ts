/**
 * The service worker (T12): the only part of the extension that talks to the server.
 *
 * Chrome stops it when it is idle and starts it again for the next event. So listeners must be
 * registered here at the top level, and anything that has to survive goes to chrome.storage.
 */
export {};
