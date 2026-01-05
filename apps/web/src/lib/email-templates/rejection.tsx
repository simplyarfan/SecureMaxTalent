import { Button, Heading, Hr, Section, Text } from "@react-email/components";
import * as React from "react";
import { BaseLayout } from "./base-layout";

interface RejectionEmailProps {
  candidateName: string;
  jobTitle: string;
  companyName?: string;
  companyLogo?: string;
  feedbackMessage?: string;
  encourageFutureApplications?: boolean;
  careerPageUrl?: string;
}

export function RejectionEmail({
  candidateName,
  jobTitle,
  companyName = "SecureMax",
  companyLogo,
  feedbackMessage,
  encourageFutureApplications = true,
  careerPageUrl,
}: RejectionEmailProps) {
  return (
    <BaseLayout
      preview={`Update on your application for ${jobTitle} at ${companyName}`}
      companyName={companyName}
      companyLogo={companyLogo}
    >
      <Heading style={heading}>Application Update</Heading>

      <Text style={paragraph}>Dear {candidateName},</Text>

      <Text style={paragraph}>
        Thank you for your interest in the <strong>{jobTitle}</strong> position at{" "}
        {companyName} and for taking the time to apply. We truly appreciate your
        interest in joining our team.
      </Text>

      <Section style={messageBox}>
        <Text style={messageText}>
          After careful consideration of all applications, we regret to inform you
          that we have decided to move forward with other candidates whose
          qualifications more closely match our current needs for this particular
          role.
        </Text>
      </Section>

      {feedbackMessage && (
        <>
          <Heading as="h2" style={subheading}>
            Feedback
          </Heading>
          <Text style={paragraph}>{feedbackMessage}</Text>
        </>
      )}

      <Hr style={divider} />

      <Text style={paragraph}>
        Please know that this decision was not a reflection of your abilities or
        potential. The hiring process is highly competitive, and we received many
        impressive applications for this position.
      </Text>

      {encourageFutureApplications && (
        <>
          <Heading as="h2" style={subheading}>
            Stay Connected
          </Heading>

          <Text style={paragraph}>
            We encourage you to keep an eye on our careers page for future
            opportunities that may be a better fit for your experience and skills.
            Your application materials will remain on file, and we may reach out if a
            suitable position becomes available.
          </Text>

          {careerPageUrl && (
            <Section style={buttonContainer}>
              <Button style={button} href={careerPageUrl}>
                View Open Positions
              </Button>
            </Section>
          )}
        </>
      )}

      <Hr style={divider} />

      <Text style={paragraph}>
        We genuinely appreciate your interest in {companyName} and wish you the very
        best in your career journey. We hope our paths may cross again in the future.
      </Text>

      <Text style={signoff}>
        With warm regards,
        <br />
        <strong>{companyName} Talent Acquisition Team</strong>
      </Text>
    </BaseLayout>
  );
}

// Styles
const heading = {
  color: "#1e3a5f",
  fontSize: "28px",
  fontWeight: "bold" as const,
  lineHeight: "36px",
  margin: "0 0 24px",
};

const subheading = {
  color: "#1e3a5f",
  fontSize: "20px",
  fontWeight: "600" as const,
  lineHeight: "28px",
  margin: "24px 0 16px",
};

const paragraph = {
  color: "#374151",
  fontSize: "15px",
  lineHeight: "24px",
  margin: "0 0 16px",
};

const messageBox = {
  backgroundColor: "#fef3c7",
  borderLeft: "4px solid #d97706",
  padding: "20px 24px",
  margin: "24px 0",
  borderRadius: "0 8px 8px 0",
};

const messageText = {
  color: "#92400e",
  fontSize: "15px",
  lineHeight: "24px",
  margin: "0",
};

const divider = {
  borderColor: "#e2e8f0",
  margin: "32px 0",
};

const buttonContainer = {
  textAlign: "center" as const,
  margin: "24px 0",
};

const button = {
  backgroundColor: "#1e3a5f",
  borderRadius: "6px",
  color: "#ffffff",
  fontSize: "15px",
  fontWeight: "600" as const,
  textDecoration: "none",
  textAlign: "center" as const,
  padding: "12px 32px",
};

const signoff = {
  color: "#374151",
  fontSize: "15px",
  lineHeight: "24px",
  margin: "32px 0 0",
};

export default RejectionEmail;
