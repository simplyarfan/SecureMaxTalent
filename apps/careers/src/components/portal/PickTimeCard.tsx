"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { CalendarClock, Check, Loader2 } from "lucide-react";
import useSWR from "swr";

import type { PortalProposal } from "@/app/api/portal/interview-proposals/route";

const TYPE_LABEL: Record<string, string> = {
  VIDEO: "Video call",
  PHONE_SCREEN: "Phone call",
  ONSITE: "In person",
};

const DAY_FORMAT: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" };
const TIME_FORMAT: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" };

/** Group slot ISO strings by local calendar day, keeping order. */
function byDay(slots: string[]): { day: string; slots: string[] }[] {
  const groups = new Map<string, string[]>();
  for (const slot of slots) {
    const day = new Date(slot).toLocaleDateString("en-GB", DAY_FORMAT);
    groups.set(day, [...(groups.get(day) ?? []), slot]);
  }
  return [...groups].map(([day, list]) => ({ day, slots: list }));
}

function ProposalCard({ proposal, highlight, onBooked }: { proposal: PortalProposal; highlight: boolean; onBooked: () => void }) {
  const [choice, setChoice] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);
  const days = useMemo(() => byDay(proposal.slots), [proposal.slots]);

  // Arriving from the notification link: bring this card into view
  useEffect(() => {
    if (highlight) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlight]);

  const book = async () => {
    if (!choice) return;
    setBooking(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/interview-proposals/${proposal.id}/book`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slot: choice }),
      });
      const json: { success: boolean; error?: string } = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "We couldn't book that time");
      onBooked();
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't book that time");
      setBooking(false);
    }
  };

  return (
    <section
      ref={ref}
      aria-labelledby={`pick-${proposal.id}`}
      className={clsx(
        "mt-8 rounded-2xl border bg-white p-5 sm:p-6",
        highlight ? "border-ink shadow-[0_0_0_4px_rgba(11,11,15,0.06)]" : "border-line"
      )}
    >
      <div className="flex items-start gap-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/[0.08]">
          <CalendarClock className="h-5 w-5 text-primary" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-primary">Action needed</p>
          <h2 id={`pick-${proposal.id}`} className="mt-0.5 text-[19px] font-semibold tracking-[-0.02em] text-ink">
            Pick a time for your {proposal.jobTitle} interview
          </h2>
          <p className="mt-1 text-[14px] text-ink-muted">
            {TYPE_LABEL[proposal.type] ?? "Interview"} · {proposal.durationMinutes} min · with {proposal.fromName}
            {proposal.location ? ` · ${proposal.location}` : ""}
          </p>
          {proposal.message && <p className="mt-3 max-w-[560px] text-[14.5px] leading-relaxed text-ink">{proposal.message}</p>}
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-4" role="radiogroup" aria-label="Available times">
        {days.map((group) => (
          <div key={group.day}>
            <p className="mb-2 text-[13px] font-medium text-ink-muted">{group.day}</p>
            <div className="flex flex-wrap gap-2">
              {group.slots.map((slot) => {
                const selected = choice === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setChoice(slot)}
                    className={clsx(
                      "inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-[14px] font-medium transition-colors",
                      selected ? "border-ink bg-ink text-white" : "border-line text-ink hover:border-[#c6c6cd]"
                    )}
                  >
                    {selected && <Check className="h-4 w-4" aria-hidden="true" />}
                    {new Date(slot).toLocaleTimeString("en-GB", TIME_FORMAT)}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-4 text-[14px] text-primary-700">
          {error}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <button type="button" onClick={book} disabled={!choice || booking} className="btn-primary">
          {booking && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {booking ? "Booking" : "Book this time"}
        </button>
        <p className="text-[13px] text-ink-muted">Times are shown in your local time. None work? Reply to the recruiter&apos;s email.</p>
      </div>
    </section>
  );
}

/** Interview times a recruiter offered, shown at the top of the applications dashboard. */
export function PickTimeCards({ highlightId, onBooked }: { highlightId: string | null; onBooked: () => void }) {
  const { data, mutate } = useSWR<{ success: boolean; data: PortalProposal[] }>("/api/portal/interview-proposals");
  const proposals = data?.data ?? [];
  if (proposals.length === 0) return null;
  return (
    <>
      {proposals.map((p) => (
        <ProposalCard
          key={p.id}
          proposal={p}
          highlight={p.id === highlightId}
          onBooked={() => {
            mutate();
            onBooked();
          }}
        />
      ))}
    </>
  );
}
