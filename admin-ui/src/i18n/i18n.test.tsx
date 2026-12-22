import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MOCK_PASSWORD } from "../api";
import { renderAppReady } from "../test/renderApp";
import { detectLanguage, directionOf, messages } from "./messages";
import { LanguageProvider } from "./LanguageProvider";
import { render } from "@testing-library/react";

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
});

describe("detectLanguage / directionOf", () => {
  it("maps Hebrew locales to he and everything else to en", async () => {
    expect(detectLanguage("he")).toBe("he");
    expect(detectLanguage("he-IL")).toBe("he");
    expect(detectLanguage("iw")).toBe("he");
    expect(detectLanguage("en-US")).toBe("en");
    expect(detectLanguage("fr")).toBe("en");
    expect(detectLanguage("")).toBe("en");
    expect(detectLanguage(undefined)).toBe("en");
  });

  it("is RTL only for Hebrew", async () => {
    expect(directionOf("he")).toBe("rtl");
    expect(directionOf("en")).toBe("ltr");
  });
});

describe("messages", () => {
  it("has the same keys in Hebrew and English", async () => {
    const keys = (value: unknown): string[] =>
      Object.entries(value as Record<string, unknown>).flatMap(([key, inner]) =>
        typeof inner === "object" && !Array.isArray(inner) ? keys(inner).map((k) => `${key}.${k}`) : [key],
      );
    expect(keys(messages.he)).toEqual(keys(messages.en));
  });
});

describe("language provider", () => {
  it("defaults to the browser language", async () => {
    vi.spyOn(navigator, "language", "get").mockReturnValue("he-IL");
    render(
      <LanguageProvider>
        <span>x</span>
      </LanguageProvider>,
    );
    expect(document.documentElement.lang).toBe("he");
    expect(document.documentElement.dir).toBe("rtl");
  });
});

describe("Hebrew sign-in (RTL)", () => {
  it("renders the Hebrew design copy with dir=rtl on the page and the screen", async () => {
    await renderAppReady({ route: "/login", language: "he" });
    expect(document.documentElement).toHaveAttribute("lang", "he");
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    expect(screen.getByRole("heading", { name: "כניסה לצוות" })).toBeInTheDocument();
    expect(screen.getByText("הזינו את הסיסמה המשותפת של צוות Warnly.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "כניסה" })).toBeInTheDocument();
    expect(screen.getByText("מזהים.")).toBeInTheDocument();
  });

  it("shows the wrong-password error in Hebrew, inline", async () => {
    const user = userEvent.setup();
    await renderAppReady({ route: "/login", language: "he" });
    await user.type(screen.getByLabelText("סיסמה", { selector: "input" }), "שגוי");
    await user.click(screen.getByRole("button", { name: "כניסה" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("הסיסמה לא נכונה. אפשר לנסות שוב.");
  });

  it("switches language on the login screen and keeps the typed password", async () => {
    const user = userEvent.setup();
    await renderAppReady({ route: "/login", language: "en" });
    await user.type(screen.getByLabelText("Password", { selector: "input" }), "keepme");
    await user.click(screen.getByRole("button", { name: "עברית" }));
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    expect(screen.getByRole("heading", { name: "כניסה לצוות" })).toBeInTheDocument();
    expect(screen.getByLabelText("סיסמה", { selector: "input" })).toHaveValue("keepme");
    await user.click(screen.getByRole("button", { name: "English" }));
    expect(document.documentElement).toHaveAttribute("dir", "ltr");
    expect(screen.getByRole("heading", { name: "Team sign-in" })).toBeInTheDocument();
  });

  it("offers the language switcher on the dashboard screen too, and keeps it after sign-in", async () => {
    const user = userEvent.setup();
    await renderAppReady({ route: "/login", language: "he" });
    await user.type(screen.getByLabelText("סיסמה", { selector: "input" }), MOCK_PASSWORD);
    await user.click(screen.getByRole("button", { name: "כניסה" }));
    expect(await screen.findByRole("heading", { name: "כללים" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "English" }));
    expect(screen.getByRole("heading", { name: "Rules" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "ltr");
  });
});
