"use client";

import { useState, ReactNode } from "react";
import {
  User,
  Briefcase,
  GraduationCap,
  Award,
  Lightbulb,
  Plus,
  Trash2,
  X,
  Loader2,
  CheckCircle,
  Linkedin,
  Globe,
  Github,
} from "lucide-react";
import { clsx } from "clsx";
import { CollapsibleSection } from "./CollapsibleSection";

// ── Types ──────────────────────────────────────────────────────────────

export interface CVExperienceEntry {
  title: string;
  company: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  isCurrent: boolean;
  description?: string;
  achievements: string[];
  skills: string[];
}

export interface CVEducationEntry {
  institution: string;
  degree?: string;
  field?: string;
  startDate?: string;
  endDate?: string;
  grade?: string;
  achievements: string[];
}

export interface CVCertificationEntry {
  name: string;
  issuer?: string;
  issueDate?: string;
  expiryDate?: string;
  credentialId?: string;
  credentialUrl?: string;
}

export interface CVParsedData {
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
  summary?: string;
  currentTitle?: string;
  currentCompany?: string;
  experienceYears?: number;
  skills: string[];
  experience: CVExperienceEntry[];
  education: CVEducationEntry[];
  certifications: CVCertificationEntry[];
}

export interface CVReviewPaneProps {
  parsedData: CVParsedData;
  onDataChange: (updated: CVParsedData) => void;
  onConfirm: () => void;
  onReparse?: () => void;
  isSubmitting?: boolean;
  confirmLabel?: string;
}

// ── Helpers ────────────────────────────────────────────────────────────

const inputClass =
  "w-full h-9 px-3 rounded-lg border border-[#D1D5DB] text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary";
const textAreaClass =
  "w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none";

const ensureAbsoluteUrl = (url: string | undefined): string => {
  if (!url) return "";
  const trimmed = url.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  return `https://${trimmed}`;
};

const isGitHubUrl = (url: string | undefined): boolean => {
  if (!url) return false;
  return url.toLowerCase().includes("github.com");
};

// ── Component ──────────────────────────────────────────────────────────

export function CVReviewPane({
  parsedData,
  onDataChange,
  onConfirm,
  onReparse,
  isSubmitting = false,
  confirmLabel = "Confirm & Save",
}: CVReviewPaneProps) {
  const [skillInput, setSkillInput] = useState("");

  const update = <K extends keyof CVParsedData>(field: K, value: CVParsedData[K]) => {
    onDataChange({ ...parsedData, [field]: value });
  };

  const updateExperience = (index: number, patch: Partial<CVExperienceEntry>) => {
    const next = [...parsedData.experience];
    next[index] = { ...next[index], ...patch };
    update("experience", next);
  };

  const updateEducation = (index: number, patch: Partial<CVEducationEntry>) => {
    const next = [...parsedData.education];
    next[index] = { ...next[index], ...patch };
    update("education", next);
  };

  const updateCertification = (index: number, patch: Partial<CVCertificationEntry>) => {
    const next = [...parsedData.certifications];
    next[index] = { ...next[index], ...patch };
    update("certifications", next);
  };

  const addSkill = () => {
    const trimmed = skillInput.trim();
    if (trimmed && !parsedData.skills.includes(trimmed)) {
      update("skills", [...parsedData.skills, trimmed]);
      setSkillInput("");
    }
  };

  const removeSkill = (skill: string) => {
    update("skills", parsedData.skills.filter((s) => s !== skill));
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto space-y-4 pr-1">
        {/* Personal Info — always expanded */}
        <CollapsibleSection
          title="Personal Information"
          icon={<User className="w-4 h-4" />}
          defaultOpen
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#6B7280] mb-1">Full Name *</label>
              <input
                type="text"
                value={parsedData.fullName}
                onChange={(e) => update("fullName", e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B7280] mb-1">Email *</label>
              <input
                type="email"
                value={parsedData.email}
                onChange={(e) => update("email", e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B7280] mb-1">Phone</label>
              <input
                type="tel"
                value={parsedData.phone || ""}
                onChange={(e) => update("phone", e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B7280] mb-1">Location</label>
              <input
                type="text"
                value={parsedData.location || ""}
                onChange={(e) => update("location", e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        </CollapsibleSection>

        {/* Professional Info */}
        <CollapsibleSection
          title="Professional Info"
          icon={<Briefcase className="w-4 h-4" />}
          defaultOpen
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#6B7280] mb-1">Current Title</label>
              <input
                type="text"
                value={parsedData.currentTitle || ""}
                onChange={(e) => update("currentTitle", e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B7280] mb-1">Current Company</label>
              <input
                type="text"
                value={parsedData.currentCompany || ""}
                onChange={(e) => update("currentCompany", e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B7280] mb-1">Experience (Years)</label>
              <input
                type="number"
                min={0}
                step={1}
                value={parsedData.experienceYears ?? ""}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  update("experienceYears", v ? Number(v) : undefined);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B7280] mb-1">LinkedIn URL</label>
              <input
                type="url"
                value={parsedData.linkedinUrl || ""}
                onChange={(e) => update("linkedinUrl", e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#6B7280] mb-1">Portfolio URL</label>
              <input
                type="url"
                value={parsedData.portfolioUrl || ""}
                onChange={(e) => update("portfolioUrl", e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
          {(parsedData.linkedinUrl || parsedData.portfolioUrl) && (
            <div className="flex flex-wrap gap-2 pt-2">
              {parsedData.linkedinUrl && (
                <a
                  href={ensureAbsoluteUrl(parsedData.linkedinUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#E5E7EB] hover:bg-[#D1D5DB] text-[#374151] text-xs rounded-md transition-colors"
                >
                  <Linkedin className="w-3 h-3 text-[#0A66C2]" />
                  LinkedIn
                </a>
              )}
              {parsedData.portfolioUrl && (
                <a
                  href={ensureAbsoluteUrl(parsedData.portfolioUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#E5E7EB] hover:bg-[#D1D5DB] text-[#374151] text-xs rounded-md transition-colors"
                >
                  {isGitHubUrl(parsedData.portfolioUrl) ? (
                    <Github className="w-3 h-3 text-[#24292F]" />
                  ) : (
                    <Globe className="w-3 h-3" />
                  )}
                  {isGitHubUrl(parsedData.portfolioUrl) ? "GitHub" : "Portfolio"}
                </a>
              )}
            </div>
          )}
          <div className="mt-3">
            <label className="block text-xs font-medium text-[#6B7280] mb-1">Summary</label>
            <textarea
              rows={3}
              value={parsedData.summary || ""}
              onChange={(e) => update("summary", e.target.value)}
              className={textAreaClass}
            />
          </div>
        </CollapsibleSection>

        {/* Skills */}
        <CollapsibleSection
          title="Skills"
          icon={<Lightbulb className="w-4 h-4" />}
          badge={String(parsedData.skills.length)}
          defaultOpen
        >
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={skillInput}
              onChange={(e) => setSkillInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addSkill();
                }
              }}
              placeholder="Add a skill..."
              className={clsx(inputClass, "flex-1")}
            />
            <button
              type="button"
              onClick={addSkill}
              className="px-3 h-9 bg-[#F3F4F6] text-[#374151] text-sm font-medium rounded-lg hover:bg-[#E5E7EB] transition-colors"
            >
              Add
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {parsedData.skills.length > 0 ? (
              parsedData.skills.map((skill, idx) => (
                <span
                  key={`${skill}-${idx}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#E5E7EB] text-[#374151] text-xs rounded-full"
                >
                  {skill}
                  <button
                    type="button"
                    onClick={() => removeSkill(skill)}
                    className="text-[#9CA3AF] hover:text-red-500"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))
            ) : (
              <p className="text-xs text-[#9CA3AF]">No skills detected.</p>
            )}
          </div>
        </CollapsibleSection>

        {/* Experience */}
        <CollapsibleSection
          title="Work Experience"
          icon={<Briefcase className="w-4 h-4" />}
          badge={String(parsedData.experience.length)}
          defaultOpen={parsedData.experience.length > 0}
          actions={
            <button
              type="button"
              onClick={() =>
                update("experience", [
                  ...parsedData.experience,
                  {
                    title: "",
                    company: "",
                    isCurrent: false,
                    achievements: [],
                    skills: [],
                  },
                ])
              }
              className="text-xs text-primary hover:text-primary-hover font-medium inline-flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              Add
            </button>
          }
        >
          {parsedData.experience.length > 0 ? (
            <div className="space-y-3">
              {parsedData.experience.map((exp, idx) => (
                <div key={idx} className="p-3 bg-[#F9FAFB] rounded-lg border border-[#E5E7EB]">
                  <div className="flex items-start justify-between mb-2">
                    <span className="text-xs font-medium text-[#9CA3AF]">#{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        update("experience", parsedData.experience.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-[#9CA3AF] hover:text-red-500 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">Title</label>
                      <input
                        type="text"
                        value={exp.title}
                        onChange={(e) => updateExperience(idx, { title: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">Company</label>
                      <input
                        type="text"
                        value={exp.company}
                        onChange={(e) => updateExperience(idx, { company: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">Location</label>
                      <input
                        type="text"
                        value={exp.location || ""}
                        onChange={(e) => updateExperience(idx, { location: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-medium text-[#6B7280] mb-1">Start</label>
                        <input
                          type="text"
                          value={exp.startDate || ""}
                          onChange={(e) => updateExperience(idx, { startDate: e.target.value })}
                          placeholder="e.g. Aug 2024"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#6B7280] mb-1">End</label>
                        <input
                          type="text"
                          value={exp.isCurrent ? "Present" : exp.endDate || ""}
                          onChange={(e) => {
                            const v = e.target.value;
                            const isCurrent = v.toLowerCase() === "present";
                            updateExperience(idx, {
                              isCurrent,
                              endDate: isCurrent ? "" : v,
                            });
                          }}
                          disabled={exp.isCurrent}
                          placeholder="e.g. Present"
                          className={clsx(inputClass, "disabled:bg-[#F3F4F6] disabled:text-[#9CA3AF]")}
                        />
                      </div>
                    </div>
                    <div className="md:col-span-2">
                      <label className="inline-flex items-center gap-2 text-xs text-[#4B5563]">
                        <input
                          type="checkbox"
                          checked={exp.isCurrent || false}
                          onChange={(e) =>
                            updateExperience(idx, {
                              isCurrent: e.target.checked,
                              endDate: e.target.checked ? "" : exp.endDate,
                            })
                          }
                          className="w-3.5 h-3.5 rounded border-[#D1D5DB] text-primary focus:ring-primary"
                        />
                        Currently working here
                      </label>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">Description</label>
                      <textarea
                        rows={2}
                        value={exp.description || ""}
                        onChange={(e) => updateExperience(idx, { description: e.target.value })}
                        className={textAreaClass}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#9CA3AF] text-center py-3">No work experience detected.</p>
          )}
        </CollapsibleSection>

        {/* Education */}
        <CollapsibleSection
          title="Education"
          icon={<GraduationCap className="w-4 h-4" />}
          badge={String(parsedData.education.length)}
          defaultOpen={parsedData.education.length > 0}
          actions={
            <button
              type="button"
              onClick={() =>
                update("education", [
                  ...parsedData.education,
                  { institution: "", achievements: [] },
                ])
              }
              className="text-xs text-primary hover:text-primary-hover font-medium inline-flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              Add
            </button>
          }
        >
          {parsedData.education.length > 0 ? (
            <div className="space-y-3">
              {parsedData.education.map((edu, idx) => (
                <div key={idx} className="p-3 bg-[#F9FAFB] rounded-lg border border-[#E5E7EB]">
                  <div className="flex items-start justify-between mb-2">
                    <span className="text-xs font-medium text-[#9CA3AF]">#{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        update("education", parsedData.education.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-[#9CA3AF] hover:text-red-500 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">Institution</label>
                      <input
                        type="text"
                        value={edu.institution}
                        onChange={(e) => updateEducation(idx, { institution: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">Degree</label>
                      <input
                        type="text"
                        value={edu.degree || ""}
                        onChange={(e) => updateEducation(idx, { degree: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">Field</label>
                      <input
                        type="text"
                        value={edu.field || ""}
                        onChange={(e) => updateEducation(idx, { field: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">Start</label>
                      <input
                        type="text"
                        value={edu.startDate || ""}
                        onChange={(e) => updateEducation(idx, { startDate: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">End</label>
                      <input
                        type="text"
                        value={edu.endDate || ""}
                        onChange={(e) => updateEducation(idx, { endDate: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">Grade</label>
                      <input
                        type="text"
                        value={edu.grade || ""}
                        onChange={(e) => updateEducation(idx, { grade: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#9CA3AF] text-center py-3">No education detected.</p>
          )}
        </CollapsibleSection>

        {/* Certifications */}
        <CollapsibleSection
          title="Certifications"
          icon={<Award className="w-4 h-4" />}
          badge={String(parsedData.certifications.length)}
          defaultOpen={parsedData.certifications.length > 0}
          actions={
            <button
              type="button"
              onClick={() =>
                update("certifications", [
                  ...parsedData.certifications,
                  { name: "" },
                ])
              }
              className="text-xs text-primary hover:text-primary-hover font-medium inline-flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              Add
            </button>
          }
        >
          {parsedData.certifications.length > 0 ? (
            <div className="space-y-3">
              {parsedData.certifications.map((cert, idx) => (
                <div key={idx} className="p-3 bg-[#F9FAFB] rounded-lg border border-[#E5E7EB]">
                  <div className="flex items-start justify-between mb-2">
                    <span className="text-xs font-medium text-[#9CA3AF]">#{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        update("certifications", parsedData.certifications.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-[#9CA3AF] hover:text-red-500 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">Name</label>
                      <input
                        type="text"
                        value={cert.name}
                        onChange={(e) => updateCertification(idx, { name: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">Issuer</label>
                      <input
                        type="text"
                        value={cert.issuer || ""}
                        onChange={(e) => updateCertification(idx, { issuer: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">Issue Date</label>
                      <input
                        type="text"
                        value={cert.issueDate || ""}
                        onChange={(e) => updateCertification(idx, { issueDate: e.target.value })}
                        placeholder="e.g. Aug 2025"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">Credential ID</label>
                      <input
                        type="text"
                        value={cert.credentialId || ""}
                        onChange={(e) => updateCertification(idx, { credentialId: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B7280] mb-1">Credential URL</label>
                      <input
                        type="url"
                        value={cert.credentialUrl || ""}
                        onChange={(e) => updateCertification(idx, { credentialUrl: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#9CA3AF] text-center py-3">No certifications detected.</p>
          )}
        </CollapsibleSection>
      </div>

      {/* Sticky footer */}
      <div className="flex-shrink-0 pt-4 border-t border-[#E5E7EB] mt-4 flex items-center justify-between gap-3">
        {onReparse && (
          <button
            type="button"
            onClick={onReparse}
            disabled={isSubmitting}
            className="text-xs text-primary hover:underline disabled:opacity-50"
          >
            Re-upload
          </button>
        )}
        <div className="flex-1" />
        <button
          type="button"
          onClick={onConfirm}
          disabled={isSubmitting || !parsedData.fullName || !parsedData.email}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <CheckCircle className="w-4 h-4" />
              {confirmLabel}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
