import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fixtureFor, type FixtureId } from "../../../playground/fixtures";
import { toComposerViewModel } from "../contract/adapters";
import type { Language } from "../contract/types";
import { getMessages } from "../i18n/messages";
import type { ComposerViewModel } from "../viewModels";
import { COPIED_VISIBLE_MS, ComposerWarning, COPY_FAILED_VISIBLE_MS } from "./ComposerWarning";

function viewFor(id: FixtureId, language: Language): ComposerViewModel {
  const view = toComposerViewModel(fixtureFor(id, language));
  if (!view) throw new Error(`fixture ${id} has no composer view`);
  return view;
}

const writeText = vi.fn<(value: string) => Promise<void>>();

/** user-event installs its own clipboard stub in setup(), so the mock goes in afterwards. */
function setup() {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  return user;
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  writeText.mockReset();
  writeText.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each(["en", "he"] as const)("ComposerWarning (%s)", (language) => {
  const messages = getMessages(language);
  const text = messages.composer;

  it("medium: open, with reason, three rewrites with Copy, the note and a dismiss button", () => {
    const view = viewFor("medium", language);
    render(<ComposerWarning view={view} />);

    const region = screen.getByRole("region", { name: text.regionLabel });
    expect(within(region).getByText(messages.severity.medium.composerTitle)).toBeVisible();
    expect(within(region).getByText(messages.severity.medium.chip)).toBeVisible();
    expect(within(region).getByText(view.reason)).toBeVisible();
    expect(within(region).getByText(text.otherWays)).toBeVisible();
    for (const rewrite of view.alternatives) expect(within(region).getByText(rewrite)).toBeVisible();
    expect(within(region).getAllByRole("button", { name: text.copy })).toHaveLength(3);
    expect(within(region).getByText(text.neverChanges)).toBeVisible();
    expect(within(region).getByRole("button", { name: text.dismiss })).toBeVisible();
    // Medium has no collapse control.
    expect(within(region).queryByRole("button", { name: text.seeSuggestions })).not.toBeInTheDocument();
  });

  it("high: open with the same content, the serious title and chip, and the red-border modifier", () => {
    const view = viewFor("high", language);
    render(<ComposerWarning view={view} />);
    const region = screen.getByRole("region", { name: text.regionLabel });
    expect(region).toHaveClass("composer--high");
    expect(within(region).getByText(messages.severity.high.composerTitle)).toBeVisible();
    expect(within(region).getByText(messages.severity.high.chip)).toBeVisible();
    expect(within(region).getByText(view.reason)).toBeVisible();
    expect(within(region).getAllByRole("button", { name: text.copy })).toHaveLength(view.alternatives.length);
  });

  it("low: collapsed by default, and 'See suggestions' opens the reason and the rewrites", async () => {
    const user = setup();
    const view = viewFor("low", language);
    render(<ComposerWarning view={view} />);

    expect(screen.getByText(messages.severity.low.composerTitle)).toBeVisible();
    expect(screen.getByText(messages.severity.low.chip)).toBeVisible();
    const toggle = screen.getByRole("button", { name: text.seeSuggestions });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText(view.reason)).not.toBeVisible();
    expect(screen.getByText(view.alternatives[0])).not.toBeVisible();

    await user.click(toggle);
    expect(screen.getByRole("button", { name: text.hideSuggestions })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(view.reason)).toBeVisible();
    expect(screen.getByText(view.alternatives[0])).toBeVisible();

    await user.click(screen.getByRole("button", { name: text.hideSuggestions }));
    expect(screen.getByText(view.reason)).not.toBeVisible();
  });

  it("the toggle works from the keyboard (Enter and Space) and keeps focus", async () => {
    const user = setup();
    render(<ComposerWarning view={viewFor("low", language)} />);
    const toggle = screen.getByRole("button", { name: text.seeSuggestions });
    toggle.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: text.hideSuggestions })).toHaveFocus();
    await user.keyboard(" ");
    expect(screen.getByRole("button", { name: text.seeSuggestions })).toHaveFocus();
  });

  it("copies exactly the chosen rewrite, shows Copied for 2 seconds, then Copy again", async () => {
    const user = setup();
    const onCopy = vi.fn();
    const view = viewFor("medium", language);
    render(<ComposerWarning view={view} onCopy={onCopy} />);

    await user.click(screen.getAllByRole("button", { name: text.copy })[1]);

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(view.alternatives[1]);
    expect(onCopy).toHaveBeenCalledWith(view.alternatives[1]);
    expect(screen.getByRole("button", { name: text.copied })).toBeInTheDocument();
    // The other two rows still offer Copy.
    expect(screen.getAllByRole("button", { name: text.copy })).toHaveLength(2);

    // (fake time also advances with real time here, so leave a margin around the 2 seconds)
    act(() => void vi.advanceTimersByTime(COPIED_VISIBLE_MS - 500));
    expect(screen.queryByRole("button", { name: text.copied })).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(600));
    expect(screen.queryByRole("button", { name: text.copied })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: text.copy })).toHaveLength(3);
  });

  it("only one row shows Copied: copying another row moves it", async () => {
    const user = setup();
    render(<ComposerWarning view={viewFor("medium", language)} />);
    await user.click(screen.getAllByRole("button", { name: text.copy })[0]);
    await user.click(screen.getAllByRole("button", { name: text.copy })[0]); // the old first row is "Copied"; this is row 2
    expect(screen.getAllByRole("button", { name: text.copied })).toHaveLength(1);
    expect(writeText).toHaveBeenCalledTimes(2);
  });

  it("while a row shows Copied, pressing it again copies nothing new", async () => {
    const user = setup();
    render(<ComposerWarning view={viewFor("medium", language)} />);
    await user.click(screen.getAllByRole("button", { name: text.copy })[0]);
    const copied = screen.getByRole("button", { name: text.copied });
    expect(copied).toHaveAttribute("aria-disabled", "true");
    await user.click(copied);
    expect(writeText).toHaveBeenCalledTimes(1);
  });

  it("copy works with Enter and Space, and keyboard focus stays on the button afterwards", async () => {
    const user = setup();
    const view = viewFor("medium", language);
    render(<ComposerWarning view={view} />);
    const first = screen.getAllByRole("button", { name: text.copy })[0];
    first.focus();
    await user.keyboard("{Enter}");
    expect(writeText).toHaveBeenLastCalledWith(view.alternatives[0]);
    expect(screen.getByRole("button", { name: text.copied })).toHaveFocus();

    const second = screen.getAllByRole("button", { name: text.copy })[0];
    second.focus();
    await user.keyboard(" ");
    expect(writeText).toHaveBeenLastCalledWith(view.alternatives[1]);
  });

  it("Tab visits dismiss, then each Copy, in reading order", async () => {
    const user = setup();
    render(<ComposerWarning view={viewFor("medium", language)} />);
    await user.tab();
    expect(screen.getByRole("button", { name: text.dismiss })).toHaveFocus();
    for (let i = 0; i < 3; i += 1) {
      await user.tab();
      expect(document.activeElement).toBe(screen.getAllByRole("button", { name: text.copy })[i]);
    }
  });

  it("when the clipboard rejects: never shows Copied, explains, and does not call onCopy", async () => {
    const user = setup();
    writeText.mockRejectedValue(new DOMException("denied", "NotAllowedError"));
    const onCopy = vi.fn();
    render(<ComposerWarning view={viewFor("medium", language)} onCopy={onCopy} />);

    await user.click(screen.getAllByRole("button", { name: text.copy })[0]);

    expect(screen.queryByText(text.copied)).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(text.copyFailed);
    expect(onCopy).not.toHaveBeenCalled();
    // The button is still Copy and can be pressed again.
    expect(screen.getAllByRole("button", { name: text.copy })).toHaveLength(3);

    act(() => void vi.advanceTimersByTime(COPY_FAILED_VISIBLE_MS));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("when there is no clipboard API at all it fails the same way", async () => {
    const user = setup();
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    render(<ComposerWarning view={viewFor("medium", language)} />);
    await user.click(screen.getAllByRole("button", { name: text.copy })[0]);
    expect(screen.queryByText(text.copied)).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(text.copyFailed);
  });

  it("a failed copy can be retried, and success replaces the failure note", async () => {
    const user = setup();
    writeText.mockRejectedValueOnce(new Error("blocked"));
    render(<ComposerWarning view={viewFor("medium", language)} />);
    await user.click(screen.getAllByRole("button", { name: text.copy })[0]);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: text.copy })[0]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: text.copied })).toBeInTheDocument();
  });

  it("dismiss calls onDismiss (the owner removes the warning)", async () => {
    const user = setup();
    const onDismiss = vi.fn();
    render(<ComposerWarning view={viewFor("high", language)} onDismiss={onDismiss} />);
    await user.click(screen.getByRole("button", { name: text.dismiss }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("dismiss is also available while low is collapsed", async () => {
    const user = setup();
    const onDismiss = vi.fn();
    render(<ComposerWarning view={viewFor("low", language)} onDismiss={onDismiss} />);
    await user.click(screen.getByRole("button", { name: text.dismiss }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("each Copy button is described by its rewrite (three buttons named Copy stay distinguishable)", () => {
    const view = viewFor("medium", language);
    render(<ComposerWarning view={view} />);
    screen.getAllByRole("button", { name: text.copy }).forEach((button, index) => {
      expect(button).toHaveAccessibleDescription(view.alternatives[index]);
    });
  });
});

describe("ComposerWarning content rules", () => {
  it("shows at most three rewrites", () => {
    const view = { ...viewFor("medium", "en"), alternatives: ["a1", "a2", "a3", "a4"] };
    render(<ComposerWarning view={view} />);
    expect(screen.getAllByRole("button", { name: "Copy" })).toHaveLength(3);
    expect(screen.queryByText("a4")).not.toBeInTheDocument();
  });

  it("with no rewrites it shows the reason and the note, and no 'Other ways' heading", () => {
    const view = { ...viewFor("medium", "en"), alternatives: [] };
    render(<ComposerWarning view={view} />);
    expect(screen.getByText(view.reason)).toBeVisible();
    expect(screen.getByText(getMessages("en").composer.neverChanges)).toBeVisible();
    expect(screen.queryByText("Other ways to say it")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copy" })).not.toBeInTheDocument();
  });

  it("the support (self_harm) variant shows the support card and never any rewrites", () => {
    const base = viewFor("selfHarm", "en");
    expect(base.variant).toBe("support");
    render(<ComposerWarning view={{ ...base, alternatives: ["Maybe say it another way."] }} />);
    expect(screen.getByRole("region", { name: "Support" })).toBeInTheDocument();
    expect(screen.queryByText("Maybe say it another way.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copy" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Warnly warning" })).not.toBeInTheDocument();
  });

  it("does not update state after it was unmounted while a copy was pending", async () => {
    const user = setup();
    let release: () => void = () => {};
    writeText.mockReturnValue(new Promise<void>((resolve) => (release = resolve)));
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = render(<ComposerWarning view={viewFor("medium", "en")} />);
    await user.click(screen.getAllByRole("button", { name: "Copy" })[0]);
    unmount();
    await act(async () => release());
    act(() => void vi.advanceTimersByTime(10_000));
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});
