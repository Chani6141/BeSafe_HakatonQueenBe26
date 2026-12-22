import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getMessages } from "../i18n/messages";
import { SelfHarmCard, SelfHarmComposerCard } from "./SelfHarmCard";

const SAHAR = "https://sahar.org.il/help/";

describe.each(["en", "he"] as const)("SelfHarmCard (%s)", (language) => {
  const text = getMessages(language).support;
  const messages = getMessages(language);

  describe("incoming (someone else's text)", () => {
    const report = { status: "idle" as const, onReport: vi.fn() };

    it("shows the gentle message, ERAN as a 1201 phone link, and the Report button", () => {
      render(<SelfHarmCard language={language} variant="incoming" onClose={() => {}} report={report} />);
      expect(screen.getByText(text.incoming.title)).toBeVisible();
      expect(screen.getByText(text.incoming.body)).toBeVisible();
      const eran = screen.getByRole("link", { name: new RegExp(text.eran.description) });
      expect(eran).toHaveAttribute("href", "tel:1201");
      expect(eran).toHaveTextContent(text.eran.name);
      expect(screen.getByRole("button", { name: messages.report.default })).toBeVisible();
    });

    it("has no Report button when there is nothing to report with", () => {
      render(<SelfHarmCard language={language} variant="incoming" onClose={() => {}} />);
      expect(screen.queryByRole("button", { name: messages.report.default })).not.toBeInTheDocument();
    });

    it("never offers rewrites, Copy, a category or a severity", () => {
      render(<SelfHarmCard language={language} variant="incoming" onClose={() => {}} report={report} />);
      expect(screen.queryByRole("button", { name: messages.composer.copy })).not.toBeInTheDocument();
      expect(screen.queryByText(messages.composer.otherWays)).not.toBeInTheDocument();
      expect(screen.queryByText(messages.categories.self_harm)).not.toBeInTheDocument();
      expect(screen.queryByText(messages.severity.high.name)).not.toBeInTheDocument();
    });

    it("the X calls onClose, and has an accessible name", async () => {
      const onClose = vi.fn();
      render(<SelfHarmCard language={language} variant="incoming" onClose={onClose} />);
      await userEvent.click(screen.getByRole("button", { name: text.close }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("decorative icons are hidden from assistive technology", () => {
      const { container } = render(<SelfHarmCard language={language} variant="incoming" onClose={() => {}} />);
      const svgs = container.querySelectorAll("svg");
      expect(svgs.length).toBeGreaterThan(0);
      svgs.forEach((svg) => expect(svg).toHaveAttribute("aria-hidden", "true"));
    });
  });

  describe("draft (the person's own DM)", () => {
    it("shows the supportive message and the help list, without Report or rewrites", () => {
      render(<SelfHarmComposerCard language={language} />);
      const region = screen.getByRole("region", { name: text.dialogLabel });
      const card = within(region);
      expect(card.getByText(text.draft.title)).toBeVisible();
      expect(card.getByText(text.draft.body)).toBeVisible();
      expect(card.getByRole("link", { name: new RegExp(text.eran.description) })).toHaveAttribute("href", "tel:1201");
      expect(card.getByText(text.adult.name)).toBeVisible();
      expect(card.getByText(text.adult.description)).toBeVisible();
      expect(card.queryByRole("button", { name: messages.report.default })).not.toBeInTheDocument();
      expect(card.queryByRole("button", { name: messages.composer.copy })).not.toBeInTheDocument();
    });

    it("the X calls onDismiss", async () => {
      const onDismiss = vi.fn();
      render(<SelfHarmComposerCard language={language} onDismiss={onDismiss} />);
      await userEvent.click(screen.getByRole("button", { name: text.close }));
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it("never takes focus when it appears (the person is typing)", () => {
      const input = document.createElement("input");
      document.body.append(input);
      input.focus();
      render(<SelfHarmComposerCard language={language} />);
      expect(document.activeElement).toBe(input);
      input.remove();
    });

    it("is reachable and operable with the keyboard: X, then the ERAN link", async () => {
      const user = userEvent.setup();
      render(<SelfHarmComposerCard language={language} />);
      await user.tab();
      expect(screen.getByRole("button", { name: text.close })).toHaveFocus();
      await user.tab();
      expect(screen.getByRole("link", { name: new RegExp(text.eran.description) })).toHaveFocus();
    });
  });

  describe("SAHAR, always shown next to ERAN", () => {
    it.each(["incoming", "draft"] as const)("%s: a row with the official link, opened in a new tab, after ERAN", (variant) => {
      render(<SelfHarmCard language={language} variant={variant} onClose={() => {}} />);
      const row = screen.getByRole("link", { name: new RegExp(text.sahar.description) });
      expect(row).toHaveTextContent(text.sahar.name);
      expect(row).toHaveTextContent(text.sahar.action);
      expect(row).toHaveAttribute("href", SAHAR);
      expect(row).toHaveAttribute("target", "_blank");
      expect(row).toHaveAttribute("rel", "noopener noreferrer");
      const links = screen.getAllByRole("link");
      expect(links.map((link) => link.getAttribute("href"))).toEqual(["tel:1201", SAHAR, "tel:101"]);
    });

    it("only the phone numbers dial; no other link leaves the page without a new tab", () => {
      render(<SelfHarmCard language={language} variant="incoming" onClose={() => {}} />);
      for (const link of screen.getAllByRole("link")) {
        if (!link.getAttribute("href")!.startsWith("tel:")) expect(link).toHaveAttribute("target", "_blank");
      }
    });

    it("the adult row is advice, not a link; the emergency line dials 101", () => {
      render(<SelfHarmCard language={language} variant="draft" onClose={() => {}} />);
      expect(screen.getByText(text.adult.name).closest("a")).toBeNull();
      expect(screen.getByRole("link", { name: text.emergency })).toHaveAttribute("href", "tel:101");
    });
  });
});
