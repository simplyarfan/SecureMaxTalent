/** What happens after someone applies; matches the stages in the hiring pipeline. */
export const HIRING_STEPS = [
  { title: "Apply", text: "Send your CV for a role in a few minutes. You'll get an email to confirm we have it." },
  { title: "Review", text: "Our recruiters read every application against what the role needs." },
  { title: "Interviews", text: "Meet the team on Teams or in our Riyadh office. Invites land in your calendar." },
  { title: "Offer", text: "If it's a match, we'll walk you through the offer and your first days." },
] as const;
