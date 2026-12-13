import {
  SUCCESS_VISIBLE_MS,
  dismissSnackbar,
  getSnackbar,
  resetSnackbarForTests,
  showSnackbar,
  subscribeSnackbar,
} from "./snackbarStore";

beforeEach(() => {
  vi.useFakeTimers();
  resetSnackbarForTests();
});
afterEach(() => {
  resetSnackbarForTests();
  vi.useRealTimers();
});

describe("snackbarStore", () => {
  it("starts with no snackbar", () => {
    expect(getSnackbar()).toBeNull();
  });

  it("the success snackbar disappears after exactly 5 seconds", () => {
    expect(SUCCESS_VISIBLE_MS).toBe(5000);
    showSnackbar({ kind: "success", language: "en" });
    vi.advanceTimersByTime(4999);
    expect(getSnackbar()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(getSnackbar()).toBeNull();
  });

  it("the error snackbar stays until it is dismissed", () => {
    showSnackbar({ kind: "error", language: "en", onRetry: () => {} });
    vi.advanceTimersByTime(10 * 60 * 1000);
    expect(getSnackbar()).toMatchObject({ kind: "error" });
    dismissSnackbar();
    expect(getSnackbar()).toBeNull();
  });

  it("shows one snackbar at a time: a new one replaces the current one", () => {
    showSnackbar({ kind: "error", language: "en" });
    showSnackbar({ kind: "success", language: "he" });
    expect(getSnackbar()).toMatchObject({ kind: "success", language: "he" });
  });

  it("the old success timer cannot close a newer snackbar", () => {
    showSnackbar({ kind: "success", language: "en" });
    vi.advanceTimersByTime(3000);
    showSnackbar({ kind: "error", language: "en" }); // replaces it, cancels its timer
    vi.advanceTimersByTime(60000);
    expect(getSnackbar()).toMatchObject({ kind: "error" });
  });

  it("a replaced success gets a fresh 5 seconds", () => {
    showSnackbar({ kind: "success", language: "en" });
    vi.advanceTimersByTime(4000);
    showSnackbar({ kind: "success", language: "en" });
    vi.advanceTimersByTime(4000);
    expect(getSnackbar()).not.toBeNull();
    vi.advanceTimersByTime(1000);
    expect(getSnackbar()).toBeNull();
  });

  it("dismissing with a stale id does nothing", () => {
    const first = showSnackbar({ kind: "error", language: "en" });
    showSnackbar({ kind: "success", language: "en" });
    dismissSnackbar(first);
    expect(getSnackbar()).toMatchObject({ kind: "success" });
  });

  it("notifies subscribers on show and on dismiss, and stops after unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSnackbar(listener);
    showSnackbar({ kind: "error", language: "en" });
    dismissSnackbar();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    showSnackbar({ kind: "error", language: "en" });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("dismissing when nothing is shown does not notify", () => {
    const listener = vi.fn();
    subscribeSnackbar(listener);
    dismissSnackbar();
    expect(listener).not.toHaveBeenCalled();
  });
});
