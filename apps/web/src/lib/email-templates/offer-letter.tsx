import { Button, Heading, Hr, Section, Text } from "@react-email/components";
import * as React from "react";
import { BaseLayout } from "./base-layout";

interface OfferDetails {
  salary?: string;
  startDate?: string;
  responseDeadline?: string;
  benefits?: string;
  probationPeriod?: string;
  workingHours?: string;
  location?: string;
  reportingTo?: string;
  department?: string;
}

interface OfferLetterEmailProps {
  candidateName: string;
  jobTitle: string;
  companyName?: string;
  companyLogo?: string;
  offerDetails: OfferDetails;
  customMessage?: string;
  acceptOfferUrl?: string;
  declineOfferUrl?: string;
}

export function OfferLetterEmail({
  candidateName,
  jobTitle,
  companyName = "SecureMax",
  companyLogo,
  offerDetails,
  customMessage,
  acceptOfferUrl,
  declineOfferUrl,
}: OfferLetterEmailProps) {
  const formatDate = (dateString?: string) => {
    if (!dateString) return null;
    return new Date(dateString).toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  // Filter out empty offer details
  const hasOfferDetails = Object.values(offerDetails).some((v) => v);

  return (
    <BaseLayout
      preview={`Congratulations! Job Offer for ${jobTitle} at ${companyName}`}
      companyName={companyName}
      companyLogo={companyLogo}
    >
      <Section style={congratsBanner}>
        <Text style={congratsText}>Congratulations!</Text>
      </Section>

      <Heading style={heading}>Job Offer</Heading>

      <Text style={paragraph}>Dear {candidateName},</Text>

      <Text style={paragraph}>
        On behalf of the entire team at {companyName}, we are thrilled to extend an
        offer of employment for the position of <strong>{jobTitle}</strong>. After a
        thorough evaluation process, we are confident that your skills, experience,
        and values align perfectly with our organization.
      </Text>

      {customMessage && (
        <Section style={customMessageBox}>
          <Text style={customMessageText}>{customMessage}</Text>
        </Section>
      )}

      {hasOfferDetails && (
        <>
          <Heading as="h2" style={subheading}>
            Offer Details
          </Heading>

          <Section style={detailsBox}>
            <table style={detailsTable}>
              <tbody>
                <tr>
                  <td style={labelCell}>Position</td>
                  <td style={valueCell}>{jobTitle}</td>
                </tr>

                {offerDetails.salary && (
                  <tr>
                    <td style={labelCell}>Compensation</td>
                    <td style={valueCell}>{offerDetails.salary}</td>
                  </tr>
                )}

                {offerDetails.startDate && (
                  <tr>
                    <td style={labelCell}>Start Date</td>
                    <td style={valueCell}>{formatDate(offerDetails.startDate)}</td>
                  </tr>
                )}

                {offerDetails.responseDeadline && (
                  <tr>
                    <td style={labelCell}>Response Deadline</td>
                    <td style={valueCellHighlight}>
                      {formatDate(offerDetails.responseDeadline)}
                    </td>
                  </tr>
                )}

                {offerDetails.department && (
                  <tr>
                    <td style={labelCell}>Department</td>
                    <td style={valueCell}>{offerDetails.department}</td>
                  </tr>
                )}

                {offerDetails.reportingTo && (
                  <tr>
                    <td style={labelCell}>Reporting To</td>
                    <td style={valueCell}>{offerDetails.reportingTo}</td>
                  </tr>
                )}

                {offerDetails.location && (
                  <tr>
                    <td style={labelCell}>Work Location</td>
                    <td style={valueCell}>{offerDetails.location}</td>
                  </tr>
                )}

                {offerDetails.workingHours && (
                  <tr>
                    <td style={labelCell}>Working Hours</td>
                    <td style={valueCell}>{offerDetails.workingHours}</td>
                  </tr>
                )}

                {offerDetails.probationPeriod && (
                  <tr>
                    <td style={labelCell}>Probation Period</td>
                    <td style={valueCell}>{offerDetails.probationPeriod}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </Section>

          {offerDetails.benefits && (
            <>
              <Heading as="h2" style={subheading}>
                Benefits Package
              </Heading>
              <Section style={benefitsBox}>
                <Text style={benefitsText}>{offerDetails.benefits}</Text>
              </Section>
            </>
          )}
        </>
      )}

      <Hr style={divider} />

      <Heading as="h2" style={subheading}>
        Next Steps
      </Heading>

      <Text style={paragraph}>
        Please review the offer details carefully. If you have any questions or would
        like to discuss any aspect of this offer, please don&apos;t hesitate to reach
        out to our HR team.
      </Text>

      {offerDetails.responseDeadline && (
        <Section style={deadlineBox}>
          <Text style={deadlineText}>
            Please respond by {formatDate(offerDetails.responseDeadline)}
          </Text>
        </Section>
      )}

      {(acceptOfferUrl || declineOfferUrl) && (
        <Section style={buttonContainer}>
          {acceptOfferUrl && (
            <Button style={acceptButton} href={acceptOfferUrl}>
              Accept Offer
            </Button>
          )}
          {declineOfferUrl && (
            <Button style={declineButton} href={declineOfferUrl}>
              Decline Offer
            </Button>
          )}
        </Section>
      )}

      <Hr style={divider} />

      <Text style={paragraph}>
        We are excited about the possibility of you joining our team and contributing
        to our continued success. We believe this role offers an excellent opportunity
        for professional growth and development.
      </Text>

      <Text style={paragraph}>
        Welcome to the {companyName} family!
      </Text>

      <Text style={signoff}>
        Warm regards,
        <br />
        <strong>{companyName} Talent Acquisition Team</strong>
      </Text>
    </BaseLayout>
  );
}

// Styles
const congratsBanner = {
  backgroundColor: "#10b981",
  borderRadius: "8px",
  padding: "16px",
  marginBottom: "24px",
  textAlign: "center" as const,
};

const congratsText = {
  color: "#ffffff",
  fontSize: "24px",
  fontWeight: "bold" as const,
  margin: "0",
};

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

const customMessageBox = {
  backgroundColor: "#f0f9ff",
  borderLeft: "4px solid #1e3a5f",
  padding: "20px 24px",
  margin: "24px 0",
  borderRadius: "0 8px 8px 0",
};

const customMessageText = {
  color: "#1e3a5f",
  fontSize: "15px",
  lineHeight: "24px",
  fontStyle: "italic" as const,
  margin: "0",
};

const detailsBox = {
  backgroundColor: "#f8fafc",
  border: "1px solid #e2e8f0",
  borderRadius: "8px",
  padding: "24px",
  margin: "16px 0",
};

const detailsTable = {
  width: "100%",
  borderCollapse: "collapse" as const,
};

const labelCell = {
  color: "#64748b",
  fontSize: "14px",
  fontWeight: "500" as const,
  padding: "10px 16px 10px 0",
  verticalAlign: "top" as const,
  width: "140px",
  borderBottom: "1px solid #e2e8f0",
};

const valueCell = {
  color: "#1e293b",
  fontSize: "14px",
  fontWeight: "600" as const,
  padding: "10px 0",
  verticalAlign: "top" as const,
  borderBottom: "1px solid #e2e8f0",
};

const valueCellHighlight = {
  color: "#dc2626",
  fontSize: "14px",
  fontWeight: "600" as const,
  padding: "10px 0",
  verticalAlign: "top" as const,
  borderBottom: "1px solid #e2e8f0",
};

const benefitsBox = {
  backgroundColor: "#f0fdf4",
  border: "1px solid #10b981",
  borderRadius: "8px",
  padding: "20px 24px",
  margin: "16px 0",
};

const benefitsText = {
  color: "#166534",
  fontSize: "14px",
  lineHeight: "22px",
  margin: "0",
  whiteSpace: "pre-wrap" as const,
};

const deadlineBox = {
  backgroundColor: "#fef3c7",
  borderRadius: "8px",
  padding: "16px",
  margin: "24px 0",
  textAlign: "center" as const,
};

const deadlineText = {
  color: "#92400e",
  fontSize: "15px",
  fontWeight: "600" as const,
  margin: "0",
};

const divider = {
  borderColor: "#e2e8f0",
  margin: "32px 0",
};

const buttonContainer = {
  textAlign: "center" as const,
  margin: "32px 0",
};

const acceptButton = {
  backgroundColor: "#10b981",
  borderRadius: "6px",
  color: "#ffffff",
  fontSize: "15px",
  fontWeight: "600" as const,
  textDecoration: "none",
  textAlign: "center" as const,
  padding: "12px 32px",
  marginRight: "16px",
};

const declineButton = {
  backgroundColor: "#64748b",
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

export default OfferLetterEmail;
