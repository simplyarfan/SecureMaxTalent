"use client";

import { SWRConfig } from "swr";
import { ReactNode, useState, useEffect, useRef, useCallback } from "react";
import { persistentCacheProvider } from "./swr-cache-provider";

// Global fetcher for SWR
const fetcher = async (url: string) => {
  const res = await fetch(url, { credentials: "include" });

  // Parse JSON response regardless of status
  const data = await res.json();

  // For 401 errors, return empty data structure instead of throwing
  // This prevents infinite loading states for auth-protected routes
  if (res.status === 401) {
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
  // Delay persistent cache until after hydration to avoid mismatches.
  // Server renders with empty cache → client first render must match.
  // After mount, we switch to the persistent provider so cached data loads.
  const [hasMounted, setHasMounted] = useState(false);
  const cacheRef = useRef<ReturnType<typeof persistentCacheProvider> | null>(null);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const stableProvider = useCallback(() => {
    if (!cacheRef.current) {
      cacheRef.current = persistentCacheProvider();
    }
    return cacheRef.current;
  }, []);

  return (
    <SWRConfig
      value={{
        fetcher,
        ...(hasMounted ? { provider: stableProvider } : {}),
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
