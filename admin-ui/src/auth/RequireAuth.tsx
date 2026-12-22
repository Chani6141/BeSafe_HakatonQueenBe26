import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "./AuthProvider";
import { SessionGate, isSessionUndecided } from "./SessionGate";

/**
 * Route guard for everything inside the dashboard. While the session is being checked it shows only
 * a loading state (or a retry, if the server could not be asked); once the answer is "not signed in" it
 * renders nothing but a redirect to /login. No protected component mounts before sign-in is known, so
 * none can fetch or flash.
 */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (isSessionUndecided(status)) return <SessionGate />;
  if (status !== "signedIn") {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}
