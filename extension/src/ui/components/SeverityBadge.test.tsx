import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fixtureFor, type FixtureId } from "../../../playground/fixtures";
import { toBadgeViewModel } from "../contract/adapters";
import type { Language } from "../contract/types";
import { getMessages } from "../i18n/messages";
import type { BadgeViewModel } from "../viewModels";
import { SeverityBadge } from "./SeverityBadge";

function view(id: FixtureId, language: Language = "en"): BadgeViewModel {
  return toBadgeViewModel(fixtureFor(id, language))!;
}

/** The icon's path data identifies its shape (circle / triangle / octagon / heart). */
function shapeOf(button: HTMLElement): string {
  return [...button.querySelectorAll("svg path, svg circle")]
    .map((node) => node.getAttribute("d") ?? `circle r=${node.getAttribute("r")}`)
    .join("|");
}

describe("SeverityBadge: severity is not conveyed by color alone", () => {
  it.each(["en", "he"] as const)("each level has its own label, icon shape and aria-label (%s)", (language) => {
    const messages = getMessages(language);
    const seen = { labels: new Set<string>(), shapes: new Set<string>(), arias: new Set<string>() };

    for (const [id, severity] of [["low", "low"], ["medium", "medium"], ["high", "high"]] as const) {
      const { unmount } = render(<SeverityBadge view={view(id, language)} />);
      const button = screen.getByRole("button");
      // The same text as the chip of the draft warning.
      expect(button).toHaveTextContent(messages.severity[severity].chip);
      expect(button).toHaveAccessibleName(messages.severity[severity].badgeAria);
      seen.labels.add(button.textContent!);
      seen.shapes.add(shapeOf(button));
      seen.arias.add(button.getAttribute("aria-label")!);
      unmount();
    }
    expect(seen.labels.size).toBe(3);
    expect(seen.shapes.size).toBe(3);
    expect(seen.arias.size).toBe(3);
  });

  // The design's label with the severity, the same text as the chip of the draft warning.
  it("uses the design labels with the severity, like the draft warning", () => {
    const texts = (["low", "medium", "high"] as const).map((id) => {
      const { unmount } = render(<SeverityBadge view={view(id, "en")} />);
      const text = screen.getByRole("button").textContent;
      unmount();
      return text;
    });
    expect(texts).toEqual(["Heads-up · low", "Warning · medium", "Serious warning · high"]);
  });

  it("uses the exact design icons", () => {
    const expected: Record<string, string> = {
      low: "M12 11v5M12 8h.01",
      medium: "M12 3.5 2.5 20h19z|M12 10v4.5M12 17.2h.01",
      high: "M8 2.5h8l5.5 5.5v8L16 21.5H8L2.5 16V8z|M12 7.5v5M12 16h.01",
    };
    for (const id of ["low", "medium", "high"] as const) {
      const { unmount } = render(<SeverityBadge view={view(id)} />);
      const paths = [...screen.getByRole("button").querySelectorAll("path")].map((p) => p.getAttribute("d"));
      expect(paths.join("|")).toBe(expected[id]);
      unmount();
    }
  });

  it("icons are decorative and not focusable", () => {
    render(<SeverityBadge view={view("medium")} />);
    const svg = screen.getByRole("button").querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
  });
});

describe("SeverityBadge: self_harm support variant", () => {
  it.each(["en", "he"] as const)("is a separate heart badge with its own label (%s)", (language) => {
    const messages = getMessages(language);
    render(<SeverityBadge view={view("selfHarm", language)} />);
    const button = screen.getByRole("button");
    expect(button).toHaveTextContent(messages.support.badgeLabel);
    expect(button).toHaveAccessibleName(messages.support.badgeAria);
    expect(button).toHaveClass("badge--support");
    expect(shapeOf(button)).toBe("M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z");
  });

  it("never shows the red high-severity label", () => {
    render(<SeverityBadge view={view("selfHarm")} />);
    expect(screen.getByRole("button")).not.toHaveTextContent("Serious warning");
  });
});

describe("SeverityBadge: interaction and accessibility", () => {
  it("is a real button that opens a dialog and reports its expanded state", () => {
    const { rerender } = render(<SeverityBadge view={view("medium")} />);
    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveAttribute("aria-haspopup", "dialog");
    expect(button).toHaveAttribute("aria-expanded", "false");
    rerender(<SeverityBadge view={view("medium")} expanded controlsId="pop-1" />);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAttribute("aria-controls", "pop-1");
  });

  it("is reachable with Tab and activates with Enter and with Space", async () => {
    const user = userEvent.setup();
    const onActivate = vi.fn();
    render(<SeverityBadge view={view("high")} onActivate={onActivate} />);

    await user.tab();
    expect(screen.getByRole("button")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onActivate).toHaveBeenCalledTimes(1);
    await user.keyboard(" ");
    expect(onActivate).toHaveBeenCalledTimes(2);
  });

  it("activates on click", async () => {
    const onActivate = vi.fn();
    render(<SeverityBadge view={view("low")} onActivate={onActivate} />);
    await userEvent.click(screen.getByRole("button"));
    expect(onActivate).toHaveBeenCalledTimes(1);
  });

  it("keeps click, Enter and Space away from Instagram's own handlers, and from links", async () => {
    const user = userEvent.setup();
    const outerClick = vi.fn();
    const outerKey = vi.fn();
    const linkClick = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(
      <div onClick={outerClick} onKeyDown={outerKey} onKeyUp={outerKey}>
        <a href="https://example.test/" onClick={linkClick}>
          <SeverityBadge view={view("medium")} />
        </a>
      </div>,
    );
    await user.click(screen.getByRole("button"));
    screen.getByRole("button").focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");

    expect(outerClick).not.toHaveBeenCalled();
    expect(linkClick).not.toHaveBeenCalled();
    expect(outerKey).not.toHaveBeenCalled();
  });

  it("does not swallow Tab, so keyboard navigation continues past the badge", async () => {
    const user = userEvent.setup();
    const outerKey = vi.fn();
    render(
      <div onKeyDown={outerKey}>
        <SeverityBadge view={view("medium")} />
        <button type="button">next</button>
      </div>,
    );
    await user.tab();
    await user.tab();
    expect(screen.getByText("next")).toHaveFocus();
    expect(outerKey).toHaveBeenCalled();
  });
});

describe("SeverityBadge: the accessible name includes the visible label (WCAG 2.5.3)", () => {
  it.each(["en", "he"] as const)("for every variant (%s)", (language) => {
    for (const id of ["low", "medium", "high", "selfHarm"] as const) {
      const { unmount } = render(<SeverityBadge view={view(id, language)} />);
      const button = screen.getByRole("button");
      const visible = button.textContent!.trim().toLowerCase();
      const name = button.getAttribute("aria-label")!.toLowerCase();
      expect(name, `${id}/${language}: "${visible}" in "${name}"`).toContain(visible);
      unmount();
    }
  });

  it("a badge without a popup (support variant) does not announce one", () => {
    render(<SeverityBadge view={view("selfHarm")} hasPopup={false} />);
    const button = screen.getByRole("button");
    expect(button).not.toHaveAttribute("aria-haspopup");
    expect(button).not.toHaveAttribute("aria-expanded");
  });
});
