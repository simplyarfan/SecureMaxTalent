"use client";

import { PageErrorBoundary } from "@/components/error-boundary";

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PageErrorBoundary pageName="Portal">
      {children}
    </PageErrorBoundary>
  );
}
