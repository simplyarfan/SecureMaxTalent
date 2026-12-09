import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export interface ServiceStatus {
  key: "storage" | "email" | "microsoft" | "ai" | "live";
  label: string;
  detail: string;
  ready: boolean;
  /** What an admin needs to do when it isn't ready */
  fix: string;
}

const has = (...names: string[]) => names.every((n) => !!process.env[n]);

// GET /api/settings/services - Which company-wide services are set up.
// Returns yes/no only, never the values themselves.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const microsoftApp = has("MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET", "MICROSOFT_TENANT_ID");

  const services: ServiceStatus[] = [
    {
      key: "storage",
      label: "CV storage",
      detail: "CVs and documents are saved to OneDrive",
      ready: microsoftApp && has("ONEDRIVE_USER_ID"),
      fix: "Add ONEDRIVE_USER_ID and the Microsoft app settings, with Files.ReadWrite.All permission.",
    },
    {
      key: "email",
      label: "System email",
      detail: "Password resets, application receipts and offers",
      ready: has("EMAIL_HOST", "EMAIL_USER", "EMAIL_PASS"),
      fix: "Add EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS and EMAIL_FROM.",
    },
    {
      key: "microsoft",
      label: "Microsoft sign-in and Teams",
      detail: "Continue with Microsoft, Outlook invites and Teams links",
      ready: microsoftApp,
      fix: "Add MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET and MICROSOFT_TENANT_ID.",
    },
    {
      key: "ai",
      label: "AI CV reading",
      detail: "Reads CVs and writes a short match summary for each applicant",
      ready: has("GROQ_API_KEY"),
      fix: "Add GROQ_API_KEY.",
    },
    {
      key: "live",
      label: "Live updates",
      detail: "New alerts appear without refreshing",
      ready: has("PUSHER_APP_ID", "PUSHER_SECRET"),
      fix: "Add the Pusher keys. Without them the app checks for updates every few seconds instead.",
    },
  ];

  return NextResponse.json({ success: true, data: services });
}
