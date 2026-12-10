/**
 * Where an application came from. The candidate applied themselves on the careers site
 * (signed in or as a guest), or someone on the team added them to the job.
 */
export const SELF_APPLIED_SOURCES = ["DIRECT", "GUEST"] as const;

export function isSelfApplied(source: string | null | undefined): boolean {
  return !!source && (SELF_APPLIED_SOURCES as readonly string[]).includes(source);
}

/** The extra line for the "moved" toast, saying whether the automatic screening email went out. */
export function screeningEmailNote(result: string | undefined, firstName: string): string {
  if (result === "sent") return ` ${firstName} got an email that it's being reviewed.`;
  if (result === "no-mailbox") return " Connect Microsoft in Settings to email people who applied.";
  if (result === "failed") return ` The email to ${firstName} didn't send.`;
  return "";
}
