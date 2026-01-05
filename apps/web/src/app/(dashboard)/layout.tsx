import { Header } from "@/components/layout/Header";
import { SWRProvider } from "@/lib/swr-config";
import { UserProvider } from "@/contexts/UserContext";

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
          <main>{children}</main>
        </div>
      </UserProvider>
    </SWRProvider>
  );
}
