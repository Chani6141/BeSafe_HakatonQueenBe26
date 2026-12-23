import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fixtureFor, type FixtureId } from "../../../playground/fixtures";
import { toBadgeViewModel } from "../contract/adapters";
import type { Language } from "../contract/types";
import { getMessages } from "../i18n/messages";
import type { BadgeViewModel } from "../viewModels";
import { WarnlyBadge } from "./WarnlyBadge";

function view(id: FixtureId, language: Language = "en"): BadgeViewModel {
  return toBadgeViewModel(fixtureFor(id, language))!;
}
const badge = () => screen.getAllByRole("button", { name: /Warnly:|Warnly /i })[0];
const dialog = () => screen.getByRole("dialog");
async function open(v: BadgeViewModel) {
  render(<WarnlyBadge view={v} />);
  await userEvent.click(badge());
}

describe.each(["en", "he"] as const)("Show all (N) (%s)", (language) => {
  const messages = getMessages(language).popover;

  it("N is the TOTAL number of explanations (3), not the number of hidden ones (2)", async () => {
    await open(view("multi", language));
    expect(within(dialog()).getByRole("button", { name: messages.showAll(3) })).toBeInTheDocument();
  });

  it("is collapsed at first: only the primary explanation is visible", async () => {
    const input = fixtureFor("multi", language);
    await open(view("multi", language));
    const toggle = within(dialog()).getByRole("button", { name: messages.showAll(3) });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    const [first, second, third] = input.displayCategories.map((group) => group.explanations[0]);
    expect(within(dialog()).getByText(first)).toBeInTheDocument();
    expect(within(dialog()).queryByText(second)).toBeNull();
    expect(within(dialog()).queryByText(third)).toBeNull();
  });

  it("expands to the other explanations in the supplied order, and collapses again", async () => {
    const input = fixtureFor("multi", language);
    await open(view("multi", language));
    await userEvent.click(within(dialog()).getByRole("button", { name: messages.showAll(3) }));

    const toggle = within(dialog()).getByRole("button", { name: messages.showLess });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const [first, second, third] = input.displayCategories.map((group) => group.explanations[0]);
    const items = within(dialog()).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent(second);
    expect(items[1]).toHaveTextContent(third);
    // The primary one stays where it was, shown once.
    expect(within(dialog()).getAllByText(first)).toHaveLength(1);

    await userEvent.click(toggle);
    expect(within(dialog()).queryAllByRole("listitem")).toHaveLength(0);
    expect(within(dialog()).getByRole("button", { name: messages.showAll(3) })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("the toggle points at the list it controls", async () => {
    await open(view("multi", language));
    await userEvent.click(within(dialog()).getByRole("button", { name: messages.showAll(3) }));
    const toggle = within(dialog()).getByRole("button", { name: messages.showLess });
    expect(within(dialog()).getByRole("list")).toHaveAttribute("id", toggle.getAttribute("aria-controls")!);
  });
});

describe("Show all (N) behaviour", () => {
  it("is not shown for a single matched rule", async () => {
    await open(view("medium"));
    expect(within(dialog()).queryByRole("button", { name: /Show all/ })).toBeNull();
  });

  it("works from the keyboard and keeps focus on the toggle", async () => {
    const user = userEvent.setup();
    await open(view("multi"));
    const toggle = within(dialog()).getByRole("button", { name: "Show all (3)" });
    toggle.focus();
    await user.keyboard("{Enter}");
    expect(within(dialog()).getByRole("button", { name: "Show less" })).toHaveFocus();
    await user.keyboard(" ");
    expect(within(dialog()).getByRole("button", { name: "Show all (3)" })).toHaveFocus();
  });

  it("expanding does not close the dialog", async () => {
    await open(view("multi"));
    await userEvent.click(within(dialog()).getByRole("button", { name: "Show all (3)" }));
    expect(dialog()).toBeInTheDocument();
  });

  it.each([
    ["en", "Harassment and bullying · medium"],
    ["he", "הטרדה ובריונות · בינונית"],
  ] as const)("every other category shows its name and severity with the severity icon (%s)", async (language, meta) => {
    await open(view("multi", language));
    await userEvent.click(
      within(dialog()).getByRole("button", { name: getMessages(language).popover.showAll(3) }),
    );
    const first = within(dialog()).getAllByRole("listitem")[0];
    expect(first).toHaveTextContent(meta);
    expect(first.querySelector(".popover__rule-meta svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("several explanations of ONE category: Show all (3) opens all of them, none is lost", async () => {
    const input = fixtureFor("sameCategory", "en");
    await open(view("sameCategory"));
    // One category only, yet there are three explanations to reach.
    const toggle = within(dialog()).getByRole("button", { name: "Show all (3)" });
    expect(within(dialog()).getByText(input.explanations[0])).toBeInTheDocument();
    expect(within(dialog()).queryByText(input.explanations[1])).toBeNull();
    await userEvent.click(toggle);
    const items = within(dialog()).getAllByRole("listitem");
    expect(items).toHaveLength(1); // the same category: one group...
    expect(items[0]).toHaveTextContent(input.explanations[1]);
    expect(items[0]).toHaveTextContent(input.explanations[2]); // ...holding the other two
    expect(items[0].querySelector(".popover__rule-meta")).toBeNull(); // not repeating the header's category
  });

  it("the number of explanations shown always matches the count in the button", async () => {
    for (const id of ["multi", "sameCategory"] as const) {
      const { unmount } = render(<WarnlyBadge view={view(id)} />);
      await userEvent.click(badge());
      await userEvent.click(within(dialog()).getByRole("button", { name: "Show all (3)" }));
      // 1 shown above + the listed ones = N.
      const listed = within(dialog()).getAllByRole("listitem").flatMap((li) => li.querySelectorAll(".popover__rule-text").length);
      expect(1 + listed.reduce((a, b) => a + b, 0)).toBe(3);
      unmount();
    }
  });

  it("collapses again after the popover is closed and reopened", async () => {
    const user = userEvent.setup();
    render(<WarnlyBadge view={view("multi")} />);
    await user.click(badge());
    await user.click(within(dialog()).getByRole("button", { name: "Show all (3)" }));
    await user.keyboard("{Escape}");
    await user.click(badge());
    expect(within(dialog()).getByRole("button", { name: "Show all (3)" })).toBeInTheDocument();
  });
});

describe("Show all (N) inside the support card (self_harm priority)", () => {
  async function openSupport(id: FixtureId, language: Language = "en") {
    await open(view(id, language));
  }

  it("self_harm alone with one explanation: the existing support card, no extra row", async () => {
    await openSupport("selfHarm");
    expect(within(dialog()).getByRole("link", { name: /ERAN/ })).toBeInTheDocument();
    expect(within(dialog()).getByRole("link", { name: /SAHAR/ })).toBeInTheDocument();
    expect(within(dialog()).queryByRole("button", { name: /Show all/ })).toBeNull();
  });

  it("a mixed result shows ONE support card (never a second warning card)", async () => {
    await openSupport("mixedSelfHarm");
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(dialog()).toHaveClass("popover--support");
    expect(within(dialog()).queryByText("This message could really hurt")).toBeNull();
    expect(within(dialog()).getByRole("link", { name: /ERAN/ })).toBeInTheDocument();
  });

  it.each(["en", "he"] as const)("opens ALL explanations, the self_harm group's first (%s)", async (language) => {
    const messages = getMessages(language);
    const input = fixtureFor("mixedSelfHarm", language);
    await openSupport("mixedSelfHarm", language);
    // 2 self_harm + 1 threats + 1 harassment = 4. Nothing is hidden behind the support text.
    const toggle = within(dialog()).getByRole("button", { name: messages.popover.showAll(4) });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(within(dialog()).queryByText(input.displayCategories[0].explanations[0])).toBeNull();

    await userEvent.click(toggle);
    const items = within(dialog()).getAllByRole("listitem");
    expect(items).toHaveLength(3); // one per category, in the supplied order
    const [selfHarm, threats, harassment] = items;
    expect(selfHarm).toHaveTextContent(messages.categories.self_harm);
    expect(selfHarm).toHaveTextContent(input.displayCategories[0].explanations[0]);
    expect(selfHarm).toHaveTextContent(input.displayCategories[0].explanations[1]); // two in the same category
    expect(threats).toHaveTextContent(messages.categories.threats);
    expect(harassment).toHaveTextContent(messages.categories.harassment);
    // The count matches what is shown.
    expect(within(dialog()).getAllByRole("listitem").flatMap((li) => [...li.querySelectorAll(".popover__rule-text")])).toHaveLength(4);
  });

  it("each group shows ITS OWN severity, not the winning one (self_harm is low here)", async () => {
    await openSupport("mixedSelfHarm");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Show all (4)" }));
    const [selfHarm, threats] = within(dialog()).getAllByRole("listitem");
    expect(selfHarm).toHaveTextContent(`${getMessages("en").categories.self_harm} · low`);
    expect(threats).toHaveTextContent(`${getMessages("en").categories.threats} · high`);
  });

  it("sits below the support links and above Report; works by keyboard", async () => {
    const user = userEvent.setup();
    const onReport = vi.fn(async () => {});
    render(<WarnlyBadge view={view("mixedSelfHarm")} onReport={onReport} />);
    await user.click(badge());
    const toggle = within(dialog()).getByRole("button", { name: "Show all (4)" });
    const sahar = within(dialog()).getByRole("link", { name: /SAHAR/ });
    const report = within(dialog()).getByRole("button", { name: /Report/ });
    expect(sahar.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(toggle.compareDocumentPosition(report) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    toggle.focus();
    await user.keyboard("{Enter}");
    expect(within(dialog()).getByRole("button", { name: "Show less" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(within(dialog()).getByRole("button", { name: "Show all (4)" })).toHaveFocus();
  });

  it("reporting still works from the mixed support card", async () => {
    const onReport = vi.fn(async () => {});
    render(<WarnlyBadge view={view("mixedSelfHarm")} onReport={onReport} />);
    await userEvent.click(badge());
    await userEvent.click(within(dialog()).getByRole("button", { name: /Report/ }));
    expect(onReport).toHaveBeenCalledTimes(1);
  });
});
