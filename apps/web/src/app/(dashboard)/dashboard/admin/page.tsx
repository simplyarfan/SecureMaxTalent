"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import useSWR from "swr";
import { clsx } from "clsx";
import {
  BriefcaseBusiness,
  Inbox,
  Loader2,
  MoreHorizontal,
  PartyPopper,
  Percent,
  Search,
  Trash2,
  UserPlus,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { useUser } from "@/contexts/UserContext";
import { useToast } from "@/contexts/ToastContext";
import { usePresence } from "@/components/PresenceProvider";
import { getInitials } from "@/lib/shared-utils";

type Tab = "team" | "metrics";
type UserRole = "ADMIN" | "RECRUITER" | "HIRING_MANAGER";
type RoleFilter = UserRole | "ALL";

// Charts load only when Performance is opened, so the chart library stays out of the first download.
const chartLoading = () => <div className="h-full w-full animate-pulse rounded-xl bg-black/[0.03]" />;
const TeamBarChart = dynamic(() => import("@/components/admin/AdminCharts").then((m) => m.TeamBarChart), {
  ssr: false,
  loading: chartLoading,
});

const TEAM_REFRESH_MS = 30000;
const MENU_WIDTH = 220;

const ROLES: { value: UserRole; label: string; plural: string; about: string }[] = [
  {
    value: "RECRUITER",
    label: "Recruiter",
    plural: "Recruiters",
    about: "Adds candidates, runs the pipeline and drafts jobs. Jobs need approval before they go live.",
  },
  {
    value: "HIRING_MANAGER",
    label: "Hiring manager",
    plural: "Hiring managers",
    about: "Everything a recruiter does, plus approving and publishing jobs, and seeing performance.",
  },
  {
    value: "ADMIN",
    label: "Admin",
    plural: "Admins",
    about: "Full access, including inviting people, changing roles and company settings.",
  },
];

const roleLabel = (role: string) => ROLES.find((r) => r.value === role)?.label ?? role;

interface TeamMember {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  emailVerified?: boolean;
  avatarUrl?: string;
  createdAt: string;
  _count: { createdJobs: number; addedCandidates: number };
}

interface OverviewMetrics {
  team: { total: number; active: number };
  jobs: { total: number; active: number };
  candidates: { total: number };
  applications: { total: number; thisMonth: number; hiredThisMonth: number; byStatus: Record<string, number> };
  conversionRate: number;
}

interface RecruiterMetric {
  recruiter: { id: string; fullName: string; email: string; role: string; avatarUrl?: string };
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

interface TeamResponse {
  success: boolean;
  data: TeamMember[];
}
interface OverviewResponse {
  success: boolean;
  data: OverviewMetrics;
}
interface RecruitersResponse {
  success: boolean;
  data: { recruiters: RecruiterMetric[] };
}
interface FunnelResponse {
  success: boolean;
  data: HiringFunnel;
}
interface MutationResponse {
  success: boolean;
  error?: string;
}

const INPUT =
  "h-10 w-full rounded-lg border border-line bg-white px-3 text-[14px] text-ink placeholder:text-ink-soft focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10";

function Avatar({ name, url, size = "md", online }: { name: string; url?: string; size?: "sm" | "md"; online?: boolean }) {
  return (
    <span className="relative shrink-0">
      <span
        className={clsx(
          "grid place-items-center overflow-hidden rounded-full bg-ink font-semibold text-white",
          size === "sm" ? "h-8 w-8 text-[11px]" : "h-10 w-10 text-[13px]"
        )}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-cover" />
        ) : (
          getInitials(name)
        )}
      </span>
      {online !== undefined && (
        <span
          className={clsx(
            "absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white",
            online ? "bg-emerald-500" : "bg-[#c6c6cd]"
          )}
          aria-label={online ? "Online" : "Offline"}
        />
      )}
    </span>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-[480px] rounded-2xl bg-white p-6 shadow-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="btn btn-ghost btn-icon btn-sm">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function RolePicker({ value, onChange }: { value: UserRole; onChange: (role: UserRole) => void }) {
  return (
    <div role="radiogroup" aria-label="Role" className="flex flex-col gap-2">
      {ROLES.map((r) => {
        const on = value === r.value;
        return (
          <button
            key={r.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(r.value)}
            className={clsx(
              "flex items-start gap-3 rounded-xl px-3.5 py-3 text-left transition-[background-color,box-shadow]",
              on
                ? "bg-black/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.7),inset_0_0_0_1.5px_rgba(11,11,15,0.85)]"
                : "shadow-[inset_0_0_0_1px_rgba(11,11,15,0.1)] hover:bg-black/[0.025]"
            )}
          >
            <span
              className={clsx(
                "mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full",
                on ? "bg-ink" : "shadow-[inset_0_0_0_1.5px_rgba(11,11,15,0.25)]"
              )}
            >
              {on && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
            </span>
            <span>
              <span className="block text-[14px] font-medium text-ink">{r.label}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-ink-muted">{r.about}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Kpi({ label, value, note, icon: Icon }: { label: string; value: string | number; note: string; icon: LucideIcon }) {
  return (
    <div className="flex flex-col rounded-2xl border border-line bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-ink-muted">{label}</p>
        <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-black/[0.045] text-ink-muted shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 text-[34px] font-semibold leading-none tracking-[-0.035em] text-ink tabular-nums">{value}</p>
      <p className="mt-2 text-[12.5px] text-ink-muted">{note}</p>
    </div>
  );
}

function stageLabel(stage: string): string {
  const s = stage.toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function AdminPage() {
  const router = useRouter();
  const toast = useToast();
  const { user, isLoading: userLoading } = useUser();
  const { onlineUserIds, presenceEnabled } = usePresence();

  const isAdmin = user?.role === "ADMIN";
  const hasAccess = isAdmin || user?.role === "HIRING_MANAGER";

  const [tab, setTab] = useState<Tab>("team");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [menuFor, setMenuFor] = useState<{ member: TeamMember; top: number; left: number } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [invite, setInvite] = useState({ fullName: "", email: "", role: "RECRUITER" as UserRole });
  const [inviting, setInviting] = useState(false);

  const [removing, setRemoving] = useState<TeamMember | null>(null);
  const [confirmName, setConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);

  const { data: teamData, mutate: mutateTeam } = useSWR<TeamResponse>(isAdmin ? "/api/admin/team" : null, {
    refreshInterval: TEAM_REFRESH_MS,
  });
  const { data: overviewData } = useSWR<OverviewResponse>(hasAccess ? "/api/admin/metrics/overview" : null);
  const { data: recruitersData } = useSWR<RecruitersResponse>(hasAccess ? "/api/admin/metrics/recruiters" : null);
  const { data: funnelData } = useSWR<FunnelResponse>(hasAccess ? "/api/admin/metrics/funnel" : null);

  const team = useMemo(() => (teamData?.success ? teamData.data : []), [teamData]);
  const overview = overviewData?.success ? overviewData.data : null;
  const recruiters = recruitersData?.success ? recruitersData.data.recruiters : [];
  const funnel = funnelData?.success ? funnelData.data : null;

  // Hiring managers only see Performance
  useEffect(() => {
    if (!userLoading && hasAccess && !isAdmin) setTab("metrics");
  }, [userLoading, hasAccess, isAdmin]);

  useEffect(() => {
    if (!userLoading && !hasAccess) router.push("/dashboard");
  }, [userLoading, hasAccess, router]);

  // Close the row menu on outside click or Escape
  useEffect(() => {
    if (!menuFor) return;
    const close = () => setMenuFor(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
    };
  }, [menuFor]);

  const counts = useMemo(() => {
    const c: Record<RoleFilter, number> = { ALL: team.length, ADMIN: 0, RECRUITER: 0, HIRING_MANAGER: 0 };
    team.forEach((m) => (c[m.role] += 1));
    return c;
  }, [team]);

  const members = useMemo(() => {
    const q = query.trim().toLowerCase();
    return team.filter(
      (m) =>
        (roleFilter === "ALL" || m.role === roleFilter) &&
        (!q || m.fullName.toLowerCase().includes(q) || m.email.toLowerCase().includes(q))
    );
  }, [team, query, roleFilter]);

  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    try {
      const res = await fetch("/api/admin/team/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(invite),
      });
      const json: MutationResponse = await res.json();
      if (!json.success) throw new Error(json.error);
      toast.success(`Invite sent to ${invite.email}`);
      setInviteOpen(false);
      setInvite({ fullName: "", email: "", role: "RECRUITER" });
      mutateTeam();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Couldn't send the invite.");
    } finally {
      setInviting(false);
    }
  };

  const changeRole = async (member: TeamMember, role: UserRole) => {
    if (role === member.role) return;
    setBusyId(member.id);
    try {
      const res = await fetch(`/api/admin/team/${member.id}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const json: MutationResponse = await res.json();
      if (!json.success) throw new Error(json.error);
      toast.success(`${member.fullName} is now ${roleLabel(role).toLowerCase() === "admin" ? "an admin" : `a ${roleLabel(role).toLowerCase()}`}`);
      mutateTeam();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Couldn't change the role.");
    } finally {
      setBusyId(null);
    }
  };

  const setAccess = async (member: TeamMember, isActive: boolean) => {
    setBusyId(member.id);
    try {
      const res = await fetch(`/api/admin/team/${member.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive }),
      });
      const json: MutationResponse = await res.json();
      if (!json.success) throw new Error(json.error);
      toast.success(isActive ? `${member.fullName} can sign in again` : `${member.fullName} can no longer sign in`);
      mutateTeam();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Couldn't change access.");
    } finally {
      setBusyId(null);
    }
  };

  const removeMember = async () => {
    if (!removing || confirmName !== removing.fullName) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/team/${removing.id}`, { method: "DELETE" });
      const json: MutationResponse = await res.json();
      if (!json.success) throw new Error(json.error);
      toast.success(`Removed ${removing.fullName}`);
      setRemoving(null);
      setConfirmName("");
      mutateTeam();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Couldn't remove them.");
    } finally {
      setDeleting(false);
    }
  };

  if (userLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-ink-soft" aria-hidden="true" />
      </div>
    );
  }
  if (!hasAccess) return null;

  const visibleStages = funnel?.funnel.filter((s) => s.stage !== "REJECTED") ?? [];
  const maxStage = Math.max(1, ...visibleStages.map((s) => s.count));
  const rejectedCount = funnel?.funnel.find((s) => s.stage === "REJECTED")?.count ?? 0;

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-7 sm:px-8 lg:pb-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.03em] text-ink">
            {isAdmin ? "Team and performance" : "Performance"}
          </h1>
          <p className="mt-1 text-[15px] text-ink-muted">
            {isAdmin ? "Who has access, what they can do, and how hiring is going." : "How hiring is going across the team."}
          </p>
        </div>
        {isAdmin && (
          <div className="segmented" role="tablist" aria-label="Section">
            {(["team", "metrics"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className="segmented-item"
              >
                {t === "team" ? "Team" : "Performance"}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === "team" && isAdmin && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by role">
              {(["ALL", ...ROLES.map((r) => r.value)] as RoleFilter[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={roleFilter === r}
                  onClick={() => setRoleFilter(r)}
                  className={clsx("btn h-9 gap-2 rounded-[10px]", roleFilter === r ? "btn-dark" : "btn-secondary")}
                >
                  {r === "ALL" ? "Everyone" : ROLES.find((x) => x.value === r)?.plural}
                  <span className={clsx("font-mono text-[12px]", roleFilter === r ? "text-white/70" : "text-ink-muted")}>
                    {counts[r]}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex flex-1 items-center justify-end gap-2">
              <label className="relative w-full max-w-[260px]">
                <span className="sr-only">Search the team</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by name or email"
                  className={clsx(INPUT, "pl-9")}
                />
              </label>
              <button type="button" onClick={() => setInviteOpen(true)} className="btn btn-primary">
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Invite
              </button>
            </div>
          </div>

          <section className="overflow-hidden rounded-2xl border border-line bg-white">
            {!teamData ? (
              <div className="space-y-px p-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-black/[0.03]" />
                ))}
              </div>
            ) : members.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-black/[0.04]">
                  <UsersRound className="h-6 w-6 text-ink-soft" aria-hidden="true" />
                </div>
                <p className="text-[15px] font-medium text-ink">No one matches</p>
                <p className="mt-1 text-sm text-ink-muted">Try another name, or pick Everyone.</p>
              </div>
            ) : (
              <>
                <div className="hidden grid-cols-[minmax(0,1fr)_170px_150px_110px_44px] gap-4 border-b border-line px-5 py-2.5 text-[12.5px] font-medium text-ink-muted md:grid">
                  <span>Person</span>
                  <span>Role</span>
                  <span>Activity</span>
                  <span>Joined</span>
                  <span />
                </div>
                <ul className="divide-y divide-line">
                  {members.map((m) => {
                    const isMe = m.id === user?.id;
                    const online = presenceEnabled ? onlineUserIds.includes(m.id) : undefined;
                    return (
                      <li
                        key={m.id}
                        className={clsx(
                          "grid grid-cols-[minmax(0,1fr)_44px] items-center gap-4 px-5 py-3.5 md:grid-cols-[minmax(0,1fr)_170px_150px_110px_44px]",
                          !m.isActive && "bg-black/[0.015]"
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar name={m.fullName} url={m.avatarUrl} online={online} />
                          <div className="min-w-0">
                            <p className="flex items-center gap-2 truncate text-[14.5px] font-medium text-ink">
                              {m.fullName}
                              {isMe && <span className="rounded-md bg-black/[0.05] px-1.5 py-px text-[11.5px] font-medium text-ink-muted">You</span>}
                              {!m.isActive && (
                                <span className="rounded-md bg-primary/10 px-1.5 py-px text-[11.5px] font-medium text-primary">No access</span>
                              )}
                              {m.isActive && m.emailVerified === false && (
                                <span className="rounded-md bg-amber-100 px-1.5 py-px text-[11.5px] font-medium text-amber-800">Invited</span>
                              )}
                            </p>
                            <p className="truncate text-[12.5px] text-ink-muted">{m.email}</p>
                          </div>
                        </div>

                        <div className="hidden md:block">
                          <label className="relative inline-flex">
                            <span className="sr-only">Role for {m.fullName}</span>
                            <select
                              value={m.role}
                              disabled={isMe || busyId === m.id}
                              onChange={(e) => changeRole(m, e.target.value as UserRole)}
                              className="h-8 cursor-pointer appearance-none rounded-lg bg-black/[0.05] pl-3 pr-8 text-[13px] font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] hover:bg-black/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 disabled:cursor-default disabled:hover:bg-black/[0.05]"
                            >
                              {ROLES.map((r) => (
                                <option key={r.value} value={r.value}>
                                  {r.label}
                                </option>
                              ))}
                            </select>
                            <svg className="pointer-events-none absolute right-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-ink-muted" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                              <path d="M3 4.5 6 7.5 9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </label>
                        </div>

                        <p className="hidden text-[13px] text-ink-muted md:block">
                          {m._count.createdJobs} {m._count.createdJobs === 1 ? "job" : "jobs"} · {m._count.addedCandidates}{" "}
                          {m._count.addedCandidates === 1 ? "candidate" : "candidates"}
                        </p>

                        <p className="hidden text-[13px] text-ink-muted md:block">
                          {new Date(m.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                        </p>

                        <div className="flex justify-end">
                          {!isMe &&
                            (busyId === m.id ? (
                              <Loader2 className="h-4 w-4 animate-spin text-ink-soft" aria-hidden="true" />
                            ) : (
                              <button
                                type="button"
                                aria-label={`More for ${m.fullName}`}
                                aria-haspopup="menu"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const r = e.currentTarget.getBoundingClientRect();
                                  setMenuFor((cur) =>
                                    cur?.member.id === m.id ? null : { member: m, top: r.bottom + 6, left: r.right - MENU_WIDTH }
                                  );
                                }}
                                className="btn btn-ghost btn-icon btn-sm"
                              >
                                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                              </button>
                            ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        </div>
      )}

      {tab === "metrics" && (
        <div className="flex flex-col gap-6">
          {!overview ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-[118px] animate-pulse rounded-2xl border border-line bg-white" />
              ))}
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Kpi icon={BriefcaseBusiness} label="Open jobs" value={overview.jobs.active} note={`${overview.jobs.total} jobs in total`} />
                <Kpi
                  icon={Inbox}
                  label="New applications"
                  value={overview.applications.thisMonth}
                  note={`This month · ${overview.applications.total} all time`}
                />
                <Kpi
                  icon={PartyPopper}
                  label="Hired"
                  value={overview.applications.hiredThisMonth}
                  note="This month"
                />
                <Kpi
                  icon={Percent}
                  label="Applied to hired"
                  value={`${Math.round(overview.conversionRate * 10) / 10}%`}
                  note="Share of applicants who got hired"
                />
              </div>

              <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                {funnel && (
                  <section className="rounded-2xl border border-line bg-white p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-[16px] font-semibold text-ink">Where applicants are</h2>
                        <p className="mt-0.5 text-[13px] text-ink-muted">{funnel.total} applications, by the stage they reached.</p>
                      </div>
                      {rejectedCount > 0 && (
                        <span className="shrink-0 rounded-lg bg-black/[0.045] px-2.5 py-1 text-[12.5px] text-ink-muted">
                          {rejectedCount} not moving forward
                        </span>
                      )}
                    </div>
                    <ul className="mt-6 flex flex-col gap-4">
                      {visibleStages.map((s) => (
                        <li key={s.stage}>
                          <div className="mb-1.5 flex items-baseline justify-between text-[13.5px]">
                            <span className="font-medium text-ink">{stageLabel(s.stage)}</span>
                            <span className="tabular-nums text-ink-muted">
                              <span className="font-semibold text-ink">{s.count}</span>
                              <span className="ml-1.5">{Math.round(s.percentage)}%</span>
                            </span>
                          </div>
                          <span className="block h-2 overflow-hidden rounded-full bg-black/[0.05]">
                            <span
                              className={clsx("block h-full rounded-full", s.stage === "HIRED" ? "bg-emerald-600" : "bg-ink")}
                              style={{ width: `${Math.max((s.count / maxStage) * 100, s.count ? 3 : 0)}%` }}
                            />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {recruiters.length > 0 && (
                  <section className="flex flex-col rounded-2xl border border-line bg-white p-6">
                    <h2 className="text-[16px] font-semibold text-ink">Team at a glance</h2>
                    <p className="mt-0.5 text-[13px] text-ink-muted">Jobs, candidates and hires by person.</p>
                    <div className="mt-4 min-h-[220px] flex-1" style={{ height: Math.max(220, recruiters.length * 84) }}>
                      <TeamBarChart recruiters={recruiters} />
                    </div>
                  </section>
                )}
              </div>

              <section className="overflow-hidden rounded-2xl border border-line bg-white">
                <div className="px-6 pb-3 pt-5">
                  <h2 className="text-[16px] font-semibold text-ink">By person</h2>
                  <p className="mt-0.5 text-[13px] text-ink-muted">Jobs, candidates and hires each teammate is behind.</p>
                </div>
                {recruiters.length === 0 ? (
                  <p className="px-6 pb-8 text-sm text-ink-muted">No activity yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-[13.5px]">
                      <thead>
                        <tr className="border-y border-line text-[12.5px] text-ink-muted">
                          <th className="px-6 py-2.5 text-left font-medium">Person</th>
                          <th className="px-3 py-2.5 text-right font-medium">Jobs</th>
                          <th className="px-3 py-2.5 text-right font-medium">Candidates</th>
                          <th className="px-3 py-2.5 text-right font-medium">Applications</th>
                          <th className="px-3 py-2.5 text-right font-medium">Hires</th>
                          <th className="px-3 py-2.5 text-right font-medium">Days to hire</th>
                          <th className="px-6 py-2.5 text-right font-medium">Applied to hired</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {recruiters.map(({ recruiter, metrics }) => (
                          <tr key={recruiter.id}>
                            <td className="px-6 py-3">
                              <div className="flex items-center gap-3">
                                <Avatar name={recruiter.fullName} url={recruiter.avatarUrl} size="sm" />
                                <div>
                                  <p className="font-medium text-ink">{recruiter.fullName}</p>
                                  <p className="text-[12px] text-ink-muted">{roleLabel(recruiter.role)}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-ink">{metrics.jobsCreated}</td>
                            <td className="px-3 py-3 text-right font-mono text-ink">{metrics.candidatesAdded}</td>
                            <td className="px-3 py-3 text-right font-mono text-ink">{metrics.applicationsProcessed}</td>
                            <td className="px-3 py-3 text-right font-mono font-semibold text-emerald-700">{metrics.hires}</td>
                            <td className="px-3 py-3 text-right font-mono text-ink">{metrics.avgDaysToHire || "–"}</td>
                            <td className="px-6 py-3 text-right font-mono text-ink">{metrics.conversionRate}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

            </>
          )}
        </div>
      )}

      {/* Row menu */}
      {menuFor && (
        <div
          role="menu"
          style={{ top: menuFor.top, left: Math.max(8, menuFor.left), width: MENU_WIDTH }}
          className="fixed z-40 rounded-xl border border-line bg-white p-1 shadow-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="px-3 pb-1 pt-2 text-[12px] font-medium text-ink-muted md:hidden">Role</p>
          {ROLES.map((r) => (
            <button
              key={r.value}
              type="button"
              role="menuitemradio"
              aria-checked={menuFor.member.role === r.value}
              onClick={() => {
                changeRole(menuFor.member, r.value);
                setMenuFor(null);
              }}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[14px] text-ink hover:bg-black/[0.04] md:hidden"
            >
              {r.label}
              {menuFor.member.role === r.value && <span className="text-ink-muted">✓</span>}
            </button>
          ))}
          <div className="my-1 h-px bg-line md:hidden" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAccess(menuFor.member, !menuFor.member.isActive);
              setMenuFor(null);
            }}
            className="flex w-full items-center rounded-lg px-3 py-2 text-left text-[14px] text-ink hover:bg-black/[0.04]"
          >
            {menuFor.member.isActive ? "Turn off sign-in" : "Turn sign-in back on"}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setRemoving(menuFor.member);
              setConfirmName("");
              setMenuFor(null);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[14px] text-primary hover:bg-primary/[0.06]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Remove from team
          </button>
        </div>
      )}

      {inviteOpen && (
        <Modal title="Invite a teammate" onClose={() => setInviteOpen(false)}>
          <form onSubmit={sendInvite} className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-ink">Name</span>
                <input
                  required
                  autoFocus
                  value={invite.fullName}
                  onChange={(e) => setInvite({ ...invite, fullName: e.target.value })}
                  placeholder="Sara Al-Qahtani"
                  className={INPUT}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-ink">Work email</span>
                <input
                  required
                  type="email"
                  value={invite.email}
                  onChange={(e) => setInvite({ ...invite, email: e.target.value })}
                  placeholder="sara@company.com"
                  className={INPUT}
                />
              </label>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-ink">What they can do</span>
              <RolePicker value={invite.role} onChange={(role) => setInvite({ ...invite, role })} />
            </div>
            <p className="text-[12.5px] text-ink-muted">They&apos;ll get an email with a temporary password to sign in.</p>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setInviteOpen(false)} className="btn btn-ghost">
                Cancel
              </button>
              <button type="submit" disabled={inviting} className="btn btn-primary">
                {inviting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {inviting ? "Sending…" : "Send invite"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {removing && (
        <Modal title={`Remove ${removing.fullName}?`} onClose={() => setRemoving(null)}>
          <p className="text-[14px] leading-relaxed text-ink-muted">
            They lose access right away. Jobs and candidates they added stay. This can&apos;t be undone. If you only want
            to pause them, use Turn off sign-in instead.
          </p>
          <label className="mt-4 flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-ink">
              Type <span className="font-semibold">{removing.fullName}</span> to confirm
            </span>
            <input
              autoFocus
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              placeholder={removing.fullName}
              className={INPUT}
            />
          </label>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setRemoving(null)} className="btn btn-ghost">
              Cancel
            </button>
            <button
              type="button"
              onClick={removeMember}
              disabled={deleting || confirmName !== removing.fullName}
              className="btn btn-destructive"
            >
              {deleting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Remove
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
