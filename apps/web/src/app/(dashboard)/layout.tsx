"use client";

import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";
import { SWRProvider } from "@/lib/swr-config";
import { UserProvider } from "@/contexts/UserContext";
import { PageErrorBoundary } from "@/components/error-boundary";
import { PresenceProvider } from "@/components/PresenceProvider";
import { DataGate } from "@/components/DataGate";
import { NavigationProgress } from "@/components/NavigationProgress";
import { ToastProvider } from "@/contexts/ToastContext";
import { MotionLayer } from "@/components/MotionLayer";
import { UpdatePrompt } from "@/components/UpdatePrompt";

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
            <MotionLayer />
            <UpdatePrompt />
            <div className="flex min-h-screen bg-surface/60">
              {/* Floating glass sidebar on large screens; a drawer on small ones */}
              <aside className="sticky top-0 hidden h-screen shrink-0 p-3 pr-0 lg:block">
                <div className="relative h-full">
                  <Sidebar />
                </div>
              </aside>
              <div className="flex min-w-0 flex-1 flex-col">
                <Header />
                <main className="flex-1">
                  <PageErrorBoundary pageName="Dashboard">
                    {children}
                  </PageErrorBoundary>
                </main>
              </div>
            </div>
          </DataGate>
          </ToastProvider>
        </PresenceProvider>
      </UserProvider>
    </SWRProvider>
  );
}
