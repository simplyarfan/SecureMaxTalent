"use client";

import { useState } from "react";
import useSWR from "swr";
import { useUser } from "@/contexts/UserContext";
import {
  User,
  Mail,
  Phone,
  Shield,
  Key,
  Link2,
  CheckCircle2,
  XCircle,
  Loader2,
  Save,
  Eye,
  EyeOff,
} from "lucide-react";
import { clsx } from "clsx";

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

export default function SettingsClient() {
  const { user, refreshUser, connectMicrosoft } = useUser();
  const { data: profileRes, mutate } = useSWR<ProfileResponse>("/api/auth/profile", {
  });

  const profile = profileRes?.data;

  // Profile edit state
  const [editingProfile, setEditingProfile] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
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

  const startEditing = () => {
    setFullName(profile?.fullName || "");
    setPhone(profile?.phone || "");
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
        body: JSON.stringify({ fullName: fullName.trim(), phone: phone.trim() }),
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
        setPasswordMsg({ type: "success", text: "Password changed successfully" });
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
    ADMIN: "Administrator",
    RECRUITER: "Recruiter",
    HIRING_MANAGER: "Hiring Manager",
  };

  if (!profile) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-slate-200 rounded w-48" />
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="h-4 bg-slate-200 rounded w-32" />
            <div className="h-10 bg-slate-100 rounded" />
            <div className="h-10 bg-slate-100 rounded" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <h1 className="text-xl font-semibold text-charcoal">Settings</h1>

      {/* Profile Section */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-charcoal">Profile</h2>
          </div>
          {!editingProfile && (
            <button
              onClick={startEditing}
              className="text-xs font-medium text-deep-indigo hover:text-deep-indigo/80"
            >
              Edit
            </button>
          )}
        </div>
        <div className="p-6 space-y-4">
          {profileMsg && (
            <div
              className={clsx(
                "text-sm px-3 py-2 rounded",
                profileMsg.type === "success"
                  ? "bg-green-50 text-green-700"
                  : "bg-red-50 text-red-700"
              )}
            >
              {profileMsg.text}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-slate-500 mb-1 block">
                Full Name
              </label>
              {editingProfile ? (
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-deep-indigo/20 focus:border-deep-indigo"
                />
              ) : (
                <p className="text-sm text-charcoal flex items-center gap-2">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  {profile.fullName}
                </p>
              )}
            </div>

            <div>
              <label className="text-xs font-medium text-slate-500 mb-1 block">
                Email
              </label>
              <p className="text-sm text-charcoal flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                {profile.email}
                {profile.emailVerified && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                )}
              </p>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-500 mb-1 block">
                Phone
              </label>
              {editingProfile ? (
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter phone number"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-deep-indigo/20 focus:border-deep-indigo"
                />
              ) : (
                <p className="text-sm text-charcoal flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  {profile.phone || "Not set"}
                </p>
              )}
            </div>

            <div>
              <label className="text-xs font-medium text-slate-500 mb-1 block">
                Role
              </label>
              <p className="text-sm text-charcoal flex items-center gap-2">
                <Shield className="w-3.5 h-3.5 text-slate-400" />
                {roleLabels[profile.role] || profile.role}
              </p>
            </div>
          </div>

          {editingProfile && (
            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={handleProfileSave}
                disabled={profileSaving}
                className="px-4 py-2 bg-deep-indigo text-white text-sm font-medium rounded-lg hover:bg-deep-indigo/90 disabled:opacity-50 flex items-center gap-2"
              >
                {profileSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Save
              </button>
              <button
                onClick={cancelEditing}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-charcoal"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Password Section */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
          <Key className="w-4 h-4 text-slate-500" />
          <h2 className="text-sm font-semibold text-charcoal">Change Password</h2>
        </div>
        <div className="p-6 space-y-4">
          {passwordMsg && (
            <div
              className={clsx(
                "text-sm px-3 py-2 rounded",
                passwordMsg.type === "success"
                  ? "bg-green-50 text-green-700"
                  : "bg-red-50 text-red-700"
              )}
            >
              {passwordMsg.text}
            </div>
          )}

          <div className="space-y-3 max-w-md">
            <div>
              <label className="text-xs font-medium text-slate-500 mb-1 block">
                Current Password
              </label>
              <div className="relative">
                <input
                  type={showCurrentPassword ? "text" : "password"}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3 py-2 pr-10 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-deep-indigo/20 focus:border-deep-indigo"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  aria-label={showCurrentPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showCurrentPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-500 mb-1 block">
                New Password
              </label>
              <div className="relative">
                <input
                  type={showNewPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 pr-10 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-deep-indigo/20 focus:border-deep-indigo"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  aria-label={showNewPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showNewPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-500 mb-1 block">
                Confirm New Password
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-deep-indigo/20 focus:border-deep-indigo"
              />
            </div>

            <button
              onClick={handlePasswordChange}
              disabled={
                passwordSaving || !currentPassword || !newPassword || !confirmPassword
              }
              className="px-4 py-2 bg-deep-indigo text-white text-sm font-medium rounded-lg hover:bg-deep-indigo/90 disabled:opacity-50 flex items-center gap-2"
            >
              {passwordSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Key className="w-3.5 h-3.5" />
              )}
              Change Password
            </button>
          </div>
        </div>
      </div>

      {/* Microsoft Integration */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
          <Link2 className="w-4 h-4 text-slate-500" />
          <h2 className="text-sm font-semibold text-charcoal">
            Microsoft Integration
          </h2>
        </div>
        <div className="p-6">
          {profile.microsoftConnected ? (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium text-charcoal">Connected</p>
                  {profile.microsoftEmail && (
                    <p className="text-xs text-slate-500">
                      {profile.microsoftEmail}
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={handleMicrosoftDisconnect}
                disabled={disconnecting}
                className="px-3 py-1.5 text-xs font-medium text-red-600 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50"
              >
                {disconnecting ? "Disconnecting..." : "Disconnect"}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <XCircle className="w-5 h-5 text-slate-400" />
                <div>
                  <p className="text-sm font-medium text-charcoal">
                    Not Connected
                  </p>
                  <p className="text-xs text-slate-500">
                    Connect to sync emails and calendar
                  </p>
                </div>
              </div>
              <button
                onClick={connectMicrosoft}
                className="px-3 py-1.5 text-xs font-medium text-deep-indigo border border-deep-indigo/20 rounded-lg hover:bg-deep-indigo/5"
              >
                Connect Microsoft
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Account Info */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
          <Shield className="w-4 h-4 text-slate-500" />
          <h2 className="text-sm font-semibold text-charcoal">Account</h2>
        </div>
        <div className="p-6">
          <div className="text-xs text-slate-500">
            Member since{" "}
            {new Date(profile.createdAt).toLocaleDateString("en-US", {
              month: "long",
              day: "numeric",
              year: "numeric",
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
