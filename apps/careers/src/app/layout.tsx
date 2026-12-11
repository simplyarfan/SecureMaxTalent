import type { Metadata } from "next";
import { Suspense } from "react";
import "@fontsource-variable/inter";
import "./globals.css";
import { SWRProvider } from "@/lib/swr-config";
import { NavigationProgress } from "@/components/NavigationProgress";
import { UpdatePrompt } from "@/components/UpdatePrompt";

export const metadata: Metadata = {
  title: {
    default: "Careers | SecureMax",
    template: "%s | SecureMax Careers",
  },
  description:
    "Explore career opportunities at SecureMax. Browse open positions, apply online, and take the next step in your professional journey.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001"),
  openGraph: {
    title: "Careers | SecureMax",
    description:
      "Explore career opportunities at SecureMax. Browse open positions, apply online, and take the next step in your professional journey.",
    siteName: "SecureMax Careers",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Careers | SecureMax",
    description:
      "Explore career opportunities at SecureMax. Browse open positions and apply today.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen" suppressHydrationWarning>
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <SWRProvider>{children}</SWRProvider>
        <UpdatePrompt />
      </body>
    </html>
  );
}
