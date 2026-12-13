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

  it("N is the TOTAL number of matched rules (3), not the number of hidden ones (2)", async () => {
    await open(view("multi", language));
    expect(within(dialog()).getByRole("button", { name: messages.showAll(3) })).toBeInTheDocument();
  });

  it("is collapsed at first: only the primary explanation is visible", async () => {
    const input = fixtureFor("multi", language);
    await open(view("multi", language));
    const toggle = within(dialog()).getByRole("button", { name: messages.showAll(3) });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(within(dialog()).getByText(input.explanations[0])).toBeInTheDocument();
    expect(within(dialog()).queryByText(input.explanations[1])).toBeNull();
    expect(within(dialog()).queryByText(input.explanations[2])).toBeNull();
  });

  it("expands to the other explanations in the contract's severity order, and collapses again", async () => {
    const input = fixtureFor("multi", language);
    await open(view("multi", language));
    await userEvent.click(within(dialog()).getByRole("button", { name: messages.showAll(3) }));

    const toggle = within(dialog()).getByRole("button", { name: messages.showLess });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const items = within(dialog()).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([input.explanations[1], input.explanations[2]]);
    // The primary one stays where it was, shown once.
    expect(within(dialog()).getAllByText(input.explanations[0])).toHaveLength(1);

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

  it("rules without their own category/severity show just the explanation (adapter assumption)", async () => {
    await open(view("multi"));
    await userEvent.click(within(dialog()).getByRole("button", { name: "Show all (3)" }));
    const [first] = within(dialog()).getAllByRole("listitem");
    expect(first.querySelector(".popover__rule-meta")).toBeNull();
  });

  it.each([
    ["en", "Harassment and bullying · medium"],
    ["he", "הטרדה ובריונות · בינונית"],
  ] as const)("rules that DO have category and severity show them with the severity icon (%s)", async (language, meta) => {
    const base = view("multi", language);
    const withData: BadgeViewModel = {
      ...base,
      rules: [base.rules[0], { ...base.rules[1], category: "harassment", severity: "medium" }, base.rules[2]],
    };
    await open(withData);
    await userEvent.click(
      within(dialog()).getByRole("button", { name: getMessages(language).popover.showAll(3) }),
    );
    const first = within(dialog()).getAllByRole("listitem")[0];
    expect(first).toHaveTextContent(meta);
    expect(first.querySelector(".popover__rule-meta svg")).toHaveAttribute("aria-hidden", "true");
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
