import { redirect } from "next/navigation";

// The HR dashboard has no public landing page: middleware already sends "/" to
// /dashboard (or /login), and this keeps the route consistent if it is ever reached.
export default function Home() {
  redirect("/dashboard");
}
