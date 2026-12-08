"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, CheckCircle, XCircle, Mail } from "lucide-react";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [status, setStatus] = useState<"loading" | "success" | "error" | "no-token">(
    token ? "loading" : "no-token"
  );
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setStatus("no-token");
      return;
    }

    const verifyEmail = async () => {
      try {
        const response = await fetch(`/api/portal/auth/verify-email?token=${token}`);
        const result = await response.json();

        if (result.success) {
          setStatus("success");
          setMessage(result.message || "Your email has been verified successfully!");
        } else {
          setStatus("error");
          setMessage(result.error || "Failed to verify email");
        }
      } catch {
        setStatus("error");
        setMessage("Failed to verify email. Please try again.");
      }
    };

    verifyEmail();
  }, [token]);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
          {/* Logo */}
          <div className="mb-6">
            <Link href="/careers" className="inline-flex items-center justify-center">
              <img
                src="/brand/securemax-logo.svg"
                alt="SecureMax"
                className="h-10 w-auto"
              />
            </Link>
          </div>

          {/* Loading State */}
          {status === "loading" && (
            <>
              <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
                <Loader2 className="w-8 h-8 text-primary animate-spin" />
              </div>
              <h1 className="text-xl font-semibold text-slate-900 mb-2">
                Verifying your email...
              </h1>
              <p className="text-slate-600">
                Please wait while we verify your email address.
              </p>
            </>
          )}

          {/* Success State */}
          {status === "success" && (
            <>
              <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="w-8 h-8 text-green-600" />
              </div>
              <h1 className="text-xl font-semibold text-slate-900 mb-2">
                Email Verified!
              </h1>
              <p className="text-slate-600 mb-6">{message}</p>
              <Link
                href="/portal"
                className="inline-flex items-center justify-center px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors"
              >
                Go to Dashboard
              </Link>
            </>
          )}

          {/* Error State */}
          {status === "error" && (
            <>
              <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
                <XCircle className="w-8 h-8 text-red-600" />
              </div>
              <h1 className="text-xl font-semibold text-slate-900 mb-2">
                Verification Failed
              </h1>
              <p className="text-slate-600 mb-6">{message}</p>
              <div className="space-y-3">
                <Link
                  href="/portal"
                  className="inline-flex items-center justify-center w-full px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors"
                >
                  Go to Dashboard
                </Link>
                <Link
                  href="/portal/login"
                  className="inline-flex items-center justify-center w-full px-6 py-3 border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors"
                >
                  Sign In
                </Link>
              </div>
            </>
          )}

          {/* No Token State */}
          {status === "no-token" && (
            <>
              <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center mx-auto mb-4">
                <Mail className="w-8 h-8 text-amber-600" />
              </div>
              <h1 className="text-xl font-semibold text-slate-900 mb-2">
                No Verification Token
              </h1>
              <p className="text-slate-600 mb-6">
                Please check your email for the verification link, or request a new one from your dashboard.
              </p>
              <div className="space-y-3">
                <Link
                  href="/portal"
                  className="inline-flex items-center justify-center w-full px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors"
                >
                  Go to Dashboard
                </Link>
                <Link
                  href="/portal/login"
                  className="inline-flex items-center justify-center w-full px-6 py-3 border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors"
                >
                  Sign In
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function LoadingFallback() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900 mb-2">
            Loading...
          </h1>
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <VerifyEmailContent />
    </Suspense>
  );
}
