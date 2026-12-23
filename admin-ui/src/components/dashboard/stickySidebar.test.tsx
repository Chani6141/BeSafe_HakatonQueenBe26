import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderApp } from "../../test/renderApp";

// jsdom does no layout, so these tests check what the sidebar contains on every protected page and that
// the stylesheet makes it sticky. Whether it really stays in view while scrolling is checked in a real
// browser (see the Phase 5 report), not here.
describe("the sidebar on every protected page", () => {
  it.each([
    ["Rules", "/rules"],
    ["the rule editor", "/rules/rule_12"],
    ["Reports", "/reports"],
    ["Statistics", "/statistics"],
  ])("%s has the logo, the three links, the language switcher and Sign out in one navigation", async (_name, route) => {
    renderApp({ route, mock: { signedIn: true } });
    const nav = await screen.findByRole("navigation", { name: "Main navigation" });
    expect(within(nav).getByText("Warnly")).toBeInTheDocument();
    for (const link of ["Rules", "Reports", "Statistics"]) expect(within(nav).getByRole("link", { name: link })).toBeInTheDocument();
    expect(within(nav).getByRole("group", { name: "Language" })).toBeInTheDocument();
    expect(within(nav).getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });

  it("is the same in Hebrew, and is the first thing in the layout so Tab reaches it first", async () => {
    renderApp({ route: "/reports", language: "he", mock: { signedIn: true } });
    const nav = await screen.findByRole("navigation", { name: "ניווט ראשי" });
    expect(within(nav).getByRole("button", { name: "יציאה" })).toBeInTheDocument();
    expect(nav.nextElementSibling?.tagName).toBe("MAIN");
  });

  it("the sign-in page has no sidebar", async () => {
    renderApp({ route: "/login" });
    await screen.findByRole("heading", { name: "Team sign-in" });
    expect(screen.queryByRole("navigation", { name: "Main navigation" })).not.toBeInTheDocument();
  });
});

describe("the sidebar stylesheet", () => {
  const css = readFileSync(resolve(__dirname, "DashboardLayout.css"), "utf8");
  const wide = css.slice(css.indexOf("@media (min-width: 820px)"));

  it("makes the sidebar sticky and window-high, scrolling inside itself, only on wide windows", () => {
    expect(wide).toMatch(/\.dash__nav\s*\{[^}]*position:\s*sticky/);
    expect(wide).toMatch(/top:\s*0/);
    expect(wide).toMatch(/height:\s*100dvh/);
    expect(wide).toMatch(/overflow-y:\s*auto/);
    expect(wide).toMatch(/align-self:\s*flex-start/);
    // The default rules (narrow windows) stay in the flow.
    const base = css.slice(0, css.indexOf("@media (min-width: 820px)"));
    expect(base).not.toMatch(/position:\s*sticky/);
  });
});
