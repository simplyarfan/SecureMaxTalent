"use client";

import { useState } from "react";
import { Check, Info, Loader2 } from "lucide-react";
import { formatWorkingHours } from "@/lib/working-hours";

export interface PortalOffer {
  status: "SENT" | "ACCEPTED" | "DECLINED" | "WITHDRAWN" | "EXPIRED" | string;
  salary: string | null;
  currency: string;
  startDate: string | null;
  acceptanceDeadline: string | null;
  workLocation: string | null;
  workingHours?: string | null;
  benefitsSummary: string | null;
  additionalNotes: string | null;
}

interface OfferPanelProps {
  applicationId: string;
  jobTitle: string;
  offer: PortalOffer;
  onAnswered: () => void;
}

const DATE_FORMAT: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" };

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-GB", DATE_FORMAT);
}

/** The offer's details, with Accept and Decline while it's open */
export function OfferPanel({ applicationId, jobTitle, offer, onAnswered }: OfferPanelProps) {
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const [confirmDecline, setConfirmDecline] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const answer = async (decision: "accept" | "decline") => {
    setBusy(decision);
    setError(null);
    try {
      const res = await fetch(`/api/portal/applications/${applicationId}/offer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const json = (await res.json()) as { success: boolean; error?: string };
      if (!res.ok || !json.success) throw new Error(json.error || "We couldn't save your answer.");
      onAnswered();
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't save your answer.");
    } finally {
      setBusy(null);
      setConfirmDecline(false);
    }
  };

  const rows: [string, string][] = [];
  if (offer.salary) rows.push(["Monthly salary", `${offer.currency} ${Number(offer.salary).toLocaleString("en-US")} a month`]);
  if (offer.startDate) rows.push(["Start date", formatDate(offer.startDate)]);
  if (offer.workLocation) rows.push(["Location", offer.workLocation]);
  if (offer.workingHours) rows.push(["Working hours", formatWorkingHours(offer.workingHours)]);
  if (offer.benefitsSummary) rows.push(["Benefits", offer.benefitsSummary]);

  return (
    <div className="relative z-10 rounded-xl border border-line bg-surface/60 p-4 md:col-span-3">
      <p className="text-[14px] font-semibold text-ink">
        {offer.status === "ACCEPTED"
          ? `You accepted the offer for ${jobTitle}`
          : offer.status === "DECLINED"
            ? `You declined the offer for ${jobTitle}`
            : `Your offer for ${jobTitle}`}
      </p>
      {rows.length > 0 && (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13.5px]">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-ink-muted">{label}</dt>
              <dd className="text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {offer.additionalNotes && <p className="mt-3 whitespace-pre-line text-[13.5px] text-ink-muted">{offer.additionalNotes}</p>}

      {offer.status === "SENT" && (
        <>
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-white px-3 py-2.5 text-[13px] text-ink-muted ring-1 ring-inset ring-line">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              This is a first check that you&apos;re happy with these terms. Once you accept, the hiring team will follow up with the
              formal offer letter to sign and the other joining steps.
            </span>
          </p>
          {offer.acceptanceDeadline && (
            <p className="mt-3 text-[13px] text-ink-muted">Please answer by {formatDate(offer.acceptanceDeadline)}.</p>
          )}
          {error && (
            <p role="alert" className="mt-3 text-[13px] text-red-700">
              {error}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {confirmDecline ? (
              <>
                <span className="self-center text-[13.5px] text-ink">Decline this offer? You can&apos;t undo this here.</span>
                <button type="button" onClick={() => setConfirmDecline(false)} className="btn-ghost btn-sm" disabled={!!busy}>
                  Keep it
                </button>
                <button type="button" onClick={() => answer("decline")} className="btn-secondary btn-sm" disabled={!!busy}>
                  {busy === "decline" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Yes, decline
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => answer("accept")} className="btn-primary btn-sm" disabled={!!busy}>
                  {busy === "accept" ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  )}
                  Accept offer
                </button>
                <button type="button" onClick={() => setConfirmDecline(true)} className="btn-ghost btn-sm" disabled={!!busy}>
                  Decline
                </button>
              </>
            )}
          </div>
        </>
      )}
      {offer.status === "ACCEPTED" && (
        <p className="mt-3 text-[13.5px] text-ink-muted">The hiring team has your answer and will follow up with the formal offer letter to sign and the other joining steps.</p>
      )}
    </div>
  );
}
