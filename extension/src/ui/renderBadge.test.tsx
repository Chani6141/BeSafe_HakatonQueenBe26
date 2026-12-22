import { act } from "react";
import userEvent from "@testing-library/user-event";
import { fixtureFor } from "../../playground/fixtures";
import { renderBadge, type BadgeHandle } from "./renderBadge";
import { disposeSnackbarHost } from "./snackbar/snackbarHost";
import { resetSnackbarForTests } from "./snackbar/snackbarStore";

// Real cascade and layout checks (style isolation, layout preservation) run in a real
// browser through the Playground; these tests cover the wrapper's contract.

let row: HTMLElement;
let handle: BadgeHandle | null;
const handlers = { onReport: async () => {} };

function render(result = fixtureFor("medium", "en"), el: HTMLElement = row) {
  act(() => {
    handle = renderBadge(el, result, handlers);
  });
  return handle!;
}
const hosts = (el: ParentNode = row) => el.querySelectorAll("warnly-ui");
const button = () => hosts()[0].shadowRoot!.querySelector("button")!;

beforeEach(() => {
  row = document.createElement("div");
  row.className = "ig-meta";
  row.innerHTML = '<span data-ig="time">4h</span><span data-ig="reply">Reply</span>';
  document.body.append(row);
  handle = null;
});

afterEach(async () => {
  await act(async () => handle?.unmount());
  row.remove();
});

describe("renderBadge", () => {
  it("adds exactly one host as the last child and renders the badge in its shadow tree", () => {
    render();
    expect(hosts()).toHaveLength(1);
    expect(row.lastElementChild).toBe(hosts()[0]);
    expect(button()).toHaveTextContent("Warning");
    // Nothing of the badge leaks into the host page's DOM.
    expect(row.querySelector("button")).toBeNull();
  });

  it("does not modify Instagram's nodes (text, attributes, order)", () => {
    const before = row.innerHTML;
    render();
    // Everything except the one added host is exactly as before.
    const clone = row.cloneNode(true) as HTMLElement;
    clone.querySelector("warnly-ui")!.remove();
    expect(clone.innerHTML).toBe(before);
    expect(row.className).toBe("ig-meta");
  });

  it("renders every variant: low, medium, high and self_harm support", async () => {
    const expected = [
      ["low", "Heads-up", "badge--low"],
      ["medium", "Warning", "badge--medium"],
      ["high", "Serious warning", "badge--high"],
      ["selfHarm", "Support here", "badge--support"],
    ] as const;
    for (const [id, label, cls] of expected) {
      const el = document.createElement("div");
      document.body.append(el);
      let h!: BadgeHandle;
      act(() => {
        h = renderBadge(el, fixtureFor(id, "en"), handlers);
      });
      const b = el.querySelector("warnly-ui")!.shadowRoot!.querySelector("button")!;
      expect(b).toHaveTextContent(label);
      expect(b).toHaveClass(cls);
      await act(async () => h.unmount());
      el.remove();
    }
  });

  it("sets lang/dir from the result: Hebrew is rtl, English is ltr", () => {
    render(fixtureFor("medium", "he"));
    const root = hosts()[0].shadowRoot!.querySelector(".warnly-root")!;
    expect(root).toHaveAttribute("dir", "rtl");
    expect(root).toHaveAttribute("lang", "he");
    expect(button()).toHaveTextContent("אזהרה");
  });

  it("injects the badge styles and the tokens into the shadow tree", () => {
    render();
    const css = hosts()[0].shadowRoot!.querySelector("style")!.textContent!;
    expect(css).toContain("--w-medium-bg");
    expect(css).toContain(".badge--high");
  });

  it("update() with a new severity re-renders in the same host", () => {
    const h = render(fixtureFor("low", "en"));
    const host = hosts()[0];
    act(() => h.update(fixtureFor("high", "en")));
    expect(hosts()).toHaveLength(1);
    expect(hosts()[0]).toBe(host);
    expect(button()).toHaveTextContent("Serious warning");
  });

  it("update() with another language swaps the host so lang/dir are right", async () => {
    const h = render(fixtureFor("medium", "en"));
    await act(async () => h.update(fixtureFor("medium", "he")));
    expect(hosts()).toHaveLength(1);
    expect(hosts()[0].shadowRoot!.querySelector(".warnly-root")).toHaveAttribute("dir", "rtl");
  });

  it("a result without a match removes the stale badge, and a later match brings it back", async () => {
    const h = render();
    await act(async () => h.update(fixtureFor("noMatch", "en")));
    expect(hosts()).toHaveLength(0);
    act(() => h.update(fixtureFor("high", "en")));
    expect(hosts()).toHaveLength(1);
  });

  it("renders nothing for a no-match result", () => {
    render(fixtureFor("noMatch", "en"));
    expect(hosts()).toHaveLength(0);
  });

  it("rendering twice into the same element updates instead of duplicating", () => {
    const first = render(fixtureFor("low", "en"));
    const second = render(fixtureFor("high", "en"));
    expect(second).toBe(first);
    expect(hosts()).toHaveLength(1);
    expect(button()).toHaveTextContent("Serious warning");
  });

  it("two different elements get independent badges", async () => {
    const other = document.createElement("div");
    document.body.append(other);
    render(fixtureFor("low", "en"));
    let h2!: BadgeHandle;
    act(() => {
      h2 = renderBadge(other, fixtureFor("high", "en"), handlers);
    });
    expect(hosts(row)).toHaveLength(1);
    expect(hosts(other)).toHaveLength(1);
    await act(async () => h2.unmount());
    expect(hosts(row)).toHaveLength(1);
    other.remove();
  });

  it("unmount() removes the host, is safe to repeat, and update() afterwards does nothing", async () => {
    const h = render();
    await act(async () => h.unmount());
    expect(hosts()).toHaveLength(0);
    await act(async () => h.unmount());
    act(() => h.update(fixtureFor("high", "en")));
    expect(hosts()).toHaveLength(0);
  });

  it("can render again into the same element after unmount", async () => {
    const h = render();
    await act(async () => h.unmount());
    render(fixtureFor("high", "en"));
    expect(hosts()).toHaveLength(1);
  });

  it("activation by mouse or keyboard does not reach the host page", async () => {
    const user = userEvent.setup();
    const pageClick = vi.fn();
    const pageKey = vi.fn();
    row.addEventListener("click", pageClick);
    row.addEventListener("keydown", pageKey);
    render();

    // user-event's Tab does not walk into shadow roots; real Tab traversal is verified in the
    // browser through the Playground. Here the button is focused directly.
    button().focus();
    expect(hosts()[0].shadowRoot!.activeElement).toBe(button());
    await act(async () => user.keyboard("{Enter}"));
    await act(async () => user.keyboard(" "));
    await act(async () => user.click(button()));
    expect(pageClick).not.toHaveBeenCalled();
    expect(pageKey).not.toHaveBeenCalled();
  });
});

describe("renderBadge: popover across the Shadow DOM boundary", () => {
  const shadow = () => hosts()[0].shadowRoot!;
  const dialogIn = () => shadow().querySelector('[role="dialog"]');

  it("opens inside the shadow tree and adds nothing to the host page", () => {
    render();
    const before = row.innerHTML.replace(/<warnly-ui[^>]*><\/warnly-ui>/g, "");
    act(() => button().click());
    expect(dialogIn()).not.toBeNull();
    expect(row.querySelector('[role="dialog"]')).toBeNull();
    expect(row.querySelectorAll("warnly-ui")).toHaveLength(1);
    expect(row.innerHTML.replace(/<warnly-ui[^>]*><\/warnly-ui>/g, "")).toBe(before);
  });

  it("a press on the host page (outside the shadow root) closes it", () => {
    render();
    act(() => button().click());
    act(() => {
      row.querySelector<HTMLElement>('[data-ig="time"]')!.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, composed: true }),
      );
    });
    expect(dialogIn()).toBeNull();
  });

  it("a press inside the shadow tree does not close it, even though the page sees the host", () => {
    render();
    act(() => button().click());
    let seenTarget: EventTarget | null = null;
    document.addEventListener("pointerdown", (e) => (seenTarget = e.target), { once: true, capture: true });
    act(() => {
      dialogIn()!.querySelector(".popover__category")!.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, composed: true }),
      );
    });
    expect(seenTarget).toBe(hosts()[0]); // retargeted to the host at the document level
    expect(dialogIn()).not.toBeNull(); // composedPath() still found our dialog
  });

  it("a press on ANOTHER Warnly badge closes this one", async () => {
    const other = document.createElement("div");
    document.body.append(other);
    let h2!: BadgeHandle;
    act(() => {
      h2 = renderBadge(other, fixtureFor("high", "en"), handlers);
    });
    render();
    act(() => button().click());
    expect(dialogIn()).not.toBeNull();
    act(() => {
      other.querySelector("warnly-ui")!.shadowRoot!.querySelector("button")!.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, composed: true }),
      );
    });
    expect(dialogIn()).toBeNull();
    await act(async () => h2.unmount());
    other.remove();
  });

  it("language change while open leaves a clean, closed badge", async () => {
    const h = render(fixtureFor("medium", "en"));
    act(() => button().click());
    await act(async () => h.update(fixtureFor("medium", "he")));
    expect(hosts()).toHaveLength(1);
    expect(dialogIn()).toBeNull();
  });

  it("unmounting while open removes the popover too", async () => {
    const h = render();
    act(() => button().click());
    await act(async () => h.unmount());
    expect(hosts()).toHaveLength(0);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("the popover follows the result's language and direction", () => {
    render(fixtureFor("medium", "he"));
    act(() => button().click());
    expect(shadow().querySelector(".warnly-root")).toHaveAttribute("dir", "rtl");
    expect(dialogIn()).toHaveTextContent("הטרדה ובריונות");
  });

  it("ships the popover styles with the badge styles", () => {
    render();
    const css = shadow().querySelector("style")!.textContent!;
    expect(css).toContain(".popover");
    expect(css).toContain("--w-popover-width");
  });

  it("ships the report button and snackbar-related styles", () => {
    render();
    const css = shadow().querySelector("style")!.textContent!;
    expect(css).toContain(".report--pending");
    expect(css).toContain(".popover__more");
  });
});

describe("renderBadge reporting", () => {
  const shadow = () => hosts()[0].shadowRoot!;
  afterEach(() => resetSnackbarForTests());
  const popup = () => shadow().querySelector('[role="dialog"]') as HTMLElement;
  const reportBtn = () => popup().querySelector(".report") as HTMLButtonElement;

  it("passes onReport to the Report button: one click sends one report", async () => {
    const onReport = vi.fn(async () => {});
    act(() => {
      handle = renderBadge(row, fixtureFor("medium", "en"), { onReport });
    });
    act(() => button().click());
    await act(async () => reportBtn().click());
    expect(onReport).toHaveBeenCalledTimes(1);
    expect(reportBtn()).toHaveTextContent("You already reported this");
    // The snackbar is the only thing added outside the row, and it cleans up after itself.
    expect(row.querySelectorAll("warnly-ui")).toHaveLength(1);
    await act(async () => disposeSnackbarHost());
  });

  it("a repeated call on the same element uses the NEW handlers, not the stale ones", async () => {
    const oldReport = vi.fn(async () => {});
    const newReport = vi.fn(async () => {});
    act(() => {
      handle = renderBadge(row, fixtureFor("medium", "en"), { onReport: oldReport });
    });
    const first = handle;
    act(() => {
      handle = renderBadge(row, fixtureFor("medium", "en"), { onReport: newReport });
    });
    expect(handle).toBe(first); // still one host and one handle
    expect(hosts()).toHaveLength(1);
    act(() => button().click());
    await act(async () => reportBtn().click());
    expect(newReport).toHaveBeenCalledTimes(1);
    expect(oldReport).not.toHaveBeenCalled();
    await act(async () => disposeSnackbarHost());
  });

  it("a repeated call with alreadyReported:true switches an idle badge to reported, and nothing is sent twice", async () => {
    const onReport = vi.fn(async () => {});
    act(() => {
      handle = renderBadge(row, fixtureFor("medium", "en"), { onReport });
    });
    act(() => button().click());
    expect(reportBtn()).toHaveTextContent("Report to the Warnly team");
    act(() => {
      renderBadge(row, fixtureFor("medium", "en"), { onReport, alreadyReported: true });
    });
    expect(reportBtn()).toHaveTextContent("You already reported this");
    await act(async () => reportBtn().click());
    expect(onReport).not.toHaveBeenCalled(); // duplicate-report protection intact
  });

  it("a repeated call with alreadyReported:false never un-reports a badge that was reported", async () => {
    const onReport = vi.fn(async () => {});
    act(() => {
      handle = renderBadge(row, fixtureFor("medium", "en"), { onReport });
    });
    act(() => button().click());
    await act(async () => reportBtn().click());
    expect(onReport).toHaveBeenCalledTimes(1);
    act(() => {
      renderBadge(row, fixtureFor("medium", "en"), { onReport, alreadyReported: false });
    });
    expect(reportBtn()).toHaveTextContent("You already reported this");
    await act(async () => reportBtn().click());
    expect(onReport).toHaveBeenCalledTimes(1);
    await act(async () => disposeSnackbarHost());
  });

  it("handlers also stay fresh across update() after a repeated call", async () => {
    const oldReport = vi.fn(async () => {});
    const newReport = vi.fn(async () => {});
    act(() => {
      handle = renderBadge(row, fixtureFor("medium", "en"), { onReport: oldReport });
    });
    act(() => {
      renderBadge(row, fixtureFor("medium", "en"), { onReport: newReport });
    });
    act(() => handle!.update(fixtureFor("high", "en")));
    act(() => button().click());
    await act(async () => reportBtn().click());
    expect(newReport).toHaveBeenCalledTimes(1);
    expect(oldReport).not.toHaveBeenCalled();
    await act(async () => disposeSnackbarHost());
  });

  it("alreadyReported (PROPOSAL) starts the button as reported", () => {
    act(() => {
      handle = renderBadge(row, fixtureFor("medium", "en"), { onReport: async () => {}, alreadyReported: true });
    });
    act(() => button().click());
    expect(reportBtn()).toHaveTextContent("You already reported this");
  });
});
