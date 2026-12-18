import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, useApiClient } from "../api";

export type AuthStatus = "signedOut" | "signingIn" | "signedIn";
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
  clearError: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Authentication state lives in memory only (no storage, no cookies read by JS), so a refresh
 * signs the user out. The real session is the server's HttpOnly cookie; this state only decides
 * what the UI shows.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  // The same client instance the protected screens use (see ApiClientProvider).
  const client = useApiClient();
  const [status, setStatus] = useState<AuthStatus>("signedOut");
  const [error, setError] = useState<LoginError>(null);
  // Guards against a second submit before React has re-rendered with status "signingIn".
  const busy = useRef(false);

  const login = useCallback(
    async (password: string) => {
      if (busy.current) return;
      if (password.trim() === "") {
        setError("empty");
        return;
      }
      busy.current = true;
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
    setError(null);
    setStatus("signedOut");
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo(
    () => ({ status, error, login, logout, expireSession, clearError }),
    [status, error, login, logout, expireSession, clearError],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}
