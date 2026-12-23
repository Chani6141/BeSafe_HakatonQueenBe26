import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export type AsyncState<T> =
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; error: unknown };

export type AsyncResource<T> = AsyncState<T> & { reload: () => void };

/**
 * Runs `load` on mount and whenever its identity changes (wrap it in useCallback), and again on
 * `reload()`. A result that arrives after the component left, after `load` changed or after a
 * newer reload is ignored, so a slow old request can never overwrite a newer one.
 */
export function useAsync<T>(load: () => Promise<T>, onError?: (error: unknown) => void): AsyncResource<T> {
  const [state, setState] = useState<AsyncState<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const onErrorRef = useRef(onError);
  useLayoutEffect(() => {
    onErrorRef.current = onError;
  });

  useEffect(() => {
    let current = true;
    setState((previous) => (previous.status === "loading" ? previous : { status: "loading" }));
    load().then(
      (data) => {
        if (current) setState({ status: "success", data });
      },
      (error: unknown) => {
        if (!current) return;
        setState({ status: "error", error });
        onErrorRef.current?.(error);
      },
    );
    return () => {
      current = false;
    };
  }, [load, attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  return { ...state, reload };
}
