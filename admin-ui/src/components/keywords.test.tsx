import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AdminRule } from "@besafe/shared";
import { describe, expect, it, vi } from "vitest";
import { createMockApiClient, type ApiClient } from "../api";
import { demoRules } from "../api/demoRules";
import { LanguageProvider } from "../i18n/LanguageProvider";
import type { Language } from "../i18n/messages";
import { renderApp } from "../test/renderApp";
import { Keywords } from "./Keywords";

const words = (prefix: string, count: number) => Array.from({ length: count }, (_, n) => `${prefix}${n + 1}`);

function show(he: string[], en: string[], language: Language = "en") {
  return render(
    <LanguageProvider initial={language}>
      <Keywords patterns={{ he, en }} />
    </LanguageProvider>,
  );
}
const toggles = () => screen.queryAllByRole("button");

describe("Keywords: how many are shown", () => {
  it.each([
    [0, 0],
    [1, 1],
    [2, 2],
    [3, 3],
  ])("%i keywords: all shown, no control", (count) => {
    show(words("מילה", count), words("word", count));
    expect(toggles()).toHaveLength(0);
    if (count > 0) {
      expect(screen.getByText(words("מילה", count).join(", "))).toBeInTheDocument();
      expect(screen.getByText(words("word", count).join(", "))).toBeInTheDocument();
    }
  });

  it("more than three: shows the first three and says how many are hidden", () => {
    show(words("מילה", 4), words("word", 10));
    expect(screen.getByText("מילה1, מילה2, מילה3")).toBeInTheDocument();
    expect(screen.getByText("word1, word2, word3")).toBeInTheDocument();
    expect(screen.queryByText(/word4/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show more (+1), Hebrew keywords" })).toHaveTextContent("Show more (+1)");
    expect(screen.getByRole("button", { name: "Show more (+7), English keywords" })).toHaveTextContent("Show more (+7)");
  });

  it("each language counts on its own: a control only for the language that has more than three", () => {
    show(words("מילה", 2), words("word", 5));
    expect(toggles()).toHaveLength(1);
    expect(screen.getByRole("button", { name: /English keywords/ })).toHaveTextContent("Show more (+2)");
    expect(screen.getByText("מילה1, מילה2")).toBeInTheDocument();
  });

  it("exactly four hides exactly one", () => {
    show([], words("word", 4));
    expect(screen.getByRole("button")).toHaveTextContent("Show more (+1)");
  });
});

describe("Keywords: expand and collapse", () => {
  it("shows every keyword when opened and folds back to three when closed", async () => {
    const user = userEvent.setup();
    const en = words("word", 8);
    show([], en);
    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("aria-expanded", "false");

    await user.click(button);
    expect(screen.getByText(en.join(", "))).toBeInTheDocument();
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveTextContent("Show less");
    expect(button).toHaveAccessibleName("Show less, English keywords");

    await user.click(button);
    expect(screen.getByText("word1, word2, word3")).toBeInTheDocument();
    expect(screen.queryByText(/word8/)).not.toBeInTheDocument();
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveTextContent("Show more (+5)");
  });

  it("the two languages open and close independently", async () => {
    const user = userEvent.setup();
    show(words("מילה", 6), words("word", 6));
    await user.click(screen.getByRole("button", { name: /English keywords/ }));
    expect(screen.getByText(words("word", 6).join(", "))).toBeInTheDocument();
    expect(screen.getByText("מילה1, מילה2, מילה3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Hebrew keywords/ })).toHaveAttribute("aria-expanded", "false");
  });

  it("the full list stays in the data: opening never needs more than what was given", async () => {
    const user = userEvent.setup();
    const patterns = { he: words("מילה", 7), en: words("word", 7) };
    const copy = structuredClone(patterns);
    render(
      <LanguageProvider initial="en">
        <Keywords patterns={patterns} />
      </LanguageProvider>,
    );
    await user.click(screen.getAllByRole("button")[0]!);
    expect(patterns).toEqual(copy);
  });
});

describe("Keywords: keyboard and accessibility", () => {
  it("the control is a real button: Tab reaches it, Enter and Space toggle it, aria-controls points at the list", async () => {
    const user = userEvent.setup();
    show([], words("word", 5));
    await user.tab();
    const button = screen.getByRole("button");
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("type", "button");
    await user.keyboard("{Enter}");
    expect(button).toHaveAttribute("aria-expanded", "true");
    await user.keyboard(" ");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(document.getElementById(button.getAttribute("aria-controls")!)).toHaveTextContent("word1, word2, word3");
    expect(button).toHaveFocus();
  });

  it("the accessible name begins with the visible text", () => {
    show([], words("word", 5));
    const button = screen.getByRole("button");
    expect(button.getAttribute("aria-label")!.startsWith(button.textContent!)).toBe(true);
  });
});

describe("Keywords: Hebrew and English text", () => {
  it("each run keeps its own language and direction, in an English page and in a Hebrew one", () => {
    for (const language of ["en", "he"] as const) {
      const view = show(words("מילה", 5), words("word", 5), language);
      expect(screen.getByText("מילה1, מילה2, מילה3")).toHaveAttribute("lang", "he");
      expect(screen.getByText("מילה1, מילה2, מילה3")).toHaveAttribute("dir", "rtl");
      expect(screen.getByText("word1, word2, word3")).toHaveAttribute("lang", "en");
      expect(screen.getByText("word1, word2, word3")).toHaveAttribute("dir", "ltr");
      view.unmount();
    }
  });

  it("the control speaks the page language, right to left in Hebrew", async () => {
    const user = userEvent.setup();
    show(words("מילה", 6), words("word", 4), "he");
    const hebrew = screen.getByRole("button", { name: "הצג עוד (+3), מילות מפתח בעברית" });
    const english = screen.getByRole("button", { name: "הצג עוד (+1), מילות מפתח באנגלית" });
    expect(hebrew).toHaveTextContent("הצג עוד (+3)");
    expect(hebrew).toHaveAttribute("dir", "rtl");
    expect(hebrew).toHaveAttribute("lang", "he");
    expect(english).toHaveAttribute("dir", "rtl");
    await user.click(hebrew);
    expect(hebrew).toHaveTextContent("הצג פחות");
    expect(hebrew).toHaveAccessibleName("הצג פחות, מילות מפתח בעברית");
  });

  it("the control in an English page is left to right", () => {
    show(words("מילה", 6), [], "en");
    expect(screen.getByRole("button")).toHaveAttribute("dir", "ltr");
  });
});

describe("Keywords: long keywords", () => {
  it("a very long keyword is kept whole in one run, which is allowed to break anywhere", () => {
    const long = "x".repeat(300);
    const hebrewLong = "ש".repeat(200);
    show([hebrewLong, "קצר", "עוד", "רביעי"], [long, "short", "more", "fourth"]);
    const run = screen.getByText(`${long}, short, more`);
    expect(run).toHaveClass("keywords__run");
    expect(screen.getByText(`${hebrewLong}, קצר, עוד`)).toHaveClass("keywords__run");
  });
});

// The rules list and the editor, with the real screens.
function rulesWith(rules: AdminRule[]) {
  const base = createMockApiClient({ latencyMs: 0, signedIn: true });
  const listRules = vi.fn(async () => ({ items: rules }));
  return { ...base, listRules } as unknown as ApiClient;
}
const rule = (n: number, he: string[], en: string[]): AdminRule => ({
  ...demoRules[0]!,
  ruleId: `rule_${String(n).padStart(2, "0")}`,
  patternsByLanguage: { he, en },
});

describe("Keywords inside the rules list", () => {
  it("opening one rule's keywords leaves the other rows alone", async () => {
    const user = userEvent.setup();
    renderApp({ route: "/rules", client: rulesWith([rule(1, [], words("a", 6)), rule(2, [], words("b", 6))]) });
    const first = (await screen.findByText("rule_01")).closest("tr")!;
    const second = screen.getByText("rule_02").closest("tr")!;
    await user.click(within(first).getByRole("button", { name: /Show more/ }));
    expect(within(first).getByText(words("a", 6).join(", "))).toBeInTheDocument();
    expect(within(second).getByText("b1, b2, b3")).toBeInTheDocument();
    expect(within(second).getByRole("button", { name: /Show more/ })).toHaveAttribute("aria-expanded", "false");
  });

  it("opened keywords do not leak to rows of another page, and a row that comes back is folded again", async () => {
    const user = userEvent.setup();
    const rules = Array.from({ length: 12 }, (_, i) => rule(i + 1, [], words(`k${i + 1}_`, 6)));
    renderApp({ route: "/rules", client: rulesWith(rules) });
    const row = (await screen.findByText("rule_01")).closest("tr")!;
    await user.click(within(row).getByRole("button", { name: /Show more/ }));
    expect(within(row).getByRole("button", { name: /Show less/ })).toHaveAttribute("aria-expanded", "true");

    // Another page has other rules (their own controls start folded) ...
    await user.click(screen.getByRole("button", { name: "Page 2" }));
    const other = (await screen.findByText("rule_11")).closest("tr")!;
    expect(within(other).getByRole("button", { name: /Show more/ })).toHaveAttribute("aria-expanded", "false");
    // ... and nothing opened on page 1 is open anywhere else.
    expect(screen.queryAllByRole("button", { name: /Show less/ })).toHaveLength(0);

    // Coming back, the rule is shown compact again.
    await user.click(screen.getByRole("button", { name: "Page 1" }));
    const back = (await screen.findByText("rule_01")).closest("tr")!;
    expect(within(back).getByRole("button", { name: /Show more/ })).toHaveAttribute("aria-expanded", "false");
  });

  it("a rule with short lists has no controls at all", async () => {
    renderApp({ route: "/rules", client: rulesWith([rule(1, ["א", "ב"], ["a", "b", "c"])]) });
    await screen.findByText("rule_01");
    expect(screen.queryByRole("button", { name: /Show (more|less)/ })).not.toBeInTheDocument();
  });

  it("a table with a long keyword does not get a horizontal scroll bar of its own", async () => {
    renderApp({ route: "/rules", client: rulesWith([rule(1, [], ["y".repeat(400), "b", "c", "d"])]) });
    const text = await screen.findByText(/^y{400}, b, c$/);
    expect(text.closest(".keywords")).not.toBeNull();
  });
});

describe("Keywords and the editor", () => {
  it("the editor still lists every keyword of the rule, whatever the list showed", async () => {
    const user = userEvent.setup();
    const he = words("מילה", 7);
    const en = words("word", 7);
    renderApp({ route: "/rules", client: rulesWith([rule(1, he, en)]) });
    const row = (await screen.findByText("rule_01")).closest("tr")!;
    expect(within(row).queryByText(/word7/)).not.toBeInTheDocument();
    await user.click(within(row).getByRole("link", { name: "Edit rule_01" }));
    await screen.findByRole("button", { name: "Cancel" });
    for (const keyword of [...he, ...en]) expect(screen.getByText(keyword)).toBeInTheDocument();
  });
});
