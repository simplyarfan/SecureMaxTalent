"use client";

import { Header } from "@/components/layout/Header";
import { SWRProvider } from "@/lib/swr-config";
import { UserProvider } from "@/contexts/UserContext";
import { PageErrorBoundary } from "@/components/error-boundary";
import { PresenceProvider } from "@/components/PresenceProvider";
import { DataGate } from "@/components/DataGate";
import { NavigationProgress } from "@/components/NavigationProgress";
import { ToastProvider } from "@/contexts/ToastContext";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SWRProvider>
      <UserProvider>
        <PresenceProvider>
          <ToastProvider>
          <DataGate>
            <NavigationProgress />
            <div className="min-h-screen bg-surface/60">
              <Header />
              <main>
                <PageErrorBoundary pageName="Dashboard">
                  {children}
                </PageErrorBoundary>
              </main>
            </div>
          </DataGate>
          </ToastProvider>
        </PresenceProvider>
      </UserProvider>
    </SWRProvider>
  );
}
