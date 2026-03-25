"use client";

import { SWRConfig } from "swr";
import { ReactNode, useState, useEffect, useRef, useCallback } from "react";
import { persistentCacheProvider } from "./swr-cache-provider";

// Global fetcher for SWR
const fetcher = async (url: string) => {
  const res = await fetch(url, { credentials: "include" });

  const data = await res.json();

  // For 401 errors, return empty data structure instead of throwing
  if (res.status === 401) {
    return { success: false, data: [], error: "Unauthorized" };
  }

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
        refreshInterval: 0,
        dedupingInterval: 10000,
        errorRetryCount: 3,
        errorRetryInterval: 5000,
        keepPreviousData: true,
      }}
    >
      {children}
    </SWRConfig>
  );
}
