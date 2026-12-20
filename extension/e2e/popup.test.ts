import type { Page } from "@playwright/test";
import { expect, test } from "./extension";

/** Presses Tab until the element has the focus, like a user without a mouse. */
async function tabTo(popup: Page, selector: string): Promise<void> {
  const target = popup.locator(selector);
  await expect(target).toBeVisible();
  await expect(target).toBeEnabled();
  for (let i = 0; i < 20; i++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await popup.keyboard.press("Tab");
  }
  throw new Error(`Tab never reached ${selector}`);
}

test.describe("in Hebrew", () => {
  test.use({ language: "he" });

  test("the popup is right to left", async ({ extension }) => {
    const popup = await extension.openPopup();
    await expect(popup.locator("#status")).toHaveText(/[א-ת]/);
    await expect(popup.locator("body")).toHaveCSS("direction", "rtl");
    await expect(popup.locator("html")).toHaveAttribute("lang", "he");
  });
});

test.describe("in English", () => {
  test.use({ language: "en-US" });

  test("the popup is left to right", async ({ extension }) => {
    const popup = await extension.openPopup();
    await expect(popup.locator("#status")).toHaveText(/^[^א-ת]+$/);
    await expect(popup.locator("body")).toHaveCSS("direction", "ltr");
    await expect(popup.locator("html")).toHaveAttribute("lang", "en");
  });
});

test("the popup works with the keyboard only", async ({ extension, server }) => {
  const popup = await extension.openPopup();
  const enabled = popup.locator("#enabled-switch");
  await expect(enabled).toHaveRole("switch");

  await tabTo(popup, "#enabled-switch");
  await popup.keyboard.press("Space");
  await expect(enabled).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => server.to("GET /rules").at(-1)?.status).toBe(200);

  const privacy = popup.locator("#privacy-screen");
  await expect(privacy).toBeHidden();
  await tabTo(popup, "#open-privacy");
  await popup.keyboard.press("Enter");
  await expect(privacy).toBeVisible();

  await tabTo(popup, "#close-privacy");
  await popup.keyboard.press("Enter");
  await expect(privacy).toBeHidden();
});
