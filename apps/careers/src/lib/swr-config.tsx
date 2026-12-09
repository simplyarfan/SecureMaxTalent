"use client";

import { SWRConfig } from "swr";
import type { ReactNode } from "react";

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
  // In-memory cache only. A localStorage cache used to be swapped in after mount, but changing
  // the provider mid-session left some requests stuck in a loading state (e.g. the apply button
  // on job pages showed "Loading..." forever for signed-out visitors).
  return (
    <SWRConfig
      value={{
        fetcher,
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
