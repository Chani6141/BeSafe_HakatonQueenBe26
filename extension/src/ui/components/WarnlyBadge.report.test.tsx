import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fixtureFor, type FixtureId } from "../../../playground/fixtures";
import { toBadgeViewModel } from "../contract/adapters";
import type { Language } from "../contract/types";
import { getMessages } from "../i18n/messages";
import { closeSnackbar, disposeSnackbarHost } from "../snackbar/snackbarHost";
import { SUCCESS_VISIBLE_MS, getSnackbar, resetSnackbarForTests } from "../snackbar/snackbarStore";
import type { BadgeViewModel } from "../viewModels";
import { WarnlyBadge } from "./WarnlyBadge";

function view(id: FixtureId, language: Language = "en"): BadgeViewModel {
  return toBadgeViewModel(fixtureFor(id, language))!;
}
function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const badge = () => screen.getAllByRole("button", { name: /Warnly:|Warnly /i })[0];
const dialog = () => screen.getByRole("dialog");
const reportButton = (language: Language = "en") =>
  within(dialog()).getByRole("button", {
    name: new RegExp(Object.values(getMessages(language).report).join("|")),
  });
/** The snackbar lives in its own shadow root on the page (not inside the badge). */
const snackbarRoot = () =>
  document.body.querySelector(":scope > warnly-ui")?.shadowRoot ?? null;

beforeEach(() => resetSnackbarForTests());
afterEach(async () => {
  await act(async () => disposeSnackbarHost());
  resetSnackbarForTests();
  vi.useRealTimers();
});

describe.each(["en", "he"] as const)("Report button in the popover (%s)", (language) => {
  const messages = getMessages(language);

  it("shows the Report button and the privacy note under the explanation", async () => {
    render(<WarnlyBadge view={view("medium", language)} onReport={async () => {}} />);
    await userEvent.click(badge());
    expect(within(dialog()).getByRole("button", { name: messages.report.default })).toBeInTheDocument();
    expect(within(dialog()).getByText(messages.popover.privacyNote)).toBeInTheDocument();
  });

  it("success: Sending… then 'already reported', with a success snackbar in this language", async () => {
    const d = deferred();
    render(<WarnlyBadge view={view("medium", language)} onReport={() => d.promise} />);
    await userEvent.click(badge());
    await userEvent.click(reportButton(language));

    expect(reportButton(language)).toHaveTextContent(messages.report.pending);
    expect(dialog()).toBeInTheDocument(); // "The popover stays open"
    expect(snackbarRoot()).toBeNull();

    await act(async () => d.resolve());
    expect(reportButton(language)).toHaveTextContent(messages.report.alreadyReported);
    expect(snackbarRoot()!.querySelector('[role="status"]')).toHaveTextContent(messages.snackbar.success);
    expect(dialog()).toBeInTheDocument();
  });

  it("failure: the button returns to Report and an error snackbar with 'Try again' appears", async () => {
    render(<WarnlyBadge view={view("medium", language)} onReport={() => Promise.reject(new Error("x"))} />);
    await userEvent.click(badge());
    await userEvent.click(reportButton(language));
    expect(reportButton(language)).toHaveTextContent(messages.report.default);
    const alert = snackbarRoot()!.querySelector('[role="alert"]')!;
    expect(alert).toHaveTextContent(messages.snackbar.error);
    expect(within(alert as HTMLElement).getByRole("button", { name: messages.snackbar.tryAgain })).toBeInTheDocument();
  });
});

describe("Report button behaviour", () => {
  it("sends one report even after a double click", async () => {
    const d = deferred();
    const onReport = vi.fn(() => d.promise);
    render(<WarnlyBadge view={view("medium")} onReport={onReport} />);
    await userEvent.click(badge());
    await userEvent.dblClick(reportButton());
    await userEvent.click(reportButton());
    expect(onReport).toHaveBeenCalledTimes(1);
    await act(async () => d.resolve());
  });

  it("'Try again' sends the report again; the button is Sending… and then reported", async () => {
    const attempts = [deferred(), deferred()];
    let n = 0;
    const onReport = vi.fn(() => attempts[n++].promise);
    render(<WarnlyBadge view={view("medium")} onReport={onReport} />);
    await userEvent.click(badge());
    await userEvent.click(reportButton());
    await act(async () => attempts[0].reject(new Error("offline")));

    const retry = within(snackbarRoot()!.querySelector('[role="alert"]') as HTMLElement).getByRole("button", {
      name: "Try again",
    });
    await userEvent.click(retry);
    expect(onReport).toHaveBeenCalledTimes(2);
    expect(reportButton()).toHaveTextContent("Sending…");
    expect(getSnackbar()).toBeNull(); // the error is replaced while it retries

    await act(async () => attempts[1].resolve());
    expect(reportButton()).toHaveTextContent("You already reported this");
    expect(snackbarRoot()!.querySelector('[role="status"]')).toBeInTheDocument();
  });

  it("the success snackbar goes away after 5 seconds and the button stays 'already reported'", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<WarnlyBadge view={view("medium")} onReport={async () => {}} />);
    await userEvent.click(badge());
    await userEvent.click(reportButton());
    expect(snackbarRoot()).not.toBeNull();
    await act(async () => void vi.advanceTimersByTime(SUCCESS_VISIBLE_MS));
    expect(snackbarRoot()).toBeNull();
    expect(reportButton()).toHaveTextContent("You already reported this");
  });

  it("the error snackbar does not go away by itself", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<WarnlyBadge view={view("medium")} onReport={() => Promise.reject(new Error("x"))} />);
    await userEvent.click(badge());
    await userEvent.click(reportButton());
    await act(async () => void vi.advanceTimersByTime(10 * 60 * 1000));
    expect(snackbarRoot()!.querySelector('[role="alert"]')).toBeInTheDocument();
  });

  it("closing the popover while Sending… keeps the state, and the result still arrives", async () => {
    const user = userEvent.setup();
    const d = deferred();
    render(<WarnlyBadge view={view("medium")} onReport={() => d.promise} />);
    await user.click(badge());
    await user.click(reportButton());
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(badge());
    expect(reportButton()).toHaveTextContent("Sending…"); // still pending
    await act(async () => d.resolve());
    expect(reportButton()).toHaveTextContent("You already reported this");
  });

  it("a reported item stays reported when the popover is reopened", async () => {
    const user = userEvent.setup();
    const onReport = vi.fn(async () => {});
    render(<WarnlyBadge view={view("medium")} onReport={onReport} />);
    await user.click(badge());
    await user.click(reportButton());
    await user.keyboard("{Escape}");
    await user.click(badge());
    expect(reportButton()).toHaveTextContent("You already reported this");
    await user.click(reportButton());
    expect(onReport).toHaveBeenCalledTimes(1);
  });

  it("starts as 'already reported' when the view says so, and never calls onReport", async () => {
    const onReport = vi.fn(async () => {});
    render(<WarnlyBadge view={{ ...view("medium"), alreadyReported: true }} onReport={onReport} />);
    await userEvent.click(badge());
    expect(reportButton()).toHaveTextContent("You already reported this");
    await userEvent.click(reportButton());
    expect(onReport).not.toHaveBeenCalled();
    expect(snackbarRoot()).toBeNull();
  });

  it("has no Report button when no onReport handler is given", async () => {
    render(<WarnlyBadge view={view("medium")} />);
    await userEvent.click(badge());
    expect(within(dialog()).queryByText("Report to the Warnly team")).toBeNull();
    expect(within(dialog()).queryByText(/Reports go only/)).toBeNull();
  });

  it("the Report button works from the keyboard", async () => {
    const user = userEvent.setup();
    const onReport = vi.fn(async () => {});
    render(<WarnlyBadge view={view("medium")} onReport={onReport} />);
    await user.click(badge());
    await user.tab(); // close
    await user.tab(); // Report
    expect(reportButton()).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onReport).toHaveBeenCalledTimes(1);
    expect(reportButton()).toHaveFocus(); // focus is not lost while Sending…
  });

  it("clicking our own snackbar does not close the popover (the retry flow needs it open)", async () => {
    render(<WarnlyBadge view={view("medium")} onReport={() => Promise.reject(new Error("x"))} />);
    await userEvent.click(badge());
    await userEvent.click(reportButton());
    const close = snackbarRoot()!.querySelector<HTMLButtonElement>(".snackbar__close")!;
    await userEvent.click(close);
    expect(snackbarRoot()).toBeNull();
    expect(dialog()).toBeInTheDocument();
  });

  it("a click elsewhere on the page still closes the popover while a snackbar is shown", async () => {
    render(
      <>
        <WarnlyBadge view={view("medium")} onReport={() => Promise.reject(new Error("x"))} />
        <button type="button">elsewhere</button>
      </>,
    );
    await userEvent.click(badge());
    await userEvent.click(reportButton());
    await userEvent.click(screen.getByText("elsewhere"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(snackbarRoot()).not.toBeNull(); // the error message stays: "stays until clicked"
  });

});

describe("focus when the snackbar goes away", () => {
  const snackButton = (selector: string) => snackbarRoot()!.querySelector<HTMLButtonElement>(selector)!;

  it("Try again: focus moves to the Report button (pending) instead of falling to the page", async () => {
    const attempt = deferred();
    let n = 0;
    render(<WarnlyBadge view={view("medium")} onReport={() => (n++ === 0 ? Promise.reject(new Error("x")) : attempt.promise)} />);
    await userEvent.click(badge());
    await userEvent.click(reportButton());
    await userEvent.click(snackButton(".snackbar__retry"));
    await act(async () => {}); // let the snackbar's host unmount
    expect(snackbarRoot()).toBeNull();
    expect(reportButton()).toHaveTextContent("Sending…");
    expect(reportButton()).toHaveFocus();
    await act(async () => attempt.resolve());
  });

  it("closing with X while the popover is open: focus goes to the Report button", async () => {
    render(<WarnlyBadge view={view("medium")} onReport={async () => {}} />);
    await userEvent.click(badge());
    await userEvent.click(reportButton());
    await userEvent.click(snackButton(".snackbar__close"));
    await act(async () => {});
    expect(snackbarRoot()).toBeNull();
    expect(reportButton()).toHaveFocus();
  });

  it("closing with X after the popover was closed: focus goes to the badge", async () => {
    const user = userEvent.setup();
    render(<WarnlyBadge view={view("medium")} onReport={async () => {}} />);
    await user.click(badge());
    await user.click(reportButton());
    await user.keyboard("{Escape}"); // popover closed, focus on the badge
    await user.click(snackButton(".snackbar__close"));
    await act(async () => {});
    expect(snackbarRoot()).toBeNull();
    expect(badge()).toHaveFocus();
  });

  it("a snackbar that times out while it has keyboard focus hands focus back", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<WarnlyBadge view={view("medium")} onReport={async () => {}} />);
    await userEvent.click(badge());
    await userEvent.click(reportButton());
    act(() => snackButton(".snackbar__close").focus());
    expect(snackbarRoot()!.activeElement).toBe(snackButton(".snackbar__close"));
    await act(async () => void vi.advanceTimersByTime(SUCCESS_VISIBLE_MS));
    expect(snackbarRoot()).toBeNull();
    expect(reportButton()).toHaveFocus();
  });

  it("does NOT steal focus when the user is working elsewhere", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(
      <>
        <WarnlyBadge view={view("medium")} onReport={async () => {}} />
        <button type="button">elsewhere</button>
      </>,
    );
    await userEvent.click(badge());
    await userEvent.click(reportButton());
    await userEvent.click(screen.getByText("elsewhere")); // popover closes, focus is on the page
    expect(snackbarRoot()).not.toBeNull();
    await act(async () => void vi.advanceTimersByTime(SUCCESS_VISIBLE_MS));
    expect(snackbarRoot()).toBeNull();
    expect(screen.getByText("elsewhere")).toHaveFocus();
  });

  it("does NOT steal focus when the user tabbed away from the snackbar before it went away", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(
      <>
        <WarnlyBadge view={view("medium")} onReport={async () => {}} />
        <button type="button">elsewhere</button>
      </>,
    );
    await userEvent.click(badge());
    await userEvent.click(reportButton());
    act(() => snackButton(".snackbar__close").focus());
    act(() => screen.getByText("elsewhere").focus());
    await act(async () => {});
    await act(async () => void vi.advanceTimersByTime(SUCCESS_VISIBLE_MS));
    expect(screen.getByText("elsewhere")).toHaveFocus();
  });

  it("does not move focus when the snackbar never had it", async () => {
    render(<WarnlyBadge view={view("medium")} onReport={async () => {}} />);
    await userEvent.click(badge());
    await userEvent.click(reportButton());
    expect(reportButton()).toHaveFocus();
    act(() => closeSnackbar());
    await act(async () => {});
    expect(reportButton()).toHaveFocus();
  });
});

describe("latest props are used after a re-render (refs updated after commit)", () => {
  it("a re-render with a new onReport sends the report to the new handler", async () => {
    const oldReport = vi.fn(async () => {});
    const newReport = vi.fn(async () => {});
    const { rerender } = render(<WarnlyBadge view={view("medium")} onReport={oldReport} />);
    rerender(<WarnlyBadge view={view("medium")} onReport={newReport} />);
    await userEvent.click(badge());
    await userEvent.click(reportButton());
    expect(newReport).toHaveBeenCalledTimes(1);
    expect(oldReport).not.toHaveBeenCalled();
  });

  it("re-rendering many times keeps the popover open (stable anchor ref, no loop)", async () => {
    const onReport = async () => {};
    const { rerender } = render(<WarnlyBadge view={view("medium")} onReport={onReport} />);
    await userEvent.click(badge());
    for (let i = 0; i < 5; i += 1) rerender(<WarnlyBadge view={view("medium")} onReport={onReport} />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
