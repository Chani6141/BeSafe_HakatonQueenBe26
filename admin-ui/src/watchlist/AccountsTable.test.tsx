import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { demoWatchlistEntries } from "../api/demoWatchlist";
import { LanguageProvider } from "../i18n/LanguageProvider";
import type { Language } from "../i18n/messages";
import { AccountsTable } from "./AccountsTable";
import type { WatchlistEntry } from "./types";

function setup(entries: WatchlistEntry[] = demoWatchlistEntries, complete = true, language: Language = "en") {
  const onOpen = vi.fn();
  const ui = (list: WatchlistEntry[], done: boolean) => (
    <LanguageProvider initial={language}>
      <div dir={language === "he" ? "rtl" : "ltr"}>
        <AccountsTable entries={list} complete={done} onOpen={onOpen} />
      </div>
    </LanguageProvider>
  );
  const view = render(ui(entries, complete));
  return { onOpen, user: userEvent.setup(), rerender: (list: WatchlistEntry[], done = complete) => view.rerender(ui(list, done)) };
}
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const names = () => bodyRows().map((row) => within(row).getAllByRole("cell")[0]!.textContent);

describe("AccountsTable", () => {
  it("renders the columns, the risk text, the floored confidence and the Unverified badge", () => {
    setup();
    const headers = within(screen.getByRole("table")).getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual(["Reported Instagram username", "Incidents", "AI risk level", "Content confidence", "Last detected", "Attribution"]);
    const first = within(bodyRows()[0]!).getAllByRole("cell");
    expect(first[0]).toHaveTextContent("synthetic_paper.planet9");
    expect(first[1]).toHaveTextContent("13");
    expect(first[2]).toHaveTextContent("Critical");
    expect(first[3]).toHaveTextContent("99%");
    expect(first[4]).toHaveTextContent(/\d{2}\/\d{2}\/\d{4}/);
    expect(first[5]).toHaveTextContent("Unverified");
    expect(screen.getByRole("table", { name: "Flagged accounts" })).toBeInTheDocument();
  });

  it("has no anchors in the table", () => {
    setup();
    expect(screen.getByRole("table").querySelectorAll("a")).toHaveLength(0);
  });

  it("shows 10 rows per page, 3 pages for 23 accounts", async () => {
    const { user } = setup();
    expect(bodyRows()).toHaveLength(10);
    expect(screen.getByText("Showing 1–10 of 23 accounts")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Page 2" }));
    expect(screen.getByText("Showing 11–20 of 23 accounts")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Page 3" }));
    expect(bodyRows()).toHaveLength(3);
    expect(screen.getByText("Showing 21–23 of 23 accounts")).toBeInTheDocument();
  });

  it("search resets to the first page and filters", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Page 2" }));
    await user.type(screen.getByLabelText("Search by username"), "@PIXEL");
    expect(names()).toEqual(["@synthetic_pixel_harbor"]);
    expect(screen.getByText("Showing 1–1 of 1 accounts")).toBeInTheDocument();
  });

  it("sort resets the page and orders descending", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Page 2" }));
    await user.selectOptions(screen.getByLabelText("Sort by"), "confidence");
    expect(screen.getByText("Showing 1–10 of 23 accounts")).toBeInTheDocument();
    expect(names()[0]).toBe("@synthetic_paper.planet9");
    await user.selectOptions(screen.getByLabelText("Sort by"), "lastSeen");
    const newest = [...demoWatchlistEntries].sort((a, b) => Date.parse(b.lastSeen) - Date.parse(a.lastSeen))[0]!;
    expect(names()[0]).toBe(`@${newest.username}`);
  });

  it("clamps the page when the entries shrink", async () => {
    const { user, rerender } = setup();
    await user.click(screen.getByRole("button", { name: "Page 3" }));
    rerender(demoWatchlistEntries.slice(0, 12));
    expect(screen.getByText("Showing 11–12 of 12 accounts")).toBeInTheDocument();
    expect(bodyRows()).toHaveLength(2);
  });

  it("shows the empty-search state and Clear search restores the list", async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText("Search by username"), "nobody-here");
    expect(screen.getByText("No accounts match this search")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByLabelText("Search by username")).toHaveValue("");
    expect(bodyRows()).toHaveLength(10);
  });

  it("shows the loaded-only note only when the data is incomplete", () => {
    const { rerender } = setup(demoWatchlistEntries, false);
    expect(screen.getByText("Search and sorting apply only to the 23 loaded accounts.")).toBeInTheDocument();
    rerender(demoWatchlistEntries, true);
    expect(screen.queryByText(/loaded accounts/)).not.toBeInTheDocument();
  });

  it("calls onOpen with the entry and the clicked button, by mouse and keyboard", async () => {
    const { user, onOpen } = setup();
    const button = screen.getByRole("button", { name: "Open details for @synthetic_paper.planet9" });
    await user.click(button);
    expect(onOpen).toHaveBeenCalledWith(demoWatchlistEntries[0], button);
    onOpen.mockClear();
    const second = screen.getByRole("button", { name: "Open details for @synthetic_violet_dusk22" });
    second.focus();
    await user.keyboard("{Enter}");
    expect(onOpen).toHaveBeenCalledWith(demoWatchlistEntries[1], second);
    await user.keyboard(" ");
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it("renders in Hebrew with LTR usernames", () => {
    setup(demoWatchlistEntries, false, "he");
    expect(screen.getByRole("table", { name: "חשבונות מסומנים" })).toBeInTheDocument();
    expect(screen.getByText("מציג 1–10 מתוך 23 חשבונות")).toBeInTheDocument();
    expect(screen.getAllByText("לא מאומת")).toHaveLength(10);
    expect(screen.getByRole("button", { name: /paper\.planet9/ })).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("החיפוש והמיון חלים רק על 23 החשבונות שנטענו.")).toBeInTheDocument();
  });
});
