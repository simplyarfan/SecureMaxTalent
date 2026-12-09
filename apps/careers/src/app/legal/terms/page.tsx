import { LegalPage } from "@/components/site/LegalPage";

const CONTENTS = [
  { id: "section-1", label: "Acceptance of Terms" },
  { id: "section-2", label: "Description of Service" },
  { id: "section-3", label: "User Accounts" },
  { id: "section-4", label: "User Conduct" },
  { id: "section-5", label: "Application Submissions" },
  { id: "section-6", label: "Intellectual Property" },
  { id: "section-7", label: "Content You Submit" },
  { id: "section-8", label: "Disclaimer of Warranties" },
  { id: "section-9", label: "Limitation of Liability" },
  { id: "section-10", label: "Termination" },
  { id: "section-11", label: "Changes to Terms" },
  { id: "section-12", label: "Governing Law" },
  { id: "section-13", label: "Contact Information" },
];

export default function PublicTermsOfServicePage() {
  return (
    <LegalPage title="Terms of use" updated="January 2025" contents={CONTENTS}>
      <section id="section-1" className="scroll-mt-24">
        <h2>1. Acceptance of Terms</h2>
        <p>
          By accessing and using the SecureMax Careers Portal (&quot;Service&quot;), you accept and agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use our Service.
        </p>
      </section>

      <section id="section-2" className="scroll-mt-24">
        <h2>2. Description of Service</h2>
        <p>
          The SecureMax Careers Portal provides a platform for job seekers to:
        </p>
        <ul>
          <li>Browse available job opportunities at SecureMax</li>
          <li>Create and manage candidate profiles</li>
          <li>Submit job applications</li>
          <li>Track application status</li>
          <li>Communicate with our recruitment team</li>
        </ul>
      </section>

      <section id="section-3" className="scroll-mt-24">
        <h2>3. User Accounts</h2>
        <p>
          To access certain features of the Service, you must create an account. You agree to:
        </p>
        <ul>
          <li>Provide accurate, current, and complete information</li>
          <li>Maintain the security of your account credentials</li>
          <li>Notify us immediately of any unauthorized access</li>
          <li>Accept responsibility for all activities under your account</li>
        </ul>
      </section>

      <section id="section-4" className="scroll-mt-24">
        <h2>4. User Conduct</h2>
        <p>When using our Service, you agree not to:</p>
        <ul>
          <li>Provide false or misleading information in applications</li>
          <li>Impersonate another person or entity</li>
          <li>Use the Service for any unlawful purpose</li>
          <li>Attempt to gain unauthorized access to our systems</li>
          <li>Interfere with the proper functioning of the Service</li>
          <li>Submit fraudulent or spam applications</li>
        </ul>
      </section>

      <section id="section-5" className="scroll-mt-24">
        <h2>5. Application Submissions</h2>
        <p>
          By submitting an application through our Service, you:
        </p>
        <ul>
          <li>Confirm that all information provided is truthful and accurate</li>
          <li>Grant us permission to verify your credentials and background</li>
          <li>Understand that submission does not guarantee employment</li>
          <li>Acknowledge that we may retain your information for future opportunities</li>
        </ul>
      </section>

      <section id="section-6" className="scroll-mt-24">
        <h2>6. Intellectual Property</h2>
        <p>
          The Service and its original content, features, and functionality are owned by SecureMax and are protected by international copyright, trademark, and other intellectual property laws. You may not copy, modify, or distribute any part of the Service without our prior written consent.
        </p>
      </section>

      <section id="section-7" className="scroll-mt-24">
        <h2>7. Content You Submit</h2>
        <p>
          You retain ownership of content you submit (resumes, cover letters, etc.). By submitting content, you grant us a license to use, process, and store this content for recruitment purposes. You represent that you have the right to submit such content and that it does not violate any third-party rights.
        </p>
      </section>

      <section id="section-8" className="scroll-mt-24">
        <h2>8. Disclaimer of Warranties</h2>
        <p>
          The Service is provided &quot;as is&quot; and &quot;as available&quot; without warranties of any kind. We do not guarantee that the Service will be uninterrupted, secure, or error-free. We make no warranties regarding the accuracy or reliability of any information obtained through the Service.
        </p>
      </section>

      <section id="section-9" className="scroll-mt-24">
        <h2>9. Limitation of Liability</h2>
        <p>
          To the maximum extent permitted by law, SecureMax shall not be liable for any indirect, incidental, special, consequential, or punitive damages resulting from your use of the Service, including but not limited to loss of employment opportunities, data, or profits.
        </p>
      </section>

      <section id="section-10" className="scroll-mt-24">
        <h2>10. Termination</h2>
        <p>
          We reserve the right to terminate or suspend your account and access to the Service at our sole discretion, without notice, for conduct that we believe violates these Terms or is harmful to other users, us, or third parties.
        </p>
      </section>

      <section id="section-11" className="scroll-mt-24">
        <h2>11. Changes to Terms</h2>
        <p>
          We reserve the right to modify these Terms at any time. We will notify users of significant changes by posting a notice on the Service or by email. Your continued use of the Service after such modifications constitutes acceptance of the updated Terms.
        </p>
      </section>

      <section id="section-12" className="scroll-mt-24">
        <h2>12. Governing Law</h2>
        <p>
          These Terms shall be governed by and construed in accordance with applicable laws. Any disputes arising from these Terms shall be resolved through appropriate legal channels.
        </p>
      </section>

      <section id="section-13" className="scroll-mt-24">
        <h2>13. Contact Information</h2>
        <p>
          If you have questions about these Terms of Service, please contact us at:
        </p>
        <p>
          <strong>Email:</strong> syedarfan@securemaxtech.com
        </p>
      </section>
    </LegalPage>
  );
}
