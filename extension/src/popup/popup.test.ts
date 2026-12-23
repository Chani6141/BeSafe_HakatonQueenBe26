import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Language } from "@besafe/shared";
import type { BackgroundMessage, ExtensionStatus } from "../messages";
import { startPopup, STATUS_TIMEOUT_MS } from "./controller";
import popupHtml from "./popup.html?raw";
import { languageOf, lastUpdatedText, TEXTS } from "./texts";

const CHECKED_AT = new Date(2026, 11, 18, 14, 32).getTime();
const ON: ExtensionStatus = { enabled: true, online: true, rulesVersion: 17, rulesCheckedAt: CHECKED_AT };
const OFF: ExtensionStatus = { ...ON, enabled: false };
const OFFLINE: ExtensionStatus = { ...ON, online: false };

const sendMessage = vi.fn<(message: BackgroundMessage) => Promise<unknown>>();

const byId = (id: string) => document.getElementById(id) as HTMLButtonElement;
const never = () => new Promise<never>(() => {});

/** Lets every promise that is already settled run its callbacks. */
const settle = () => vi.advanceTimersByTimeAsync(0);

async function openPopup(firstAnswer: ExtensionStatus, language: Language = "en"): Promise<void> {
  vi.stubGlobal("chrome", { runtime: { sendMessage }, i18n: { getUILanguage: () => language } });
  sendMessage.mockResolvedValueOnce(firstAnswer);
  await startPopup();
}

async function press(id: string): Promise<void> {
  byId(id).focus();
  byId(id).click();
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  const page = new DOMParser().parseFromString(popupHtml, "text/html");
  document.body.replaceChildren(...page.body.children);
  sendMessage.mockReset();
  sendMessage.mockRejectedValue(new Error("Receiving end does not exist"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("language", () => {
  it.each([
    ["he", "he"],
    ["he-IL", "he"],
    ["iw", "he"],
    ["en-US", "en"],
    ["fr", "en"],
    ["hexx", "en"],
  ])("%s is shown in %s", (uiLanguage, language) => {
    expect(languageOf(uiLanguage)).toBe(language);
  });

  it.each([
    ["he", "rtl"],
    ["en", "ltr"],
  ] as const)("%s sets lang and dir, and names the icon buttons", async (language, dir) => {
    await openPopup(ON, language);
    expect(document.documentElement).toHaveAttribute("lang", language);
    expect(document.documentElement).toHaveAttribute("dir", dir);
    expect(byId("enabled-switch")).toHaveAccessibleName(TEXTS[language].switchLabel);
    expect(byId("close-privacy")).toHaveAccessibleName(TEXTS[language].back);
  });

  it("fills every text in the page", async () => {
    await openPopup(ON);
    for (const target of document.querySelectorAll("[data-text]")) expect(target).not.toBeEmptyDOMElement();
  });
});

describe.each(["he", "en"] as const)("states in %s", (language) => {
  const texts = TEXTS[language];

  it("on", async () => {
    await openPopup(ON, language);
    expect(byId("status")).toHaveTextContent(texts.statusOn);
    expect(byId("activity")).toHaveTextContent(texts.connected);
    expect(byId("enabled-switch")).toHaveAttribute("aria-checked", "true");
    expect(byId("enabled-switch")).toBeEnabled();
    expect(byId("offline-notice")).toHaveAttribute("hidden");
  });

  it("off, also when the server was not reachable", async () => {
    await openPopup({ ...OFF, online: false }, language);
    expect(byId("status")).toHaveTextContent(texts.statusOff);
    expect(byId("status-scope")).toHaveTextContent(texts.scopeOff);
    expect(byId("activity")).toHaveTextContent(texts.paused);
    expect(byId("enabled-switch")).toHaveAttribute("aria-checked", "false");
    expect(byId("enabled-switch")).toBeEnabled();
    expect(byId("offline-notice")).toHaveAttribute("hidden");
  });

  it("offline", async () => {
    await openPopup(OFFLINE, language);
    expect(byId("status")).toHaveTextContent(texts.statusOn);
    expect(byId("offline-notice")).not.toHaveAttribute("hidden");
    expect(byId("offline-notice")).toHaveTextContent(texts.offlineText);
    expect(byId("offline-notice")).not.toHaveTextContent(texts.offlineNoRules);
    expect(byId("activity")).not.toBeVisible();
    expect(byId("announcer")).toHaveTextContent(texts.offlineTitle);
  });

  it("offline without saved rules says that nothing is checked", async () => {
    await openPopup({ ...OFFLINE, rulesVersion: null, rulesCheckedAt: null }, language);
    expect(byId("offline-notice")).toHaveTextContent(texts.offlineNoRules);
    expect(byId("last-updated")).toHaveTextContent(texts.neverUpdated);
  });

  it("no request yet is not offline, and not connected", async () => {
    await openPopup({ ...ON, online: null }, language);
    expect(byId("offline-notice")).toHaveAttribute("hidden");
    expect(byId("activity-text").textContent).toBe(texts.checking);
  });

  it("on without rules does not claim to check", async () => {
    await openPopup({ ...ON, online: null, rulesVersion: null, rulesCheckedAt: null }, language);
    expect(byId("activity")).toHaveTextContent(texts.waitingForRules);
  });

  it("loading, then no answer, then retry", async () => {
    vi.stubGlobal("chrome", { runtime: { sendMessage }, i18n: { getUILanguage: () => language } });
    sendMessage.mockImplementationOnce(never);
    void startPopup();
    expect(byId("status")).toHaveTextContent(texts.loading);
    expect(byId("enabled-switch")).toBeDisabled();

    await vi.advanceTimersByTimeAsync(STATUS_TIMEOUT_MS);
    expect(byId("status")).toHaveTextContent(texts.statusUnknown);
    expect(byId("enabled-switch")).not.toBeVisible();

    sendMessage.mockResolvedValueOnce(ON);
    await press("retry");
    expect(byId("status")).toHaveTextContent(texts.statusOn);
    expect(byId("retry")).not.toBeVisible();
    expect(byId("enabled-switch")).toBeVisible();
    expect(byId("enabled-switch")).toBeEnabled();
  });
});

it("treats an empty answer as no answer", async () => {
  await openPopup(undefined as unknown as ExtensionStatus);
  expect(byId("status")).toHaveTextContent(TEXTS.en.statusUnknown);
  expect(byId("retry")).toBeVisible();
});

describe("the switch", () => {
  it.each([
    [ON, OFF],
    [OFF, ON],
  ])("asks for the other state and shows the answer (%#)", async (before, after) => {
    await openPopup(before);
    sendMessage.mockResolvedValueOnce(after);
    await press("enabled-switch");
    expect(sendMessage).toHaveBeenLastCalledWith({ type: "SET_ENABLED", enabled: after.enabled });
    expect(byId("enabled-switch")).toHaveAttribute("aria-checked", String(after.enabled));
    expect(byId("enabled-switch")).toBeEnabled();
    expect(byId("announcer")).toHaveTextContent(after.enabled ? TEXTS.en.statusOn : TEXTS.en.statusOff);
  });

  it("does not change before the service worker confirmed", async () => {
    await openPopup(ON);
    sendMessage.mockImplementationOnce(never);
    await press("enabled-switch");
    expect(byId("enabled-switch")).toHaveAttribute("aria-checked", "true");
    expect(byId("enabled-switch")).toBeDisabled();
  });

  it("after a failure shows the real state and works again", async () => {
    await openPopup(ON);
    sendMessage.mockRejectedValueOnce(new Error("port closed")).mockResolvedValueOnce(OFF);
    await press("enabled-switch");
    expect(byId("enabled-switch")).toHaveAttribute("aria-checked", "false");
    expect(byId("enabled-switch")).toBeEnabled();
    expect(byId("notice")).toHaveTextContent(TEXTS.en.actionFailed);
  });

  it("offers retry when the service worker is gone", async () => {
    await openPopup(ON);
    await press("enabled-switch");
    expect(byId("retry")).toBeVisible();
    expect(byId("retry")).toBeEnabled();
    expect(byId("notice")).not.toBeVisible();
  });
});

describe("the automatic check for newer rules", () => {
  it("runs when the popup opens, without a button, and shows the new time", async () => {
    let answer: (status: ExtensionStatus) => void = () => {};
    sendMessage.mockResolvedValueOnce(ON).mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    vi.stubGlobal("chrome", { runtime: { sendMessage }, i18n: { getUILanguage: () => "en" } });
    await startPopup();
    expect(sendMessage.mock.calls).toEqual([[{ type: "GET_STATUS" }], [{ type: "REFRESH_RULES" }]]);
    // The saved state is already there, and the switch can be used.
    expect(byId("last-updated").textContent).toBe(lastUpdatedText(CHECKED_AT, "en"));
    expect(byId("enabled-switch")).toBeEnabled();

    const later = CHECKED_AT + 60_000;
    answer({ ...ON, rulesCheckedAt: later });
    await settle();
    expect(byId("last-updated").textContent).toBe(lastUpdatedText(later, "en"));
  });

  it("does not run while protection is off", async () => {
    await openPopup(OFF);
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: "GET_STATUS" });
  });

  it("shows the yellow box when the server cannot be reached", async () => {
    sendMessage.mockResolvedValueOnce(ON).mockResolvedValueOnce(OFFLINE);
    vi.stubGlobal("chrome", { runtime: { sendMessage }, i18n: { getUILanguage: () => "en" } });
    await startPopup();
    await settle();
    expect(byId("offline-notice")).toBeVisible();
  });

  it("shows no error when the check itself fails", async () => {
    await openPopup(ON);
    await settle();
    expect(byId("status")).toHaveTextContent(TEXTS.en.statusOn);
    expect(byId("notice")).not.toBeVisible();
  });

  it("also runs after a retry that worked", async () => {
    await openPopup(undefined as unknown as ExtensionStatus);
    sendMessage.mockResolvedValueOnce(ON);
    await press("retry");
    expect(sendMessage).toHaveBeenLastCalledWith({ type: "REFRESH_RULES" });
  });
});

describe("last updated", () => {
  it("is written in the language of the popup", () => {
    expect(lastUpdatedText(CHECKED_AT, "en")).toMatch(/^Rules last updated: Dec 18, 2026, 2:32\sPM$/);
    expect(lastUpdatedText(CHECKED_AT, "he")).toMatch(/^הכללים עודכנו לאחרונה: 18 בדצמ׳ 2026, 14:32$/);
  });

  it("has a text for not yet", () => {
    expect(lastUpdatedText(null, "en")).toBe("Rules not updated yet");
    expect(lastUpdatedText(null, "he")).toBe("הכללים עוד לא עודכנו");
  });
});

describe("the privacy screen", () => {
  it("opens and closes, and the focus follows", async () => {
    await openPopup(ON);
    expect(byId("privacy-screen")).not.toBeVisible();

    await press("open-privacy");
    expect(byId("privacy-screen")).toBeVisible();
    expect(byId("main-screen")).not.toBeVisible();
    expect(byId("close-privacy")).toHaveFocus();

    await press("close-privacy");
    expect(byId("privacy-screen")).not.toBeVisible();
    expect(byId("main-screen")).toBeVisible();
    expect(byId("open-privacy")).toHaveFocus();
  });

  it("sends nothing", async () => {
    await openPopup(ON);
    sendMessage.mockClear();
    await press("open-privacy");
    await press("close-privacy");
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("names what is replaced in a report, and does not claim links or addresses", async () => {
    await openPopup(ON, "en");
    const text = byId("privacy-text").textContent;
    expect(text).toContain("Phone numbers, emails and @usernames are replaced");
    expect(text).toContain("at most 200 characters");
    expect(text).toContain("Matches and reports are kept for up to 30 days");
    expect(text).not.toMatch(/\blinks?\b|\baddress(es)?\b|\bURLs?\b/i);
  });

  it("says the same in Hebrew", async () => {
    await openPopup(ON, "he");
    const text = byId("privacy-text").textContent;
    expect(text).toContain("מספרי טלפון, כתובות מייל ו־@שמות משתמש מוחלפים");
    expect(text).toContain("עד 200 תווים");
    expect(text).toContain("סימונים ודיווחים נשמרים עד 30 יום");
    // "כתובות מייל" means emails. Any other address, or a link, would be a false claim.
    expect(text).not.toMatch(/קישור|לינק|כתובת|כתובות(?! מייל)/);
  });
});
