
import { Navigate, Outlet } from "react-router-dom";
import {
  getCurrentUser,
  getHomeRoute,
  type UserRole,
} from "./auth";

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
}

export default function ProtectedRoute({
  allowedRoles,
}: ProtectedRouteProps) {
  const user = getCurrentUser();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Use the canonical role directly. Do not convert
  // organization_admin into the legacy org_admin role.
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getHomeRoute(user.role)} replace />;
  }

  return <Outlet />;
}
