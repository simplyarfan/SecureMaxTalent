import { getAppliedJobIds } from "@/lib/portal-auth";
import JobDetailClient from "./JobDetailClient";

export default async function PortalJobDetailPage() {
  // Fetch applied job IDs server-side to avoid flash of "Apply Now" button
  const appliedJobIds = await getAppliedJobIds();

  return <JobDetailClient initialAppliedJobIds={appliedJobIds} />;
}
