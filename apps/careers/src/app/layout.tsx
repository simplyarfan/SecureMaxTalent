import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Careers | SecureMax",
  description: "Find your next opportunity at SecureMax",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-[#F9FAFB] min-h-screen" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
