import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "./AuthProvider";

/**
 * Route guard for everything inside the dashboard. Until the user is signed in it renders
 * nothing but a redirect to /login: no protected component mounts, so none can fetch or flash.
 */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status !== "signedIn") {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}
