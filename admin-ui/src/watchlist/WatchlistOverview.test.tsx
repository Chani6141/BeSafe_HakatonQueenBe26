import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { demoWatchlistEntries } from "../api/demoWatchlist";
import { LanguageProvider } from "../i18n/LanguageProvider";
import type { Language } from "../i18n/messages";
import { WatchlistOverview } from "./WatchlistOverview";
import type { WatchlistEntry } from "./types";

const entry = (i: number, incidentCount: number, riskLevel: WatchlistEntry["riskLevel"]): WatchlistEntry => ({
  ...demoWatchlistEntries[0]!,
  id: `e${i}`,
  username: `user_${i}`,
  incidentCount,
  riskLevel,
});
// 5 accounts: incidents 1,2,4,5,10 (sum 22); risks s,s,h,c,c
const data = [entry(1, 1, "suspected"), entry(2, 2, "suspected"), entry(3, 4, "high_risk"), entry(4, 5, "critical"), entry(5, 10, "critical")];

function show(language: Language, entries = data, complete = true) {
  return render(
    <LanguageProvider initial={language}>
      <WatchlistOverview entries={entries} complete={complete} />
    </LanguageProvider>,
  );
}
const kpi = (id: string) => document.querySelector(`[data-kpi="${id}"] .overview-kpi__value`)!.textContent;

describe("WatchlistOverview", () => {
  it("renders the four KPIs from entries", () => {
    show("en");
    expect(kpi("flagged")).toBe("5");
    expect(kpi("incidents")).toBe("22");
    expect(kpi("repeat")).toBe("4");
    expect(kpi("critical")).toBe("2");
    expect(screen.getByRole("heading", { name: "Flagged accounts" })).toBeInTheDocument();
  });
  it("renders legend counts and percentages", () => {
    show("en");
    const row = (r: string) => document.querySelector(`[data-risk="${r}"]`) as HTMLElement;
    expect(row("suspected").textContent).toContain("2");
    expect(within(row("suspected")).getByText("40%")).toBeInTheDocument();
    expect(within(row("high_risk")).getByText("20%")).toBeInTheDocument();
    expect(within(row("critical")).getByText("40%")).toBeInTheDocument();
    expect(document.querySelectorAll("circle[data-segment]")).toHaveLength(3);
  });
  it("zero segments show 0 and no arc", () => {
    show("en", [entry(1, 3, "critical")]);
    expect(within(document.querySelector('[data-risk="suspected"]') as HTMLElement).getByText("0")).toBeInTheDocument();
    expect(document.querySelectorAll("circle[data-segment]")).toHaveLength(1);
  });
  it("renders bucket counts with proportional heights", () => {
    show("en");
    const bucket = (b: string) => document.querySelector(`[data-bucket="${b}"]`) as HTMLElement;
    expect(within(bucket("one")).getByText("1")).toBeInTheDocument();
    expect(within(bucket("few")).getByText("2")).toBeInTheDocument();
    expect((bucket("few").querySelector(".overview-bars__fill") as HTMLElement).style.height).toBe("100%");
    expect((bucket("one").querySelector(".overview-bars__fill") as HTMLElement).style.height).toBe("50%");
  });
  it("gives each chart a text alternative", () => {
    show("en");
    const imgs = screen.getAllByRole("img");
    expect(imgs).toHaveLength(2);
    expect(imgs[0]!.getAttribute("aria-label")).toBe("Accounts by AI risk level: Suspected 2 (40%), High risk 1 (20%), Critical 2 (40%)");
    expect(imgs[1]!.getAttribute("aria-label")).toContain("2–4 incidents 2");
  });
  it("marks partial data on the Overview itself", () => {
    const { container } = show("en", data, false);
    expect(kpi("flagged")).toBe("≥5");
    expect(container.querySelector('[data-partial="true"]')).not.toBeNull();
  });
  it("does not mark complete data as partial", () => {
    const { container } = show("en");
    expect(container.querySelector("[data-partial]")).toBeNull();
    expect(kpi("flagged")).toBe("5");
  });
  it("renders Hebrew strings and Hebrew number formatting", () => {
    const big = Array.from({ length: 1200 }, (_, i) => entry(i, 1, "suspected"));
    show("he", big);
    expect(screen.getByRole("heading", { name: "חשבונות מסומנים" })).toBeInTheDocument();
    expect(kpi("flagged")).toBe("1,200");
    expect(screen.getAllByRole("img")[0]!.getAttribute("aria-label")).toContain("חשבונות");
  });
  it("renders no links and no profile wording", () => {
    const { container } = show("en");
    expect(container.querySelector("a")).toBeNull();
    expect(container.textContent!.toLowerCase()).not.toContain("profile");
  });
});
