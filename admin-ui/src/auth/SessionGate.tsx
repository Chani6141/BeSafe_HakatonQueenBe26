import { ErrorState } from "../components/states/ErrorState";
import { LoadingState } from "../components/states/LoadingState";
import { useLanguage } from "../i18n/LanguageProvider";
import { useAuth } from "./AuthProvider";

/**
 * What the whole page shows while the app does not yet know whether the browser has a valid session:
 * a loading state (so neither the sign-in screen nor the dashboard flashes), or, when the server
 * could not be asked, an error with "Try again". Not signed out: the cookie may still be valid.
 */
export function SessionGate() {
  const { t, dir } = useLanguage();
  const { status, retrySession } = useAuth();
  return (
    <main className="session-gate" dir={dir}>
      {status === "unreachable" ? (
        <ErrorState message={t.states.errorNetwork} onRetry={retrySession} />
      ) : (
        <LoadingState />
      )}
    </main>
  );
}

/** True while the app is waiting for, or could not get, the answer about an existing session. */
export function isSessionUndecided(status: string): boolean {
  return status === "checking" || status === "unreachable";
}
