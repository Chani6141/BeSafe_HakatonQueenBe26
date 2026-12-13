import { fireEvent, render, screen, within } from "@testing-library/react";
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
const dialog = () => screen.queryByRole("dialog");

describe("ExplanationPopover content", () => {
  it.each(["en", "he"] as const)("shows category, severity and the primary explanation (%s)", async (language) => {
    const messages = getMessages(language);
    const input = fixtureFor("medium", language);
    render(<WarnlyBadge view={toBadgeViewModel(input)!} />);
    await userEvent.click(badge());

    const popup = within(dialog()!);
    expect(dialog()).toHaveAccessibleName(messages.popover.dialogLabel);
    expect(popup.getByText(messages.categories.harassment)).toBeInTheDocument();
    expect(popup.getByText(messages.popover.severityLine(messages.severity.medium.name))).toBeInTheDocument();
    expect(popup.getByText(messages.popover.heading)).toBeInTheDocument();
    expect(popup.getByText(input.explanations[0])).toBeInTheDocument();
    expect(popup.getByText(/Warnly/)).toBeInTheDocument(); // brand kept as in the design
    expect(popup.getByRole("button", { name: messages.popover.close })).toBeInTheDocument();
  });

  it("for several matched rules it shows only the highest-severity (first) explanation", async () => {
    const input = fixtureFor("multi", "en");
    render(<WarnlyBadge view={toBadgeViewModel(input)!} />);
    await userEvent.click(badge());

    const popup = within(dialog()!);
    expect(popup.getByText("Threats and violence")).toBeInTheDocument();
    expect(popup.getByText("Severity: high · the most severe rule")).toBeInTheDocument();
    expect(popup.getByText(input.explanations[0])).toBeInTheDocument();
    // The other rules' explanations are behind "Show all (N)" (see WarnlyBadge.showall.test).
    expect(popup.queryByText(input.explanations[1])).toBeNull();
    expect(popup.queryByText(input.explanations[2])).toBeNull();
  });

  it("does not add the 'most severe rule' note for a single rule", async () => {
    render(<WarnlyBadge view={view("high")} />);
    await userEvent.click(badge());
    expect(within(dialog()!).getByText("Severity: high")).toBeInTheDocument();
  });

  it("omits the 'why' section when the rule has no explanation", async () => {
    const input = { ...fixtureFor("medium", "en"), explanations: [] };
    render(<WarnlyBadge view={toBadgeViewModel(input)!} />);
    await userEvent.click(badge());
    expect(within(dialog()!).queryByText("Why was this flagged?")).toBeNull();
  });

  it("has no popover attribute where the browser has no popover API", async () => {
    render(<WarnlyBadge view={view("low")} />);
    await userEvent.click(badge());
    expect(dialog()).not.toHaveAttribute("popover");
  });

  it("is a non-modal popover shown in the top layer when the browser supports it", async () => {
    const showPopover = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "showPopover", { configurable: true, value: showPopover });
    try {
      render(<WarnlyBadge view={view("low")} />);
      await userEvent.click(badge());
      // jsdom hides [popover] elements that were never really shown, hence hidden: true.
      expect(screen.getByRole("dialog", { hidden: true })).toHaveAttribute("popover", "manual");
      expect(showPopover).toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
    }
  });
});

describe("opening", () => {
  it("is closed at first, and the badge says so", () => {
    render(<WarnlyBadge view={view("medium")} />);
    expect(dialog()).toBeNull();
    expect(badge()).toHaveAttribute("aria-expanded", "false");
  });

  it("opens on click and links the badge to the dialog", async () => {
    render(<WarnlyBadge view={view("medium")} />);
    await userEvent.click(badge());
    expect(dialog()).toBeInTheDocument();
    expect(badge()).toHaveAttribute("aria-expanded", "true");
    expect(badge()).toHaveAttribute("aria-controls", dialog()!.id);
  });

  it("opens on Enter and on Space", async () => {
    const user = userEvent.setup();
    for (const key of ["{Enter}", " "]) {
      const { unmount } = render(<WarnlyBadge view={view("medium")} />);
      await user.tab();
      await user.keyboard(key);
      expect(dialog(), `key ${JSON.stringify(key)}`).toBeInTheDocument();
      unmount();
    }
  });

  it("moves focus into the dialog when it opens", async () => {
    render(<WarnlyBadge view={view("medium")} />);
    await userEvent.click(badge());
    expect(dialog()).toHaveFocus();
  });

  it("a second click on the badge closes it again", async () => {
    render(<WarnlyBadge view={view("medium")} />);
    await userEvent.click(badge());
    await userEvent.click(badge());
    expect(dialog()).toBeNull();
    expect(badge()).toHaveAttribute("aria-expanded", "false");
    expect(badge()).toHaveFocus();
  });

  it("only one popover is open at a time", async () => {
    render(
      <>
        <WarnlyBadge view={view("low")} />
        <WarnlyBadge view={view("high")} />
      </>,
    );
    const [first, second] = screen.getAllByRole("button");
    await userEvent.click(first);
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    await userEvent.click(second);
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(first).toHaveAttribute("aria-expanded", "false");
    expect(second).toHaveAttribute("aria-expanded", "true");
  });
});

describe("closing and focus", () => {
  it("Escape closes it and returns focus to the badge", async () => {
    const user = userEvent.setup();
    render(<WarnlyBadge view={view("medium")} />);
    await user.click(badge());
    await user.keyboard("{Escape}");
    expect(dialog()).toBeNull();
    expect(badge()).toHaveFocus();
  });

  it("Escape also works when focus is on the badge, and does not reach Instagram", async () => {
    const user = userEvent.setup();
    const outerKey = vi.fn();
    render(
      <div onKeyDown={outerKey}>
        <WarnlyBadge view={view("medium")} />
      </div>,
    );
    await user.click(badge());
    await user.tab({ shift: true }); // dialog -> badge
    expect(badge()).toHaveFocus();
    expect(dialog()).toBeInTheDocument(); // moving to the badge keeps it open
    outerKey.mockClear();
    await user.keyboard("{Escape}");
    expect(dialog()).toBeNull();
    expect(outerKey.mock.calls.filter(([e]) => e.key === "Escape")).toHaveLength(0);
  });

  it("Escape inside the dialog does not reach Instagram's handlers", async () => {
    const user = userEvent.setup();
    const outerKey = vi.fn();
    render(
      <div onKeyDown={outerKey}>
        <WarnlyBadge view={view("medium")} />
      </div>,
    );
    await user.click(badge());
    outerKey.mockClear();
    await user.keyboard("{Escape}");
    expect(outerKey.mock.calls.filter(([e]) => e.key === "Escape")).toHaveLength(0);
  });

  it("the close button closes it and returns focus to the badge", async () => {
    render(<WarnlyBadge view={view("medium")} />);
    await userEvent.click(badge());
    await userEvent.click(within(dialog()!).getByRole("button", { name: "Close" }));
    expect(dialog()).toBeNull();
    expect(badge()).toHaveFocus();
  });

  it("the close button works from the keyboard", async () => {
    const user = userEvent.setup();
    render(<WarnlyBadge view={view("medium")} />);
    await user.click(badge());
    await user.tab(); // dialog -> close button
    expect(within(dialog()!).getByRole("button", { name: "Close" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(dialog()).toBeNull();
    expect(badge()).toHaveFocus();
  });

  it("a click outside closes it and does NOT steal focus from where the user clicked", async () => {
    render(
      <>
        <WarnlyBadge view={view("medium")} />
        <button type="button">elsewhere</button>
      </>,
    );
    await userEvent.click(badge());
    await userEvent.click(screen.getByText("elsewhere"));
    expect(dialog()).toBeNull();
    expect(screen.getByText("elsewhere")).toHaveFocus();
  });

  it("a pointer press on the page background closes it", async () => {
    render(<WarnlyBadge view={view("medium")} />);
    await userEvent.click(badge());
    fireEvent.pointerDown(document.body);
    expect(dialog()).toBeNull();
  });

  it("a click inside the dialog does not close it", async () => {
    render(<WarnlyBadge view={view("medium")} />);
    await userEvent.click(badge());
    await userEvent.click(within(dialog()!).getByText("Why was this flagged?"));
    expect(dialog()).toBeInTheDocument();
  });

  it("tabbing out of the dialog closes it without pulling focus back", async () => {
    const user = userEvent.setup();
    render(
      <>
        <WarnlyBadge view={view("medium")} />
        <button type="button">next</button>
      </>,
    );
    await user.click(badge());
    await user.tab(); // close button
    await user.tab(); // leaves the popover
    expect(dialog()).toBeNull();
    expect(screen.getByText("next")).toHaveFocus();
  });

  it("can be reopened after closing", async () => {
    const user = userEvent.setup();
    render(<WarnlyBadge view={view("medium")} />);
    await user.click(badge());
    await user.keyboard("{Escape}");
    await user.click(badge());
    expect(dialog()).toBeInTheDocument();
  });
});

describe("self_harm support variant (its support card is Stage 8)", () => {
  it("opens no popover and does not announce one", async () => {
    render(<WarnlyBadge view={view("selfHarm")} />);
    const support = screen.getByRole("button");
    expect(support).not.toHaveAttribute("aria-haspopup");
    expect(support).not.toHaveAttribute("aria-expanded");
    await userEvent.click(support);
    expect(dialog()).toBeNull();
  });
});

describe("keeping Instagram's page untouched", () => {
  it("clicks and keys that open or close the popover do not reach the host page", async () => {
    const user = userEvent.setup();
    const pageClick = vi.fn();
    const pageKey = vi.fn();
    render(
      <div onClick={pageClick} onKeyDown={pageKey}>
        <WarnlyBadge view={view("medium")} />
      </div>,
    );
    await user.click(badge());
    await user.keyboard("{Escape}");
    badge().focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(pageClick).not.toHaveBeenCalled();
    expect(pageKey).not.toHaveBeenCalled();
  });
});
