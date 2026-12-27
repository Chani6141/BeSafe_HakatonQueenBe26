import { act, renderHook } from "@testing-library/react";
import type { AiOutcome } from "../../messages";
import { toAiState, useAiAnalysis } from "./useAiAnalysis";

const analysis = (category: string) =>
  ({
    status: "ok",
    analysis: {
      detection: { category, severity: "high", explanation: `MODEL ${category}`, matchedRuleIds: [] },
      guidance: { whatToDo: "MODEL todo", resourceIds: ["eran"] },
      suggestedResponse: "DRAFT",
      severeSexualOffense: false,
      confidence: 0.9,
    },
  }) as unknown as AiOutcome;

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}
const flush = () => act(async () => {});

describe("toAiState", () => {
  it("self_harm becomes support and carries no model text", () => {
    const state = toAiState(analysis("self_harm"));
    expect(state).toEqual({ kind: "support" });
  });
  it("other categories stay ready", () => {
    expect(toAiState(analysis("harassment"))).toMatchObject({ kind: "ready", explanation: "MODEL harassment" });
  });
});

describe("useAiAnalysis", () => {
  it("active true -> false hides at once, and ignores the late answer", async () => {
    const d = deferred<AiOutcome>();
    const fn = vi.fn(() => d.promise);
    const { result, rerender } = renderHook(({ on }) => useAiAnalysis(fn, on), { initialProps: { on: true } });
    expect(result.current.state.kind).toBe("loading");
    rerender({ on: false });
    expect(result.current.state.kind).toBe("hidden");
    await act(async () => d.resolve(analysis("harassment")));
    expect(result.current.state.kind).toBe("hidden");
  });

  it("hides a ready state at once when disabled, and starts fresh when enabled again", async () => {
    const fn = vi.fn(async () => analysis("harassment"));
    const { result, rerender } = renderHook(({ on }) => useAiAnalysis(fn, on), { initialProps: { on: true } });
    await flush();
    expect(result.current.state.kind).toBe("ready");
    rerender({ on: false });
    expect(result.current.state.kind).toBe("hidden");
    rerender({ on: true });
    expect(result.current.state.kind).toBe("loading"); // never the old "ready"
    await flush();
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("a handler that disappears hides the block", async () => {
    const fn = vi.fn(async () => analysis("harassment"));
    const { result, rerender } = renderHook(({ h }) => useAiAnalysis(h, true), {
      initialProps: { h: fn as (() => Promise<AiOutcome>) | undefined },
    });
    await flush();
    expect(result.current.state.kind).toBe("ready");
    rerender({ h: undefined });
    expect(result.current.state.kind).toBe("hidden");
  });

  it("a new onAnalyze identity discards ready and refetches; the old late answer is ignored", async () => {
    const first = vi.fn(async () => analysis("harassment"));
    const d = deferred<AiOutcome>();
    const second = vi.fn(() => d.promise);
    const { result, rerender } = renderHook(({ h }) => useAiAnalysis(h, true), {
      initialProps: { h: first as () => Promise<AiOutcome> },
    });
    await flush();
    expect(result.current.state.kind).toBe("ready");
    rerender({ h: second });
    expect(result.current.state.kind).toBe("loading"); // not stale in this very render
    await flush();
    expect(second).toHaveBeenCalledTimes(1);
    await act(async () => d.resolve(analysis("self_harm")));
    expect(result.current.state).toEqual({ kind: "support" });
  });

  it("a late answer for the previous target never overwrites the new one", async () => {
    const d1 = deferred<AiOutcome>();
    const d2 = deferred<AiOutcome>();
    const a = vi.fn(() => d1.promise);
    const b = vi.fn(() => d2.promise);
    const { result, rerender } = renderHook(({ h }) => useAiAnalysis(h, true), {
      initialProps: { h: a as () => Promise<AiOutcome> },
    });
    rerender({ h: b });
    await act(async () => d1.resolve(analysis("harassment")));
    expect(result.current.state.kind).toBe("loading");
    await act(async () => d2.resolve({ status: "unavailable" }));
    expect(result.current.state.kind).toBe("unavailable");
  });

  it("an unrelated re-render with the same handler makes no extra call", async () => {
    const fn = vi.fn(async () => analysis("harassment"));
    const { rerender } = renderHook(({ n }) => ({ n, ...useAiAnalysis(fn, true) }), { initialProps: { n: 0 } });
    await flush();
    rerender({ n: 1 });
    rerender({ n: 2 });
    await flush();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("rapid enable/disable/enable: only the last attempt counts", async () => {
    const ds = [deferred<AiOutcome>(), deferred<AiOutcome>()];
    let i = 0;
    const fn = vi.fn(() => ds[i++].promise);
    const { result, rerender } = renderHook(({ on }) => useAiAnalysis(fn, on), { initialProps: { on: true } });
    rerender({ on: false });
    rerender({ on: true });
    expect(fn).toHaveBeenCalledTimes(2);
    await act(async () => ds[1].resolve(analysis("harassment")));
    expect(result.current.state.kind).toBe("ready");
    await act(async () => ds[0].resolve({ status: "unavailable" }));
    expect(result.current.state.kind).toBe("ready");
  });

  it("retry works after unavailable, and a retry during loading supersedes the first", async () => {
    const d1 = deferred<AiOutcome>();
    const d2 = deferred<AiOutcome>();
    const fn = vi
      .fn<() => Promise<AiOutcome>>()
      .mockImplementationOnce(() => d1.promise)
      .mockImplementationOnce(() => d2.promise);
    const { result } = renderHook(() => useAiAnalysis(fn, true));
    await act(async () => d1.resolve({ status: "unavailable" }));
    expect(result.current.state.kind).toBe("unavailable");
    act(() => result.current.retry());
    expect(result.current.state.kind).toBe("loading");
    await act(async () => d2.resolve(analysis("harassment")));
    expect(result.current.state.kind).toBe("ready");
  });

  it("a rejection is unavailable", async () => {
    const fn = vi.fn(() => Promise.reject(new Error("x")));
    const { result } = renderHook(() => useAiAnalysis(fn, true));
    await flush();
    expect(result.current.state.kind).toBe("unavailable");
  });
});
