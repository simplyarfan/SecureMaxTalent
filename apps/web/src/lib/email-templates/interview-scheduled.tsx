import { Button, Heading, Hr, Link, Section, Text } from "@react-email/components";
import * as React from "react";
import { BaseLayout } from "./base-layout";

interface InterviewScheduledEmailProps {
  candidateName: string;
  jobTitle: string;
  companyName?: string;
  companyLogo?: string;
  interviewDate: string;
  interviewTime: string;
  interviewDuration?: string;
  interviewType: "video" | "phone" | "in-person";
  interviewers?: string[];
  meetingLink?: string;
  meetingLocation?: string;
  additionalNotes?: string;
  calendarLink?: string;
}

export function InterviewScheduledEmail({
  candidateName,
  jobTitle,
  companyName = "SecureMax",
  companyLogo,
  interviewDate,
  interviewTime,
  interviewDuration = "60 minutes",
  interviewType,
  interviewers,
  meetingLink,
  meetingLocation,
  additionalNotes,
  calendarLink,
}: InterviewScheduledEmailProps) {
  const formattedDate = new Date(interviewDate).toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const interviewTypeLabel = {
    video: "Video Interview (Microsoft Teams)",
    phone: "Phone Interview",
    "in-person": "In-Person Interview",
  }[interviewType];

  return (
    <BaseLayout
      preview={`Your interview for ${jobTitle} is scheduled`}
      companyName={companyName}
      companyLogo={companyLogo}
    >
      <Heading style={heading}>Interview Scheduled</Heading>

      <Text style={paragraph}>Dear {candidateName},</Text>

      <Text style={paragraph}>
        We are pleased to inform you that you have been selected for an interview for
        the <strong>{jobTitle}</strong> position at {companyName}. Please find the
        details of your upcoming interview below.
      </Text>

      <Section style={detailsBox}>
        <Text style={detailsTitle}>Interview Details</Text>

        <table style={detailsTable}>
          <tbody>
            <tr>
              <td style={labelCell}>Date</td>
              <td style={valueCell}>{formattedDate}</td>
            </tr>
            <tr>
              <td style={labelCell}>Time</td>
              <td style={valueCell}>{interviewTime}</td>
            </tr>
            <tr>
              <td style={labelCell}>Duration</td>
              <td style={valueCell}>{interviewDuration}</td>
            </tr>
            <tr>
              <td style={labelCell}>Format</td>
              <td style={valueCell}>{interviewTypeLabel}</td>
            </tr>
            {interviewers && interviewers.length > 0 && (
              <tr>
                <td style={labelCell}>Interviewer(s)</td>
                <td style={valueCell}>{interviewers.join(", ")}</td>
              </tr>
            )}
            {meetingLocation && (
              <tr>
                <td style={labelCell}>Location</td>
                <td style={valueCell}>{meetingLocation}</td>
              </tr>
            )}
          </tbody>
        </table>
      </Section>

      {meetingLink && interviewType === "video" && (
        <Section style={meetingSection}>
          <Text style={meetingTitle}>Join via Microsoft Teams</Text>
          <Button style={meetingButton} href={meetingLink}>
            Join Teams Meeting
          </Button>
          <Text style={meetingNote}>
            Or copy this link:{" "}
            <Link href={meetingLink} style={link}>
              {meetingLink}
            </Link>
          </Text>
        </Section>
      )}

      {calendarLink && (
        <Section style={buttonContainer}>
          <Button style={calendarButton} href={calendarLink}>
            Add to Calendar
          </Button>
        </Section>
      )}

      <Hr style={divider} />

      <Heading as="h2" style={subheading}>
        How to Prepare
      </Heading>

      <ul style={list}>
        <li style={listItem}>
          <strong>Test your technology:</strong> Ensure your camera, microphone, and
          internet connection are working properly before the interview.
        </li>
        <li style={listItem}>
          <strong>Find a quiet space:</strong> Choose a professional, well-lit
          environment free from distractions.
        </li>
        <li style={listItem}>
          <strong>Review the job description:</strong> Familiarize yourself with the
          role requirements and prepare examples of relevant experience.
        </li>
        <li style={listItem}>
          <strong>Prepare questions:</strong> Think of thoughtful questions to ask
          about the role and company.
        </li>
        <li style={listItem}>
          <strong>Join a few minutes early:</strong> We recommend joining 5 minutes
          before the scheduled time.
        </li>
      </ul>

      {additionalNotes && (
        <>
          <Hr style={divider} />
          <Heading as="h2" style={subheading}>
            Additional Notes
          </Heading>
          <Text style={paragraph}>{additionalNotes}</Text>
        </>
      )}

      <Hr style={divider} />

      <Text style={paragraph}>
        If you need to reschedule or have any questions, please reply to this email
        or contact our talent acquisition team as soon as possible.
      </Text>

      <Text style={paragraph}>We look forward to speaking with you!</Text>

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

const detailsBox = {
  backgroundColor: "#f0f9ff",
  border: "1px solid #1e3a5f",
  borderRadius: "8px",
  padding: "24px",
  margin: "24px 0",
};

const detailsTitle = {
  color: "#1e3a5f",
  fontSize: "18px",
  fontWeight: "600" as const,
  margin: "0 0 16px",
};

const detailsTable = {
  width: "100%",
  borderCollapse: "collapse" as const,
};

const labelCell = {
  color: "#64748b",
  fontSize: "14px",
  fontWeight: "500" as const,
  padding: "8px 16px 8px 0",
  verticalAlign: "top" as const,
  width: "120px",
};

const valueCell = {
  color: "#1e293b",
  fontSize: "14px",
  fontWeight: "600" as const,
  padding: "8px 0",
  verticalAlign: "top" as const,
};

const meetingSection = {
  backgroundColor: "#10b981",
  borderRadius: "8px",
  padding: "24px",
  margin: "24px 0",
  textAlign: "center" as const,
};

const meetingTitle = {
  color: "#ffffff",
  fontSize: "16px",
  fontWeight: "600" as const,
  margin: "0 0 16px",
};

const meetingButton = {
  backgroundColor: "#ffffff",
  borderRadius: "6px",
  color: "#10b981",
  fontSize: "15px",
  fontWeight: "600" as const,
  textDecoration: "none",
  textAlign: "center" as const,
  padding: "12px 32px",
};

const meetingNote = {
  color: "#d1fae5",
  fontSize: "12px",
  margin: "16px 0 0",
};

const link = {
  color: "#ffffff",
  textDecoration: "underline",
};

const buttonContainer = {
  textAlign: "center" as const,
  margin: "24px 0",
};

const calendarButton = {
  backgroundColor: "#1e3a5f",
  borderRadius: "6px",
  color: "#ffffff",
  fontSize: "15px",
  fontWeight: "600" as const,
  textDecoration: "none",
  textAlign: "center" as const,
  padding: "12px 32px",
};

const divider = {
  borderColor: "#e2e8f0",
  margin: "32px 0",
};

const list = {
  margin: "0 0 16px",
  padding: "0 0 0 24px",
};

const listItem = {
  color: "#374151",
  fontSize: "14px",
  lineHeight: "24px",
  margin: "0 0 12px",
};

const signoff = {
  color: "#374151",
  fontSize: "15px",
  lineHeight: "24px",
  margin: "32px 0 0",
};

export default InterviewScheduledEmail;
