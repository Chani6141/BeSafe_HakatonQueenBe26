import { Navigate, Route, Routes } from "react-router";
import { RequireAuth } from "./auth/RequireAuth";
import { DashboardLayout } from "./components/dashboard/DashboardLayout";
import { LoginPage } from "./pages/LoginPage";
import { RuleEditorPage } from "./pages/RuleEditorPage";
import { ReportsPage } from "./pages/ReportsPage";
import { StatsPage } from "./pages/StatsPage";
import { RulesPage } from "./pages/RulesPage";
import { WatchlistPage } from "./watchlist/WatchlistPage";

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<DashboardLayout />}>
          <Route path="/rules" element={<RulesPage />} />
          <Route path="/rules/:ruleId" element={<RuleEditorPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/statistics" element={<StatsPage />} />
          <Route path="/watchlist" element={<WatchlistPage />} />
        </Route>
      </Route>
      {/* Anything else (including "/") goes to Rules, where the guard decides: dashboard or sign-in. */}
      <Route path="*" element={<Navigate to="/rules" replace />} />
    </Routes>
  );
}
