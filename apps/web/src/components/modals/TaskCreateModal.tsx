"use client";

import { useState, useEffect, useRef } from "react";
import { X, Calendar, Flag, UserPlus, ChevronDown, Check } from "lucide-react";
import { clsx } from "clsx";
import { useUser } from "@/contexts/UserContext";

interface TeamMember {
  id: string;
  fullName: string;
  role: string;
  avatarUrl: string | null;
}

interface TaskCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function TaskCreateModal({ isOpen, onClose, onSuccess }: TaskCreateModalProps) {
  const { user, isAdmin, isHiringManager } = useUser();
  const canAssignTasks = isAdmin || isHiringManager;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    flagged: false,
    dueDate: "",
    assigneeId: "",
  });
  const [error, setError] = useState<string | null>(null);

  // Fetch team members when modal opens (for admins and hiring managers)
  useEffect(() => {
    if (isOpen && canAssignTasks) {
      fetch("/api/team-members")
        .then((res) => res.json())
        .then((data) => {
          if (data.success) {
            // Filter out current user from the list
            const filteredMembers = data.data.filter(
              (member: TeamMember) => member.id !== user?.id
            );
            setTeamMembers(filteredMembers);
          }
        })
        .catch(console.error);
    }
  }, [isOpen, canAssignTasks, user?.id]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  if (!isOpen) return null;

  const selectedAssignee = teamMembers.find((m) => m.id === formData.assigneeId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!formData.title.trim()) {
      setError("Task title is required");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: formData.title.trim(),
          description: formData.description.trim() || null,
          flagged: formData.flagged,
          dueDate: formData.dueDate || null,
          assigneeId: formData.assigneeId || null,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to create task");
      }

      // Reset form and close
      setFormData({
        title: "",
        description: "",
        flagged: false,
        dueDate: "",
        assigneeId: "",
      });
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create task");
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatRole = (role: string) => {
    switch (role) {
      case "ADMIN":
        return "Admin";
      case "RECRUITER":
        return "Recruiter";
      case "HIRING_MANAGER":
        return "Hiring Manager";
      default:
        return role;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-lg mx-4">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[#E5E7EB]">
          <h2 className="text-lg font-semibold text-[#1F2937]">Create Task</h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-[#F3F4F6] rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-[#6B7280]" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {error && (
            <div className="p-3 bg-[#FEE2E2] text-[#DC2626] text-sm rounded-lg">
              {error}
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-sm font-medium text-[#374151] mb-1">
              Title <span className="text-[#EF4444]">*</span>
            </label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="Enter task title..."
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
              autoFocus
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-[#374151] mb-1">
              Description
            </label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Add a description..."
              rows={3}
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none resize-none"
            />
          </div>

          {/* Assign To - Visible to Admins and Hiring Managers */}
          {canAssignTasks && (
            <div>
              <label className="block text-sm font-medium text-[#374151] mb-1">
                <UserPlus className="w-4 h-4 inline mr-1" />
                Assign To
              </label>
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm bg-white text-left flex items-center justify-between hover:border-[#D1D5DB] transition-colors"
                >
                  <span className={selectedAssignee ? "text-[#1F2937]" : "text-[#6B7280]"}>
                    {selectedAssignee ? selectedAssignee.fullName : "Myself (no assignment)"}
                  </span>
                  <ChevronDown className={clsx(
                    "w-4 h-4 text-[#6B7280] transition-transform",
                    isDropdownOpen && "rotate-180"
                  )} />
                </button>

                {isDropdownOpen && (
                  <div className="absolute z-10 mt-1 w-full bg-white border border-[#E5E7EB] rounded-lg shadow-lg max-h-48 overflow-y-auto">
                    {/* Myself option */}
                    <button
                      type="button"
                      onClick={() => {
                        setFormData({ ...formData, assigneeId: "" });
                        setIsDropdownOpen(false);
                      }}
                      className="w-full px-3 py-2 text-left text-sm hover:bg-[#F9FAFB] flex items-center justify-between"
                    >
                      <span className="text-[#1F2937]">Myself (no assignment)</span>
                      {!formData.assigneeId && (
                        <Check className="w-4 h-4 text-primary" />
                      )}
                    </button>

                    {teamMembers.length > 0 && (
                      <div className="border-t border-[#E5E7EB]">
                        {teamMembers.map((member) => (
                          <button
                            key={member.id}
                            type="button"
                            onClick={() => {
                              setFormData({ ...formData, assigneeId: member.id });
                              setIsDropdownOpen(false);
                            }}
                            className="w-full px-3 py-2 text-left text-sm hover:bg-[#F9FAFB] flex items-center justify-between"
                          >
                            <div>
                              <span className="text-[#1F2937]">{member.fullName}</span>
                              <span className="text-[#9CA3AF] ml-2 text-xs">
                                {formatRole(member.role)}
                              </span>
                            </div>
                            {formData.assigneeId === member.id && (
                              <Check className="w-4 h-4 text-primary" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Due Date & Flag Row */}
          <div className="grid grid-cols-2 gap-4">
            {/* Due Date */}
            <div>
              <label className="block text-sm font-medium text-[#374151] mb-1">
                <Calendar className="w-4 h-4 inline mr-1" />
                Due Date
              </label>
              <input
                type="date"
                value={formData.dueDate}
                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
              />
            </div>

            {/* Flag Toggle */}
            <div>
              <label className="block text-sm font-medium text-[#374151] mb-1">
                <Flag className="w-4 h-4 inline mr-1" />
                Priority Flag
              </label>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, flagged: !formData.flagged })}
                className={clsx(
                  "w-full px-3 py-2 border rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2",
                  formData.flagged
                    ? "border-red-300 bg-red-50 text-red-600"
                    : "border-[#E5E7EB] bg-white text-[#6B7280] hover:bg-gray-50"
                )}
              >
                <Flag className={clsx("w-4 h-4", formData.flagged && "fill-current")} />
                {formData.flagged ? "Flagged" : "Not Flagged"}
              </button>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#6B7280] hover:text-[#1F2937] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? "Creating..." : "Create Task"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
