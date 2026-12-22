import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, useApiClient } from "../api";

/**
 * `checking`: the first answer about an existing session has not arrived yet (nothing is decided).
 * `unreachable`: it could not be found out (server down, timeout, 5xx), which is not the same as signed out.
 */
export type AuthStatus = "checking" | "unreachable" | "signedOut" | "signingIn" | "signedIn";
/** Why the last sign-in attempt did not succeed. `wrong` = server said 401. */
export type LoginError = "wrong" | "empty" | "failed" | null;

type AuthContextValue = {
  status: AuthStatus;
  error: LoginError;
  login: (password: string) => Promise<void>;
  /** Ends the mock/server session AND clears local state (local state is cleared even if the call fails). */
  logout: () => Promise<void>;
  /** For protected screens: a 401 from any call means the session is gone, so go back to sign-in. */
  expireSession: () => void;
  /** Asks the server again whether the session is valid (the "Try again" of the `unreachable` state). */
  retrySession: () => void;
  clearError: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Authentication state lives in memory only (no storage, no cookies read by JS). The real session is
 * the server's HttpOnly cookie, so when the app starts it asks `GET /admin/session` whether that cookie
 * is still valid; this state only decides what the UI shows.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  // The same client instance the protected screens use (see ApiClientProvider).
  const client = useApiClient();
  const [status, setStatus] = useState<AuthStatus>("checking");
  const [error, setError] = useState<LoginError>(null);
  // Guards against a second submit before React has re-rendered with status "signingIn".
  const busy = useRef(false);
  // Counts the decisions made about the session. A session check remembers the number it started
  // with and is ignored if the number has moved on (a sign-in, a sign-out, an expiry, a newer check
  // or an unmount happened meanwhile), so a late answer can never undo a newer state.
  const generation = useRef(0);

  const checkSession = useCallback(async () => {
    const mine = ++generation.current;
    setStatus("checking");
    try {
      const valid = await client.checkSession();
      if (mine === generation.current) setStatus(valid ? "signedIn" : "signedOut");
    } catch (caught) {
      if (mine !== generation.current) return;
      // A 401 never reaches here (it is `false` above); anything else means "could not find out".
      setStatus(caught instanceof ApiError && caught.status === 401 ? "signedOut" : "unreachable");
    }
  }, [client]);

  // On start. The cleanup also covers React StrictMode, which runs this effect, cleans up and runs it
  // again in development: the first check is dropped and only the second one counts.
  useEffect(() => {
    void checkSession();
    return () => {
      generation.current++;
    };
  }, [checkSession]);

  const login = useCallback(
    async (password: string) => {
      if (busy.current) return;
      if (password.trim() === "") {
        setError("empty");
        return;
      }
      busy.current = true;
      generation.current++;
      setError(null);
      setStatus("signingIn");
      try {
        await client.login(password);
        setStatus("signedIn");
      } catch (caught) {
        // A wrong password stays on the sign-in screen as an inline error; no redirect, no reset.
        setError(caught instanceof ApiError && caught.status === 401 ? "wrong" : "failed");
        setStatus("signedOut");
      } finally {
        busy.current = false;
      }
    },
    [client],
  );

  const logout = useCallback(async () => {
    generation.current++;
    try {
      await client.logout();
    } catch {
      // The session may already be gone (401) or the server unreachable: the user still leaves.
    } finally {
      setError(null);
      setStatus("signedOut");
    }
  }, [client]);

  const expireSession = useCallback(() => {
    generation.current++;
    setError(null);
    setStatus("signedOut");
  }, []);

  const retrySession = useCallback(() => {
    void checkSession();
  }, [checkSession]);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo(
    () => ({ status, error, login, logout, expireSession, retrySession, clearError }),
    [status, error, login, logout, expireSession, retrySession, clearError],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}
