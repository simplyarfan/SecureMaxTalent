export { BaseLayout } from "./base-layout";
export { ApplicationReceivedEmail } from "./application-received";
export { InterviewScheduledEmail } from "./interview-scheduled";
export { RejectionEmail } from "./rejection";
export { OfferLetterEmail } from "./offer-letter";

// Template types for type safety
export type EmailTemplateType =
  | "application-received"
  | "interview-scheduled"
  | "interview-cancelled"
  | "rejection"
  | "offer-letter";

// Re-export render function from @react-email/render package
// Note: render is NOT in @react-email/components - it's a separate package
import { render as reactEmailRender } from "@react-email/render";
export const render = reactEmailRender;
