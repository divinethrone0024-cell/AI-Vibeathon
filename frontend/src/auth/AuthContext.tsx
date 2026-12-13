
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import {
  demoAccounts,
  getCurrentUser,
  login as authenticate,
  logout as endSession,
  subscribeToAuthChanges,
  type UserRole as CentralUserRole,
} from "./auth";

// Keep both role names for compatibility with existing components.
export type UserRole =
  | "super_admin"
  | "org_admin"
  | "organization_admin"
  | "operator"
  | "analyst"
  | "viewer";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organization: string;
  organizationId?: string;
}

interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => string | null;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * Converts the centralized authentication user into the format
 * expected by the existing application components.
 */
function convertUser(
  centralUser: ReturnType<typeof getCurrentUser>
): AuthUser | null {
  if (!centralUser) {
    return null;
  }

  return {
    id: centralUser.id,
    name: centralUser.name,
    email: centralUser.email,
    role:
      centralUser.role === "organization_admin"
        ? "org_admin"
        : centralUser.role,
    organization: centralUser.organization,
    organizationId: centralUser.organizationId,
  };
}

/**
 * Reads the currently authenticated user from the centralized
 * authentication session.
 */
function getStoredUser(): AuthUser | null {
  try {
    return convertUser(getCurrentUser());
  } catch {
    return null;
  }
}

/**
 * AuthProvider provides authentication state and functions
 * to all components wrapped inside it.
 */
export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<AuthUser | null>(getStoredUser);

  /**
   * Keep the context synchronized when login/logout happens
   * elsewhere in the application.
   */
  useEffect(() => {
    const refreshUser = () => {
      setUser(getStoredUser());
    };

    const unsubscribe = subscribeToAuthChanges(refreshUser);

    refreshUser();

    return unsubscribe;
  }, []);

  /**
   * Authenticates a user using the centralized authentication
   * system while preserving the original login(email, password)
   * interface used by existing components.
   */
  const login = (
    email: string,
    password: string
  ): string | null => {
    const normalizedEmail = email.trim().toLowerCase();

    const account = demoAccounts.find(
      (item) =>
        item.email.toLowerCase() === normalizedEmail
    );

    if (!account) {
      return "Invalid email or password. Please try again.";
    }

    const authenticatedUser = authenticate(
      email,
      password,
      account.role as CentralUserRole,
      account.organizationId
    );

    if (!authenticatedUser) {
      return (
        "Invalid email or password, or your organization " +
        "does not currently have access."
      );
    }

    const convertedUser = convertUser(authenticatedUser);

    if (!convertedUser) {
      return "Unable to create your user session. Please try again.";
    }

    setUser(convertedUser);

    return null;
  };

  /**
   * Logs out the current user and clears the centralized session.
   */
  const logout = () => {
    endSession();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Custom hook used by components to access authentication state.
 */
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider"
    );
  }

  return context;
}
