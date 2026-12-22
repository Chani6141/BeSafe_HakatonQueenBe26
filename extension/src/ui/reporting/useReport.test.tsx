import { act, renderHook } from "@testing-library/react";
import { disposeSnackbarHost } from "../snackbar/snackbarHost";
import { getSnackbar, resetSnackbarForTests } from "../snackbar/snackbarStore";
import { useReport } from "./useReport";

/** A promise the test settles by hand, so "pending" can be observed. */
function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => resetSnackbarForTests());
afterEach(async () => {
  await act(async () => disposeSnackbarHost());
  resetSnackbarForTests();
});

const setup = (onReport: () => Promise<void>, alreadyReported = false, language: "en" | "he" = "en") =>
  renderHook(() => useReport({ onReport, alreadyReported, language }));

describe("useReport", () => {
  it("starts idle, or reported when the item was already reported", () => {
    expect(setup(async () => {}).result.current.status).toBe("idle");
    expect(setup(async () => {}, true).result.current.status).toBe("reported");
  });

  it("goes idle -> pending -> reported, and shows the success snackbar only after the report resolved", async () => {
    const d = deferred();
    const { result } = setup(() => d.promise);

    act(() => void result.current.report());
    expect(result.current.status).toBe("pending");
    expect(getSnackbar()).toBeNull(); // not announced before the report is really sent

    await act(async () => d.resolve());
    expect(result.current.status).toBe("reported");
    expect(getSnackbar()).toMatchObject({ kind: "success", language: "en" });
  });

  it("sends exactly one report even if requested twice in the same tick", async () => {
    const d = deferred();
    const onReport = vi.fn(() => d.promise);
    const { result } = setup(onReport);

    act(() => {
      void result.current.report();
      void result.current.report();
      void result.current.report();
    });
    expect(onReport).toHaveBeenCalledTimes(1);
    await act(async () => d.resolve());
    await act(async () => void result.current.report()); // already reported: ignored too
    expect(onReport).toHaveBeenCalledTimes(1);
  });

  it("a rejected report returns the button to idle and shows the error snackbar with a retry", async () => {
    const { result } = setup(() => Promise.reject(new Error("offline")));
    await act(async () => void result.current.report());
    expect(result.current.status).toBe("idle");
    expect(getSnackbar()).toMatchObject({ kind: "error" });
    expect(getSnackbar()?.onRetry).toBeTypeOf("function");
  });

  it("a report that throws synchronously counts as a failure", async () => {
    const { result } = setup(() => {
      throw new Error("sync");
    });
    await act(async () => void result.current.report());
    expect(result.current.status).toBe("idle");
    expect(getSnackbar()).toMatchObject({ kind: "error" });
  });

  it("'Try again' sends the report again and puts the button back to pending", async () => {
    const attempts = [deferred(), deferred()];
    let n = 0;
    const onReport = vi.fn(() => attempts[n++].promise);
    const { result } = setup(onReport);

    await act(async () => {
      void result.current.report();
      attempts[0].reject(new Error("offline"));
    });
    expect(getSnackbar()).toMatchObject({ kind: "error" });

    act(() => getSnackbar()!.onRetry!());
    expect(onReport).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe("pending");
    expect(getSnackbar()).toBeNull(); // the old error is gone while retrying

    await act(async () => attempts[1].resolve());
    expect(result.current.status).toBe("reported");
    expect(getSnackbar()).toMatchObject({ kind: "success" });
  });

  it("while pending, the error snackbar's retry cannot start a second report", async () => {
    const d = deferred();
    const onReport = vi.fn(() => d.promise);
    const { result } = setup(onReport);
    act(() => void result.current.report());
    act(() => void result.current.report());
    expect(onReport).toHaveBeenCalledTimes(1);
  });

  it("the snackbar speaks the language of the item", async () => {
    const { result } = setup(async () => {}, false, "he");
    await act(async () => void result.current.report());
    expect(getSnackbar()).toMatchObject({ kind: "success", language: "he" });
  });

  it("still shows the result if the component is gone when the report settles", async () => {
    const d = deferred();
    const { result, unmount } = setup(() => d.promise);
    act(() => void result.current.report());
    unmount();
    await act(async () => d.resolve());
    expect(getSnackbar()).toMatchObject({ kind: "success" });
  });

  it("late 'already reported' data moves an idle button to reported, never the other way", () => {
    let already = false;
    const { result, rerender } = renderHook(() =>
      useReport({ onReport: async () => {}, alreadyReported: already, language: "en" }),
    );
    expect(result.current.status).toBe("idle");
    already = true;
    rerender();
    expect(result.current.status).toBe("reported");
    already = false;
    rerender();
    expect(result.current.status).toBe("reported");
  });
});
