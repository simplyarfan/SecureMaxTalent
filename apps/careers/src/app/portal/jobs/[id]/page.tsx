import { PortalJobClient } from "./PortalJobClient";

/** A job seen from inside the candidate portal, with one-click apply. */
export default async function PortalJobDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ source?: string }>;
}) {
  const { id } = await params;
  const { source } = await searchParams;
  return <PortalJobClient jobId={id} source={source ?? null} />;
}
