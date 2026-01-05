import {
  Body,
  Container,
  Head,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import * as React from "react";

interface BaseLayoutProps {
  preview: string;
  children: React.ReactNode;
  companyName?: string;
  companyLogo?: string;
}

export function BaseLayout({
  preview,
  children,
  companyName = "SecureMax",
  companyLogo,
}: BaseLayoutProps) {
  const logoUrl = companyLogo || "https://www.securemax.com/logo.png";

  return (
    <Html>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={main}>
        <Container style={container}>
          {/* Header with Logo */}
          <Section style={header}>
            <Img
              src={logoUrl}
              width="180"
              height="45"
              alt={companyName}
              style={logo}
            />
          </Section>

          {/* Main Content */}
          <Section style={content}>{children}</Section>

          {/* Footer */}
          <Section style={footer}>
            <Text style={footerText}>
              This email was sent by {companyName} Talent Acquisition Team.
            </Text>
            <Text style={footerText}>
              Please do not reply directly to this email. If you have questions, contact
              our HR department.
            </Text>
            <Text style={footerLinks}>
              <Link href="#" style={link}>
                Privacy Policy
              </Link>{" "}
              |{" "}
              <Link href="#" style={link}>
                Terms of Service
              </Link>{" "}
              |{" "}
              <Link href="#" style={link}>
                Contact Us
              </Link>
            </Text>
            <Text style={copyright}>
              &copy; {new Date().getFullYear()} {companyName}. All rights reserved.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

// Styles
const main = {
  backgroundColor: "#f6f9fc",
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Ubuntu, sans-serif',
};

const container = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  padding: "0",
  marginBottom: "64px",
  maxWidth: "600px",
  borderRadius: "8px",
  boxShadow: "0 2px 8px rgba(0, 0, 0, 0.06)",
};

const header = {
  backgroundColor: "#1e3a5f",
  padding: "32px 40px",
  borderTopLeftRadius: "8px",
  borderTopRightRadius: "8px",
  textAlign: "center" as const,
};

const logo = {
  margin: "0 auto",
};

const content = {
  padding: "40px",
};

const footer = {
  backgroundColor: "#f8fafc",
  padding: "24px 40px",
  borderTop: "1px solid #e2e8f0",
  borderBottomLeftRadius: "8px",
  borderBottomRightRadius: "8px",
};

const footerText = {
  color: "#64748b",
  fontSize: "12px",
  lineHeight: "20px",
  margin: "0 0 8px",
  textAlign: "center" as const,
};

const footerLinks = {
  color: "#64748b",
  fontSize: "12px",
  lineHeight: "20px",
  margin: "16px 0 8px",
  textAlign: "center" as const,
};

const link = {
  color: "#1e3a5f",
  textDecoration: "underline",
};

const copyright = {
  color: "#94a3b8",
  fontSize: "11px",
  lineHeight: "16px",
  margin: "16px 0 0",
  textAlign: "center" as const,
};

export default BaseLayout;
