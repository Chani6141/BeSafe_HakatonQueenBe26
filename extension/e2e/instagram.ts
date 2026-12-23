/**
 * Instagram pages for the scanner tests. They are the T10 fixtures (test/fixtures), the HTML that
 * we measured on Instagram, with our own texts in them. Nothing here comes from the real site.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { EXTENSION_ROOT } from "./settings";

export type Fixture = "feed" | "post-popup" | "post-full-page" | "dm-thread";

/** Texts that match the rule in docs/mocks/rules.response.json ("idiot", "מטומטם", "מטומטמת"). */
export const HARMFUL = { en: "you are an idiot", he: "את מטומטמת" };

// Only so that a person watching the test sees a tidy page. The scanner never reads styles.
const STYLE = `<style>
  body { font: 15px/1.45 system-ui, "Segoe UI", sans-serif; color: #262626; max-width: 560px; margin: 24px auto; }
  body::before { content: "Test page, not the real Instagram"; display: block; margin-bottom: 16px; padding: 6px 10px;
    border-radius: 8px; background: #262626; color: #fff; font-size: 13px; }
  ul { list-style: none; padding: 0; } h1 { font-size: 16px; font-weight: 400; } h2, h3 { font-size: 14px; margin: 0; }
  [role="textbox"] { border: 1px solid #dbdbdb; border-radius: 22px; padding: 10px 16px; min-height: 22px; }
  [role="article"] { display: inline-block; background: #efefef; border-radius: 18px; padding: 6px 12px; margin: 4px 0; }
</style>`;

export interface PageOptions {
  /** The language of Instagram's interface. */
  language: "he" | "en";
  /** Text to replace in the fixture: [what is there, what to put instead]. */
  replace?: [string | RegExp, string][];
}

export function instagramPage(fixture: Fixture, { language, replace = [] }: PageOptions): string {
  let html = readFileSync(path.join(EXTENSION_ROOT, "test", "fixtures", `${fixture}.html`), "utf8");
  for (const [from, to] of replace) {
    if (!(typeof from === "string" ? html.includes(from) : from.test(html))) throw new Error(`Not in ${fixture}: ${from}`);
    html = html.replace(from, to);
  }
  const dir = language === "he" ? "rtl" : "ltr";
  return `<!doctype html><html lang="${language}" dir="${dir}"><head><meta charset="utf-8">${STYLE}</head><body>${html}</body></html>`;
}

/** The DM fixture has Hebrew labels. These are the same labels as English Instagram would have them. */
export const ENGLISH_DM_LABELS: [RegExp, string][] = [
  [/להוסיף רגש להודעה מאת/g, "React to message from"],
  [/להשיב להודעה מאת/g, "Reply to message from"],
  [/הצגת אפשרויות נוספות להודעה מאת/g, "See more options for message from"],
];

/** The draft in the fixture, replaced with an empty box. */
export const EMPTY_DRAFT: [RegExp, string] = [/<p dir="auto">.*?<\/p>/, '<p dir="auto"><br></p>'];

export const badges = (page: Page) => page.locator("[data-warnly-badge] warnly-ui");

/** Opens the explanation of the first badge, like a user who clicks it. */
export async function openBadge(page: Page, index = 0): Promise<void> {
  await badges(page).nth(index).locator("button").first().click();
}

/** A comment that loads while the user scrolls: a copy of the first one, with a new id and text. */
export async function addComment(page: Page, id: string, text: string): Promise<void> {
  await page.evaluate(
    ({ id, text }) => {
      const list = document.querySelector('a[href*="/c/"]')!.closest("ul")!;
      const copy = list.cloneNode(true) as Element;
      copy.querySelectorAll("[data-warnly-badge]").forEach((badge) => badge.remove());
      copy.querySelector('a[href*="/c/"]')!.setAttribute("href", `/p/DEMOPOST/c/${id}/`);
      copy.querySelector('li span[dir="auto"]')!.textContent = text;
      list.parentElement!.append(copy);
    },
    { id, text },
  );
}
