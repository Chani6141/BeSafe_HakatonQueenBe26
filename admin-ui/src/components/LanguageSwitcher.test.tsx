import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { LanguageProvider } from "../i18n/LanguageProvider";
import type { Language } from "../i18n/messages";
import { renderAppReady } from "../test/renderApp";
import { signInThroughUi } from "../test/signIn";
import { LanguageSwitcher } from "./LanguageSwitcher";

function renderSwitcher(initial: Language) {
  return render(
    <LanguageProvider initial={initial}>
      <LanguageSwitcher />
    </LanguageProvider>,
  );
}

describe("LanguageSwitcher", () => {
  it("switches with the mouse", async () => {
    const user = userEvent.setup();
    renderSwitcher("en");
    await user.click(screen.getByRole("button", { name: "עברית" }));
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    await user.click(screen.getByRole("button", { name: "English" }));
    expect(document.documentElement).toHaveAttribute("dir", "ltr");
  });

  it("is a labelled group with two options, each written in its own language", async () => {
    renderSwitcher("en");
    expect(screen.getByRole("group", { name: "Language" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "עברית" })).toHaveAttribute("lang", "he");
    expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("lang", "en");
  });

  it("marks the current language as pressed and the other one as not", async () => {
    renderSwitcher("he");
    expect(screen.getByRole("group", { name: "שפה" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "עברית" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "false");
  });

  it("does nothing when the active option is pressed again", async () => {
    const user = userEvent.setup();
    renderSwitcher("en");
    await user.click(screen.getByRole("button", { name: "English" }));
    expect(document.documentElement).toHaveAttribute("lang", "en");
    expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
  });

  it("switches with the keyboard (Tab to an option, then Enter or Space)", async () => {
    const user = userEvent.setup();
    renderSwitcher("en");
    await user.tab();
    await user.keyboard("{Enter}"); // first option = Hebrew
    expect(document.documentElement).toHaveAttribute("lang", "he");
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    expect(screen.getByRole("button", { name: "עברית" })).toHaveAttribute("aria-pressed", "true");

    await user.tab();
    await user.keyboard(" "); // second option = English, with the space bar
    expect(document.documentElement).toHaveAttribute("lang", "en");
    expect(document.documentElement).toHaveAttribute("dir", "ltr");
  });

  it("appears on the sign-in screen and on the dashboard", async () => {
    const user = userEvent.setup();
    await renderAppReady({ route: "/login" });
    expect(screen.getByRole("group", { name: "Language" })).toBeInTheDocument();
    await signInThroughUi(user);
    await screen.findByRole("heading", { level: 1, name: "Rules" });
    expect(screen.getByRole("group", { name: "Language" })).toBeInTheDocument();
  });
});
