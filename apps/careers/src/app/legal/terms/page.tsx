import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function PublicTermsOfServicePage() {
  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <Link href="/" className="inline-flex items-center">
            <img src="/brand/securemax-logo.svg" alt="SecureMax" className="h-9 w-auto" />
          </Link>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-primary transition-colors mb-8"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to careers
        </Link>

        <div className="bg-white rounded-2xl border border-slate-200 p-8 md:p-12">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Terms of Service</h1>
          <p className="text-slate-500 mb-8">Last updated: January 2025</p>

          <div className="prose prose-slate max-w-none">
            <section className="mb-8">
              <h2 className="text-xl font-semibold text-slate-900 mb-4">1. Acceptance of Terms</h2>
              <p className="text-slate-600 mb-4">
                By accessing and using the SecureMax Careers Portal (&quot;Service&quot;), you accept and agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use our Service.
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-semibold text-slate-900 mb-4">2. Description of Service</h2>
              <p className="text-slate-600 mb-4">
                The SecureMax Careers Portal provides a platform for job seekers to:
              </p>
              <ul className="list-disc list-inside text-slate-600 space-y-2 ml-4">
                <li>Browse available job opportunities at SecureMax</li>
                <li>Create and manage candidate profiles</li>
                <li>Submit job applications</li>
                <li>Track application status</li>
                <li>Communicate with our recruitment team</li>
              </ul>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-semibold text-slate-900 mb-4">3. User Accounts</h2>
              <p className="text-slate-600 mb-4">
                To access certain features of the Service, you must create an account. You agree to:
              </p>
              <ul className="list-disc list-inside text-slate-600 space-y-2 ml-4">
                <li>Provide accurate, current, and complete information</li>
                <li>Maintain the security of your account credentials</li>
                <li>Notify us immediately of any unauthorized access</li>
                <li>Accept responsibility for all activities under your account</li>
              </ul>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-semibold text-slate-900 mb-4">4. User Conduct</h2>
              <p className="text-slate-600 mb-4">When using our Service, you agree not to:</p>
              <ul className="list-disc list-inside text-slate-600 space-y-2 ml-4">
                <li>Provide false or misleading information in applications</li>
                <li>Impersonate another person or entity</li>
                <li>Use the Service for any unlawful purpose</li>
                <li>Attempt to gain unauthorized access to our systems</li>
                <li>Interfere with the proper functioning of the Service</li>
                <li>Submit fraudulent or spam applications</li>
              </ul>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-semibold text-slate-900 mb-4">5. Application Submissions</h2>
              <p className="text-slate-600 mb-4">
                By submitting an application through our Service, you:
              </p>
              <ul className="list-disc list-inside text-slate-600 space-y-2 ml-4">
                <li>Confirm that all information provided is truthful and accurate</li>
                <li>Grant us permission to verify your credentials and background</li>
                <li>Understand that submission does not guarantee employment</li>
                <li>Acknowledge that we may retain your information for future opportunities</li>
              </ul>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-semibold text-slate-900 mb-4">6. Intellectual Property</h2>
              <p className="text-slate-600 mb-4">
                The Service and its original content, features, and functionality are owned by SecureMax and are protected by international copyright, trademark, and other intellectual property laws. You may not copy, modify, or distribute any part of the Service without our prior written consent.
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-semibold text-slate-900 mb-4">7. Content You Submit</h2>
              <p className="text-slate-600 mb-4">
                You retain ownership of content you submit (resumes, cover letters, etc.). By submitting content, you grant us a license to use, process, and store this content for recruitment purposes. You represent that you have the right to submit such content and that it does not violate any third-party rights.
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-semibold text-slate-900 mb-4">8. Disclaimer of Warranties</h2>
              <p className="text-slate-600 mb-4">
                The Service is provided &quot;as is&quot; and &quot;as available&quot; without warranties of any kind. We do not guarantee that the Service will be uninterrupted, secure, or error-free. We make no warranties regarding the accuracy or reliability of any information obtained through the Service.
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-semibold text-slate-900 mb-4">9. Limitation of Liability</h2>
              <p className="text-slate-600 mb-4">
                To the maximum extent permitted by law, SecureMax shall not be liable for any indirect, incidental, special, consequential, or punitive damages resulting from your use of the Service, including but not limited to loss of employment opportunities, data, or profits.
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-semibold text-slate-900 mb-4">10. Termination</h2>
              <p className="text-slate-600 mb-4">
                We reserve the right to terminate or suspend your account and access to the Service at our sole discretion, without notice, for conduct that we believe violates these Terms or is harmful to other users, us, or third parties.
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-semibold text-slate-900 mb-4">11. Changes to Terms</h2>
              <p className="text-slate-600 mb-4">
                We reserve the right to modify these Terms at any time. We will notify users of significant changes by posting a notice on the Service or by email. Your continued use of the Service after such modifications constitutes acceptance of the updated Terms.
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-semibold text-slate-900 mb-4">12. Governing Law</h2>
              <p className="text-slate-600 mb-4">
                These Terms shall be governed by and construed in accordance with applicable laws. Any disputes arising from these Terms shall be resolved through appropriate legal channels.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-slate-900 mb-4">13. Contact Information</h2>
              <p className="text-slate-600">
                If you have questions about these Terms of Service, please contact us at:
              </p>
              <p className="text-slate-600 mt-2">
                <strong>Email:</strong> syedarfan@securemaxtech.com
              </p>
            </section>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-8 text-center text-sm text-slate-500">
          <p>&copy; {new Date().getFullYear()} SecureMax. All rights reserved.</p>
        </div>
      </div>
    </div>
  );
}
