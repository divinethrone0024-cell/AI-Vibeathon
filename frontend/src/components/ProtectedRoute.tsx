
import {
  Navigate,
  Outlet,
} from "react-router-dom";

import {
  getCurrentUser,
  getHomeRoute,
  type UserRole,
} from "../auth/auth";

type CompatibleUserRole = UserRole | "org_admin";

interface ProtectedRouteProps {
  allowedRoles?: CompatibleUserRole[];
}

export default function ProtectedRoute({
  allowedRoles,
}: ProtectedRouteProps) {
  const user = getCurrentUser();

  // Redirect unauthenticated users to login.
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Support both old and new organization-admin role names.
  const currentRole: CompatibleUserRole =
    user.role === "organization_admin"
      ? "org_admin"
      : user.role;

  // Prevent access when the user's role is not permitted.
  if (allowedRoles && !allowedRoles.includes(currentRole)) {
    return (
      <Navigate
        to={getHomeRoute(user.role)}
        replace
      />
    );
  }

  return <Outlet />;
}
