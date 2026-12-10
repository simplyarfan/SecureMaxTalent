"use client";

import { SWRConfig } from "swr";
import type { ReactNode } from "react";

// Set once a 401 has sent the page to sign-in, so parallel requests don't redirect again
let redirecting = false;

// Global fetcher for SWR
const fetcher = async (url: string) => {
  const res = await fetch(url, { credentials: "include" });

  // Parse JSON response regardless of status
  const data = await res.json();

  // The session ended (expired, or signed out in another tab): go and sign in again,
  // coming back to this page afterwards, instead of showing empty lists
  if (res.status === 401) {
    if (typeof window !== "undefined" && !redirecting) {
      redirecting = true;
      const here = window.location.pathname + window.location.search;
      window.location.replace(`/login?expired=1&redirect=${encodeURIComponent(here)}`);
    }
    return { success: false, data: [], error: "Unauthorized" };
  }

  // For other non-ok responses, still throw
  if (!res.ok) {
    const error = new Error(data.error || "An error occurred while fetching the data.");
    throw error;
  }

  return data;
};

interface SWRProviderProps {
  children: ReactNode;
}

export function SWRProvider({ children }: SWRProviderProps) {
  // In-memory cache only. Swapping in a localStorage provider after mount could leave requests
  // stuck loading, and kept candidate data in the browser's storage on shared machines.
  return (
    <SWRConfig
      value={{
        fetcher,
        revalidateOnFocus: false,
        revalidateOnReconnect: true,
        refreshInterval: 0, // Set per-hook as needed
        dedupingInterval: 10000, // 10s — prevents duplicate fetches during rapid navigation
        errorRetryCount: 3,
        errorRetryInterval: 5000,
        keepPreviousData: true, // Keep showing old data while fetching new
      }}
    >
      {children}
    </SWRConfig>
  );
}
