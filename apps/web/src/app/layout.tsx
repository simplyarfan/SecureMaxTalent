import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/geist-mono";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: {
    default: "SecureMax Talent - HR & Recruitment Platform",
    template: "%s | SecureMax Talent",
  },
  description:
    "Streamline your hiring process with SecureMax Talent. Manage candidates, track applications, schedule interviews, and build your team efficiently.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  openGraph: {
    title: "SecureMax Talent - HR & Recruitment Platform",
    description:
      "Streamline your hiring process with SecureMax Talent. Manage candidates, track applications, schedule interviews, and build your team efficiently.",
    siteName: "SecureMax Talent",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SecureMax Talent - HR & Recruitment Platform",
    description:
      "Streamline your hiring process with SecureMax Talent. Manage candidates, track applications, and build your team efficiently.",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
