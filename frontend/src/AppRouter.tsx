
import { Link, Navigate, Route, Routes } from "react-router-dom";

import App from "./App";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import ProtectedRoute from "./auth/ProtectedRoute";
import {
  getCurrentUser,
  getHomeRoute,
} from "./auth/auth";
import SuperAdminPage from "./pages/SuperAdminPage";
import OrganizationAdminPage from "./pages/OrganizationAdminPage";

function HomeRedirect() {
  const user = getCurrentUser();

  if (!user) {
    return <LandingPage />;
  }

  return <Navigate to={getHomeRoute(user.role)} replace />;
}

function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#080D16] px-5 text-center text-white">
      <p className="text-sm font-semibold text-blue-400">404</p>

      <h1 className="mt-3 text-3xl font-bold">
        Page not found
      </h1>

      <p className="mt-3 text-sm text-slate-500">
        The page you're looking for doesn't exist.
      </p>

      <Link
        to="/"
        className="mt-7 rounded-lg bg-blue-600 px-5 py-3 text-xs font-semibold text-white transition hover:bg-blue-500"
      >
        Return home
      </Link>
    </div>
  );
}

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />

      {/* Portal selection, role selection and login screens */}
      <Route path="/login/*" element={<LoginPage />} />

      {/* Super Admin Portal */}
      <Route
        element={
          <ProtectedRoute allowedRoles={["super_admin"]} />
        }
      >
        <Route
          path="/super-admin"
          element={<SuperAdminPage />}
        />
      </Route>

      {/* Organization Admin Portal */}
      <Route
        element={
          <ProtectedRoute allowedRoles={["organization_admin"]} />
        }
      >
        <Route
          path="/organization"
          element={<OrganizationAdminPage />}
        />
      </Route>

      {/* Organization users: Operator, Analyst and Viewer */}
      <Route
        element={
          <ProtectedRoute
            allowedRoles={["operator", "analyst", "viewer"]}
          />
        }
      >
        <Route path="/app/*" element={<App />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
