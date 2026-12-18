import { useCallback } from "react";
import { ApiError } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { useAsync, type AsyncResource } from "./useAsync";

/**
 * useAsync for protected screens: a 401 means the session is gone (expired or ended elsewhere),
 * so the user is sent back to sign-in instead of seeing an error. Any other failure becomes the
 * "error" state with a retry.
 */
export function useApiResource<T>(load: () => Promise<T>): AsyncResource<T> {
  const { expireSession } = useAuth();
  const onError = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) expireSession();
    },
    [expireSession],
  );
  return useAsync(load, onError);
}
