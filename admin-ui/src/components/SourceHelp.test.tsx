import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { LanguageProvider } from "../i18n/LanguageProvider";
import type { Language } from "../i18n/messages";
import { SourceHelp } from "./SourceHelp";

function show(language: Language = "he") {
  render(
    <LanguageProvider initial={language}>
      <SourceHelp />
      <button type="button">elsewhere</button>
    </LanguageProvider>,
  );
  return screen.getByRole("button", { name: language === "he" ? "מה פירוש כל מקור" : "What each source means" });
}

describe("SourceHelp", () => {
  it("is closed at first", () => {
    const button = show();
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("opens on hover and closes when the mouse leaves", async () => {
    const user = userEvent.setup();
    const button = show();
    await user.hover(button);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    await user.unhover(button);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("a click keeps it open, Esc closes it", async () => {
    const user = userEvent.setup();
    const button = show();
    await user.click(button);
    await user.unhover(button);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    expect(button).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("a second click, or a click elsewhere, closes it", async () => {
    const user = userEvent.setup();
    const button = show();
    await user.click(button);
    await user.click(button);
    await user.unhover(button);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    await user.click(button);
    await user.click(screen.getByRole("button", { name: "elsewhere" }));
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("keeps the label טיוטת הודעה and explains it is everything she wrote, without the text", async () => {
    const user = userEvent.setup();
    await user.click(show("he"));
    const tooltip = screen.getByRole("tooltip");
    expect(tooltip).toHaveTextContent("מאיפה הגיע הזיהוי");
    expect(tooltip).toHaveTextContent("טיוטת הודעה");
    expect(tooltip).toHaveTextContent("טקסט שהמשתמשת הקלידה בהודעה, בתגובה או בכיתוב של פוסט, לפני ששלחה");
    expect(tooltip).toHaveTextContent("בלי הטקסט");
    for (const label of ["פוסט", "תגובה", "הודעה נכנסת"]) expect(tooltip).toHaveTextContent(label);
  });

  it("speaks English too", async () => {
    const user = userEvent.setup();
    await user.click(show("en"));
    expect(screen.getByRole("tooltip")).toHaveTextContent("DM draft");
    expect(screen.getByRole("tooltip")).toHaveTextContent("before sending");
  });
});
