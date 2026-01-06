"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@/contexts/UserContext";
import { useOnlineUsers } from "@/hooks/usePresence";
import { clsx } from "clsx";
import {
  Users,
  BarChart3,
  UserPlus,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Search,
  ChevronDown,
  TrendingUp,
  Briefcase,
  UserCheck,
  Clock,
  X,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

type TabType = "team" | "metrics";
type UserRole = "ADMIN" | "RECRUITER" | "HIRING_MANAGER";

interface TeamMember {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  avatarUrl?: string;
  createdAt: string;
  _count: {
    createdJobs: number;
    addedCandidates: number;
  };
}

interface OverviewMetrics {
  team: { total: number; active: number };
  jobs: { total: number; active: number };
  candidates: { total: number };
  applications: {
    total: number;
    thisMonth: number;
    hiredThisMonth: number;
    byStatus: Record<string, number>;
  };
  conversionRate: number;
}

interface RecruiterMetric {
  recruiter: {
    id: string;
    fullName: string;
    email: string;
    role: string;
    avatarUrl?: string;
  };
  metrics: {
    jobsCreated: number;
    candidatesAdded: number;
    applicationsProcessed: number;
    hires: number;
    avgDaysToHire: number;
    conversionRate: number;
  };
}

interface HiringFunnel {
  funnel: Array<{ stage: string; count: number; percentage: number }>;
  total: number;
}

export default function AdminPage() {
  const router = useRouter();
  const { user, isLoading: userLoading } = useUser();

  // Real-time online presence tracking
  const isAdmin = user?.role === "ADMIN";
  const { onlineUserIds } = useOnlineUsers(isAdmin);

  const [activeTab, setActiveTab] = useState<TabType>("team");
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Team state
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [teamLoading, setTeamLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<UserRole | "ALL">("ALL");

  // Invite modal state
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteForm, setInviteForm] = useState({ email: "", fullName: "", role: "RECRUITER" as UserRole });
  const [inviting, setInviting] = useState(false);

  // Edit modal state
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [editForm, setEditForm] = useState({ role: "RECRUITER" as UserRole });
  const [updating, setUpdating] = useState(false);

  // Delete confirmation
  const [deletingMember, setDeletingMember] = useState<TeamMember | null>(null);
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);

  // Metrics state
  const [overviewMetrics, setOverviewMetrics] = useState<OverviewMetrics | null>(null);
  const [recruiterMetrics, setRecruiterMetrics] = useState<RecruiterMetric[]>([]);
  const [hiringFunnel, setHiringFunnel] = useState<HiringFunnel | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(true);

  // Check if user has access (admin or hiring manager)
  const isHiringManager = user?.role === "HIRING_MANAGER";
  const hasAccess = isAdmin || isHiringManager;

  // Tabs - hiring managers only see metrics
  const tabs = isAdmin
    ? [
        { id: "team" as TabType, label: "Team Management", icon: Users },
        { id: "metrics" as TabType, label: "Metrics & Performance", icon: BarChart3 },
      ]
    : [{ id: "metrics" as TabType, label: "Metrics & Performance", icon: BarChart3 }];

  // Set default tab based on role
  useEffect(() => {
    if (!userLoading && hasAccess && !isAdmin) {
      setActiveTab("metrics");
    }
  }, [userLoading, hasAccess, isAdmin]);

  // Redirect users without access
  useEffect(() => {
    if (!userLoading && !hasAccess) {
      router.push("/dashboard");
    }
  }, [user, userLoading, router, hasAccess]);

  // Fetch all data immediately on mount (not waiting for tab selection)
  useEffect(() => {
    if (!userLoading && hasAccess) {
      // Fetch metrics for all users with access
      fetchMetrics();
      // Only fetch team data for admins
      if (isAdmin) {
        fetchTeamMembers();
      }
    }
  }, [userLoading, hasAccess, isAdmin]);

  const fetchTeamMembers = async () => {
    setTeamLoading(true);
    try {
      const response = await fetch("/api/admin/team");
      const data = await response.json();
      if (data.success) {
        setTeamMembers(data.data);
      }
    } catch {
      setMessage({ type: "error", text: "Failed to load team members" });
    } finally {
      setTeamLoading(false);
    }
  };

  const fetchMetrics = async () => {
    setMetricsLoading(true);
    try {
      const [overviewRes, recruitersRes, funnelRes] = await Promise.all([
        fetch("/api/admin/metrics/overview"),
        fetch("/api/admin/metrics/recruiters"),
        fetch("/api/admin/metrics/funnel"),
      ]);

      const [overviewData, recruitersData, funnelData] = await Promise.all([
        overviewRes.json(),
        recruitersRes.json(),
        funnelRes.json(),
      ]);

      if (overviewData.success) setOverviewMetrics(overviewData.data);
      if (recruitersData.success) setRecruiterMetrics(recruitersData.data.recruiters);
      if (funnelData.success) setHiringFunnel(funnelData.data);
    } catch {
      setMessage({ type: "error", text: "Failed to load metrics" });
    } finally {
      setMetricsLoading(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    setMessage(null);

    try {
      const response = await fetch("/api/admin/team/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(inviteForm),
      });

      const data = await response.json();

      if (data.success) {
        setMessage({ type: "success", text: `Invitation sent to ${inviteForm.email}` });
        setShowInviteModal(false);
        setInviteForm({ email: "", fullName: "", role: "RECRUITER" });
        fetchTeamMembers();
      } else {
        setMessage({ type: "error", text: data.error || "Failed to send invitation" });
      }
    } catch {
      setMessage({ type: "error", text: "An error occurred" });
    } finally {
      setInviting(false);
    }
  };

  const handleUpdateMember = async () => {
    if (!editingMember) return;
    setUpdating(true);
    setMessage(null);

    try {
      // Update role if changed
      if (editForm.role !== editingMember.role) {
        const roleRes = await fetch(`/api/admin/team/${editingMember.id}/role`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: editForm.role }),
        });
        const roleData = await roleRes.json();
        if (!roleData.success) {
          setMessage({ type: "error", text: roleData.error || "Failed to update role" });
          setUpdating(false);
          return;
        }
      }

      setMessage({ type: "success", text: "Team member updated successfully" });
      setEditingMember(null);
      fetchTeamMembers();
    } catch {
      setMessage({ type: "error", text: "An error occurred" });
    } finally {
      setUpdating(false);
    }
  };

  const handleDeleteMember = async () => {
    if (!deletingMember) return;
    if (deleteConfirmName !== deletingMember.fullName) return;

    setDeleting(true);
    setMessage(null);

    try {
      const response = await fetch(`/api/admin/team/${deletingMember.id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (data.success) {
        setMessage({ type: "success", text: "Team member removed successfully" });
        setDeletingMember(null);
        setDeleteConfirmName("");
        fetchTeamMembers();
      } else {
        setMessage({ type: "error", text: data.error || "Failed to remove team member" });
      }
    } catch {
      setMessage({ type: "error", text: "An error occurred" });
    } finally {
      setDeleting(false);
    }
  };

  const filteredTeamMembers = teamMembers.filter((member) => {
    const matchesSearch =
      member.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      member.email.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRole = roleFilter === "ALL" || member.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const getRoleBadgeColor = (role: UserRole) => {
    switch (role) {
      case "ADMIN":
        return "bg-purple-100 text-purple-700";
      case "RECRUITER":
        return "bg-blue-100 text-blue-700";
      case "HIRING_MANAGER":
        return "bg-green-100 text-green-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  const formatRoleName = (role: string) => {
    return role.replace("_", " ");
  };

  if (userLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!hasAccess) {
    return null;
  }

  return (
    <div className="max-w-7xl mx-auto py-8 px-4">
      <h1 className="text-2xl font-bold text-[#1F2937] mb-6">
        {isAdmin ? "Admin Panel" : "Performance Metrics"}
      </h1>

      {/* Tabs */}
      <div className="border-b border-[#E5E7EB] mb-6">
        <nav className="flex gap-8">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setMessage(null);
              }}
              className={clsx(
                "flex items-center gap-2 pb-3 px-1 text-sm font-medium border-b-2 transition-colors",
                activeTab === tab.id
                  ? "border-primary text-primary"
                  : "border-transparent text-[#6B7280] hover:text-[#1F2937]"
              )}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Message */}
      {message && (
        <div
          className={clsx(
            "flex items-center gap-2 p-4 rounded-lg mb-6",
            message.type === "success" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
          )}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="w-5 h-5" />
          ) : (
            <AlertCircle className="w-5 h-5" />
          )}
          {message.text}
        </div>
      )}

      {/* Team Management Tab */}
      {activeTab === "team" && (
        <div className="space-y-6">
          {/* Actions Bar */}
          <div className="flex flex-col sm:flex-row gap-4 justify-between">
            <div className="flex flex-1 gap-4">
              {/* Search */}
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                <input
                  type="text"
                  placeholder="Search team members..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
              </div>

              {/* Role Filter */}
              <div className="relative">
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as UserRole | "ALL")}
                  className="appearance-none pl-4 pr-10 py-2 border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary bg-white"
                >
                  <option value="ALL">All Roles</option>
                  <option value="ADMIN">Admin</option>
                  <option value="RECRUITER">Recruiter</option>
                  <option value="HIRING_MANAGER">Hiring Manager</option>
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B7280] pointer-events-none" />
              </div>
            </div>

            {/* Invite Button */}
            <button
              onClick={() => setShowInviteModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              Invite Member
            </button>
          </div>

          {/* Team List */}
          {teamLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : filteredTeamMembers.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-lg border border-[#E5E7EB]">
              <Users className="w-12 h-12 text-[#9CA3AF] mx-auto mb-4" />
              <h3 className="text-lg font-medium text-[#1F2937] mb-2">No team members found</h3>
              <p className="text-[#6B7280]">
                {searchQuery || roleFilter !== "ALL"
                  ? "Try adjusting your filters"
                  : "Invite your first team member to get started"}
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-lg border border-[#E5E7EB] overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-[#E5E7EB]">
                  <tr>
                    <th className="text-left px-6 py-3 text-xs font-semibold text-[#6B7280] uppercase tracking-wider">
                      Member
                    </th>
                    <th className="text-left px-6 py-3 text-xs font-semibold text-[#6B7280] uppercase tracking-wider">
                      Role
                    </th>
                    <th className="text-left px-6 py-3 text-xs font-semibold text-[#6B7280] uppercase tracking-wider">
                      Online
                    </th>
                    <th className="text-right px-6 py-3 text-xs font-semibold text-[#6B7280] uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {filteredTeamMembers.map((member) => (
                    <tr key={member.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-[#c45a4a] flex items-center justify-center">
                            {member.avatarUrl ? (
                              <img
                                src={member.avatarUrl}
                                alt={member.fullName}
                                className="w-full h-full rounded-full object-cover"
                              />
                            ) : (
                              <span className="text-white text-sm font-semibold">
                                {getInitials(member.fullName)}
                              </span>
                            )}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-[#1F2937]">{member.fullName}</p>
                            <p className="text-xs text-[#6B7280]">{member.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={clsx(
                            "inline-flex px-2 py-1 text-xs font-medium rounded-full capitalize",
                            getRoleBadgeColor(member.role)
                          )}
                        >
                          {formatRoleName(member.role)}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {(() => {
                          const isOnline = onlineUserIds.includes(member.id);
                          return (
                            <span
                              className={clsx(
                                "inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full",
                                isOnline
                                  ? "bg-green-100 text-green-700"
                                  : "bg-gray-100 text-gray-500"
                              )}
                            >
                              {isOnline ? (
                                <Wifi className="w-3 h-3" />
                              ) : (
                                <WifiOff className="w-3 h-3" />
                              )}
                              {isOnline ? "Online" : "Offline"}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => {
                              setEditingMember(member);
                              setEditForm({ role: member.role });
                            }}
                            className="p-2 text-[#6B7280] hover:text-primary hover:bg-gray-100 rounded-lg transition-colors"
                            title="Edit"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          {member.id !== user?.id && (
                            <button
                              onClick={() => setDeletingMember(member)}
                              className="p-2 text-[#6B7280] hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Remove"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Metrics Tab */}
      {activeTab === "metrics" && (
        <div className="space-y-6">
          {metricsLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : (
            <>
              {/* Team Performance Table - First/Top position */}
              <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
                <h3 className="text-lg font-semibold text-[#1F2937] mb-4">Team Performance</h3>
                {recruiterMetrics.length === 0 ? (
                  <p className="text-[#6B7280] text-center py-8">No team data available</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50 border-b border-[#E5E7EB]">
                        <tr>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-[#6B7280] uppercase">
                            Name
                          </th>
                          <th className="text-center px-4 py-3 text-xs font-semibold text-[#6B7280] uppercase">
                            Jobs Created
                          </th>
                          <th className="text-center px-4 py-3 text-xs font-semibold text-[#6B7280] uppercase">
                            Candidates Added
                          </th>
                          <th className="text-center px-4 py-3 text-xs font-semibold text-[#6B7280] uppercase">
                            Applications
                          </th>
                          <th className="text-center px-4 py-3 text-xs font-semibold text-[#6B7280] uppercase">
                            Hires
                          </th>
                          <th className="text-center px-4 py-3 text-xs font-semibold text-[#6B7280] uppercase">
                            Avg. Days to Hire
                          </th>
                          <th className="text-center px-4 py-3 text-xs font-semibold text-[#6B7280] uppercase">
                            Conversion
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {recruiterMetrics.map((item) => (
                          <tr key={item.recruiter.id} className="hover:bg-gray-50">
                            <td className="px-4 py-4">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-[#c45a4a] flex items-center justify-center">
                                  {item.recruiter.avatarUrl ? (
                                    <img
                                      src={item.recruiter.avatarUrl}
                                      alt={item.recruiter.fullName}
                                      className="w-full h-full rounded-full object-cover"
                                    />
                                  ) : (
                                    <span className="text-white text-xs font-semibold">
                                      {getInitials(item.recruiter.fullName)}
                                    </span>
                                  )}
                                </div>
                                <div>
                                  <p className="text-sm font-medium text-[#1F2937]">
                                    {item.recruiter.fullName}
                                  </p>
                                  <p className="text-xs text-[#6B7280]">{formatRoleName(item.recruiter.role)}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-4 text-center text-sm text-[#1F2937]">
                              {item.metrics.jobsCreated}
                            </td>
                            <td className="px-4 py-4 text-center text-sm text-[#1F2937]">
                              {item.metrics.candidatesAdded}
                            </td>
                            <td className="px-4 py-4 text-center text-sm text-[#1F2937]">
                              {item.metrics.applicationsProcessed}
                            </td>
                            <td className="px-4 py-4 text-center text-sm font-semibold text-green-600">
                              {item.metrics.hires}
                            </td>
                            <td className="px-4 py-4 text-center">
                              <div className="flex items-center justify-center gap-1 text-sm text-[#1F2937]">
                                <Clock className="w-3 h-3 text-[#9CA3AF]" />
                                {item.metrics.avgDaysToHire || "-"}
                              </div>
                            </td>
                            <td className="px-4 py-4 text-center">
                              <span
                                className={clsx(
                                  "px-2 py-1 text-xs font-medium rounded-full",
                                  item.metrics.conversionRate >= 10
                                    ? "bg-green-100 text-green-700"
                                    : item.metrics.conversionRate >= 5
                                      ? "bg-amber-100 text-amber-700"
                                      : "bg-gray-100 text-gray-600"
                                )}
                              >
                                {item.metrics.conversionRate}%
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Overview Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-lg bg-blue-100 flex items-center justify-center">
                      <Users className="w-6 h-6 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-sm text-[#6B7280]">Team Members</p>
                      <p className="text-2xl font-bold text-[#1F2937]">
                        {overviewMetrics?.team.active}/{overviewMetrics?.team.total}
                      </p>
                      <p className="text-xs text-[#9CA3AF]">active</p>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-lg bg-green-100 flex items-center justify-center">
                      <Briefcase className="w-6 h-6 text-green-600" />
                    </div>
                    <div>
                      <p className="text-sm text-[#6B7280]">Active Jobs</p>
                      <p className="text-2xl font-bold text-[#1F2937]">
                        {overviewMetrics?.jobs.active}
                      </p>
                      <p className="text-xs text-[#9CA3AF]">
                        of {overviewMetrics?.jobs.total} total
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-lg bg-purple-100 flex items-center justify-center">
                      <UserCheck className="w-6 h-6 text-purple-600" />
                    </div>
                    <div>
                      <p className="text-sm text-[#6B7280]">Hired This Month</p>
                      <p className="text-2xl font-bold text-[#1F2937]">
                        {overviewMetrics?.applications.hiredThisMonth}
                      </p>
                      <p className="text-xs text-[#9CA3AF]">
                        {overviewMetrics?.applications.thisMonth} applications
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-lg bg-amber-100 flex items-center justify-center">
                      <TrendingUp className="w-6 h-6 text-amber-600" />
                    </div>
                    <div>
                      <p className="text-sm text-[#6B7280]">Conversion Rate</p>
                      <p className="text-2xl font-bold text-[#1F2937]">
                        {overviewMetrics?.conversionRate}%
                      </p>
                      <p className="text-xs text-[#9CA3AF]">application to hire</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Charts Row - Pie Chart and Application Status */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Application Status Pie Chart */}
                {overviewMetrics?.applications.byStatus && (
                  <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
                    <h3 className="text-lg font-semibold text-[#1F2937] mb-4">Applications by Status</h3>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={Object.entries(overviewMetrics.applications.byStatus)
                              .filter(([, count]) => count > 0)
                              .map(([status, count]) => ({
                                name: status.replace("_", " ").toLowerCase(),
                                value: count,
                              }))}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={100}
                            paddingAngle={2}
                            dataKey="value"
                            label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                            labelLine={false}
                          >
                            {Object.entries(overviewMetrics.applications.byStatus)
                              .filter(([, count]) => count > 0)
                              .map((_, index) => (
                                <Cell
                                  key={`cell-${index}`}
                                  fill={[
                                    "#3B82F6", // blue
                                    "#8B5CF6", // purple
                                    "#EC4899", // pink
                                    "#F59E0B", // amber
                                    "#10B981", // green
                                    "#EF4444", // red
                                    "#6366F1", // indigo
                                  ][index % 7]}
                                />
                              ))}
                          </Pie>
                          <Tooltip
                            formatter={(value: number) => [value, "Count"]}
                            contentStyle={{
                              backgroundColor: "white",
                              border: "1px solid #E5E7EB",
                              borderRadius: "8px",
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {/* Hiring Funnel */}
                {hiringFunnel && (
                  <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
                    <h3 className="text-lg font-semibold text-[#1F2937] mb-4">Hiring Funnel</h3>
                    <div className="space-y-3">
                      {hiringFunnel.funnel
                        .filter((stage) => !["REJECTED"].includes(stage.stage))
                        .map((stage, index) => (
                          <div key={stage.stage} className="flex items-center gap-4">
                            <div className="w-24 text-sm text-[#6B7280] capitalize">
                              {stage.stage.replace("_", " ").toLowerCase()}
                            </div>
                            <div className="flex-1 h-8 bg-gray-100 rounded-lg overflow-hidden">
                              <div
                                className={clsx(
                                  "h-full flex items-center px-3 text-sm font-medium text-white transition-all",
                                  index === 0
                                    ? "bg-blue-500"
                                    : index === 1
                                      ? "bg-indigo-500"
                                      : index === 2
                                        ? "bg-purple-500"
                                        : index === 3
                                          ? "bg-pink-500"
                                          : index === 4
                                            ? "bg-orange-500"
                                            : "bg-green-500"
                                )}
                                style={{ width: `${Math.max(stage.percentage, 5)}%` }}
                              >
                                {stage.count}
                              </div>
                            </div>
                            <div className="w-16 text-right text-sm text-[#6B7280]">
                              {stage.percentage}%
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Team Performance Bar Chart */}
              {recruiterMetrics.length > 0 && (
                <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
                  <h3 className="text-lg font-semibold text-[#1F2937] mb-4">Team Performance Chart</h3>
                  <div className="h-[350px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={recruiterMetrics.map((item) => ({
                          name: item.recruiter.fullName.split(" ")[0],
                          "Jobs Created": item.metrics.jobsCreated,
                          "Candidates Added": item.metrics.candidatesAdded,
                          "Hires": item.metrics.hires,
                        }))}
                        margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 12, fill: "#6B7280" }}
                          axisLine={{ stroke: "#E5E7EB" }}
                        />
                        <YAxis
                          tick={{ fontSize: 12, fill: "#6B7280" }}
                          axisLine={{ stroke: "#E5E7EB" }}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "white",
                            border: "1px solid #E5E7EB",
                            borderRadius: "8px",
                          }}
                        />
                        <Legend />
                        <Bar dataKey="Jobs Created" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Candidates Added" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Hires" fill="#10B981" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Invite Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-[#1F2937]">Invite Team Member</h3>
              <button
                onClick={() => setShowInviteModal(false)}
                className="p-1 text-[#6B7280] hover:text-[#1F2937] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleInvite} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#374151] mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  value={inviteForm.fullName}
                  onChange={(e) => setInviteForm({ ...inviteForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  placeholder="John Doe"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#374151] mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  placeholder="john@company.com"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#374151] mb-1.5">Role</label>
                <select
                  value={inviteForm.role}
                  onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value as UserRole })}
                  className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                >
                  <option value="RECRUITER">Recruiter</option>
                  <option value="HIRING_MANAGER">Hiring Manager</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="px-4 py-2 text-sm font-medium text-[#374151] border border-[#D1D5DB] rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inviting}
                  className="px-4 py-2 text-sm font-medium text-white bg-primary rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  {inviting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      Send Invitation
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-[#1F2937]">Edit Team Member</h3>
              <button
                onClick={() => setEditingMember(null)}
                className="p-1 text-[#6B7280] hover:text-[#1F2937] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mb-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-[#c45a4a] flex items-center justify-center">
                  {editingMember.avatarUrl ? (
                    <img
                      src={editingMember.avatarUrl}
                      alt={editingMember.fullName}
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    <span className="text-white font-semibold">
                      {getInitials(editingMember.fullName)}
                    </span>
                  )}
                </div>
                <div>
                  <p className="font-medium text-[#1F2937]">{editingMember.fullName}</p>
                  <p className="text-sm text-[#6B7280]">{editingMember.email}</p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#374151] mb-1.5">Role</label>
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value as UserRole })}
                  className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  disabled={editingMember.id === user?.id}
                >
                  <option value="RECRUITER">Recruiter</option>
                  <option value="HIRING_MANAGER">Hiring Manager</option>
                  <option value="ADMIN">Admin</option>
                </select>
                {editingMember.id === user?.id && (
                  <p className="text-xs text-[#9CA3AF] mt-1">You cannot change your own role</p>
                )}
              </div>

              {/* Online status indicator (read-only) */}
              <div>
                <label className="block text-sm font-medium text-[#374151] mb-1.5">Online Status</label>
                <div className="flex items-center gap-2">
                  {onlineUserIds.includes(editingMember.id) ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full bg-green-100 text-green-700">
                      <Wifi className="w-3 h-3" />
                      Currently Online
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full bg-gray-100 text-gray-500">
                      <WifiOff className="w-3 h-3" />
                      Currently Offline
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#9CA3AF] mt-1">Online status is updated in real-time based on user activity</p>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-6">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="px-4 py-2 text-sm font-medium text-[#374151] border border-[#D1D5DB] rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdateMember}
                disabled={updating}
                className="px-4 py-2 text-sm font-medium text-white bg-primary rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {updating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-[#1F2937]">Remove Team Member</h3>
                <p className="text-sm text-[#6B7280]">This action cannot be undone</p>
              </div>
            </div>

            <p className="text-[#374151] mb-4">
              Are you sure you want to remove <strong>{deletingMember.fullName}</strong> from the
              team? They will lose access to all company data.
            </p>

            <div className="mb-6">
              <label className="block text-sm font-medium text-[#374151] mb-1.5">
                Type <span className="font-semibold text-red-600">{deletingMember.fullName}</span> to confirm
              </label>
              <input
                type="text"
                value={deleteConfirmName}
                onChange={(e) => setDeleteConfirmName(e.target.value)}
                className={clsx(
                  "w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500/20",
                  deleteConfirmName === deletingMember.fullName
                    ? "border-green-500 focus:border-green-500"
                    : "border-[#D1D5DB] focus:border-red-500"
                )}
                placeholder={deletingMember.fullName}
                autoFocus
              />
              {deleteConfirmName && deleteConfirmName !== deletingMember.fullName && (
                <p className="text-xs text-red-500 mt-1">Name does not match</p>
              )}
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setDeletingMember(null);
                  setDeleteConfirmName("");
                }}
                className="px-4 py-2 text-sm font-medium text-[#374151] border border-[#D1D5DB] rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteMember}
                disabled={deleting || deleteConfirmName !== deletingMember.fullName}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {deleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Removing...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    Remove Member
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
