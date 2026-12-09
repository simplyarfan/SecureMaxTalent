"use client";

import { useState } from "react";
import { CalendarClock, Loader2 } from "lucide-react";
import useSWR from "swr";

import { useToast } from "@/contexts/ToastContext";

interface Proposal {
  id: string;
  type: string;
  durationMinutes: number;
  slots: string[];
  status: string;
  createdAt: string;
  createdBy: { id: string; fullName: string };
}

const TIME_FORMAT: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" };

/** Shows times offered to the candidate that they haven't booked yet, with a way to withdraw them. */
export function PendingTimesCard({ applicationId, candidateName }: { applicationId: string; candidateName: string }) {
  const toast = useToast();
  const { data, mutate } = useSWR<{ success: boolean; data: Proposal[] }>(`/api/applications/${applicationId}/interview-proposals`);
  const [busy, setBusy] = useState(false);
  const pending = data?.data.find((p) => p.status === "PENDING");
  if (!pending) return null;

  const firstName = candidateName.split(" ")[0] || candidateName;

  const withdraw = async () => {
    const ok = await toast.confirm({
      title: "Withdraw these times?",
      message: `${firstName} won't be able to book any of them.`,
      confirmLabel: "Withdraw",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/interview-proposals/${pending.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.success("Times withdrawn");
      await mutate();
    } catch {
      toast.error("Couldn't withdraw the times");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-dashed border-[#c6c6cd] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black/[0.04]">
            <CalendarClock className="h-5 w-5 text-ink-muted" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-[15px] font-semibold text-ink">Waiting for {firstName} to pick a time</h3>
            <p className="mt-0.5 text-[13.5px] text-ink-muted">
              {pending.slots.length} times offered by {pending.createdBy.fullName} · {pending.durationMinutes} min
            </p>
          </div>
        </div>
        <button type="button" onClick={withdraw} disabled={busy} className="btn btn-ghost btn-sm">
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Withdraw
        </button>
      </div>
      <ul className="mt-4 flex flex-wrap gap-2">
        {pending.slots.map((slot) => (
          <li key={slot} className="rounded-full bg-surface px-3 py-1 text-[13px] text-ink">
            {new Date(slot).toLocaleString("en-GB", TIME_FORMAT)}
          </li>
        ))}
      </ul>
    </section>
  );
}
