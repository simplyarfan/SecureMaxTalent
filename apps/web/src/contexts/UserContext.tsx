"use client";

import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { useRouter } from "next/navigation";

export type UserRole = "RECRUITER" | "HIRING_MANAGER" | "ADMIN";

interface User {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  avatarUrl: string | null;
  emailVerified?: boolean;
  microsoftConnected?: boolean;
  microsoftEmail?: string | null;
}

interface UserContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isHiringManager: boolean;
  isRecruiter: boolean;
  isAdmin: boolean;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  connectMicrosoft: () => void;
}

const UserContext = createContext<UserContextType>({
  user: null,
  isLoading: true,
  isAuthenticated: false,
  isHiringManager: false,
  isRecruiter: false,
  isAdmin: false,
  logout: async () => {},
  refreshUser: async () => {},
  connectMicrosoft: () => {},
});

export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  const fetchCurrentUser = useCallback(async (redirectOnUnauthorized = false) => {
    try {
      const response = await fetch("/api/auth/me");
      const data = await response.json();

      if (response.status === 401) {
        // User is not authenticated or was deleted/deactivated
        setUser(null);

        // If forceLogout flag is set or we should redirect, go to login
        // This happens when user was deleted or deactivated while logged in
        if (data.forceLogout || redirectOnUnauthorized) {
          router.push("/login");
        }
      } else if (data.success && data.data) {
        setUser(data.data);
      } else {
        setUser(null);
      }
    } catch (error) {
      console.error("Error fetching current user:", error);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchCurrentUser();
  }, [fetchCurrentUser]);

  // Periodically check if user session is still valid (every 30 seconds)
  // This catches cases where user is deleted/deactivated while logged in
  useEffect(() => {
    if (!user) return; // Only check if user is logged in

    const interval = setInterval(() => {
      fetchCurrentUser(true); // redirect on unauthorized
    }, 30000); // 30 seconds

    return () => clearInterval(interval);
  }, [user, fetchCurrentUser]);

  // Also check when window regains focus (more responsive)
  useEffect(() => {
    if (!user) return;

    const handleFocus = () => {
      fetchCurrentUser(true);
    };

    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [user, fetchCurrentUser]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setUser(null);
      router.push("/login");
    } catch (error) {
      console.error("Error logging out:", error);
    }
  }, [router]);

  const refreshUser = useCallback(async () => {
    await fetchCurrentUser();
  }, [fetchCurrentUser]);

  const connectMicrosoft = useCallback(() => {
    // Redirect to Microsoft OAuth flow
    window.location.href = "/api/auth/microsoft/connect";
  }, []);

  const value = {
    user,
    isLoading,
    isAuthenticated: !!user,
    isHiringManager: user?.role === "HIRING_MANAGER",
    isRecruiter: user?.role === "RECRUITER",
    isAdmin: user?.role === "ADMIN",
    logout,
    refreshUser,
    connectMicrosoft,
  };

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUser() {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
}
