import { Navigate, Route, Routes } from "react-router";
import { RequireAuth } from "./auth/RequireAuth";
import { DashboardLayout } from "./components/dashboard/DashboardLayout";
import { LoginPage } from "./pages/LoginPage";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { RulesPage } from "./pages/RulesPage";

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<DashboardLayout />}>
          <Route path="/rules" element={<RulesPage />} />
          <Route path="/reports" element={<PlaceholderPage page="reports" />} />
          <Route path="/statistics" element={<PlaceholderPage page="statistics" />} />
        </Route>
      </Route>
      {/* Anything else (including "/") goes to Rules, where the guard decides: dashboard or sign-in. */}
      <Route path="*" element={<Navigate to="/rules" replace />} />
    </Routes>
  );
}
