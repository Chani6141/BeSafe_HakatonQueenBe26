import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "../i18n/LanguageProvider";
import type { Language } from "../i18n/messages";
import { Pagination } from "./Pagination";

function show(props: { page: number; total: number; summary?: string }, language: Language = "en") {
  const onPage = vi.fn();
  render(
    <LanguageProvider initial={language}>
      <Pagination summary="Showing something" {...props} onPage={onPage} />
    </LanguageProvider>,
  );
  return onPage;
}

describe("Pagination", () => {
  it("shows only the summary when everything fits on one page, or when there is nothing", () => {
    for (const total of [0, 1, 10]) {
      const view = render(
        <LanguageProvider initial="en">
          <Pagination page={0} total={total} summary="Showing x" onPage={() => {}} />
        </LanguageProvider>,
      );
      expect(screen.getByText("Showing x")).toBeInTheDocument();
      expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
      view.unmount();
    }
  });

  it("announces the summary politely, so a page change is spoken", () => {
    show({ page: 0, total: 44, summary: "Showing 1–10 of 44" });
    expect(screen.getByText("Showing 1–10 of 44")).toHaveAttribute("aria-live", "polite");
  });

  it("lists Previous, every page number of a short list and Next, and calls back with the 0-based page", async () => {
    const onPage = show({ page: 1, total: 44 });
    const nav = screen.getByRole("navigation", { name: "Pages" });
    expect(within(nav).getAllByRole("button").map((button) => button.textContent)).toEqual(["Previous", "1", "2", "3", "4", "5", "Next"]);
    await userEvent.click(within(nav).getByRole("button", { name: "Page 4" }));
    expect(onPage).toHaveBeenLastCalledWith(3);
    await userEvent.click(within(nav).getByRole("button", { name: "Next" }));
    expect(onPage).toHaveBeenLastCalledWith(2);
    await userEvent.click(within(nav).getByRole("button", { name: "Previous" }));
    expect(onPage).toHaveBeenLastCalledWith(0);
  });

  it("disables Previous on the first page and Next on the last, and marks only the current page", () => {
    show({ page: 4, total: 44 });
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Page 5" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Page 1" })).not.toHaveAttribute("aria-current");
  });

  it("collapses a long list into a window with gaps that are hidden from screen readers", () => {
    show({ page: 0, total: 400 });
    const nav = screen.getByRole("navigation", { name: "Pages" });
    expect(within(nav).getAllByRole("button").map((button) => button.textContent)).toEqual(["Previous", "1", "2", "40", "Next"]);
    expect(nav.querySelector(".pagination__gap")).toHaveAttribute("aria-hidden", "true");
  });

  it("uses the Hebrew names", () => {
    show({ page: 0, total: 44 }, "he");
    const nav = screen.getByRole("navigation", { name: "דפדוף" });
    expect(within(nav).getByRole("button", { name: "הקודם" })).toBeDisabled();
    expect(within(nav).getByRole("button", { name: "הבא" })).toBeEnabled();
    expect(within(nav).getByRole("button", { name: "עמוד 1" })).toHaveAttribute("aria-current", "page");
  });
});
