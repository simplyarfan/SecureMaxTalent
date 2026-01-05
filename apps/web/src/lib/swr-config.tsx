"use client";

import { SWRConfig } from "swr";
import { ReactNode } from "react";

// Global fetcher for SWR
const fetcher = async (url: string) => {
  const res = await fetch(url);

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
  return (
    <SWRConfig
      value={{
        fetcher,
        revalidateOnFocus: true,
        revalidateOnReconnect: true,
        refreshInterval: 0, // Set per-hook as needed
        dedupingInterval: 2000,
        errorRetryCount: 3,
        errorRetryInterval: 5000,
        keepPreviousData: true, // Keep showing old data while fetching new
      }}
    >
      {children}
    </SWRConfig>
  );
}
