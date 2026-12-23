// Isolated content script. Never pass cookies, rules or page data to the worker.
if (window.top === window && ["http://127.0.0.1:5188", "https://warnly.onrender.com"].includes(location.origin)) {
  let busy = false;
  document.addEventListener("warnly:check", async (event) => {
    const panel = event.target;
    if (busy || !(panel instanceof HTMLElement) || panel.id !== "warnly-connection") return;
    busy = true;
    try {
      const session = await fetch("/admin/session", { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3000) });
      if (session.status !== 204 || !panel.isConnected) return;
      const result = await chrome.runtime.sendMessage({ type: "CHECK_DASHBOARD_CONNECTION" });
      if (panel.isConnected && result) {
        panel.dispatchEvent(new CustomEvent("warnly:connection", { detail: JSON.stringify(result) }));
      }
    } catch {
      // A missing session or a reloaded extension must never be reported as connected.
    } finally {
      busy = false;
    }
  });
}
