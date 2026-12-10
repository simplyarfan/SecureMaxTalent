"use client";

import { useState } from "react";
import { Bell, BellRing, Loader2, X } from "lucide-react";
import useSWR from "swr";

import { describeAlert, MAX_ALERTS, type AlertInput } from "@/lib/job-alerts";

interface SavedAlert extends AlertInput {
  id: string;
  createdAt: string;
}

interface JobAlertsProps {
  /** The filters currently applied on the jobs page */
  current: { department: string; location: string; employmentType: string };
}

type AlertsResponse = { success: boolean; data: SavedAlert[] };

const sameAlert = (a: AlertInput, c: JobAlertsProps["current"]) =>
  (a.department ?? "") === c.department && (a.location ?? "") === c.location && (a.employmentType ?? "") === c.employmentType && !a.keywords;

/** "Alert me" button for the current filters, plus the list of saved alerts. */
export function JobAlerts({ current }: JobAlertsProps) {
  const { data, mutate } = useSWR<AlertsResponse>("/api/portal/job-alerts");
  const alerts = data?.data ?? [];
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const hasFilters = !!(current.department || current.location || current.employmentType);
  const alreadySaved = alerts.some((a) => sameAlert(a, current));

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/portal/job-alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(current),
      });
      const json: { success: boolean; error?: string } = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Couldn't save the alert");
      await mutate();
      setMessage({ tone: "ok", text: "Alert saved. We'll let you know when a matching role opens." });
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof Error ? err.message : "Couldn't save the alert" });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    setRemoving(id);
    try {
      const res = await fetch(`/api/portal/job-alerts/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      await mutate();
    } catch {
      setMessage({ tone: "error", text: "Couldn't remove the alert" });
    } finally {
      setRemoving(null);
    }
  };

  return (
    <div className="mt-4 flex flex-col gap-3">
      {(hasFilters || alerts.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {hasFilters && (
            <button type="button" onClick={save} disabled={saving || alreadySaved || alerts.length >= MAX_ALERTS} className="btn-secondary btn-sm">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : alreadySaved ? <BellRing className="h-4 w-4" aria-hidden="true" /> : <Bell className="h-4 w-4" aria-hidden="true" />}
              {alreadySaved ? "Alert on for this search" : "Alert me about jobs like this"}
            </button>
          )}
          {alerts.map((a) => (
            <span key={a.id} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-black/[0.04] pl-3 pr-1 text-[13px] text-ink">
              <BellRing className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              {describeAlert(a)}
              <button
                type="button"
                onClick={() => remove(a.id)}
                disabled={removing === a.id}
                aria-label={`Stop alert: ${describeAlert(a)}`}
                className="grid h-6 w-6 place-items-center rounded-full text-ink-muted transition-colors hover:bg-black/[0.06] hover:text-ink"
              >
                {removing === a.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}
              </button>
            </span>
          ))}
        </div>
      )}
      {message && (
        <p role="status" className={message.tone === "ok" ? "text-[13.5px] text-ink-muted" : "text-[13.5px] text-primary-700"}>
          {message.text}
        </p>
      )}
    </div>
  );
}
