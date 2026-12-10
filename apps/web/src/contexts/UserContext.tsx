"use client";

import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { Loader2 } from "lucide-react";
import { cleanupPresence } from "@/hooks/usePresence";

export type UserRole = "RECRUITER" | "HIRING_MANAGER" | "ADMIN";

interface User {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  avatarUrl: string | null;
  companyId: string;
  emailVerified?: boolean;
  microsoftConnected?: boolean;
  microsoftEmail?: string | null;
}

interface UserContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isHiringManager: boolean;
  /** Admins and hiring managers approve and publish jobs. */
  canApproveJobs: boolean;
  isRecruiter: boolean;
  isAdmin: boolean;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  connectMicrosoft: () => void;
}

const AUTH_CHANNEL = "smt-auth";

/** Leaves for the sign-in page with a full load, keeping the page they were on when the session ran out. */
function goToLogin(reason: string) {
  const here = window.location.pathname + window.location.search;
  const back = reason.startsWith("expired") && here.startsWith("/dashboard") ? `&redirect=${encodeURIComponent(here)}` : "";
  window.location.replace(`/login?${reason}${back}`);
}

const UserContext = createContext<UserContextType>({
  user: null,
  isLoading: true,
  isAuthenticated: false,
  isHiringManager: false,
  canApproveJobs: false,
  isRecruiter: false,
  isAdmin: false,
  logout: async () => {},
  refreshUser: async () => {},
  connectMicrosoft: () => {},
});

export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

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
          goToLogin("expired=1");
        }
      } else if (data.success && data.data) {
        setUser(data.data);
      } else {
        setUser(null);
      }
    } catch {
      // Network errors (server down, offline) are expected — don't log to console
      // to avoid triggering the Next.js dev error overlay
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCurrentUser();
  }, [fetchCurrentUser]);

  // Periodically check if user session is still valid (every 60 seconds)
  // This catches cases where user is deleted/deactivated while logged in
  useEffect(() => {
    if (!user) return; // Only check if user is logged in

    const interval = setInterval(() => {
      fetchCurrentUser(true); // redirect on unauthorized
    }, 60000); // 60 seconds (was 30s — JWT already validates auth)

    return () => clearInterval(interval);
  }, [user, fetchCurrentUser]);

  // Signing out in one tab signs out every open tab
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(AUTH_CHANNEL);
    channel.onmessage = (e) => {
      if (e.data === "signed-out") goToLogin("signedOut=1");
    };
    return () => channel.close();
  }, []);

  const logout = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true); // show it straight away, so the click never feels ignored
    cleanupPresence(); // Disconnect Pusher immediately
    try {
      // keepalive lets the request finish even as the page unloads
      await fetch("/api/auth/logout", { method: "POST", keepalive: true });
    } catch {
      // Still leave: the next request without a valid cookie is refused anyway
    }
    try { sessionStorage.removeItem("smt-preloaded"); } catch {}
    try { localStorage.removeItem("smt-swr-cache"); } catch {}
    try {
      const channel = new BroadcastChannel(AUTH_CHANNEL);
      channel.postMessage("signed-out");
      channel.close();
    } catch {}
    // A full page load, not a client navigation: drops every cached list and candidate from memory
    goToLogin("signedOut=1");
  }, [signingOut]);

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
    canApproveJobs: user?.role === "HIRING_MANAGER" || user?.role === "ADMIN",
    isRecruiter: user?.role === "RECRUITER",
    isAdmin: user?.role === "ADMIN",
    logout,
    refreshUser,
    connectMicrosoft,
  };

  return (
    <UserContext.Provider value={value}>
      {children}
      {signingOut && (
        <div role="status" aria-live="polite" className="fixed inset-0 z-[300] grid place-items-center bg-white/80 backdrop-blur-sm">
          <p className="flex items-center gap-2.5 text-[15px] font-medium text-ink">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Signing you out…
          </p>
        </div>
      )}
    </UserContext.Provider>
  );
}

export function useUser() {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
}
