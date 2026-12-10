"use client";

import { Suspense, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { clsx } from "clsx";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  CircleCheck,
  Flag,
  Pencil,
  Plus,
  Trash2,
  UserRound,
} from "lucide-react";
import { TaskCreateModal } from "@/components/modals/TaskCreateModal";
import { useTasks, type Task } from "@/hooks/useTasks";
import { useUser } from "@/contexts/UserContext";
import { TaskSkeleton } from "@/components/ui/Skeleton";
import { describeDueDate } from "@/lib/shared-utils";

type Tab = "all" | "my" | "assigned_to_me" | "assigned_by_me";
type View = "todo" | "done";

const TABS: { id: Tab; label: string; empty: string }[] = [
  { id: "all", label: "All", empty: "Nothing to do. Add a task above and press Enter to save it." },
  { id: "my", label: "My tasks", empty: "You have no open tasks. Add one above and press Enter to save it." },
  { id: "assigned_to_me", label: "Assigned to me", empty: "Tasks your colleagues assign to you will appear here." },
  { id: "assigned_by_me", label: "Assigned by me", empty: "Tasks you assign to colleagues will appear here, so you can track their progress." },
];

/** A finished task stays in the list, struck through, until the day it was finished is over. */
function finishedToday(task: Task, now = new Date()): boolean {
  if (task.status !== "COMPLETED" || !task.completedAt) return false;
  return new Date(task.completedAt).toDateString() === now.toDateString();
}

function isOpen(task: Task): boolean {
  return task.status === "PENDING" || task.status === "IN_PROGRESS";
}

/** Days ahead that still count as "this week" */
const THIS_WEEK_DAYS = 7;

interface Group {
  key: string;
  label: string;
  tone?: "danger";
  tasks: Task[];
}

/** Sort and group open tasks the way Reminders does: by when they are due. */
function groupOpenTasks(tasks: Task[]): Group[] {
  const groups: Group[] = [
    { key: "overdue", label: "Overdue", tone: "danger", tasks: [] },
    { key: "today", label: "Today", tasks: [] },
    { key: "tomorrow", label: "Tomorrow", tasks: [] },
    { key: "week", label: "This week", tasks: [] },
    { key: "later", label: "Later", tasks: [] },
    { key: "none", label: "No due date", tasks: [] },
  ];
  const byKey = Object.fromEntries(groups.map((g) => [g.key, g]));

  const sorted = [...tasks].sort((a, b) => {
    if (a.flagged !== b.flagged) return a.flagged ? -1 : 1;
    const ad = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
    const bd = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
    return ad - bd;
  });

  for (const task of sorted) {
    const due = describeDueDate(task.dueDate);
    if (!due) byKey.none.tasks.push(task);
    else if (due.daysFromToday < 0) byKey.overdue.tasks.push(task);
    else if (due.daysFromToday === 0) byKey.today.tasks.push(task);
    else if (due.daysFromToday === 1) byKey.tomorrow.tasks.push(task);
    else if (due.daysFromToday < THIS_WEEK_DAYS) byKey.week.tasks.push(task);
    else byKey.later.tasks.push(task);
  }
  return groups.filter((g) => g.tasks.length > 0);
}

/** Link for a task made from a candidate or job, if it has one. */
function relatedHref(task: Task): string | null {
  if (!task.relatedId || !task.relatedType) return null;
  const type = task.relatedType.toLowerCase();
  if (type === "candidate") return `/dashboard/candidates/${task.relatedId}`;
  if (type === "job") return `/dashboard/jobs/${task.relatedId}`;
  return null;
}

/** "2026-12-10T00:00:00.000Z" → "2026-12-10" for a date input */
function toDateInput(iso: string | null): string {
  return iso ? iso.slice(0, 10) : "";
}

function CheckCircle({ done, onClick, label }: { done: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={done}
      className={clsx(
        "mt-[1px] grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full transition-all duration-150 active:scale-90",
        done
          ? "bg-primary text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]"
          : "shadow-[inset_0_0_0_1.5px_rgba(11,11,15,0.22)] hover:shadow-[inset_0_0_0_1.5px_rgba(227,27,35,0.7)]"
      )}
    >
      {done && <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />}
    </button>
  );
}

interface RowProps {
  task: Task;
  tab: Tab;
  userId?: string;
  canEdit: boolean;
  onToggle: (task: Task) => void;
  onFlag: (task: Task) => void;
  onSave: (task: Task, updates: { title: string; description: string; dueDate: string | null }) => Promise<void>;
  onDelete: (task: Task) => void;
}

function TaskRow({ task, tab, userId, canEdit, onToggle, onFlag, onSave, onDelete }: RowProps) {
  // Who else is involved: shown on every tab except "My tasks"
  const assignedOut = !!task.assignee && task.assignee.id !== userId && task.createdBy.id === userId;
  const assignedIn = task.assignee?.id === userId && task.createdBy.id !== userId;
  const done = task.status === "COMPLETED";
  const due = describeDueDate(task.dueDate);
  const href = relatedHref(task);

  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.description ?? "");
  const [dueDate, setDueDate] = useState(toDateInput(task.dueDate));
  const [saving, setSaving] = useState(false);

  const startEdit = () => {
    setTitle(task.title);
    setNotes(task.description ?? "");
    setDueDate(toDateInput(task.dueDate));
    setEditing(true);
  };

  const save = async () => {
    if (!title.trim()) return;
    setSaving(true);
    await onSave(task, { title: title.trim(), description: notes.trim(), dueDate: dueDate || null });
    setSaving(false);
    setEditing(false);
  };

  if (editing) {
    return (
      <li className="rounded-xl bg-black/[0.03] p-3 shadow-[inset_0_0_0_1px_rgba(11,11,15,0.06)]">
        <div className="flex items-start gap-3">
          <CheckCircle done={done} onClick={() => onToggle(task)} label={done ? "Mark as not done" : "Mark as done"} />
          <div className="min-w-0 flex-1 space-y-2">
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") save();
                if (e.key === "Escape") setEditing(false);
              }}
              aria-label="Task"
              className="w-full bg-transparent text-[15px] text-ink outline-none focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-ink-soft"
              placeholder="Task"
            />
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              aria-label="Notes"
              placeholder="Notes"
              className="w-full resize-none bg-transparent text-[13.5px] text-ink-muted outline-none focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-ink-soft"
            />
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-2.5 text-[13px] text-ink shadow-[inset_0_0_0_1px_rgba(11,11,15,0.1)]">
                <CalendarDays className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  aria-label="Due date"
                  className="bg-transparent outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
                />
              </label>
              {dueDate && (
                <button type="button" onClick={() => setDueDate("")} className="btn btn-ghost btn-sm">
                  No date
                </button>
              )}
              <div className="ml-auto flex gap-2">
                <button type="button" onClick={() => setEditing(false)} className="btn btn-ghost btn-sm">
                  Cancel
                </button>
                <button type="button" onClick={save} disabled={saving || !title.trim()} className="btn btn-dark btn-sm">
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </li>
    );
  }

  return (
    <li className="group -mx-2 flex items-start gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-black/[0.025]">
      <CheckCircle done={done} onClick={() => onToggle(task)} label={done ? "Mark as not done" : "Mark as done"} />

      <div className="min-w-0 flex-1">
        <p
          className={clsx(
            "text-[15px] leading-snug transition-colors",
            done ? "text-ink-soft line-through decoration-ink-soft/60" : "text-ink"
          )}
        >
          {task.title}
        </p>
        {task.description && <p className="mt-0.5 line-clamp-2 text-[13.5px] text-ink-muted">{task.description}</p>}

        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
          {due && !done && (
            <span className={clsx("inline-flex items-center gap-1", due.isOverdue ? "text-primary" : "text-ink-muted")}>
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              {due.label}
            </span>
          )}
          {done && task.completedAt && (
            <span className="inline-flex items-center gap-1 text-ink-muted">
              <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {finishedToday(task)
                ? "Done today"
                : `Done ${new Date(task.completedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
            </span>
          )}
          {tab !== "my" && assignedOut && task.assignee && (
            <span className="inline-flex items-center gap-1 text-ink-muted">
              <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
              {task.assignee.fullName}
            </span>
          )}
          {tab !== "my" && assignedIn && (
            <span className="inline-flex items-center gap-1 text-ink-muted">
              <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
              From {task.createdBy.fullName}
            </span>
          )}
          {href && (
            <Link href={href} className="inline-flex items-center gap-0.5 text-ink-muted hover:text-ink">
              Open {task.relatedType?.toLowerCase()}
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        {canEdit && (
          <>
            <button
              type="button"
              onClick={startEdit}
              aria-label="Edit task"
              className="btn btn-ghost btn-icon btn-sm opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(task)}
              aria-label="Delete task"
              className="btn btn-ghost btn-icon btn-sm opacity-0 hover:text-primary focus-visible:opacity-100 group-hover:opacity-100"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => onFlag(task)}
          aria-label={task.flagged ? "Remove flag" : "Flag task"}
          aria-pressed={task.flagged}
          className={clsx(
            "btn btn-ghost btn-icon btn-sm",
            task.flagged ? "text-primary" : "opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
          )}
        >
          <Flag className={clsx("h-3.5 w-3.5", task.flagged && "fill-primary")} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

function QuickAdd({ onAdd }: { onAdd: (title: string, dueDate: string | null, flagged: boolean) => Promise<boolean> }) {
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [flagged, setFlagged] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = async () => {
    if (!title.trim() || busy) return;
    setBusy(true);
    const ok = await onAdd(title.trim(), dueDate || null, flagged);
    setBusy(false);
    if (ok) {
      setTitle("");
      setDueDate("");
      setFlagged(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div className="flex items-center gap-3 rounded-xl bg-black/[0.035] px-3 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),inset_0_0_0_1px_rgba(11,11,15,0.04)] focus-within:bg-white focus-within:shadow-[0_1px_3px_rgba(11,11,15,0.08),inset_0_0_0_1px_rgba(11,11,15,0.1)]">
      <Plus className="h-[18px] w-[18px] shrink-0 text-ink-soft" aria-hidden="true" />
      <input
        ref={inputRef}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && submit()}
        placeholder="Add a task"
        aria-label="New task"
        className="h-8 min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-ink-soft"
      />
      {title && (
        <>
          <label className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] text-ink-muted hover:bg-black/[0.04]">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              aria-label="Due date"
              className="w-[118px] bg-transparent outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
            />
          </label>
          <button
            type="button"
            onClick={() => setFlagged((f) => !f)}
            aria-label={flagged ? "Remove flag" : "Flag task"}
            aria-pressed={flagged}
            className={clsx("btn btn-ghost btn-icon btn-sm", flagged && "text-primary")}
          >
            <Flag className={clsx("h-3.5 w-3.5", flagged && "fill-primary")} aria-hidden="true" />
          </button>
          <button type="button" onClick={submit} disabled={busy} className="btn btn-dark btn-sm">
            Add
          </button>
        </>
      )}
    </div>
  );
}

function TasksContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab");
  const { user } = useUser();
  const [tab, setTab] = useState<Tab>(
    initialTab === "my" || initialTab === "assigned_to_me" || initialTab === "assigned_by_me" ? initialTab : "all"
  );
  const [view, setView] = useState<View>("todo");
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState("");

  const { tasks, isLoading, toggleTaskStatus, createTask, updateTask, deleteTask, refresh } = useTasks(
    { type: tab, status: view === "done" ? "COMPLETED" : undefined },
    true
  );

  // The to-do list keeps today's finished tasks in place, struck through, until tomorrow.
  const openTasks = useMemo(() => tasks.filter(isOpen), [tasks]);
  const listTasks = useMemo(() => tasks.filter((t) => isOpen(t) || finishedToday(t)), [tasks]);
  const doneToday = listTasks.length - openTasks.length;
  const doneTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status === "COMPLETED")
        .sort((a, b) => new Date(b.completedAt ?? 0).getTime() - new Date(a.completedAt ?? 0).getTime()),
    [tasks]
  );
  const groups = useMemo(() => groupOpenTasks(listTasks), [listTasks]);
  const overdue = groups.find((g) => g.key === "overdue")?.tasks.filter(isOpen).length ?? 0;

  const canEdit = (task: Task) => !!user && (task.createdBy.id === user.id || user.role === "ADMIN");
  const activeTab = TABS.find((t) => t.id === tab) ?? TABS[0];

  const handleAdd = async (title: string, dueDate: string | null, flagged: boolean) => {
    setError("");
    const res = await createTask({ title, dueDate: dueDate ?? undefined, flagged });
    if (!res.success) setError(res.error ?? "Couldn't add the task. Try again.");
    return res.success;
  };

  const handleSave = async (task: Task, updates: { title: string; description: string; dueDate: string | null }) => {
    setError("");
    const res = await updateTask(task.id, updates);
    if (!res.success) setError(res.error ?? "Couldn't save the task. Try again.");
  };

  const handleDelete = async (task: Task) => {
    setError("");
    const res = await deleteTask(task.id);
    if (!res.success) setError(res.error ?? "Couldn't delete the task. Try again.");
  };

  const rowProps = {
    tab,
    userId: user?.id,
    onToggle: (task: Task) => toggleTaskStatus(task.id, task.status),
    onFlag: (task: Task) => updateTask(task.id, { flagged: !task.flagged }),
    onSave: handleSave,
    onDelete: handleDelete,
  };

  return (
    <div className="min-h-[calc(100vh-64px)]">
      <div className="mx-auto max-w-3xl px-4 py-7 sm:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em] text-ink">Tasks</h1>
            <p className="mt-1 text-sm text-ink-muted">
              {view === "todo"
                ? openTasks.length === 0 && doneToday === 0
                  ? "No open tasks."
                  : [
                      `${openTasks.length} open`,
                      overdue ? `${overdue} overdue` : null,
                      doneToday ? `${doneToday} done today` : null,
                    ]
                      .filter(Boolean)
                      .join(", ")
                : `${doneTasks.length} completed`}
            </p>
          </div>
          <button type="button" onClick={() => setModalOpen(true)} className="btn btn-primary">
            <Plus className="h-4 w-4" aria-hidden="true" />
            New task
          </button>
        </div>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="segmented" role="tablist" aria-label="Task list">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className="segmented-item"
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="segmented" role="tablist" aria-label="Show">
            {(["todo", "done"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className="segmented-item"
              >
                {v === "todo" ? "To do" : "Completed"}
              </button>
            ))}
          </div>
        </div>

        <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
          {view === "todo" && tab !== "assigned_to_me" && (
            <div className="mb-4">
              {tab === "my" || tab === "all" ? (
                <QuickAdd onAdd={handleAdd} />
              ) : (
                <button type="button" onClick={() => setModalOpen(true)} className="btn btn-secondary w-full justify-start">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Assign a task to a colleague
                </button>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="mb-3 rounded-lg bg-primary/[0.06] px-3 py-2 text-[13px] text-primary">
              {error}
            </p>
          )}

          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <TaskSkeleton key={i} />
              ))}
            </div>
          ) : view === "todo" ? (
            groups.length === 0 ? (
              <EmptyState text={activeTab.empty} />
            ) : (
              <div className="space-y-5">
                {groups.map((group) => (
                  <div key={group.key}>
                    <h2
                      className={clsx(
                        "mb-1 flex items-baseline gap-2 text-[13px] font-semibold",
                        group.tone === "danger" ? "text-primary" : "text-ink"
                      )}
                    >
                      {group.label}
                      <span className="font-normal text-ink-soft">{group.tasks.filter(isOpen).length || ""}</span>
                    </h2>
                    <ul>
                      {group.tasks.map((task) => (
                        <TaskRow key={task.id} task={task} canEdit={canEdit(task)} {...rowProps} />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )
          ) : doneTasks.length === 0 ? (
            <EmptyState text="Completed tasks will appear here." />
          ) : (
            <ul>
              {doneTasks.map((task) => (
                <TaskRow key={task.id} task={task} canEdit={canEdit(task)} {...rowProps} />
              ))}
            </ul>
          )}
        </section>
      </div>

      <TaskCreateModal isOpen={modalOpen} onClose={() => setModalOpen(false)} onSuccess={() => refresh()} />
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="py-12 text-center">
      <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-black/[0.04] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
        <CircleCheck className="h-6 w-6 text-ink-soft" aria-hidden="true" />
      </div>
      <p className="text-[15px] font-medium text-ink">No tasks</p>
      <p className="mx-auto mt-1 max-w-xs text-sm text-ink-muted">{text}</p>
    </div>
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<TaskSkeleton />}>
      <TasksContent />
    </Suspense>
  );
}
