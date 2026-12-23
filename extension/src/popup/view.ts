/** Puts the state of the popup on the screen. Sends no messages. */
import type { Language } from "@besafe/shared";
import type { ExtensionStatus } from "../messages";
import { lastUpdatedText, TEXTS, type PopupTexts } from "./texts";

export interface PopupState {
  /** Null: the service worker has not answered (yet). */
  status: ExtensionStatus | null;
  loading: boolean;
  switching: boolean;
  /** The last press of the switch did not work. */
  failed: boolean;
}

type Screen = "loading" | "unknown" | "off" | "offline" | "waiting" | "on";

export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`The popup has no #${id}`);
  return found as T;
}

function setText(id: string, text: string): void {
  element(id).textContent = text;
}

function screenOf({ status, loading }: PopupState): Screen {
  if (!status) return loading ? "loading" : "unknown";
  if (!status.enabled) return "off";
  if (status.online === false) return "offline";
  return status.rulesVersion === null ? "waiting" : "on";
}

interface ScreenTexts {
  status: string;
  scope: string;
  activity: string;
}

function textsFor(screen: Screen, online: boolean, texts: PopupTexts): ScreenTexts {
  const on = { status: texts.statusOn, scope: texts.scopeOn };
  switch (screen) {
    case "loading":
      return { status: texts.loading, scope: "", activity: "" };
    case "unknown":
      return { status: texts.statusUnknown, scope: texts.scopeUnknown, activity: "" };
    case "off":
      return { status: texts.statusOff, scope: texts.scopeOff, activity: texts.paused };
    case "offline":
      return { ...on, activity: "" };
    case "waiting":
      return { ...on, activity: texts.waitingForRules };
    case "on":
      return { ...on, activity: online ? texts.connected : texts.checking };
  }
}

function offlineText(status: ExtensionStatus | null, texts: PopupTexts): string {
  const hasRules = status !== null && status.rulesVersion !== null;
  return hasRules ? texts.offlineText : `${texts.offlineText} ${texts.offlineNoRules}`;
}

function renderSwitch({ status, switching }: PopupState): void {
  const enabledSwitch = element<HTMLButtonElement>("enabled-switch");
  enabledSwitch.setAttribute("aria-checked", String(status?.enabled ?? false));
  enabledSwitch.disabled = status === null || switching;
}

/** The "Warnly AI" switch. While protection is off it is greyed, off and cannot be pressed. */
function renderAiSwitch({ status, switching }: PopupState, texts: PopupTexts): void {
  const available = status === null || status.enabled;
  const aiSwitch = element<HTMLButtonElement>("ai-switch");
  aiSwitch.setAttribute("aria-checked", String(status !== null && status.enabled && status.aiEnabled));
  aiSwitch.disabled = status === null || !status.enabled || switching;
  element("ai-card").dataset.available = String(available);
  setText("ai-subtitle", available ? texts.aiSubtitle : texts.aiUnavailable);
}

function renderLastUpdated({ status }: PopupState, language: Language): void {
  element("last-updated").hidden = status === null;
  setText("last-updated", status ? lastUpdatedText(status.rulesCheckedAt, language) : "");
}

/** Screen readers read this element again only when its text changes. */
function announce(parts: string[]): void {
  const text = parts.filter(Boolean).join(". ");
  if (element("announcer").textContent !== text) setText("announcer", text);
}

export function render(state: PopupState, language: Language): void {
  const texts = TEXTS[language];
  const screen = screenOf(state);
  const { status, scope, activity } = textsFor(screen, state.status?.online === true, texts);
  const isOffline = screen === "offline";
  const isUnknown = screen === "unknown";

  element("main-screen").dataset.state = screen;
  setText("status", status);
  setText("status-scope", scope);
  setText("activity-text", activity);
  element("activity").hidden = activity === "";
  element("offline-notice").hidden = !isOffline;
  setText("offline-text", offlineText(state.status, texts));
  // With an unknown state a switch would show something we do not know, so it is replaced by retry.
  element("enabled-switch").hidden = isUnknown;
  element("retry").hidden = !isUnknown;
  renderSwitch(state);
  renderAiSwitch(state, texts);
  renderLastUpdated(state, language);
  element("notice").hidden = !state.failed;
  announce([
    status,
    scope,
    isOffline ? texts.offlineTitle : activity,
    state.failed ? texts.actionFailed : "",
  ]);
}

function appendWithText(parent: HTMLElement, tag: "h2" | "p" | "li", text: string): void {
  const child = document.createElement(tag);
  child.textContent = text;
  parent.append(child);
}

function renderPrivacyText(texts: PopupTexts): void {
  const container = element("privacy-text");
  container.replaceChildren();
  for (const { title, body } of texts.privacySections) {
    appendWithText(container, "h2", title);
    appendWithText(container, "p", body);
  }
  const points = document.createElement("ul");
  for (const point of texts.privacyPoints) appendWithText(points, "li", point);
  container.append(points);
}

/** The parts that depend only on the language. */
export function renderFixedTexts(language: Language): void {
  const texts = TEXTS[language];
  document.documentElement.lang = language;
  document.documentElement.dir = language === "he" ? "rtl" : "ltr";
  for (const target of document.querySelectorAll<HTMLElement>("[data-text]")) {
    target.textContent = texts[target.dataset.text as "retry" | "offlineTitle" | "actionFailed" | "openPrivacy" | "privacyTitle" | "aiPrivacy"];
  }
  element("enabled-switch").setAttribute("aria-label", texts.switchLabel);
  element("ai-switch").setAttribute("aria-label", texts.aiSwitchLabel);
  element("close-privacy").setAttribute("aria-label", texts.back);
  renderPrivacyText(texts);
}

export function showPrivacyScreen(visible: boolean): void {
  element("main-screen").hidden = visible;
  element("privacy-screen").hidden = !visible;
  element(visible ? "close-privacy" : "open-privacy").focus();
}
