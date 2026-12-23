/** The `test` of the extension tests: gives each test a clean fake server and a clean browser. */
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test as base, chromium, type BrowserContext, type Page } from "@playwright/test";
import type { BackgroundMessage, ResponseTo } from "../src/messages";
import { FakeServer, MARKER_PATH } from "./fakeServer";
import { BROWSER_CHANNEL, EXTENSION_DIST, SERVER_PORT, SERVER_URL } from "./settings";

export { expect } from "@playwright/test";

/** The extension in a running browser. */
export class Extension {
  private context?: BrowserContext;
  private id!: string;
  /** An extension page without our code. It sends messages in place of the content script. */
  private sender!: Page;

  constructor(
    private readonly profile: string,
    private readonly language: string,
    /** `npm run test:e2e:show` opens a window you can watch, and slows every action down. */
    private readonly show: { headless: boolean; slowMo?: number } = { headless: true },
  ) {}

  async open(): Promise<void> {
    this.context = await chromium.launchPersistentContext(this.profile, {
      channel: BROWSER_CHANNEL,
      // Linux Chromium also reads the process locale for chrome.i18n.getUILanguage().
      env: process.platform === "linux" ? { ...process.env, LANGUAGE: this.language } : undefined,
      headless: this.show.headless,
      slowMo: this.show.slowMo,
      viewport: { width: 1100, height: 760 },
      // For "Copy" in the DM warning.
      permissions: ["clipboard-read", "clipboard-write"],
      args: [
        `--disable-extensions-except=${EXTENSION_DIST}`,
        `--load-extension=${EXTENSION_DIST}`,
        `--lang=${this.language}`,
      ],
    });
    const worker = this.context.serviceWorkers()[0] ?? (await this.context.waitForEvent("serviceworker"));
    this.id = new URL(worker.url()).host;
    this.sender = await this.openPage("manifest.json");
  }

  async close(): Promise<void> {
    await this.context?.close();
  }

  /** Closes the browser and opens it again with the same profile. */
  async reopen(): Promise<void> {
    await this.close();
    await this.open();
  }

  /**
   * Opens an Instagram address, but the page comes from `html` and not from Instagram. Chrome
   * still sees instagram.com, so it runs the scanner in it, exactly like on the real site.
   */
  async openInstagram(path: string, html: string): Promise<Page> {
    if (!this.context) throw new Error("The browser is not open");
    const page = await this.context.newPage();
    await page.route("https://www.instagram.com/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html }),
    );
    await page.goto(`https://www.instagram.com${path}`);
    return page;
  }

  /** The popup's page, in a tab. Playwright cannot press the icon in the browser's toolbar. */
  openPopup(): Promise<Page> {
    return this.openPage("popup/popup.html");
  }

  /** Sends a message to the service worker, and returns its answer. */
  send<M extends BackgroundMessage>(message: M): Promise<ResponseTo<M["type"]>> {
    return this.sender.evaluate((m) => chrome.runtime.sendMessage(m), message as BackgroundMessage);
  }

  alarms(): Promise<chrome.alarms.Alarm[]> {
    return this.sender.evaluate(() => chrome.alarms.getAll());
  }

  /** Makes the alarm ring now instead of in a few minutes. */
  async ring(alarm: chrome.alarms.Alarm): Promise<void> {
    await this.sender.evaluate((name) => chrome.alarms.create(name, { when: Date.now() }), alarm.name);
  }

  /**
   * Call this before checking that a request was NOT sent. It sends one more request the same
   * way and waits for its answer, so anything the extension sent before has arrived too.
   */
  async waitForSentRequests(): Promise<void> {
    await this.sender.evaluate(async (url) => {
      await fetch(url, { cache: "no-store" });
    }, SERVER_URL + MARKER_PATH);
  }

  private async openPage(file: string): Promise<Page> {
    if (!this.context) throw new Error("The browser is not open");
    const page = await this.context.newPage();
    await page.goto(`chrome-extension://${this.id}/${file}`);
    return page;
  }
}

export const test = base.extend<{ language: string; server: FakeServer; extension: Extension }>({
  /** Change it with `test.use({ language: "he" })`. */
  language: ["en-US", { option: true }],

  // Playwright would force en-US on every page, also when the browser itself runs in Hebrew.
  locale: async ({}, use) => use(undefined),

  server: async ({}, use) => {
    const server = new FakeServer();
    await server.start(SERVER_PORT);
    try {
      await use(server);
    } finally {
      await server.stop();
    }
  },

  // Depends on the server so that it already listens when the browser opens.
  extension: async ({ language, server: _server, headless, launchOptions }, use) => {
    const profile = await mkdtemp(path.join(os.tmpdir(), "warnly-e2e-"));
    const extension = new Extension(profile, language, { headless, slowMo: launchOptions.slowMo });
    try {
      await extension.open();
      await use(extension);
    } finally {
      await extension.close();
      // Windows can keep files locked for a moment after the browser closed.
      await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  },
});
