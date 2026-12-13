"use client";

import { useCallback, useEffect, useState } from "react";
import useSWR from "swr";
import { useUser } from "@/contexts/UserContext";
import {
  Link2,
  CheckCircle2,
  XCircle,
  Loader2,
  Eye,
  EyeOff,
  ShieldCheck,
} from "lucide-react";
import { clsx } from "clsx";
import type { ServiceStatus } from "@/app/api/settings/services/route";

const NAV_SCROLL_INSET_PX = 16;

// Messages shown after a round trip to Microsoft, keyed by the success or error code it returns
const OAUTH_MESSAGES: Record<string, { type: "success" | "error"; text: string }> = {
  microsoft_connected: { type: "success", text: "Your Microsoft account is connected." },
  microsoft_admin_consent: {
    type: "success",
    text: "Approved for SecureMax. Everyone can now sign in with Microsoft without a permissions screen, and stays connected.",
  },
  microsoft_admin_consent_failed: {
    type: "error",
    text: "Microsoft didn't approve the permissions. Use a Microsoft 365 admin account (Global or Cloud Application Administrator) and try again.",
  },
  admin_only: { type: "error", text: "Only Talent admins can approve Microsoft for the whole company." },
  default: {
    type: "error",
    text: "Microsoft didn't connect. Please try again, or ask an admin to check the Microsoft app settings.",
  },
};

interface ProfileData {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  microsoftConnected: boolean;
  microsoftEmail: string | null;
  createdAt: string;
}

type ProfileResponse = { success: boolean; data: ProfileData };
type SettingsTab = "profile" | "connections" | "password";

export default function SettingsClient() {
  const { user, refreshUser, connectMicrosoft } = useUser();
  const { data: profileRes, mutate } = useSWR<ProfileResponse>("/api/auth/profile", {
  });

  const profile = profileRes?.data;
  const { data: servicesRes } = useSWR<{ success: boolean; data: ServiceStatus[] }>("/api/settings/services");

  // Open the Connections tab after the Microsoft round trip, with its result
  const [tab, setTab] = useState<SettingsTab>("profile");

  // On phones the section list scrolls sideways; keep the open section in view
  const revealActiveTab = useCallback((active: HTMLButtonElement | null) => {
    const nav = active?.parentElement;
    if (!active || !nav || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollLeft = active.offsetLeft - nav.offsetLeft - NAV_SCROLL_INSET_PX;
  }, []);
  const [oauthMessage, setOauthMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const success = params.get("success");
    const error = params.get("error");
    if (!success && !error) return;
    setTab("connections");
    setOauthMessage(OAUTH_MESSAGES[success ?? error ?? ""] ?? OAUTH_MESSAGES.default);
    window.history.replaceState(null, "", "/dashboard/settings");
  }, []);

  // Profile edit state
  const [editingProfile, setEditingProfile] = useState(false);
  const [fullName, setFullName] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Microsoft disconnect state
  const [disconnecting, setDisconnecting] = useState(false);

  // Sign out other devices state
  const [signingOutOthers, setSigningOutOthers] = useState(false);
  const [signOutMsg, setSignOutMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const startEditing = () => {
    setFullName(profile?.fullName || "");
    setEditingProfile(true);
    setProfileMsg(null);
  };

  const cancelEditing = () => {
    setEditingProfile(false);
    setProfileMsg(null);
  };

  const handleProfileSave = async () => {
    setProfileSaving(true);
    setProfileMsg(null);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: fullName.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setProfileMsg({ type: "success", text: "Profile updated successfully" });
        setEditingProfile(false);
        mutate();
        refreshUser();
      } else {
        setProfileMsg({ type: "error", text: data.error || "Failed to update profile" });
      }
    } catch {
      setProfileMsg({ type: "error", text: "Failed to update profile" });
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordChange = async () => {
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: "error", text: "New passwords do not match" });
      return;
    }
    if (newPassword.length < 8) {
      setPasswordMsg({
        type: "error",
        text: "Password must be at least 8 characters",
      });
      return;
    }

    setPasswordSaving(true);
    setPasswordMsg(null);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = await res.json();
      if (data.success) {
        setPasswordMsg({ type: "success", text: "Password changed. You've been signed out on your other devices." });
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        setPasswordMsg({ type: "error", text: data.error || "Failed to change password" });
      }
    } catch {
      setPasswordMsg({ type: "error", text: "Failed to change password" });
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleSignOutOthers = async () => {
    setSigningOutOthers(true);
    setSignOutMsg(null);
    try {
      const res = await fetch("/api/auth/sessions", { method: "DELETE" });
      const data = await res.json();
      setSignOutMsg(
        data.success
          ? { type: "success", text: "Signed out on every other device." }
          : { type: "error", text: data.error || "Couldn't sign out other devices" }
      );
    } catch {
      setSignOutMsg({ type: "error", text: "Couldn't sign out other devices" });
    } finally {
      setSigningOutOthers(false);
    }
  };

  const handleMicrosoftDisconnect = async () => {
    setDisconnecting(true);
    try {
      const res = await fetch("/api/auth/microsoft/disconnect", {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) {
        mutate();
        refreshUser();
      }
    } catch {
      // ignore
    } finally {
      setDisconnecting(false);
    }
  };

  const roleLabels: Record<string, string> = {
    ADMIN: "Admin",
    RECRUITER: "Recruiter",
    HIRING_MANAGER: "Hiring manager",
  };

  const inputClass =
    "h-10 w-full rounded-lg border border-line bg-white px-3 text-[14.5px] text-ink focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10 disabled:bg-surface disabled:text-ink-muted";
  const card = "rounded-2xl border border-line bg-white p-6";

  if (!profile) {
    return (
      <div className="w-full max-w-[1040px] px-4 py-7 sm:px-8">
        <div className="h-10 w-40 animate-pulse rounded-lg bg-white" />
        <div className="mt-6 h-72 animate-pulse rounded-2xl border border-line bg-white" />
      </div>
    );
  }

  const tabs: { key: SettingsTab; label: string; alert?: boolean }[] = [
    { key: "profile", label: "Profile" },
    { key: "connections", label: "Connections", alert: !profile.microsoftConnected },
    { key: "password", label: "Password" },
  ];

  return (
    <div className="flex w-full max-w-[1040px] flex-col gap-6 px-4 py-7 sm:px-8 lg:pb-12">
      <section className="flex flex-col gap-1.5">
        <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.03em] text-ink">Settings</h1>
        <p className="text-[15px] text-ink-muted">Your profile, connected accounts and password.</p>
      </section>

      {oauthMessage && (
        <div
          role={oauthMessage.type === "error" ? "alert" : "status"}
          className={clsx(
            "rounded-xl border px-4 py-3 text-[14px]",
            oauthMessage.type === "error" ? "border-red-200 bg-red-50 text-red-900" : "border-emerald-200 bg-emerald-50 text-emerald-900"
          )}
        >
          {oauthMessage.text}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="-mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:flex-col md:overflow-visible md:px-0">
          {tabs.map((t) => (
            <button
              key={t.key}
              ref={tab === t.key ? revealActiveTab : undefined}
              type="button"
              aria-current={tab === t.key ? "page" : undefined}
              onClick={() => setTab(t.key)}
              className={clsx(
                "flex h-10 shrink-0 items-center whitespace-nowrap justify-between gap-2 rounded-lg px-3 text-left text-[14.5px] font-medium transition-colors",
                tab === t.key ? "bg-white text-ink shadow-[0_0_0_1px_theme(colors.line)]" : "text-ink-muted hover:text-ink"
              )}
            >
              {t.label}
              {t.alert && <span className="h-2 w-2 rounded-full bg-primary" aria-label="Action needed" />}
            </button>
          ))}
        </nav>

        <div className="flex flex-col gap-6">
          {tab === "profile" && (
            <section className={card}>
              <div className="mb-6 flex items-center gap-4">
                <span className="grid h-14 w-14 place-items-center rounded-full bg-ink text-[17px] font-semibold text-white">
                  {profile.fullName.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase()}
                </span>
                <div className="flex flex-col">
                  <span className="text-[17px] font-semibold text-ink">{profile.fullName}</span>
                  <span className="text-[14px] text-ink-muted">{roleLabels[profile.role] || profile.role}</span>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink">
                  Full name
                  <input
                    className={inputClass}
                    value={editingProfile ? fullName : profile.fullName}
                    onFocus={() => !editingProfile && startEditing()}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink">
                  Work email
                  <input className={inputClass} value={profile.email} disabled />
                  <span className="text-[12.5px] font-normal text-ink-muted">Ask an admin if your email needs to change.</span>
                </label>
              </div>
              {profileMsg && (
                <p role={profileMsg.type === "error" ? "alert" : "status"} className={clsx("mt-4 text-[14px]", profileMsg.type === "error" ? "text-red-700" : "text-emerald-700")}>
                  {profileMsg.text}
                </p>
              )}
              {editingProfile && (
                <div className="mt-6 flex justify-end gap-2">
                  <button type="button" onClick={cancelEditing} className="btn btn-secondary">
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleProfileSave}
                    disabled={profileSaving || !fullName.trim()}
                    className="btn btn-dark"
                  >
                    {profileSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                    Save changes
                  </button>
                </div>
              )}
            </section>
          )}

          {tab === "connections" && (
            <>
              <section className={card}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <svg className="mt-1 h-7 w-7 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
                      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
                      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
                      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
                      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
                    </svg>
                    <div className="flex max-w-lg flex-col gap-1">
                      <h2 className="text-[17px] font-semibold text-ink">Your Microsoft account</h2>
                      <p className="text-[14px] text-ink-muted">
                        Needed to schedule interviews with a Teams link, add them to your Outlook calendar, and email
                        candidates from your own address.
                      </p>
                    </div>
                  </div>
                  <span
                    className={clsx(
                      "rounded-full px-3 py-1 text-[13px] font-medium",
                      profile.microsoftConnected ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"
                    )}
                  >
                    {profile.microsoftConnected
                      ? `Connected${profile.microsoftEmail ? ` as ${profile.microsoftEmail}` : ""}`
                      : "Not connected"}
                  </span>
                </div>
                <ul className="mt-5 grid gap-2 sm:grid-cols-3">
                  {["Teams interviews", "Outlook calendar", "Email from your address"].map((label) => (
                    <li key={label} className="flex items-center gap-2 rounded-lg bg-surface px-3 py-2.5 text-[13.5px] text-ink">
                      {profile.microsoftConnected ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <XCircle className="h-4 w-4 text-ink-soft" />
                      )}
                      {label}
                    </li>
                  ))}
                </ul>
                <div className="mt-5 flex justify-end">
                  {profile.microsoftConnected ? (
                    <button
                      type="button"
                      onClick={handleMicrosoftDisconnect}
                      disabled={disconnecting}
                      className="btn btn-secondary"
                    >
                      {disconnecting && <Loader2 className="h-4 w-4 animate-spin" />}
                      Disconnect
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={connectMicrosoft}
                      className="btn btn-dark"
                    >
                      <Link2 className="h-4 w-4" /> Connect Microsoft
                    </button>
                  )}
                </div>
              </section>

              {user?.role === "ADMIN" && (
                <section className={card}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex max-w-lg items-start gap-4">
                      <ShieldCheck className="mt-1 h-7 w-7 shrink-0 text-ink" aria-hidden="true" />
                      <div className="flex flex-col gap-1">
                        <h2 className="text-[17px] font-semibold text-ink">Approve Microsoft for SecureMax</h2>
                        <p className="text-[14px] text-ink-muted">
                          Microsoft asks each person to allow sending email, calendar and Teams, and may
                          block them until an admin agrees. Approve once for the whole company so everyone who signs
                          in with Microsoft is connected straight away.
                        </p>
                        <p className="text-[13px] text-ink-soft">
                          Needs a Microsoft 365 Global or Cloud Application Administrator account.
                        </p>
                      </div>
                    </div>
                    <a href="/api/auth/microsoft/admin-consent" className="btn btn-secondary">
                      Approve for SecureMax
                    </a>
                  </div>
                </section>
              )}

              <section className={card}>
                <h2 className="text-[17px] font-semibold text-ink">Company services</h2>
                <p className="mt-1 text-[14px] text-ink-muted">Set up once by an admin. Shown here so you know what&apos;s working.</p>
                <ul className="mt-4 divide-y divide-line">
                  {(servicesRes?.data ?? []).map((svc) => (
                    <li key={svc.key} className="flex items-start justify-between gap-4 py-3.5">
                      <span className="flex flex-col">
                        <span className="text-[14.5px] font-medium text-ink">{svc.label}</span>
                        <span className="text-[13px] text-ink-muted">{svc.detail}</span>
                        {!svc.ready && user?.role === "ADMIN" && (
                          <span className="mt-1 text-[12.5px] text-amber-800">{svc.fix}</span>
                        )}
                      </span>
                      <span
                        className={clsx(
                          "shrink-0 rounded-full px-2.5 py-0.5 text-[12.5px] font-medium",
                          svc.ready ? "bg-emerald-50 text-emerald-700" : "bg-surface text-ink-muted"
                        )}
                      >
                        {svc.ready ? "Working" : "Not set up"}
                      </span>
                    </li>
                  ))}
                  {!servicesRes && <li className="h-40 animate-pulse" />}
                </ul>
              </section>
            </>
          )}

          {tab === "password" && (
            <section className={card}>
              <h2 className="text-[17px] font-semibold text-ink">Change password</h2>
              <form
                className="mt-5 flex flex-col gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  handlePasswordChange();
                }}
              >
                <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink">
                  Current password
                  <span className="relative">
                    <input
                      type={showCurrentPassword ? "text" : "password"}
                      autoComplete="current-password"
                      className={`${inputClass} pr-10`}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPassword((v) => !v)}
                      aria-label={showCurrentPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-soft hover:text-ink"
                    >
                      {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </span>
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink">
                    New password
                    <span className="relative">
                      <input
                        type={showNewPassword ? "text" : "password"}
                        autoComplete="new-password"
                        className={`${inputClass} pr-10`}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((v) => !v)}
                        aria-label={showNewPassword ? "Hide password" : "Show password"}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-soft hover:text-ink"
                      >
                        {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </span>
                  </label>
                  <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink">
                    Repeat new password
                    <input
                      type={showNewPassword ? "text" : "password"}
                      autoComplete="new-password"
                      className={inputClass}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                  </label>
                </div>
                <p className="text-[13px] text-ink-muted">At least 8 characters.</p>
                {passwordMsg && (
                  <p role={passwordMsg.type === "error" ? "alert" : "status"} className={clsx("text-[14px]", passwordMsg.type === "error" ? "text-red-700" : "text-emerald-700")}>
                    {passwordMsg.text}
                  </p>
                )}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={passwordSaving}
                    className="btn btn-dark"
                  >
                    {passwordSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                    Update password
                  </button>
                </div>
              </form>
            </section>
          )}

          {tab === "password" && (
            <section className={clsx(card, "mt-4")}>
              <h2 className="text-[17px] font-semibold text-ink">Other devices</h2>
              <p className="mt-1 text-[14px] text-ink-muted">
                Signed in on a computer or phone you no longer use? Sign it out. You stay signed in here.
              </p>
              {signOutMsg && (
                <p role={signOutMsg.type === "error" ? "alert" : "status"} className={clsx("mt-3 text-[14px]", signOutMsg.type === "error" ? "text-red-700" : "text-emerald-700")}>
                  {signOutMsg.text}
                </p>
              )}
              <div className="mt-4 flex justify-end">
                <button type="button" onClick={handleSignOutOthers} disabled={signingOutOthers} className="btn btn-outline">
                  {signingOutOthers && <Loader2 className="h-4 w-4 animate-spin" />}
                  Sign out other devices
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
