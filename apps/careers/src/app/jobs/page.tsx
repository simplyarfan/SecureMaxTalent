import { redirect } from "next/navigation";

// There is no separate jobs index: open roles are listed on the careers home page
export default function JobsIndexPage() {
  redirect("/#roles");
}
