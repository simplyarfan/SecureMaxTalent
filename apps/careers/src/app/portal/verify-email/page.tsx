"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

import { AuthShell, AuthStatus } from "@/components/portal/AuthShell";

type Status = "loading" | "success" | "error" | "no-token";

const SHELL = {
  eyebrow: "Email check",
  headline: "So we know updates reach you.",
  copy: "Interview invites and offers go to this address, so we make sure it's really yours.",
};

function VerifyEmailContent() {
  const token = useSearchParams().get("token");
  const [status, setStatus] = useState<Status>(token ? "loading" : "no-token");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) return;
    const verify = async () => {
      try {
        const response = await fetch(`/api/portal/auth/verify-email?token=${encodeURIComponent(token)}`);
        const result: { success?: boolean; message?: string; error?: string } = await response.json();
        if (result.success) {
          setStatus("success");
          setMessage(result.message || "");
        } else {
          setStatus("error");
          setMessage(result.error || "");
        }
      } catch {
        setStatus("error");
      }
    };
    verify();
  }, [token]);

  return (
    <AuthShell {...SHELL}>
      {status === "loading" && (
        <AuthStatus tone="working" title="Checking your link" body="This only takes a second." />
      )}

      {status === "success" && (
        <AuthStatus tone="done" title="Email verified" body={message || "You're all set. We'll send application updates here."}>
          <Link href="/portal" className="btn-primary w-full">
            Go to my applications
          </Link>
        </AuthStatus>
      )}

      {status === "error" && (
        <AuthStatus
          tone="problem"
          title="This link didn't work"
          body={`${message ? `${message}. ` : ""}Links expire after a while. Sign in and send a new one from Account settings.`}
        >
          <div className="flex flex-col gap-2">
            <Link href="/portal/profile" className="btn-primary w-full">
              Send a new link
            </Link>
            <Link href="/portal/login" className="btn-ghost w-full">
              Sign in
            </Link>
          </div>
        </AuthStatus>
      )}

      {status === "no-token" && (
        <AuthStatus tone="problem" title="Link is incomplete" body="Open the link straight from the email we sent. If it still fails, send a new one from Account settings.">
          <Link href="/portal/login" className="btn-primary w-full">
            Sign in
          </Link>
        </AuthStatus>
      )}
    </AuthShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <VerifyEmailContent />
    </Suspense>
  );
}
