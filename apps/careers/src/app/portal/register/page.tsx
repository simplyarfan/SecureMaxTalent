import { redirect } from "next/navigation";

// Signing up and signing in are the same step now: we email a code, no password.
// Old links to /portal/register (emails, bookmarks) land on the sign-in page.
export default async function PortalRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ returnUrl?: string }>;
}) {
  const { returnUrl } = await searchParams;
  redirect(returnUrl ? `/portal/login?returnUrl=${encodeURIComponent(returnUrl)}` : "/portal/login");
}
