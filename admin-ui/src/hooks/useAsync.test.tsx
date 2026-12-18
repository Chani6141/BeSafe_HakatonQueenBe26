import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../api";
import { useAsync } from "./useAsync";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("useAsync", () => {
  it("starts loading, then succeeds with the data", async () => {
    const load = vi.fn().mockResolvedValue(42);
    const { result } = renderHook(() => useAsync(load));
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current).toMatchObject({ status: "success", data: 42 }));
  });

  it("reports an error and calls onError", async () => {
    const failure = new ApiError(500, "INTERNAL_ERROR", "Internal server error.");
    const onError = vi.fn();
    const load = () => Promise.reject(failure);
    const { result } = renderHook(() => useAsync(load, onError));
    await waitFor(() => expect(result.current).toMatchObject({ status: "error", error: failure }));
    expect(onError).toHaveBeenCalledWith(failure);
  });

  it("reload goes back to loading and loads again", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce("ok");
    const { result } = renderHook(() => useAsync(load));
    await waitFor(() => expect(result.current.status).toBe("error"));
    act(() => result.current.reload());
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current).toMatchObject({ status: "success", data: "ok" }));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("ignores a stale result that arrives after a newer reload", async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const load = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result } = renderHook(() => useAsync(load));
    act(() => result.current.reload());
    await act(async () => second.resolve("new"));
    await act(async () => first.resolve("old"));
    expect(result.current).toMatchObject({ status: "success", data: "new" });
  });

  it("does not update after unmount", async () => {
    const pending = deferred<string>();
    const onError = vi.fn();
    const { unmount } = renderHook(() => useAsync(() => pending.promise, onError));
    unmount();
    await act(async () => pending.reject(new Error("late")));
    expect(onError).not.toHaveBeenCalled();
  });
});
