import { redirect } from "next/navigation";

// Drafts now live in the Drafts tab of the Jobs list
export default function DraftsPage() {
  redirect("/dashboard/jobs?tab=DRAFT");
}
