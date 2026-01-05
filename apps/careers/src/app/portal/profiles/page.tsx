"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import {
  Briefcase,
  Building2,
  Loader2,
  FileText,
  MapPin,
  Linkedin,
  Globe,
  Edit2,
  Trash2,
  AlertTriangle,
  Users,
} from "lucide-react";
import { clsx } from "clsx";
import { PortalLayout } from "@/components/PortalLayout";

interface Attachment {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
}

interface Application {
  id: string;
  status: string;
  appliedAt: string;
  job: {
    id: string;
    title: string;
  };
}

interface CandidateProfile {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
  currentTitle?: string;
  currentCompany?: string;
  experienceYears?: number;
  skills: string[];
  summary?: string;
  createdAt: string;
  company: {
    id: string;
    name: string;
    logoUrl?: string;
  };
  attachments: Attachment[];
  applications: Application[];
  _count: {
    applications: number;
    attachments: number;
  };
}

interface UserData {
  id: string;
  email: string;
  fullName: string;
}

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to fetch");
  return res.json();
};

export default function ProfilesListingPage() {
  const router = useRouter();
  const [deletingProfileId, setDeletingProfileId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");

  // Fetch user data
  const { error: userError } = useSWR<{ success: boolean; data: UserData }>(
    "/api/portal/auth/me",
    fetcher
  );

  // Fetch all candidate profiles
  const { data: profilesData, isLoading, mutate } = useSWR<{ success: boolean; data: CandidateProfile[] }>(
    "/api/portal/candidate-profile",
    fetcher
  );

  // Redirect if not authenticated
  useEffect(() => {
    if (userError) {
      router.push("/portal/login");
    }
  }, [userError, router]);

  const handleDeleteProfile = async (companyId: string) => {
    if (!confirm("Are you sure you want to delete this profile? This action cannot be undone.")) {
      return;
    }

    setDeletingProfileId(companyId);
    setDeleteError("");

    try {
      const response = await fetch(`/api/portal/candidate-profile/${companyId}`, {
        method: "DELETE",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to delete profile");
      }

      mutate();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete profile");
    } finally {
      setDeletingProfileId(null);
    }
  };

  if (isLoading) {
    return (
      <PortalLayout>
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="text-center">
            <Loader2 className="w-10 h-10 animate-spin text-primary mx-auto" />
            <p className="mt-4 text-slate-600">Loading your profiles...</p>
          </div>
        </div>
      </PortalLayout>
    );
  }

  const profiles = profilesData?.data || [];

  return (
    <PortalLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-indigo-100 flex items-center justify-center">
              <Users className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">My Candidate Profiles</h1>
              <p className="text-slate-600">Manage your profiles for different companies</p>
            </div>
          </div>
        </div>

        {deleteError && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3 text-red-700">
            <AlertTriangle className="w-5 h-5 flex-shrink-0" />
            <p className="text-sm">{deleteError}</p>
          </div>
        )}

        {/* Empty State */}
        {profiles.length === 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
            <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
              <FileText className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900 mb-2">No profiles yet</h3>
            <p className="text-slate-600 mb-6 max-w-md mx-auto">
              When you apply for jobs, a profile will be created for each company automatically.
            </p>
            <Link
              href="/portal/jobs"
              className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors"
            >
              <Briefcase className="w-5 h-5" />
              Browse Open Positions
            </Link>
          </div>
        )}

        {/* Profiles List */}
        {profiles.length > 0 && (
          <div className="space-y-6">
            {profiles.map((profile) => (
              <div
                key={profile.id}
                className="bg-white rounded-xl border border-slate-200 overflow-hidden hover:shadow-sm transition-shadow"
              >
                {/* Company Header */}
                <div className="p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-xl bg-slate-100 flex items-center justify-center flex-shrink-0 border border-slate-200">
                        {profile.company.logoUrl ? (
                          <img
                            src={profile.company.logoUrl}
                            alt={profile.company.name}
                            className="w-10 h-10 rounded-lg object-contain"
                          />
                        ) : (
                          <Building2 className="w-6 h-6 text-slate-400" />
                        )}
                      </div>
                      <div>
                        <h2 className="text-lg font-semibold text-slate-900">
                          {profile.company.name}
                        </h2>
                        <p className="text-sm text-slate-500">
                          {profile._count.applications} application{profile._count.applications !== 1 ? "s" : ""}
                          {" · "}
                          {profile._count.attachments} document{profile._count.attachments !== 1 ? "s" : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/portal/profiles/${profile.company.id}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                        Edit
                      </Link>
                      <button
                        onClick={() => handleDeleteProfile(profile.company.id)}
                        disabled={deletingProfileId === profile.company.id}
                        className={clsx(
                          "inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg transition-colors",
                          deletingProfileId === profile.company.id
                            ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                            : "text-red-600 bg-red-50 hover:bg-red-100"
                        )}
                      >
                        {deletingProfileId === profile.company.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                        Delete
                      </button>
                    </div>
                  </div>

                  {/* Profile Info */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                    {profile.currentTitle && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <Briefcase className="w-4 h-4 flex-shrink-0 text-slate-400" />
                        <span>
                          {profile.currentTitle}
                          {profile.currentCompany && ` at ${profile.currentCompany}`}
                        </span>
                      </div>
                    )}
                    {profile.location && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <MapPin className="w-4 h-4 flex-shrink-0 text-slate-400" />
                        <span>{profile.location}</span>
                      </div>
                    )}
                    {profile.linkedinUrl && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <Linkedin className="w-4 h-4 flex-shrink-0 text-slate-400" />
                        <a
                          href={profile.linkedinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-primary"
                        >
                          LinkedIn Profile
                        </a>
                      </div>
                    )}
                    {profile.portfolioUrl && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <Globe className="w-4 h-4 flex-shrink-0 text-slate-400" />
                        <a
                          href={profile.portfolioUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-primary"
                        >
                          Portfolio Website
                        </a>
                      </div>
                    )}
                  </div>

                  {/* Skills */}
                  {profile.skills.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {profile.skills.slice(0, 6).map((skill, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 text-xs font-medium bg-slate-100 text-slate-600 rounded-full"
                        >
                          {skill}
                        </span>
                      ))}
                      {profile.skills.length > 6 && (
                        <span className="px-2.5 py-1 text-xs text-slate-400">
                          +{profile.skills.length - 6} more
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Applications */}
                {profile.applications.length > 0 && (
                  <div className="px-6 pb-6">
                    <div className="pt-4 border-t border-slate-100">
                      <h3 className="text-sm font-medium text-slate-700 mb-3">Recent Applications</h3>
                      <div className="space-y-2">
                        {profile.applications.slice(0, 3).map((app) => (
                          <div
                            key={app.id}
                            className="flex items-center justify-between text-sm p-3 bg-slate-50 rounded-lg"
                          >
                            <span className="text-slate-900 font-medium">{app.job.title}</span>
                            <span
                              className={clsx(
                                "px-2.5 py-1 rounded-full text-xs font-medium",
                                app.status === "NEW" && "bg-blue-100 text-blue-700",
                                app.status === "SCREENING" && "bg-purple-100 text-purple-700",
                                app.status === "INTERVIEW" && "bg-indigo-100 text-indigo-700",
                                app.status === "OFFER" && "bg-green-100 text-green-700",
                                app.status === "HIRED" && "bg-green-600 text-white",
                                app.status === "REJECTED" && "bg-slate-100 text-slate-600",
                                app.status === "WITHDRAWN" && "bg-slate-100 text-slate-500"
                              )}
                            >
                              {app.status === "NEW" ? "Under Review" : app.status.charAt(0) + app.status.slice(1).toLowerCase()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Attachments Preview */}
                {profile.attachments.length > 0 && (
                  <div className="px-6 pb-6">
                    <div className="pt-4 border-t border-slate-100">
                      <h3 className="text-sm font-medium text-slate-700 mb-3">Documents</h3>
                      <div className="flex flex-wrap gap-2">
                        {profile.attachments.map((att) => (
                          <div
                            key={att.id}
                            className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm"
                          >
                            <FileText className="w-4 h-4 text-primary" />
                            <span className="text-slate-700">{att.fileName}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
