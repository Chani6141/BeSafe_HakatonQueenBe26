import { act } from "react";
import userEvent from "@testing-library/user-event";
import { fixtureFor } from "../../playground/fixtures";
import { getMessages } from "./i18n/messages";
import { renderComposerWarning, type ComposerWarningHandle } from "./renderComposerWarning";

// Real cascade and layout checks (style isolation, layout preservation) run in a real
// browser through the Playground; these tests cover the wrapper's contract.

let area: HTMLElement;
let box: HTMLTextAreaElement;
let handle: ComposerWarningHandle | null;
const handlers = { onCopy: vi.fn(), onDismiss: vi.fn() };
const writeText = vi.fn<(value: string) => Promise<void>>();

function render(result = fixtureFor("medium", "en"), el: HTMLElement = area) {
  act(() => {
    handle = renderComposerWarning(el, result, handlers);
  });
  return handle!;
}
const hosts = (el: ParentNode = area) => el.querySelectorAll("warnly-ui");
const shadow = () => hosts()[0].shadowRoot!;
const buttons = (name: string) =>
  [...shadow().querySelectorAll("button")].filter((b) => b.textContent?.trim() === name);

beforeEach(() => {
  area = document.createElement("div");
  area.innerHTML = '<div data-ig="header">maya.k_07</div><textarea data-ig="box">you are so stupid</textarea>';
  document.body.append(area);
  box = area.querySelector("textarea")!;
  handle = null;
  handlers.onCopy.mockReset();
  handlers.onDismiss.mockReset();
  writeText.mockReset();
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});

afterEach(async () => {
  await act(async () => handle?.unmount());
  area.remove();
});

describe("renderComposerWarning", () => {
  it("adds exactly one host as the last child and renders the warning in its shadow tree", () => {
    const before = area.innerHTML;
    render();
    expect(hosts()).toHaveLength(1);
    expect(area.lastElementChild).toBe(hosts()[0]);
    expect(area.querySelectorAll(":scope > *")).toHaveLength(3);
    expect(shadow().querySelector("section")).toHaveAttribute("aria-label", "Warnly warning");
    // Instagram's own markup is untouched: removing the host gives the original HTML back.
    hosts()[0].remove();
    expect(area.innerHTML).toBe(before);
  });

  it("the card fills its container (the host is a block)", () => {
    render();
    expect((hosts()[0] as HTMLElement).style.display).toBe("block");
  });

  it("rendering twice into the same element updates instead of duplicating", () => {
    const first = render();
    const second = render(fixtureFor("high", "en"));
    expect(second).toBe(first);
    expect(hosts()).toHaveLength(1);
    expect(shadow().querySelector(".composer--high")).toBeInTheDocument();
  });

  it("sets lang and dir from the result's language, and a language change gets a fresh host", async () => {
    render(fixtureFor("medium", "en"));
    const root = () => shadow().querySelector<HTMLElement>(".warnly-root")!;
    expect(root().dir).toBe("ltr");
    expect(root().lang).toBe("en");
    await act(async () => handle!.update(fixtureFor("medium", "he")));
    expect(hosts()).toHaveLength(1);
    expect(root().dir).toBe("rtl");
    expect(root().lang).toBe("he");
    expect(shadow().textContent).toContain(getMessages("he").composer.otherWays);
  });

  it("a result without a match removes the warning; a later match brings it back", async () => {
    render();
    await act(async () => handle!.update(fixtureFor("noMatch", "en")));
    expect(hosts()).toHaveLength(0);
    act(() => handle!.update(fixtureFor("medium", "en")));
    expect(hosts()).toHaveLength(1);
  });

  it("a self_harm draft gets the support card, never the warning or any rewrites", () => {
    // The matcher keeps alternatives empty for self-harm; if one ever slipped through, it is ignored.
    const result = { ...fixtureFor("selfHarm", "en"), alternatives: ["Maybe say it another way."] };
    render(result);
    expect(hosts()).toHaveLength(1);
    expect(shadow().querySelector('section[aria-label="Support"]')).toBeInTheDocument();
    expect(shadow().querySelector(".composer")).toBeNull();
    expect(shadow().textContent).not.toContain(result.alternatives[0]);
    expect(buttons("Copy")).toHaveLength(0);
    // Switching between a warning and the support card follows the latest check.
    act(() => handle!.update(fixtureFor("medium", "en")));
    expect(shadow().querySelector(".composer")).toBeInTheDocument();
    expect(shadow().querySelector(".support")).toBeNull();
    act(() => handle!.update(fixtureFor("selfHarm", "en")));
    expect(shadow().querySelector(".support")).toBeInTheDocument();
  });

  it("ANY self_harm match gives the support card, even when another category wins the ranking", () => {
    const result = fixtureFor("mixedSelfHarm", "en");
    expect(result.category).toBe("threats");
    render(result);
    expect(hosts()).toHaveLength(1); // one card, never a warning and a support card together
    expect(shadow().querySelector('section[aria-label="Support"]')).toBeInTheDocument();
    expect(shadow().querySelector(".composer")).toBeNull();
    expect(buttons("Copy")).toHaveLength(0);
    // The threats explanation is not shown as a warning reason.
    expect(shadow().textContent).not.toContain(result.displayCategories[1].explanations[0]);
  });

  it("the same text without a self_harm match is the regular warning again (no stale support card)", () => {
    render(fixtureFor("mixedSelfHarm", "en"));
    act(() => handle!.update(fixtureFor("multi", "en")));
    expect(shadow().querySelector(".composer")).toBeInTheDocument();
    expect(shadow().querySelector(".support")).toBeNull();
  });

  it("the support card's X dismisses it (until the next check), like the warning's", async () => {
    render(fixtureFor("selfHarm", "he"));
    await act(async () => shadow().querySelector<HTMLButtonElement>(".support__close")!.click());
    expect(hosts()).toHaveLength(0);
    expect(handlers.onDismiss).toHaveBeenCalledTimes(1);
    act(() => handle!.update(fixtureFor("selfHarm", "he")));
    expect(hosts()).toHaveLength(1);
  });

  it("the support card never takes focus and never touches the message box", async () => {
    const typed = box.value;
    box.focus();
    render(fixtureFor("selfHarm", "en"));
    expect(document.activeElement).toBe(box);
    expect(box.value).toBe(typed);
  });

  describe("focus restoration on dismiss", () => {
    const closeButton = (cls: string) => shadow().querySelector<HTMLButtonElement>(cls)!;

    it.each([
      ["warning", "medium", ".composer__close"],
      ["support card", "selfHarm", ".support__close"],
    ] as const)("the %s's X gives focus back to the box that had it", async (_name, kind, cls) => {
      box.focus();
      render(fixtureFor(kind, "en"));
      expect(document.activeElement).toBe(box); // appearing never moves focus
      act(() => closeButton(cls).focus()); // the person moves into the card
      expect(document.activeElement).not.toBe(box);
      await act(async () => closeButton(cls).click());
      expect(hosts()).toHaveLength(0);
      expect(document.activeElement).toBe(box);
      expect(box.value).toBe("you are so stupid"); // the text is never touched
      expect(handlers.onDismiss).toHaveBeenCalledTimes(1);
    });

    it("does not restore focus to an element that left the page", async () => {
      box.focus();
      render();
      act(() => closeButton(".composer__close").focus());
      box.remove();
      await act(async () => closeButton(".composer__close").click());
      expect(document.activeElement).toBe(document.body);
      expect(handlers.onDismiss).toHaveBeenCalledTimes(1);
    });

    it("does not restore focus to a disabled element", async () => {
      box.focus();
      render();
      act(() => closeButton(".composer__close").focus());
      box.disabled = true;
      await act(async () => closeButton(".composer__close").click());
      expect(document.activeElement).toBe(document.body);
    });

    it("does not steal focus when it already went somewhere else", async () => {
      const other = document.createElement("input");
      area.append(other);
      box.focus();
      render();
      act(() => closeButton(".composer__close").focus());
      const closing = closeButton(".composer__close");
      closing.addEventListener("click", () => other.focus(), { once: true });
      await act(async () => closing.click());
      expect(document.activeElement).toBe(other);
    });

    it("without a remembered element, nothing is focused and nothing breaks", async () => {
      (document.activeElement as HTMLElement | null)?.blur();
      render();
      act(() => closeButton(".composer__close").focus());
      await act(async () => closeButton(".composer__close").click());
      expect(document.activeElement).toBe(document.body);
      expect(handlers.onDismiss).toHaveBeenCalledTimes(1);
    });

    it("works without an onDismiss handler", async () => {
      box.focus();
      act(() => {
        handle = renderComposerWarning(area, fixtureFor("medium", "en"), { onCopy: vi.fn() });
      });
      act(() => closeButton(".composer__close").focus());
      await act(async () => closeButton(".composer__close").click());
      expect(document.activeElement).toBe(box);
    });
  });

  it("low starts collapsed, medium and high start open", () => {
    render(fixtureFor("low", "en"));
    expect(shadow().querySelector(".composer__body")).toHaveAttribute("hidden");
    act(() => handle!.update(fixtureFor("medium", "en")));
    expect(shadow().querySelector(".composer__body")).not.toHaveAttribute("hidden");
    act(() => handle!.update(fixtureFor("high", "en")));
    expect(shadow().querySelector(".composer__body")).not.toHaveAttribute("hidden");
  });

  it("an identical re-check keeps what the person is doing; changed content starts fresh", async () => {
    render(fixtureFor("low", "en"));
    await act(async () => buttons("See suggestions")[0].click());
    expect(shadow().querySelector(".composer__body")).not.toHaveAttribute("hidden");
    act(() => handle!.update(fixtureFor("low", "en")));
    expect(shadow().querySelector(".composer__body")).not.toHaveAttribute("hidden");
    const changed = fixtureFor("low", "en");
    changed.displayCategories = [{ ...changed.displayCategories[0], explanations: ["A different reason."] }];
    act(() => handle!.update(changed));
    expect(shadow().querySelector(".composer__body")).toHaveAttribute("hidden");
  });

  it("Copy writes the rewrite to the clipboard and calls onCopy, and shows Copied", async () => {
    const result = fixtureFor("medium", "en");
    render(result);
    await act(async () => buttons("Copy")[0].click());
    expect(writeText).toHaveBeenCalledWith(result.alternatives[0]);
    expect(handlers.onCopy).toHaveBeenCalledWith(result.alternatives[0]);
    expect(buttons("Copied")).toHaveLength(1);
  });

  it("a repeated call on the same element uses the NEW onCopy and onDismiss", async () => {
    const result = fixtureFor("medium", "en");
    const next = { onCopy: vi.fn(), onDismiss: vi.fn() };
    render(result);
    act(() => {
      renderComposerWarning(area, result, next);
    });
    expect(hosts()).toHaveLength(1);
    await act(async () => buttons("Copy")[0].click());
    expect(next.onCopy).toHaveBeenCalledWith(result.alternatives[0]);
    expect(handlers.onCopy).not.toHaveBeenCalled();
    await act(async () => shadow().querySelector<HTMLButtonElement>(".composer__close")!.click());
    expect(next.onDismiss).toHaveBeenCalledTimes(1);
    expect(handlers.onDismiss).not.toHaveBeenCalled();
  });

  it("a clipboard failure shows no Copied and does not call onCopy", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    render();
    await act(async () => buttons("Copy")[0].click());
    expect(buttons("Copied")).toHaveLength(0);
    expect(handlers.onCopy).not.toHaveBeenCalled();
    expect(shadow().querySelector('[role="alert"]')).toBeInTheDocument();
  });

  it("X hides the warning and calls onDismiss; the next check (text changed) brings it back", async () => {
    render();
    await act(async () => shadow().querySelector<HTMLButtonElement>(".composer__close")!.click());
    expect(hosts()).toHaveLength(0);
    expect(handlers.onDismiss).toHaveBeenCalledTimes(1);
    act(() => handle!.update(fixtureFor("medium", "en")));
    expect(hosts()).toHaveLength(1);
  });

  it("never touches the message box: no text, no events, no focus, and no host inside it", async () => {
    const events: string[] = [];
    for (const type of ["input", "change", "keydown", "keyup", "focus", "submit", "click"]) {
      box.addEventListener(type, () => events.push(type));
    }
    const typed = box.value;
    render(fixtureFor("low", "en"));
    const user = userEvent.setup();
    await act(async () => user.click(buttons("See suggestions")[0]));
    await act(async () => user.click(buttons("Copy")[0]));
    await act(async () => user.click(shadow().querySelector<HTMLButtonElement>(".composer__close")!));
    expect(box.value).toBe(typed);
    expect(events).toEqual([]);
    expect(document.activeElement).not.toBe(box);
    expect(box.querySelector("warnly-ui")).toBeNull();
  });

  it("unmount removes the host and is safe to call twice; later updates do nothing", async () => {
    const h = render();
    await act(async () => h.unmount());
    expect(hosts()).toHaveLength(0);
    expect(() => act(() => h.unmount())).not.toThrow();
    act(() => h.update(fixtureFor("high", "en")));
    expect(hosts()).toHaveLength(0);
  });

  it("two containers get two independent warnings", async () => {
    const other = document.createElement("div");
    document.body.append(other);
    render();
    let second!: ComposerWarningHandle;
    act(() => {
      second = renderComposerWarning(other, fixtureFor("high", "he"), handlers);
    });
    expect(hosts()).toHaveLength(1);
    expect(hosts(other)).toHaveLength(1);
    await act(async () => second.unmount());
    expect(hosts()).toHaveLength(1);
    other.remove();
  });
});
