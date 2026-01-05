"use client";

import { Header } from "@/components/layout/Header";
import { SWRProvider } from "@/lib/swr-config";
import { UserProvider } from "@/contexts/UserContext";
import { PageErrorBoundary } from "@/components/error-boundary";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SWRProvider>
      <UserProvider>
        <div className="min-h-screen bg-[#F9FAFB]">
          <Header />
          <main>
            <PageErrorBoundary pageName="Dashboard">
              {children}
            </PageErrorBoundary>
          </main>
        </div>
      </UserProvider>
    </SWRProvider>
  );
}
