"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Mail, AlertCircle, CheckCircle, Loader2, UserPlus } from "lucide-react";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const errorParam = searchParams.get("error");
  const justRegistered = searchParams.get("registered") === "true";

  const [status, setStatus] = useState<"loading" | "success" | "error" | "pending" | "just_registered">(
    token ? "loading" : errorParam ? "error" : justRegistered ? "just_registered" : "pending"
  );
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (token) {
      verifyEmail();
    } else if (errorParam) {
      setStatus("error");
      const errorMessages: Record<string, string> = {
        missing_token: "Verification token is missing.",
        server_error: "A server error occurred.",
      };
      setMessage(errorMessages[errorParam] || errorParam);
    }
  }, [token, errorParam]);

  const verifyEmail = async () => {
    try {
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });

      const data = await response.json();

      if (!data.success) {
        setStatus("error");
        setMessage(data.error || "Verification failed");
        return;
      }

      setStatus("success");
      setMessage("Your email has been verified successfully!");
    } catch (err) {
      setStatus("error");
      setMessage("An unexpected error occurred.");
    }
  };

  if (status === "loading") {
    return (
      <div className="bg-white">
        <div className="text-center">
          <Loader2 className="h-12 w-12 text-blue-600 animate-spin mx-auto mb-6" />
          <h2 className="text-[32px] font-semibold leading-[1.1] tracking-tightest text-ink">Verifying your email...</h2>
          <p className="text-gray-600 mt-4">Please wait while we verify your email address.</p>
        </div>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div className="bg-white">
        <div className="text-center">
          <div className="mx-auto w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-6">
            <CheckCircle className="h-8 w-8 text-green-600" />
          </div>
          <h2 className="text-[32px] font-semibold leading-[1.1] tracking-tightest text-ink">Email verified!</h2>
          <p className="text-gray-600 mt-4">{message}</p>
        </div>
        <Link
          href="/login"
          className="mt-8 w-full py-3 px-4 bg-primary hover:bg-primary-hover text-white font-medium rounded-lg transition-colors flex items-center justify-center"
        >
          Sign in to your account
        </Link>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="bg-white">
        <div className="text-center">
          <div className="mx-auto w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-6">
            <AlertCircle className="h-8 w-8 text-red-600" />
          </div>
          <h2 className="text-[32px] font-semibold leading-[1.1] tracking-tightest text-ink">Verification failed</h2>
          <p className="text-gray-600 mt-4">{message}</p>
          <p className="text-gray-500 mt-4 text-sm">
            The verification link may have expired or already been used.
          </p>
        </div>
        <div className="mt-8 space-y-3">
          <Link
            href="/login"
            className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors flex items-center justify-center"
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="w-full py-3 px-4 border border-gray-300 hover:bg-gray-50 text-gray-700 font-medium rounded-lg transition-colors flex items-center justify-center"
          >
            Create new account
          </Link>
        </div>
      </div>
    );
  }

  // Just registered state - show success message with email verification instructions
  if (status === "just_registered") {
    return (
      <div className="bg-white">
        <div className="text-center">
          <div className="mx-auto w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-6">
            <UserPlus className="h-8 w-8 text-green-600" />
          </div>
          <h2 className="text-[32px] font-semibold leading-[1.1] tracking-tightest text-ink">Account created!</h2>
          <p className="text-gray-600 mt-4">
            Your account has been created successfully.
          </p>
          <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg text-left">
            <div className="flex items-start gap-3">
              <Mail className="h-5 w-5 text-blue-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-blue-900">Check your email</p>
                <p className="text-sm text-blue-800 mt-1">
                  We&apos;ve sent a verification link to your email address. Please click the link to verify your account before signing in.
                </p>
              </div>
            </div>
          </div>
          <p className="text-gray-500 mt-4 text-sm">
            Didn&apos;t receive the email? Check your spam folder or contact support.
          </p>
        </div>
        <Link
          href="/login"
          className="mt-8 w-full py-3 px-4 border border-gray-300 hover:bg-gray-50 text-gray-700 font-medium rounded-lg transition-colors flex items-center justify-center"
        >
          Return to login
        </Link>
      </div>
    );
  }

  // Pending state - no token provided, just show info
  return (
    <div className="bg-white">
      <div className="text-center">
        <div className="mx-auto w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mb-6">
          <Mail className="h-8 w-8 text-blue-600" />
        </div>
        <h2 className="text-[32px] font-semibold leading-[1.1] tracking-tightest text-ink">Check your email</h2>
        <p className="text-gray-600 mt-4">
          We&apos;ve sent you a verification email. Please click the link in the email to verify your account.
        </p>
        <p className="text-gray-500 mt-4 text-sm">
          Didn&apos;t receive the email? Check your spam folder or contact support.
        </p>
      </div>
      <Link
        href="/login"
        className="mt-8 w-full py-3 px-4 border border-gray-300 hover:bg-gray-50 text-gray-700 font-medium rounded-lg transition-colors flex items-center justify-center"
      >
        Return to login
      </Link>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={
      <div className="bg-white">
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
        </div>
      </div>
    }>
      <VerifyEmailContent />
    </Suspense>
  );
}
