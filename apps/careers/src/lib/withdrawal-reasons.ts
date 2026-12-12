/** Reasons a candidate can pick when withdrawing. The portal shows these and the API only accepts these. */
export const WITHDRAWAL_REASONS = [
  "Accepted another offer",
  "Salary or compensation doesn't meet my expectations",
  "The role isn't the right fit for me",
  "Personal or family circumstances",
  "Relocation isn't possible",
  "The timeline doesn't work for me",
  "Other",
] as const;

export function isWithdrawalReason(value: unknown): value is (typeof WITHDRAWAL_REASONS)[number] {
  return typeof value === "string" && (WITHDRAWAL_REASONS as readonly string[]).includes(value);
}
