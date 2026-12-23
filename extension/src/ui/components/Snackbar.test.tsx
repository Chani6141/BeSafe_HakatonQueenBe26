import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getMessages } from "../i18n/messages";
import { disposeSnackbarHost, closeSnackbar, presentSnackbar } from "../snackbar/snackbarHost";
import { SUCCESS_VISIBLE_MS, getSnackbar, resetSnackbarForTests } from "../snackbar/snackbarStore";
import { Snackbar } from "./Snackbar";

const message = (kind: "success" | "error", language: "en" | "he", onRetry?: () => void) => ({
  id: 1,
  kind,
  language,
  onRetry,
});

describe.each(["en", "he"] as const)("Snackbar component (%s)", (language) => {
  const messages = getMessages(language).snackbar;

  it("success: polite status with the thank-you text and a close button, no retry", async () => {
    const onClose = vi.fn();
    render(<Snackbar message={message("success", language)} onClose={onClose} />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent(messages.success);
    expect(screen.queryByRole("button", { name: messages.tryAgain })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: messages.close }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("error: alert with the failure text, 'Try again' and close", async () => {
    const onRetry = vi.fn();
    const onClose = vi.fn();
    render(<Snackbar message={message("error", language, onRetry)} onClose={onClose} />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(messages.error);
    await userEvent.click(screen.getByRole("button", { name: messages.tryAgain }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: messages.close }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("Snackbar behaviour", () => {
  it("does not take focus when it appears", () => {
    render(
      <>
        <button type="button">page</button>
        <Snackbar message={message("error", "en", () => {})} onClose={() => {}} />
      </>,
    );
    screen.getByText("page").focus();
    expect(screen.getByText("page")).toHaveFocus();
  });

  it("an error without a retry callback has no 'Try again' button", () => {
    render(<Snackbar message={message("error", "en")} onClose={() => {}} />);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});

describe("snackbar host on the page", () => {
  beforeEach(() => resetSnackbarForTests());
  afterEach(async () => {
    await act(async () => disposeSnackbarHost());
    resetSnackbarForTests();
    vi.useRealTimers();
  });

  const hosts = () => document.body.querySelectorAll(":scope > warnly-ui");
  const text = () => hosts()[0]?.shadowRoot?.textContent ?? "";

  it("adds one host to the page while a snackbar is shown and removes it afterwards", async () => {
    expect(hosts()).toHaveLength(0);
    await act(async () => void presentSnackbar({ kind: "success", language: "en" }));
    expect(hosts()).toHaveLength(1);
    expect(text()).toContain("Thanks, the Warnly team got it");
    await act(async () => closeSnackbar());
    expect(hosts()).toHaveLength(0);
  });

  it("its host takes no space in the page flow (it must not make Instagram's page taller)", async () => {
    await act(async () => void presentSnackbar({ kind: "success", language: "en" }));
    const style = (hosts()[0] as HTMLElement).style;
    expect(style.position).toBe("fixed");
    expect(style.width).toBe("0px");
    expect(style.height).toBe("0px");
  });

  it("success disappears by itself after 5 seconds, the host with it", async () => {
    vi.useFakeTimers();
    await act(async () => void presentSnackbar({ kind: "success", language: "en" }));
    expect(hosts()).toHaveLength(1);
    await act(async () => void vi.advanceTimersByTime(SUCCESS_VISIBLE_MS));
    expect(getSnackbar()).toBeNull();
    expect(hosts()).toHaveLength(0);
  });

  it("error stays after a long time", async () => {
    vi.useFakeTimers();
    await act(async () => void presentSnackbar({ kind: "error", language: "en", onRetry: () => {} }));
    await act(async () => void vi.advanceTimersByTime(60_000));
    expect(hosts()).toHaveLength(1);
    expect(hosts()[0].shadowRoot!.querySelector('[role="alert"]')).not.toBeNull();
  });

  it("one snackbar at a time: a new message replaces the old one in the same host", async () => {
    await act(async () => void presentSnackbar({ kind: "error", language: "en", onRetry: () => {} }));
    await act(async () => void presentSnackbar({ kind: "success", language: "en" }));
    expect(hosts()).toHaveLength(1);
    expect(hosts()[0].shadowRoot!.querySelectorAll('[role="alert"], [role="status"]')).toHaveLength(1);
    expect(text()).toContain("Thanks");
    expect(text()).not.toContain("Couldn't");
  });

  it("a message in the other language gets a host with that language and direction", async () => {
    await act(async () => void presentSnackbar({ kind: "success", language: "en" }));
    await act(async () => void presentSnackbar({ kind: "error", language: "he", onRetry: () => {} }));
    await act(async () => {}); // let the deferred unmount of the old host run
    expect(hosts()).toHaveLength(1);
    const root = hosts()[0].shadowRoot!.querySelector(".warnly-root")!;
    expect(root).toHaveAttribute("dir", "rtl");
    expect(root).toHaveAttribute("lang", "he");
    expect(text()).toContain("הדיווח לא נשלח");
  });

  it("closing with the X removes it", async () => {
    await act(async () => void presentSnackbar({ kind: "success", language: "en" }));
    const close = hosts()[0].shadowRoot!.querySelector<HTMLButtonElement>(".snackbar__close")!;
    await act(async () => close.click());
    expect(hosts()).toHaveLength(0);
  });
});
