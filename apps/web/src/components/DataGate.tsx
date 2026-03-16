"use client";

import { useEffect, ReactNode } from "react";
import { useSWRConfig } from "swr";
import { useUser } from "@/contexts/UserContext";

/**
 * BackgroundPreloader — warms the SWR cache without blocking the UI.
 *
 * On first visit in a session, fires off all API fetches in the background.
 * Pages render immediately (from persistent localStorage cache or skeletons)
 * while fresh data loads silently. No loading screen, no blocking.
 */

// Phase 1: Current page essentials (immediate)
const CRITICAL_ENDPOINTS = [
  "/api/dashboard",
  "/api/tasks",
  "/api/notifications",
];

// Phase 2: Secondary data (after 2 seconds)
const SECONDARY_ENDPOINTS = [
  "/api/jobs",
  "/api/candidates",
  "/api/team-members",
];

// Phase 3: Low-priority shared data (after 5 seconds)
const TERTIARY_ENDPOINTS = [
  "/api/tags",
  "/api/communities",
];

// Phase 4: Admin-only data (after 5 seconds)
const ADMIN_ENDPOINTS = [
  "/api/jobs/approvals",
  "/api/admin/team",
  "/api/admin/metrics/overview",
  "/api/admin/metrics/recruiters",
  "/api/admin/metrics/funnel",
];

const SESSION_KEY = "smt-preloaded";

// Must match the global SWR fetcher behavior exactly
const fetcher = async (url: string) => {
  const res = await fetch(url);
  const data = await res.json();
  if (res.status === 401) {
    return { success: false, data: [], error: "Unauthorized" };
  }
  if (!res.ok) throw new Error(data.error || "Fetch failed");
  return data;
};

// Module-level guard for strict mode
let preloadFired = false;

function BackgroundPreloader() {
  const { mutate } = useSWRConfig();
  const { isAdmin } = useUser();

  useEffect(() => {
    if (preloadFired) return;
    if (sessionStorage.getItem(SESSION_KEY) === "1") return;
    preloadFired = true;
    sessionStorage.setItem(SESSION_KEY, "1");

    const preloadBatch = (endpoints: string[]) => {
      if (document.visibilityState !== "visible") return;
      endpoints.forEach((url) =>
        mutate(url, fetcher(url), { revalidate: false }).catch(() => {})
      );
    };

    // Phase 1: Critical — immediate (3 concurrent requests)
    preloadBatch(CRITICAL_ENDPOINTS);

    // Phase 2: Secondary — after 2 seconds (3 more)
    const secondaryTimer = setTimeout(() => {
      preloadBatch(SECONDARY_ENDPOINTS);
    }, 2000);

    // Phase 3/4: low-priority and admin-only endpoints
    const tertiaryTimer = setTimeout(() => {
      preloadBatch(TERTIARY_ENDPOINTS);
      if (isAdmin) {
        preloadBatch(ADMIN_ENDPOINTS);
      }
    }, 5000);

    return () => {
      clearTimeout(secondaryTimer);
      clearTimeout(tertiaryTimer);
    };
  }, [isAdmin, mutate]);

  return null;
}

interface DataGateProps {
  children: ReactNode;
}

/**
 * DataGate now renders children immediately and preloads in background.
 * The persistent SWR cache (localStorage) ensures instant page renders.
 */
export function DataGate({ children }: DataGateProps) {
  return (
    <>
      <BackgroundPreloader />
      {children}
    </>
  );
}
