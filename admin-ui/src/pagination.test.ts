import { describe, expect, it } from "vitest";
import { PAGE_SIZE, clampPage, pageCount, pageFromSearch, pageItems, pageRange, pageWindow, rulesListPath, rulesPageFromState } from "./pagination";

describe("page size and counting", () => {
  it("is 10 rows a page, everywhere", () => {
    expect(PAGE_SIZE).toBe(10);
  });

  it("counts pages from the total: 44 is 5 pages, with 4 on the last", () => {
    expect([0, 1, 10, 11, 20, 44, 47].map(pageCount)).toEqual([0, 1, 1, 2, 2, 5, 5]);
    expect(pageItems(Array.from({ length: 44 }, (_, i) => i), 4)).toHaveLength(4);
    expect(pageItems(Array.from({ length: 44 }, (_, i) => i), 0)).toHaveLength(10);
  });

  it("cuts a list in its own order", () => {
    const list = Array.from({ length: 25 }, (_, i) => i);
    expect(pageItems(list, 1)).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
    expect(pageItems(list, 2)).toEqual([20, 21, 22, 23, 24]);
    expect(pageItems(list, 3)).toEqual([]);
  });

  it("gives the 1-based range of a page", () => {
    expect(pageRange(0, 10)).toEqual({ from: 1, to: 10 });
    expect(pageRange(4, 4)).toEqual({ from: 41, to: 44 });
  });

  it("keeps a page between the first and the last that exist", () => {
    expect(clampPage(0, 0)).toBe(0);
    expect(clampPage(3, 0)).toBe(0);
    expect(clampPage(-1, 44)).toBe(0);
    expect(clampPage(2, 44)).toBe(2);
    expect(clampPage(4, 44)).toBe(4);
    expect(clampPage(5, 44)).toBe(4);
    expect(clampPage(99, 34)).toBe(3);
  });
});

describe("page buttons", () => {
  it("shows every page number up to seven pages, and gaps after that", () => {
    expect(pageWindow(0, 5)).toEqual([0, 1, 2, 3, 4]);
    expect(pageWindow(3, 7)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(pageWindow(0, 8)).toEqual([0, 1, null, 7]);
    expect(pageWindow(4, 8)).toEqual([0, null, 3, 4, 5, null, 7]);
    expect(pageWindow(0, 0)).toEqual([]);
  });
});

describe("the page in the address", () => {
  it("reads ?page= as a 1-based number, and anything else as the first page", () => {
    expect(pageFromSearch("?page=3")).toBe(2);
    expect(pageFromSearch("page=1")).toBe(0);
    for (const bad of ["", "?page=", "?page=0", "?page=-1", "?page=2.5", "?page=abc", "?page=1e3", "?page=%203", "?x=3", "?page=1234567890"]) {
      expect(pageFromSearch(bad), bad).toBe(0);
    }
  });

  it("writes the list address back, leaving the first page without a query", () => {
    expect(rulesListPath(0)).toBe("/rules");
    expect(rulesListPath(2)).toBe("/rules?page=3");
  });

  it("takes the page the editor was opened from out of the navigation state, safely", () => {
    expect(rulesPageFromState({ rulesPage: 2 })).toBe(2);
    for (const bad of [null, undefined, {}, { rulesPage: -1 }, { rulesPage: 1.5 }, { rulesPage: "3" }, { rulesPage: 1e12 }, "x"]) {
      expect(rulesPageFromState(bad)).toBe(0);
    }
  });
});
