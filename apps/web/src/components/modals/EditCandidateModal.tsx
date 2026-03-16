"use client";

import { useState, useEffect } from "react";
import { clsx } from "clsx";
import {
  X,
  Loader2,
  User,
  Briefcase,
  Linkedin,
  Globe,
  GraduationCap,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

// Types
interface Experience {
  id?: string;
  title: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  description: string;
}

interface Education {
  id?: string;
  institution: string;
  degree: string;
  field: string;
  startDate: string;
  endDate: string;
  grade: string;
}

interface EditCandidateData {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  location: string | null;
  linkedinUrl: string | null;
  portfolioUrl: string | null;
  skills: string[];
  experience: {
    id: string;
    title: string;
    company: string;
    location: string | null;
    startDate: string | null;
    endDate: string | null;
    isCurrent: boolean;
    description: string | null;
  }[];
  education: {
    id: string;
    institution: string;
    degree: string | null;
    field: string | null;
    startDate: string | null;
    endDate: string | null;
    grade: string | null;
  }[];
}

interface EditCandidateModalProps {
  isOpen: boolean;
  onClose: () => void;
  candidate: EditCandidateData;
  onSuccess: () => void;
}

// Helper to format date for input
const formatDateForInput = (dateStr: string | null): string => {
  if (!dateStr) return "";
  try {
    return new Date(dateStr).toISOString().split("T")[0];
  } catch {
    return "";
  }
};

export default function EditCandidateModal({
  isOpen,
  onClose,
  candidate,
  onSuccess,
}: EditCandidateModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>("basic");

  // Basic info state
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");


  // Links state
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");

  // Skills state
  const [skills, setSkills] = useState<string[]>([]);
  const [newSkill, setNewSkill] = useState("");

  // Experience state
  const [experiences, setExperiences] = useState<Experience[]>([]);

  // Education state
  const [educations, setEducations] = useState<Education[]>([]);

  // Expanded sections for experience/education
  const [expandedExp, setExpandedExp] = useState<number | null>(null);
  const [expandedEdu, setExpandedEdu] = useState<number | null>(null);

  // Reset form when candidate changes
  useEffect(() => {
    if (isOpen && candidate) {
      setFullName(candidate.fullName || "");
      setEmail(candidate.email || "");
      setPhone(candidate.phone || "");
      setLocation(candidate.location || "");
      setLinkedinUrl(candidate.linkedinUrl || "");
      setPortfolioUrl(candidate.portfolioUrl || "");
      setSkills(candidate.skills || []);

      // Convert experience data
      setExperiences(
        candidate.experience?.map((exp) => ({
          id: exp.id,
          title: exp.title || "",
          company: exp.company || "",
          location: exp.location || "",
          startDate: formatDateForInput(exp.startDate),
          endDate: formatDateForInput(exp.endDate),
          isCurrent: exp.isCurrent || false,
          description: exp.description || "",
        })) || []
      );

      // Convert education data
      setEducations(
        candidate.education?.map((edu) => ({
          id: edu.id,
          institution: edu.institution || "",
          degree: edu.degree || "",
          field: edu.field || "",
          startDate: formatDateForInput(edu.startDate),
          endDate: formatDateForInput(edu.endDate),
          grade: edu.grade || "",
        })) || []
      );

      setError(null);
      setActiveSection("basic");
      setExpandedExp(null);
      setExpandedEdu(null);
    }
  }, [isOpen, candidate]);

  if (!isOpen) return null;

  // Skills handlers
  const addSkill = () => {
    const trimmed = newSkill.trim();
    if (trimmed && !skills.includes(trimmed)) {
      setSkills([...skills, trimmed]);
      setNewSkill("");
    }
  };

  const removeSkill = (index: number) => {
    setSkills(skills.filter((_, i) => i !== index));
  };

  // Experience handlers
  const addExperience = () => {
    const newExp: Experience = {
      title: "",
      company: "",
      location: "",
      startDate: "",
      endDate: "",
      isCurrent: false,
      description: "",
    };
    setExperiences([...experiences, newExp]);
    setExpandedExp(experiences.length);
  };

  const updateExperience = (index: number, field: keyof Experience, value: string | boolean) => {
    const updated = [...experiences];
    updated[index] = { ...updated[index], [field]: value };
    // If current is checked, clear end date AND uncheck all other experiences
    if (field === "isCurrent" && value === true) {
      updated[index].endDate = "";
      // Only one experience can be marked as current - uncheck others
      for (let i = 0; i < updated.length; i++) {
        if (i !== index) {
          updated[i] = { ...updated[i], isCurrent: false };
        }
      }
    }
    setExperiences(updated);
  };

  const removeExperience = (index: number) => {
    setExperiences(experiences.filter((_, i) => i !== index));
    if (expandedExp === index) setExpandedExp(null);
  };

  // Education handlers
  const addEducation = () => {
    const newEdu: Education = {
      institution: "",
      degree: "",
      field: "",
      startDate: "",
      endDate: "",
      grade: "",
    };
    setEducations([...educations, newEdu]);
    setExpandedEdu(educations.length);
  };

  const updateEducation = (index: number, field: keyof Education, value: string) => {
    const updated = [...educations];
    updated[index] = { ...updated[index], [field]: value };
    setEducations(updated);
  };

  const removeEducation = (index: number) => {
    setEducations(educations.filter((_, i) => i !== index));
    if (expandedEdu === index) setExpandedEdu(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    // Validate required fields
    if (!fullName.trim()) {
      setError("Full name is required");
      setIsSubmitting(false);
      return;
    }
    if (!email.trim()) {
      setError("Email is required");
      setIsSubmitting(false);
      return;
    }

    // Validate experiences have required fields
    for (let i = 0; i < experiences.length; i++) {
      const exp = experiences[i];
      if (!exp.title.trim() || !exp.company.trim()) {
        setError(`Experience ${i + 1}: Title and Company are required`);
        setIsSubmitting(false);
        setActiveSection("experience");
        setExpandedExp(i);
        return;
      }
    }

    // Validate educations have required fields
    for (let i = 0; i < educations.length; i++) {
      const edu = educations[i];
      if (!edu.institution.trim()) {
        setError(`Education ${i + 1}: Institution is required`);
        setIsSubmitting(false);
        setActiveSection("education");
        setExpandedEdu(i);
        return;
      }
    }

    // Derive current title and company from the current experience
    const currentExp = experiences.find((exp) => exp.isCurrent);
    const derivedCurrentTitle = currentExp?.title.trim() || null;
    const derivedCurrentCompany = currentExp?.company.trim() || null;

    try {
      const response = await fetch(`/api/candidates/${candidate.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          location: location.trim() || null,
          linkedinUrl: linkedinUrl.trim() || null,
          portfolioUrl: portfolioUrl.trim() || null,
          currentTitle: derivedCurrentTitle,
          currentCompany: derivedCurrentCompany,
          experienceYears: null, // No longer manually set
          skills,
          experience: experiences.map((exp) => ({
            title: exp.title.trim(),
            company: exp.company.trim(),
            location: exp.location.trim() || null,
            startDate: exp.startDate || null,
            endDate: exp.isCurrent ? null : exp.endDate || null,
            isCurrent: exp.isCurrent,
            description: exp.description.trim() || null,
          })),
          education: educations.map((edu) => ({
            institution: edu.institution.trim(),
            degree: edu.degree.trim() || null,
            field: edu.field.trim() || null,
            startDate: edu.startDate || null,
            endDate: edu.endDate || null,
            grade: edu.grade.trim() || null,
          })),
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to update candidate");
      }

      onSuccess();
      onClose();
    } catch (err) {
      console.error("Error updating candidate:", err);
      setError(err instanceof Error ? err.message : "Failed to update candidate");
    } finally {
      setIsSubmitting(false);
    }
  };

  const sections = [
    { key: "basic", label: "Basic Info", icon: User },
    { key: "links", label: "Links", icon: Globe },
    { key: "skills", label: "Skills", icon: User },
    { key: "experience", label: "Experience", icon: Briefcase },
    { key: "education", label: "Education", icon: GraduationCap },
  ];

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="fixed inset-4 md:inset-8 lg:inset-12 flex items-center justify-center">
        <div className="relative bg-white rounded-xl shadow-2xl w-full h-full max-w-6xl max-h-[90vh] overflow-hidden flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E7EB] shrink-0">
            <h2 className="text-xl font-semibold text-[#1F2937]">
              Edit Candidate Profile
            </h2>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-[#F3F4F6] transition-colors"
            >
              <X className="w-5 h-5 text-[#6B7280]" />
            </button>
          </div>

          {/* Error banner */}
          {error && (
            <div className="mx-6 mt-4 p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-sm text-[#DC2626] shrink-0">
              {error}
            </div>
          )}

          {/* Content */}
          <div className="flex flex-1 overflow-hidden">
            {/* Sidebar Navigation */}
            <div className="w-48 border-r border-[#E5E7EB] p-4 shrink-0 overflow-y-auto">
              <nav className="space-y-1">
                {sections.map((section) => {
                  const Icon = section.icon;
                  return (
                    <button
                      key={section.key}
                      onClick={() => setActiveSection(section.key)}
                      className={clsx(
                        "w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                        activeSection === section.key
                          ? "bg-primary text-white"
                          : "text-[#6B7280] hover:bg-[#F3F4F6]"
                      )}
                    >
                      <Icon className="w-4 h-4" />
                      {section.label}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Main Content */}
            <div className="flex-1 p-6 overflow-y-auto">
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Basic Info Section */}
                {activeSection === "basic" && (
                  <div className="space-y-4">
                    <h3 className="text-lg font-semibold text-[#1F2937] mb-4">Basic Information</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-[#374151] mb-1">
                          Full Name *
                        </label>
                        <input
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-[#374151] mb-1">
                          Email *
                        </label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-[#374151] mb-1">
                          Phone
                        </label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-[#374151] mb-1">
                          Location
                        </label>
                        <input
                          type="text"
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                          placeholder="e.g., New York, NY"
                        />
                      </div>
                    </div>
                  </div>
                )}


                {/* Links Section */}
                {activeSection === "links" && (
                  <div className="space-y-4">
                    <h3 className="text-lg font-semibold text-[#1F2937] mb-4">Profile Links</h3>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-[#374151] mb-1 flex items-center gap-2">
                          <Linkedin className="w-4 h-4 text-[#0077B5]" />
                          LinkedIn URL
                        </label>
                        <input
                          type="url"
                          value={linkedinUrl}
                          onChange={(e) => setLinkedinUrl(e.target.value)}
                          className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                          placeholder="https://linkedin.com/in/username"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-[#374151] mb-1 flex items-center gap-2">
                          <Globe className="w-4 h-4 text-[#6B7280]" />
                          Portfolio / Website URL
                        </label>
                        <input
                          type="url"
                          value={portfolioUrl}
                          onChange={(e) => setPortfolioUrl(e.target.value)}
                          className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                          placeholder="https://yourwebsite.com"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Skills Section */}
                {activeSection === "skills" && (
                  <div className="space-y-4">
                    <h3 className="text-lg font-semibold text-[#1F2937] mb-4">Skills</h3>
                    <div className="flex gap-2 mb-4">
                      <input
                        type="text"
                        value={newSkill}
                        onChange={(e) => setNewSkill(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addSkill();
                          }
                        }}
                        placeholder="e.g., React, TypeScript, Node.js..."
                        className="flex-1 px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                      />
                      <button
                        type="button"
                        onClick={addSkill}
                        className="px-4 py-2 bg-[#F3F4F6] text-[#374151] rounded-lg text-sm font-medium hover:bg-[#E5E7EB] transition-colors flex items-center gap-1"
                      >
                        <Plus className="w-4 h-4" />
                        Add
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {skills.length === 0 ? (
                        <p className="text-sm text-[#9CA3AF]">No skills added yet</p>
                      ) : (
                        skills.map((skill, index) => (
                          <span
                            key={index}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-primary/10 text-primary text-sm rounded-full"
                          >
                            {skill}
                            <button
                              type="button"
                              onClick={() => removeSkill(index)}
                              className="ml-1 hover:bg-primary/20 rounded-full p-0.5"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* Experience Section */}
                {activeSection === "experience" && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-semibold text-[#1F2937]">Work Experience</h3>
                      <button
                        type="button"
                        onClick={addExperience}
                        className="px-3 py-1.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary-hover transition-colors flex items-center gap-1"
                      >
                        <Plus className="w-4 h-4" />
                        Add Experience
                      </button>
                    </div>
                    {experiences.length === 0 ? (
                      <div className="text-center py-8 border-2 border-dashed border-[#E5E7EB] rounded-lg">
                        <Briefcase className="w-8 h-8 text-[#9CA3AF] mx-auto mb-2" />
                        <p className="text-sm text-[#6B7280]">No experience added yet</p>
                        <button
                          type="button"
                          onClick={addExperience}
                          className="mt-2 text-sm text-primary hover:underline"
                        >
                          Add your first experience
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {experiences.map((exp, index) => (
                          <div
                            key={index}
                            className="border border-[#E5E7EB] rounded-lg overflow-hidden"
                          >
                            {/* Header - always visible */}
                            <div
                              className="flex items-center justify-between p-4 bg-[#F9FAFB] cursor-pointer"
                              onClick={() => setExpandedExp(expandedExp === index ? null : index)}
                            >
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                                  <Briefcase className="w-4 h-4 text-primary" />
                                </div>
                                <div>
                                  <p className="font-medium text-[#1F2937]">
                                    {exp.title || "New Experience"}
                                  </p>
                                  <p className="text-sm text-[#6B7280]">
                                    {exp.company || "Company"}{exp.isCurrent && " (Current)"}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeExperience(index);
                                  }}
                                  className="p-1.5 text-[#EF4444] hover:bg-[#FEE2E2] rounded-lg transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                                {expandedExp === index ? (
                                  <ChevronUp className="w-5 h-5 text-[#6B7280]" />
                                ) : (
                                  <ChevronDown className="w-5 h-5 text-[#6B7280]" />
                                )}
                              </div>
                            </div>
                            {/* Expanded content */}
                            {expandedExp === index && (
                              <div className="p-4 border-t border-[#E5E7EB] space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                  <div>
                                    <label className="block text-sm font-medium text-[#374151] mb-1">
                                      Job Title *
                                    </label>
                                    <input
                                      type="text"
                                      value={exp.title}
                                      onChange={(e) => updateExperience(index, "title", e.target.value)}
                                      className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                                      placeholder="e.g., Software Engineer"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-sm font-medium text-[#374151] mb-1">
                                      Company *
                                    </label>
                                    <input
                                      type="text"
                                      value={exp.company}
                                      onChange={(e) => updateExperience(index, "company", e.target.value)}
                                      className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                                      placeholder="e.g., Google"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-sm font-medium text-[#374151] mb-1">
                                      Location
                                    </label>
                                    <input
                                      type="text"
                                      value={exp.location}
                                      onChange={(e) => updateExperience(index, "location", e.target.value)}
                                      className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                                      placeholder="e.g., San Francisco, CA"
                                    />
                                  </div>
                                  <div className="flex items-center gap-4">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={exp.isCurrent}
                                        onChange={(e) => updateExperience(index, "isCurrent", e.target.checked)}
                                        className="w-4 h-4 text-primary border-[#D1D5DB] rounded focus:ring-primary"
                                      />
                                      <span className="text-sm text-[#374151]">Currently working here</span>
                                    </label>
                                  </div>
                                  <div>
                                    <label className="block text-sm font-medium text-[#374151] mb-1">
                                      Start Date
                                    </label>
                                    <input
                                      type="date"
                                      value={exp.startDate}
                                      onChange={(e) => updateExperience(index, "startDate", e.target.value)}
                                      className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-sm font-medium text-[#374151] mb-1">
                                      End Date
                                    </label>
                                    <input
                                      type="date"
                                      value={exp.endDate}
                                      onChange={(e) => updateExperience(index, "endDate", e.target.value)}
                                      className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none disabled:bg-[#F3F4F6] disabled:cursor-not-allowed"
                                      disabled={exp.isCurrent}
                                    />
                                  </div>
                                </div>
                                <div>
                                  <label className="block text-sm font-medium text-[#374151] mb-1">
                                    Description
                                  </label>
                                  <textarea
                                    value={exp.description}
                                    onChange={(e) => updateExperience(index, "description", e.target.value)}
                                    rows={3}
                                    className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none resize-none"
                                    placeholder="Describe your responsibilities and achievements..."
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Education Section */}
                {activeSection === "education" && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-semibold text-[#1F2937]">Education</h3>
                      <button
                        type="button"
                        onClick={addEducation}
                        className="px-3 py-1.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary-hover transition-colors flex items-center gap-1"
                      >
                        <Plus className="w-4 h-4" />
                        Add Education
                      </button>
                    </div>
                    {educations.length === 0 ? (
                      <div className="text-center py-8 border-2 border-dashed border-[#E5E7EB] rounded-lg">
                        <GraduationCap className="w-8 h-8 text-[#9CA3AF] mx-auto mb-2" />
                        <p className="text-sm text-[#6B7280]">No education added yet</p>
                        <button
                          type="button"
                          onClick={addEducation}
                          className="mt-2 text-sm text-primary hover:underline"
                        >
                          Add your first education
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {educations.map((edu, index) => (
                          <div
                            key={index}
                            className="border border-[#E5E7EB] rounded-lg overflow-hidden"
                          >
                            {/* Header - always visible */}
                            <div
                              className="flex items-center justify-between p-4 bg-[#F9FAFB] cursor-pointer"
                              onClick={() => setExpandedEdu(expandedEdu === index ? null : index)}
                            >
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 bg-[#6366F1]/10 rounded-lg flex items-center justify-center">
                                  <GraduationCap className="w-4 h-4 text-[#6366F1]" />
                                </div>
                                <div>
                                  <p className="font-medium text-[#1F2937]">
                                    {edu.institution || "New Education"}
                                  </p>
                                  <p className="text-sm text-[#6B7280]">
                                    {edu.degree && edu.field
                                      ? `${edu.degree} in ${edu.field}`
                                      : edu.degree || edu.field || "Degree"}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeEducation(index);
                                  }}
                                  className="p-1.5 text-[#EF4444] hover:bg-[#FEE2E2] rounded-lg transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                                {expandedEdu === index ? (
                                  <ChevronUp className="w-5 h-5 text-[#6B7280]" />
                                ) : (
                                  <ChevronDown className="w-5 h-5 text-[#6B7280]" />
                                )}
                              </div>
                            </div>
                            {/* Expanded content */}
                            {expandedEdu === index && (
                              <div className="p-4 border-t border-[#E5E7EB] space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                  <div className="col-span-2">
                                    <label className="block text-sm font-medium text-[#374151] mb-1">
                                      Institution *
                                    </label>
                                    <input
                                      type="text"
                                      value={edu.institution}
                                      onChange={(e) => updateEducation(index, "institution", e.target.value)}
                                      className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                                      placeholder="e.g., Stanford University"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-sm font-medium text-[#374151] mb-1">
                                      Degree
                                    </label>
                                    <input
                                      type="text"
                                      value={edu.degree}
                                      onChange={(e) => updateEducation(index, "degree", e.target.value)}
                                      className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                                      placeholder="e.g., Bachelor's, Master's"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-sm font-medium text-[#374151] mb-1">
                                      Field of Study
                                    </label>
                                    <input
                                      type="text"
                                      value={edu.field}
                                      onChange={(e) => updateEducation(index, "field", e.target.value)}
                                      className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                                      placeholder="e.g., Computer Science"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-sm font-medium text-[#374151] mb-1">
                                      Start Date
                                    </label>
                                    <input
                                      type="date"
                                      value={edu.startDate}
                                      onChange={(e) => updateEducation(index, "startDate", e.target.value)}
                                      className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-sm font-medium text-[#374151] mb-1">
                                      End Date
                                    </label>
                                    <input
                                      type="date"
                                      value={edu.endDate}
                                      onChange={(e) => updateEducation(index, "endDate", e.target.value)}
                                      className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-sm font-medium text-[#374151] mb-1">
                                      Grade / GPA
                                    </label>
                                    <input
                                      type="text"
                                      value={edu.grade}
                                      onChange={(e) => updateEducation(index, "grade", e.target.value)}
                                      className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                                      placeholder="e.g., 3.8 GPA"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </form>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#E5E7EB] bg-[#F9FAFB] shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#374151] hover:bg-[#E5E7EB] rounded-lg transition-colors"
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className={clsx(
                "px-6 py-2 text-sm font-medium text-white rounded-lg transition-colors flex items-center gap-2",
                isSubmitting
                  ? "bg-primary/70 cursor-not-allowed"
                  : "bg-primary hover:bg-primary-hover"
              )}
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {isSubmitting ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
