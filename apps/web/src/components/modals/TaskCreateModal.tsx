"use client";

import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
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
  /** Prefill the form, e.g. when turning a suggested action into a task. */
  defaults?: { title?: string; description?: string; relatedType?: string; relatedId?: string };
}

export function TaskCreateModal({ isOpen, onClose, onSuccess, defaults }: TaskCreateModalProps) {
  const { user } = useUser();
  // Everyone on the team can hand a task to a teammate.
  const canAssignTasks = true;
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

  // Apply prefilled values each time the modal opens with new defaults.
  useEffect(() => {
    if (isOpen && defaults) {
      setFormData((prev) => ({
        ...prev,
        title: defaults.title ?? prev.title,
        description: defaults.description ?? prev.description,
      }));
    }
  }, [isOpen, defaults]);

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

  // Render into <body>: the header that opens this modal uses backdrop-blur,
  // which would otherwise trap a fixed-position overlay inside the header.
  if (!isOpen || typeof document === "undefined") return null;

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
          relatedType: defaults?.relatedType || null,
          relatedId: defaults?.relatedId || null,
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

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-modal w-full max-w-lg max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-line">
          <h2 className="text-lg font-semibold text-ink">Create Task</h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-surface rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-ink-muted" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {error && (
            <div className="p-3 bg-primary-100 text-ink text-sm rounded-lg">
              {error}
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-sm font-medium text-ink mb-1">
              Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="Enter task title..."
              className="w-full px-3 py-2 border border-line rounded-lg text-sm focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
              autoFocus
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-ink mb-1">
              Description
            </label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Add a description..."
              rows={3}
              className="w-full px-3 py-2 border border-line rounded-lg text-sm focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none resize-none"
            />
          </div>

          {/* Assign To - Visible to Admins and Hiring Managers */}
          {canAssignTasks && (
            <div>
              <label className="block text-sm font-medium text-ink mb-1">
                <UserPlus className="w-4 h-4 inline mr-1" />
                Assign To
              </label>
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                  className="w-full px-3 py-2 border border-line rounded-lg text-sm bg-white text-left flex items-center justify-between hover:border-line transition-colors"
                >
                  <span className={selectedAssignee ? "text-ink" : "text-ink-muted"}>
                    {selectedAssignee ? selectedAssignee.fullName : "Myself (no assignment)"}
                  </span>
                  <ChevronDown className={clsx(
                    "w-4 h-4 text-ink-muted transition-transform",
                    isDropdownOpen && "rotate-180"
                  )} />
                </button>

                {isDropdownOpen && (
                  <div className="absolute z-10 mt-1 w-full bg-white border border-line rounded-lg shadow-lg max-h-48 overflow-y-auto">
                    {/* Myself option */}
                    <button
                      type="button"
                      onClick={() => {
                        setFormData({ ...formData, assigneeId: "" });
                        setIsDropdownOpen(false);
                      }}
                      className="w-full px-3 py-2 text-left text-sm hover:bg-surface flex items-center justify-between"
                    >
                      <span className="text-ink">Myself (no assignment)</span>
                      {!formData.assigneeId && (
                        <Check className="w-4 h-4 text-primary" />
                      )}
                    </button>

                    {teamMembers.length > 0 && (
                      <div className="border-t border-line">
                        {teamMembers.map((member) => (
                          <button
                            key={member.id}
                            type="button"
                            onClick={() => {
                              setFormData({ ...formData, assigneeId: member.id });
                              setIsDropdownOpen(false);
                            }}
                            className="w-full px-3 py-2 text-left text-sm hover:bg-surface flex items-center justify-between"
                          >
                            <div>
                              <span className="text-ink">{member.fullName}</span>
                              <span className="text-ink-soft ml-2 text-xs">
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
              <label className="block text-sm font-medium text-ink mb-1">
                <Calendar className="w-4 h-4 inline mr-1" />
                Due Date
              </label>
              <input
                type="date"
                value={formData.dueDate}
                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                className="w-full px-3 py-2 border border-line rounded-lg text-sm focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
              />
            </div>

            {/* Flag Toggle */}
            <div>
              <label className="block text-sm font-medium text-ink mb-1">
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
                    : "border-line bg-white text-ink-muted hover:bg-surface"
                )}
              >
                <Flag className={clsx("w-4 h-4", formData.flagged && "fill-current")} />
                {formData.flagged ? "Flagged" : "Not Flagged"}
              </button>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-line">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-ink-muted hover:text-ink transition-colors"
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
    </div>,
    document.body
  );
}
