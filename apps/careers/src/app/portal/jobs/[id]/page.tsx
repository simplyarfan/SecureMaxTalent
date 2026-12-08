import { redirect } from "next/navigation";

// There is one job page and one apply flow for everyone: /jobs/[id].
// Signed-in candidates see "Apply Now" there; this path stays for old links.
export default async function PortalJobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/jobs/${encodeURIComponent(id)}`);
}
