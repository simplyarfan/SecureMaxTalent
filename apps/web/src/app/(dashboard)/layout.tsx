"use client";

import { Header } from "@/components/layout/Header";
import { SWRProvider } from "@/lib/swr-config";
import { UserProvider } from "@/contexts/UserContext";
import { PageErrorBoundary } from "@/components/error-boundary";
import { PresenceProvider } from "@/components/PresenceProvider";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SWRProvider>
      <UserProvider>
        <PresenceProvider>
          <div className="min-h-screen bg-[#F9FAFB]">
            <Header />
            <main>
              <PageErrorBoundary pageName="Dashboard">
                {children}
              </PageErrorBoundary>
            </main>
          </div>
        </PresenceProvider>
      </UserProvider>
    </SWRProvider>
  );
}
