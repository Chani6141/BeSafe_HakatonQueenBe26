import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getMessages } from "../i18n/messages";
import { configureSupportResources } from "../support/supportResources";
import { SelfHarmCard, SelfHarmComposerCard } from "./SelfHarmCard";

const FAKE_SAHAR = "https://sahar.invalid/not-a-real-link";

afterEach(() => configureSupportResources());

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
    it("shows the supportive message and ERAN, without Report, rewrites or the row descriptions", () => {
      render(<SelfHarmComposerCard language={language} />);
      const region = screen.getByRole("region", { name: text.dialogLabel });
      const card = within(region);
      expect(card.getByText(text.draft.title)).toBeVisible();
      expect(card.getByText(text.draft.body)).toBeVisible();
      expect(card.getByRole("link", { name: text.eran.name })).toHaveAttribute("href", "tel:1201");
      expect(card.queryByRole("button", { name: messages.report.default })).not.toBeInTheDocument();
      expect(card.queryByRole("button", { name: messages.composer.copy })).not.toBeInTheDocument();
      expect(card.queryByText(text.eran.description)).not.toBeInTheDocument();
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
      expect(screen.getByRole("link", { name: text.eran.name })).toHaveFocus();
    });
  });

  describe("SAHAR (details not confirmed yet)", () => {
    it("is not shown by default, in either variant: no invented link", () => {
      const { unmount } = render(<SelfHarmCard language={language} variant="incoming" onClose={() => {}} />);
      expect(screen.queryByText(text.sahar.name)).not.toBeInTheDocument();
      unmount();
      render(<SelfHarmCard language={language} variant="draft" onClose={() => {}} />);
      expect(screen.queryByText(text.sahar.chatLabel)).not.toBeInTheDocument();
      // Every link of the card is ERAN's.
      screen.getAllByRole("link").forEach((link) => expect(link).toHaveAttribute("href", "tel:1201"));
    });

    it("appears with exactly the configured link once it is confirmed and configured", () => {
      configureSupportResources({ sahar: { href: FAKE_SAHAR } });
      const { unmount } = render(<SelfHarmCard language={language} variant="incoming" onClose={() => {}} />);
      const row = screen.getByRole("link", { name: new RegExp(text.sahar.description) });
      expect(row).toHaveAttribute("href", FAKE_SAHAR);
      expect(row).toHaveAttribute("target", "_blank");
      expect(row).toHaveAttribute("rel", expect.stringContaining("noopener"));
      unmount();
      render(<SelfHarmCard language={language} variant="draft" onClose={() => {}} />);
      expect(screen.getByRole("link", { name: text.sahar.chatLabel })).toHaveAttribute("href", FAKE_SAHAR);
    });
  });
});
