import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getMessages } from "../i18n/messages";
import { ReportButton } from "./ReportButton";

describe.each(["en", "he"] as const)("ReportButton (%s)", (language) => {
  const messages = getMessages(language).report;

  it("idle: the primary 'Report to the Warnly team' button, enabled, with a flag", async () => {
    const onReport = vi.fn();
    render(<ReportButton status="idle" language={language} onReport={onReport} />);
    const button = screen.getByRole("button", { name: messages.default });
    expect(button).not.toHaveAttribute("aria-disabled");
    expect(button.querySelector("svg")).toBeInTheDocument();
    await userEvent.click(button);
    expect(onReport).toHaveBeenCalledTimes(1);
  });

  it("pending: 'Sending…', busy, and clicks do nothing", async () => {
    const onReport = vi.fn();
    render(<ReportButton status="pending" language={language} onReport={onReport} />);
    const button = screen.getByRole("button", { name: messages.pending });
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(button);
    expect(onReport).not.toHaveBeenCalled();
  });

  it("reported: 'You already reported this', and clicks do nothing", async () => {
    const onReport = vi.fn();
    render(<ReportButton status="reported" language={language} onReport={onReport} />);
    const button = screen.getByRole("button", { name: messages.alreadyReported });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toHaveAttribute("aria-busy");
    await userEvent.click(button);
    expect(onReport).not.toHaveBeenCalled();
  });
});

describe("ReportButton accessibility", () => {
  it("keeps keyboard focus while pending (aria-disabled, not disabled)", async () => {
    const { rerender } = render(<ReportButton status="idle" language="en" onReport={() => {}} />);
    const button = screen.getByRole("button");
    button.focus();
    rerender(<ReportButton status="pending" language="en" onReport={() => {}} />);
    expect(screen.getByRole("button")).toHaveFocus();
    expect(screen.getByRole("button")).not.toBeDisabled();
  });

  it("activates with Enter and Space when idle, once each", async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    render(<ReportButton status="idle" language="en" onReport={onReport} />);
    await user.tab();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(onReport).toHaveBeenCalledTimes(2);
  });
});
