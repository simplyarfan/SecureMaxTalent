import { Button, Heading, Hr, Section, Text } from "@react-email/components";
import * as React from "react";
import { BaseLayout } from "./base-layout";

interface ApplicationReceivedEmailProps {
  candidateName: string;
  jobTitle: string;
  companyName?: string;
  companyLogo?: string;
  applicationDate?: string;
  jobLocation?: string;
  nextSteps?: string;
}

export function ApplicationReceivedEmail({
  candidateName,
  jobTitle,
  companyName = "SecureMax",
  companyLogo,
  applicationDate,
  jobLocation,
  nextSteps,
}: ApplicationReceivedEmailProps) {
  const formattedDate = applicationDate
    ? new Date(applicationDate).toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : new Date().toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });

  return (
    <BaseLayout
      preview={`Thank you for applying to ${jobTitle} at ${companyName}`}
      companyName={companyName}
      companyLogo={companyLogo}
    >
      <Heading style={heading}>Application Received</Heading>

      <Text style={paragraph}>Dear {candidateName},</Text>

      <Text style={paragraph}>
        Thank you for your interest in the <strong>{jobTitle}</strong> position
        {jobLocation && ` in ${jobLocation}`} at {companyName}. We are pleased to
        confirm that your application was successfully received on {formattedDate}.
      </Text>

      <Section style={highlightBox}>
        <Text style={highlightTitle}>Position Applied</Text>
        <Text style={highlightContent}>{jobTitle}</Text>
        {jobLocation && (
          <>
            <Text style={highlightTitle}>Location</Text>
            <Text style={highlightContent}>{jobLocation}</Text>
          </>
        )}
        <Text style={highlightTitle}>Application Date</Text>
        <Text style={highlightContent}>{formattedDate}</Text>
      </Section>

      <Hr style={divider} />

      <Heading as="h2" style={subheading}>
        What Happens Next?
      </Heading>

      {nextSteps ? (
        <Text style={paragraph}>{nextSteps}</Text>
      ) : (
        <>
          <Text style={paragraph}>
            Our talent acquisition team will carefully review your application and
            qualifications. If your experience and skills align with our requirements,
            we will reach out to schedule the next steps in our hiring process.
          </Text>

          <Text style={paragraph}>
            Please note that due to the volume of applications we receive, this process
            may take 1-2 weeks. We appreciate your patience and will keep you informed
            of your application status.
          </Text>
        </>
      )}

      <Section style={buttonContainer}>
        <Button style={button} href="#">
          View Application Status
        </Button>
      </Section>

      <Hr style={divider} />

      <Text style={paragraph}>
        In the meantime, we encourage you to learn more about our company culture,
        values, and the exciting work we do at {companyName}.
      </Text>

      <Text style={signoff}>
        Best regards,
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

const highlightBox = {
  backgroundColor: "#f0f9ff",
  borderLeft: "4px solid #1e3a5f",
  padding: "20px 24px",
  margin: "24px 0",
  borderRadius: "0 8px 8px 0",
};

const highlightTitle = {
  color: "#64748b",
  fontSize: "12px",
  fontWeight: "600" as const,
  textTransform: "uppercase" as const,
  letterSpacing: "0.5px",
  margin: "0 0 4px",
};

const highlightContent = {
  color: "#1e3a5f",
  fontSize: "16px",
  fontWeight: "600" as const,
  margin: "0 0 16px",
};

const divider = {
  borderColor: "#e2e8f0",
  margin: "32px 0",
};

const buttonContainer = {
  textAlign: "center" as const,
  margin: "32px 0",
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

export default ApplicationReceivedEmail;
