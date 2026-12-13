"use client";

import { useState } from "react";
import { CalendarCheck, CalendarClock, Loader2, Send } from "lucide-react";
import useSWR from "swr";

import { useToast } from "@/contexts/ToastContext";

interface Proposal {
  id: string;
  type: string;
  durationMinutes: number;
  slots: string[];
  status: string;
  createdAt: string;
  interviewId: string | null;
  meetingUrl: string | null;
  createdBy: { id: string; fullName: string };
  booking: { scheduledAt: string; status: string; inviteSent: boolean } | null;
}

interface PendingTimesCardProps {
  applicationId: string;
  candidateName: string;
  /** The sender's Microsoft mailbox is connected, so a Teams link can be made */
  canSendInvite: boolean;
  onInviteSent?: () => void;
}

const TIME_FORMAT: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" };

/**
 * Times offered to the candidate: waiting for them to pick one (with a way to withdraw),
 * or booked and waiting for the team to send the calendar invite.
 */
export function PendingTimesCard({ applicationId, candidateName, canSendInvite, onInviteSent }: PendingTimesCardProps) {
  const toast = useToast();
  const { data, mutate } = useSWR<{ success: boolean; data: Proposal[] }>(`/api/applications/${applicationId}/interview-proposals`);
  const [busy, setBusy] = useState(false);
  const firstName = candidateName.split(" ")[0] || candidateName;
  const pending = data?.data.find((p) => p.status === "PENDING");
  const needsInvite = data?.data.find(
    (p) =>
      p.status === "BOOKED" &&
      p.interviewId &&
      p.booking?.status === "SCHEDULED" &&
      !p.booking.inviteSent &&
      new Date(p.booking.scheduledAt).getTime() > Date.now()
  );

  if (!pending && needsInvite?.interviewId && needsInvite.booking) {
    const interviewId = needsInvite.interviewId;
    // A video call with no link needs Microsoft to make the Teams meeting
    const needsTeamsLink = needsInvite.type === "VIDEO" && !needsInvite.meetingUrl;
    const sendInvite = async () => {
      setBusy(true);
      try {
        const res = await fetch(`/api/interviews/${interviewId}/send-invite`, { method: "POST" });
        const json: { success: boolean; error?: string } = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || "Couldn't send the invite");
        toast.success(`Invite sent to ${firstName}`);
        await mutate();
        onInviteSent?.();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Couldn't send the invite");
      } finally {
        setBusy(false);
      }
    };

    return (
      <section className="rounded-2xl border border-line bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50">
              <CalendarCheck className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-[15px] font-semibold text-ink">
                {firstName} booked {new Date(needsInvite.booking.scheduledAt).toLocaleString("en-GB", TIME_FORMAT)}
              </h3>
              <p className="mt-0.5 text-[13.5px] text-ink-muted">
                {needsTeamsLink && !canSendInvite
                  ? "Connect Microsoft in Settings to make the Teams link for this video call."
                  : needsTeamsLink
                    ? "Send the invite to add a Teams link and put it in both calendars."
                    : "Send the invite with a calendar file they can add in one tap."}
              </p>
            </div>
          </div>
          <button type="button" onClick={sendInvite} disabled={busy || (needsTeamsLink && !canSendInvite)} className="btn btn-primary btn-sm">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
            Send invite
          </button>
        </div>
      </section>
    );
  }

  if (!pending) return null;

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
