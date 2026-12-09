import { LegalPage } from "@/components/site/LegalPage";

const CONTENTS = [
  { id: "section-1", label: "Introduction" },
  { id: "section-2", label: "Information We Collect" },
  { id: "section-3", label: "How We Use Your Information" },
  { id: "section-4", label: "Information Sharing" },
  { id: "section-5", label: "Data Security" },
  { id: "section-6", label: "Data Retention" },
  { id: "section-7", label: "Your Rights" },
  { id: "section-8", label: "Cookies and Tracking" },
  { id: "section-9", label: "Changes to This Policy" },
  { id: "section-10", label: "Contact Us" },
];

export default function PublicPrivacyPolicyPage() {
  return (
    <LegalPage title="Privacy policy" updated="January 2025" contents={CONTENTS}>
      <section id="section-1" className="scroll-mt-24">
        <h2>1. Introduction</h2>
        <p>
          SecureMax (&quot;we,&quot; &quot;our,&quot; or &quot;us&quot;) is committed to protecting your privacy. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our careers portal and related services.
        </p>
      </section>

      <section id="section-2" className="scroll-mt-24">
        <h2>2. Information We Collect</h2>
        <p>We collect information that you provide directly to us, including:</p>
        <ul>
          <li>Personal information (name, email address, phone number)</li>
          <li>Professional information (resume, work history, education)</li>
          <li>Application materials (cover letters, portfolio links)</li>
          <li>Account credentials and preferences</li>
          <li>Communications with our recruitment team</li>
        </ul>
      </section>

      <section id="section-3" className="scroll-mt-24">
        <h2>3. How We Use Your Information</h2>
        <p>We use the information we collect to:</p>
        <ul>
          <li>Process and evaluate your job applications</li>
          <li>Communicate with you about opportunities and your application status</li>
          <li>Schedule and conduct interviews</li>
          <li>Verify your qualifications and background</li>
          <li>Improve our recruitment processes and services</li>
          <li>Comply with legal obligations</li>
        </ul>
      </section>

      <section id="section-4" className="scroll-mt-24">
        <h2>4. Information Sharing</h2>
        <p>
          We do not sell your personal information. We may share your information with:
        </p>
        <ul>
          <li>Hiring managers and recruitment team members involved in the hiring process</li>
          <li>Service providers who assist with our recruitment operations</li>
          <li>Legal authorities when required by law</li>
        </ul>
      </section>

      <section id="section-5" className="scroll-mt-24">
        <h2>5. Data Security</h2>
        <p>
          We implement appropriate technical and organizational measures to protect your personal information against unauthorized access, alteration, disclosure, or destruction. This includes encryption, secure servers, and regular security assessments.
        </p>
      </section>

      <section id="section-6" className="scroll-mt-24">
        <h2>6. Data Retention</h2>
        <p>
          We retain your personal information for as long as necessary to fulfill the purposes for which it was collected, including to satisfy legal, accounting, or reporting requirements. Application data is typically retained for 24 months after the last activity on your account.
        </p>
      </section>

      <section id="section-7" className="scroll-mt-24">
        <h2>7. Your Rights</h2>
        <p>You have the right to:</p>
        <ul>
          <li>Access the personal information we hold about you</li>
          <li>Request correction of inaccurate information</li>
          <li>Request deletion of your information</li>
          <li>Withdraw consent for processing</li>
          <li>Request a copy of your data in a portable format</li>
        </ul>
      </section>

      <section id="section-8" className="scroll-mt-24">
        <h2>8. Cookies and Tracking</h2>
        <p>
          We use essential cookies to maintain your session and provide core functionality. We do not use tracking cookies for advertising purposes. You can manage cookie preferences through your browser settings.
        </p>
      </section>

      <section id="section-9" className="scroll-mt-24">
        <h2>9. Changes to This Policy</h2>
        <p>
          We may update this Privacy Policy from time to time. We will notify you of any changes by posting the new Privacy Policy on this page and updating the &quot;Last updated&quot; date.
        </p>
      </section>

      <section id="section-10" className="scroll-mt-24">
        <h2>10. Contact Us</h2>
        <p>
          If you have questions about this Privacy Policy or our data practices, please contact us at:
        </p>
        <p>
          <strong>Email:</strong> syedarfan@securemaxtech.com
        </p>
      </section>
    </LegalPage>
  );
}
