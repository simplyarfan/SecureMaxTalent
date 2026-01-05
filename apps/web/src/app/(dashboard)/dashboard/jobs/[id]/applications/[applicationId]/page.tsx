import { redirect } from "next/navigation";

/**
 * Guest Application Page - Redirects to Unified Applicant Page
 *
 * The /api/jobs/[id]/applicants/[candidateId] API now supports lookup by:
 * - candidateId
 * - guestApplicantId
 * - applicationId
 *
 * This allows us to use a single unified page for both guest and registered
 * candidates, ensuring consistent UI and functionality.
 */
export default async function GuestApplicationPage({
  params,
}: {
  params: Promise<{ id: string; applicationId: string }>;
}) {
  const { id: jobId, applicationId } = await params;

  // Redirect to the unified applicant page using the applicationId
  // The API will find the application and return normalized candidate data
  redirect(`/dashboard/jobs/${jobId}/applicants/${applicationId}`);
}
