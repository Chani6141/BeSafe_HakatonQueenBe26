/** What happens when the popup opens and when a control is pressed. */
import { sendToBackground, type BackgroundMessage, type ExtensionStatus } from "../messages";
import { languageOf } from "./texts";
import { element, render, renderFixedTexts, showPrivacyScreen, type PopupState } from "./view";

type StatusMessage = Extract<BackgroundMessage, { type: "GET_STATUS" | "SET_ENABLED" | "SET_AI_ENABLED" | "REFRESH_RULES" }>;

export const STATUS_TIMEOUT_MS = 5_000;
/** Longer, because the service worker may wait for the server before it answers. */
export const ACTION_TIMEOUT_MS = 30_000;

/** Fails instead of waiting forever, so a control can always be used again. */
async function requestStatus(message: StatusMessage, timeoutMs: number): Promise<ExtensionStatus> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`No answer to ${message.type}`)), timeoutMs);
  });
  try {
    // Chrome answers undefined when the service worker does not handle the message.
    const status: ExtensionStatus | undefined = await Promise.race([sendToBackground(message), timeout]);
    if (!status) throw new Error(`Empty answer to ${message.type}`);
    return status;
  } finally {
    clearTimeout(timer);
  }
}

/** Disabling or hiding a button drops the keyboard focus. Put it back, unless the user moved on. */
function restoreFocus(id: string): void {
  const focused = document.activeElement;
  if (!focused || focused === document.body) element(id).focus();
}

export function startPopup(): Promise<void> {
  const language = languageOf(chrome.i18n.getUILanguage());
  let state: PopupState = { status: null, loading: true, switching: false, failed: false };

  function update(change: Partial<PopupState>): void {
    state = { ...state, ...change };
    render(state, language);
  }

  async function loadStatus(): Promise<void> {
    const status = await requestStatus({ type: "GET_STATUS" }, STATUS_TIMEOUT_MS).catch(() => null);
    update({ status, loading: false });
  }

  /** Nobody asked for this check, so a failure shows no error. The service worker tries again by itself. */
  async function checkRules(): Promise<void> {
    if (!state.status?.enabled) return;
    const status = await requestStatus({ type: "REFRESH_RULES" }, ACTION_TIMEOUT_MS).catch(() => null);
    if (status) update({ status });
  }

  /** Both switches work the same way. While one waits for an answer, both are disabled. */
  async function toggle(message: StatusMessage, switchId: string): Promise<void> {
    update({ switching: true, failed: false });
    try {
      const status = await requestStatus(message, ACTION_TIMEOUT_MS);
      update({ status });
    } catch {
      // Read the state again, because the switch may have worked anyway.
      await loadStatus();
      update({ failed: state.status !== null });
    }
    update({ switching: false });
    restoreFocus(state.status ? switchId : "retry");
  }

  async function toggleEnabled(): Promise<void> {
    if (!state.status) return;
    await toggle({ type: "SET_ENABLED", enabled: !state.status.enabled }, "enabled-switch");
  }

  async function toggleAi(): Promise<void> {
    if (!state.status?.enabled) return;
    await toggle({ type: "SET_AI_ENABLED", aiEnabled: !state.status.aiEnabled }, "ai-switch");
  }

  async function retry(): Promise<void> {
    update({ loading: true });
    await loadStatus();
    restoreFocus(state.status ? "enabled-switch" : "retry");
    void checkRules();
  }

  renderFixedTexts(language);
  render(state, language);
  element("enabled-switch").addEventListener("click", () => void toggleEnabled());
  element("ai-switch").addEventListener("click", () => void toggleAi());
  element("retry").addEventListener("click", () => void retry());
  element("open-privacy").addEventListener("click", () => showPrivacyScreen(true));
  element("close-privacy").addEventListener("click", () => showPrivacyScreen(false));
  // The saved state is shown at once, and the check for newer rules continues behind it.
  return loadStatus().then(() => void checkRules());
}
