"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, AlertCircle, Lock, CheckCircle, Eye, EyeOff, Shield } from "lucide-react";
import { clsx } from "clsx";
import useSWR from "swr";

export default function SetPasswordPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [formData, setFormData] = useState({
    password: "",
    confirmPassword: "",
  });

  // Check if user is logged in and needs to set password
  const { data: userData, isLoading: isLoadingUser } = useSWR("/api/portal/auth/me");

  useEffect(() => {
    if (!isLoadingUser && !userData?.success) {
      // Not logged in, redirect to login
      router.push("/portal/login");
    }
  }, [userData, isLoadingUser, router]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    // Validate passwords match
    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    // Validate password strength
    if (formData.password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }

    if (!/[A-Z]/.test(formData.password)) {
      setError("Password must contain at least one uppercase letter");
      return;
    }

    if (!/[a-z]/.test(formData.password)) {
      setError("Password must contain at least one lowercase letter");
      return;
    }

    if (!/[0-9]/.test(formData.password)) {
      setError("Password must contain at least one number");
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch("/api/portal/auth/set-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: formData.password }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to set password");
      }

      setSuccess(true);

      // Redirect to onboarding or portal after short delay
      setTimeout(() => {
        router.push("/portal/onboarding");
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to set password");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSkip = () => {
    router.push("/portal/onboarding");
  };

  if (isLoadingUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  // Success state
  if (success) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mb-2">Password set successfully!</h1>
            <p className="text-slate-600 mb-4">
              Redirecting you to complete your profile...
            </p>
            <Loader2 className="w-6 h-6 text-primary animate-spin mx-auto" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center justify-center">
            <img
              src="/brand/securemax-logo.svg"
              alt="SecureMax"
              className="h-10 w-auto"
            />
          </Link>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-8">
          <div className="text-center mb-8">
            <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <Shield className="w-6 h-6 text-primary" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mb-2">Set your password</h1>
            <p className="text-slate-600">
              Create a password so you can also sign in with email next time.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-4 bg-red-50 border border-red-100 rounded-lg flex items-center gap-3 text-sm text-red-600">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  value={formData.password}
                  onChange={handleInputChange}
                  required
                  autoComplete="new-password"
                  className="w-full h-12 pl-11 pr-12 rounded-lg border border-slate-200 text-sm focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none transition-colors"
                  placeholder="Create a password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Confirm password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  name="confirmPassword"
                  value={formData.confirmPassword}
                  onChange={handleInputChange}
                  required
                  autoComplete="new-password"
                  className="w-full h-12 pl-11 pr-12 rounded-lg border border-slate-200 text-sm focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none transition-colors"
                  placeholder="Confirm password"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {/* Password requirements */}
            <div className="bg-slate-50 rounded-lg p-4">
              <p className="text-sm font-medium text-slate-700 mb-2">Password requirements:</p>
              <ul className="text-sm text-slate-600 space-y-1">
                <li className={clsx(formData.password.length >= 8 && "text-green-600")}>
                  {formData.password.length >= 8 ? "✓" : "•"} At least 8 characters
                </li>
                <li className={clsx(/[A-Z]/.test(formData.password) && "text-green-600")}>
                  {/[A-Z]/.test(formData.password) ? "✓" : "•"} One uppercase letter
                </li>
                <li className={clsx(/[a-z]/.test(formData.password) && "text-green-600")}>
                  {/[a-z]/.test(formData.password) ? "✓" : "•"} One lowercase letter
                </li>
                <li className={clsx(/[0-9]/.test(formData.password) && "text-green-600")}>
                  {/[0-9]/.test(formData.password) ? "✓" : "•"} One number
                </li>
              </ul>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className={clsx(
                "w-full h-12 bg-primary text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2",
                isLoading ? "opacity-70 cursor-not-allowed" : "hover:bg-primary-hover"
              )}
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Setting password...
                </>
              ) : (
                "Set password & continue"
              )}
            </button>

            <button
              type="button"
              onClick={handleSkip}
              className="w-full h-12 text-slate-600 font-medium rounded-lg hover:bg-slate-100 transition-colors"
            >
              Skip for now
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            You can always set a password later in your account settings.
          </p>
        </div>
      </div>
    </div>
  );
}
