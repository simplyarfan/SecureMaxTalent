"use client";

import { useState } from "react";
import useSWR from "swr";
import { clsx } from "clsx";
import { FileSignature, Info, Loader2, Send, X } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { formatWorkingHours, splitWorkingHours } from "@/lib/working-hours";

interface Offer {
  id: string;
  salary: string | null;
  currency: string;
  startDate: string | null;
  acceptanceDeadline: string | null;
  benefitsSummary: string | null;
  workLocation: string | null;
  workingHours: string | null;
  additionalNotes: string | null;
  status: "DRAFT" | "PENDING" | "SENT" | "ACCEPTED" | "DECLINED" | "EXPIRED";
  sentAt: string | null;
  respondedAt: string | null;
}

interface OfferCardProps {
  applicationId: string;
  applicationStatus: string;
  candidateName: string;
  canEdit: boolean;
  /** Refetch the application after the stage changes */
  onStageChanged: () => void;
}

const STATUS_LABEL: Record<Offer["status"], { text: string; className: string }> = {
  DRAFT: { text: "Draft", className: "bg-surface text-ink-muted" },
  PENDING: { text: "Draft", className: "bg-surface text-ink-muted" },
  SENT: { text: "Sent, waiting for reply", className: "bg-amber-50 text-amber-800" },
  ACCEPTED: { text: "Accepted", className: "bg-emerald-50 text-emerald-700" },
  DECLINED: { text: "Declined", className: "bg-red-50 text-red-700" },
  EXPIRED: { text: "Expired", className: "bg-surface text-ink-muted" },
};

/** Where a new offer says the job is, until someone changes it */
const DEFAULT_OFFICE_LOCATION = "SecureMax Head Office, Riyadh, Saudi Arabia";

// The offer card appears once the candidate is moved to the Offer stage (or an offer already exists)
const OFFERABLE = ["OFFER"];

function toInputDate(value: string | null): string {
  return value ? value.slice(0, 10) : "";
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function OfferCard({ applicationId, applicationStatus, candidateName, canEdit, onStageChanged }: OfferCardProps) {
  const toast = useToast();
  const url = `/api/applications/${applicationId}/offer`;
  const { data, mutate } = useSWR<{ success: boolean; data: Offer | null }>(url);
  const offer = data?.data ?? null;

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState<"save" | "send" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    salary: "",
    currency: "SAR",
    startDate: "",
    acceptanceDeadline: "",
    workLocation: "",
    workStart: "",
    workEnd: "",
    benefitsSummary: "",
    additionalNotes: "",
  });

  // Nothing to show before the candidate is far enough along
  if (!offer && !OFFERABLE.includes(applicationStatus)) return null;

  const openForm = () => {
    // An offer saved without hours keeps them empty; a new one starts with the defaults
    const hours = offer && !offer.workingHours ? { start: "", end: "" } : splitWorkingHours(offer?.workingHours);
    setForm({
      salary: offer?.salary ? String(Number(offer.salary)) : "",
      currency: offer?.currency ?? "SAR",
      startDate: toInputDate(offer?.startDate ?? null),
      acceptanceDeadline: toInputDate(offer?.acceptanceDeadline ?? null),
      // A new offer starts at the head office, 9 to 5; both can be changed
      workLocation: offer ? offer.workLocation ?? "" : DEFAULT_OFFICE_LOCATION,
      workStart: hours.start,
      workEnd: hours.end,
      benefitsSummary: offer?.benefitsSummary ?? "",
      additionalNotes: offer?.additionalNotes ?? "",
    });
    setError(null);
    setOpen(true);
  };

  const save = async (andSend: boolean) => {
    setSaving(andSend ? "send" : "save");
    setError(null);
    try {
      const res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          salary: form.salary,
          currency: form.currency,
          startDate: form.startDate,
          acceptanceDeadline: form.acceptanceDeadline,
          workLocation: form.workLocation,
          workingHours: form.workStart && form.workEnd ? `${form.workStart}-${form.workEnd}` : "",
          benefitsSummary: form.benefitsSummary,
          additionalNotes: form.additionalNotes,
        }),
      });
      const saved = await res.json();
      if (!saved.success) throw new Error(saved.error);
      if (andSend) {
        const sendRes = await fetch(url, { method: "POST" });
        const sent = await sendRes.json();
        if (!sent.success) throw new Error(sent.error);
        toast.success(`Offer emailed to ${candidateName}`);
        onStageChanged();
      } else {
        toast.success("Offer saved");
      }
      await mutate();
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Something went wrong. Please try again.");
      await mutate();
    } finally {
      setSaving(null);
    }
  };

  const respond = async (status: "ACCEPTED" | "DECLINED") => {
    const res = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    if (json.success) {
      toast.success(status === "ACCEPTED" ? "Marked as accepted. You can now move them to Hired." : "Marked as declined.");
      mutate();
    } else {
      toast.error(json.error || "Couldn't update the offer.");
    }
  };

  const label = offer ? STATUS_LABEL[offer.status] : null;
  const field =
    "h-10 w-full rounded-lg border border-line bg-white px-3 text-[14px] text-ink focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10";

  return (
    <div className="rounded-2xl border border-line bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[14px] font-semibold text-ink">
          <FileSignature className="h-4 w-4 text-ink-muted" /> Offer
        </span>
        {label && <span className={clsx("rounded-full px-2 py-0.5 text-[12px] font-medium", label.className)}>{label.text}</span>}
      </div>

      {offer ? (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
          {offer.salary && (
            <>
              <dt className="text-ink-muted">Salary</dt>
              <dd className="text-ink">
                {offer.currency} {Number(offer.salary).toLocaleString("en-US")} a month
              </dd>
            </>
          )}
          {offer.startDate && (
            <>
              <dt className="text-ink-muted">Start</dt>
              <dd className="text-ink">{formatDate(offer.startDate)}</dd>
            </>
          )}
          {offer.workingHours && (
            <>
              <dt className="text-ink-muted">Hours</dt>
              <dd className="text-ink">{formatWorkingHours(offer.workingHours)}</dd>
            </>
          )}
          {offer.sentAt && (
            <>
              <dt className="text-ink-muted">Sent</dt>
              <dd className="text-ink">{formatDate(offer.sentAt)}</dd>
            </>
          )}
        </dl>
      ) : (
        <p className="mt-2 text-[13px] text-ink-muted">Write the offer here and email it to {candidateName} in one step.</p>
      )}

      {canEdit && (
        <div className="mt-3 flex flex-wrap gap-2">
          {offer?.status === "SENT" ? (
            <>
              <button type="button" onClick={() => respond("ACCEPTED")} className="btn btn-success btn-sm">
                Accepted
              </button>
              <button type="button" onClick={() => respond("DECLINED")} className="btn btn-secondary btn-sm">
                Declined
              </button>
              <button type="button" onClick={openForm} className="h-8 px-2 text-[13px] font-medium text-ink-muted hover:text-ink">
                Edit and resend
              </button>
            </>
          ) : offer?.status === "ACCEPTED" || offer?.status === "DECLINED" ? null : (
            <button type="button" onClick={openForm} className="btn btn-dark btn-sm">
              {offer ? "Edit and send offer" : "Make an offer"}
            </button>
          )}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="offer-title">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={() => !saving && setOpen(false)} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save(true);
            }}
            className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-modal"
          >
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h2 id="offer-title" className="text-[18px] font-semibold text-ink">
                  Offer for {candidateName}
                </h2>
                <p className="mt-1 text-[13.5px] text-ink-muted">Only fill in what you want in the email.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="text-ink-muted hover:text-ink">
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mb-5 flex items-start gap-2.5 rounded-xl bg-surface px-3.5 py-3 text-[13px] leading-relaxed text-ink-muted">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink" aria-hidden="true" />
              <span>
                <span className="font-medium text-ink">This is a first check.</span> {candidateName.split(" ")[0]} only says whether
                they&apos;d accept these terms. If they accept, you follow up with the formal offer letter to sign and the joining
                paperwork. The email and their portal say the same.
              </span>
            </p>

            <div className="grid gap-4">
              <div className="grid grid-cols-[1fr_96px] gap-2">
                <label className="flex flex-col gap-1.5 text-[13.5px] font-medium text-ink">
                  Monthly salary
                  <input inputMode="decimal" className={field} value={form.salary} onChange={(e) => setForm({ ...form, salary: e.target.value })} placeholder="25,000" />
                </label>
                <label className="flex flex-col gap-1.5 text-[13.5px] font-medium text-ink">
                  Currency
                  <input maxLength={3} className={clsx(field, "uppercase")} value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} />
                </label>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-[13.5px] font-medium text-ink">
                  Start date
                  <input type="date" className={field} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                </label>
                <label className="flex flex-col gap-1.5 text-[13.5px] font-medium text-ink">
                  Reply by
                  <input type="date" className={field} value={form.acceptanceDeadline} onChange={(e) => setForm({ ...form, acceptanceDeadline: e.target.value })} />
                </label>
              </div>
              <label className="flex flex-col gap-1.5 text-[13.5px] font-medium text-ink">
                Location
                <input className={field} value={form.workLocation} onChange={(e) => setForm({ ...form, workLocation: e.target.value })} placeholder="Riyadh office" />
              </label>
              <fieldset className="grid gap-2 sm:grid-cols-2">
                <legend className="mb-1.5 text-[13.5px] font-medium text-ink">Working hours</legend>
                <label className="flex flex-col gap-1 text-[12.5px] text-ink-muted">
                  From
                  <input type="time" className={field} value={form.workStart} onChange={(e) => setForm({ ...form, workStart: e.target.value })} />
                </label>
                <label className="flex flex-col gap-1 text-[12.5px] text-ink-muted">
                  To
                  <input type="time" className={field} value={form.workEnd} onChange={(e) => setForm({ ...form, workEnd: e.target.value })} />
                </label>
              </fieldset>
              <label className="flex flex-col gap-1.5 text-[13.5px] font-medium text-ink">
                Benefits
                <textarea rows={3} className={clsx(field, "h-auto py-2")} value={form.benefitsSummary} onChange={(e) => setForm({ ...form, benefitsSummary: e.target.value })} placeholder="Housing and transport allowance, medical insurance" />
              </label>
              <label className="flex flex-col gap-1.5 text-[13.5px] font-medium text-ink">
                Message (optional)
                <textarea rows={3} className={clsx(field, "h-auto py-2")} value={form.additionalNotes} onChange={(e) => setForm({ ...form, additionalNotes: e.target.value })} />
              </label>
            </div>

            {error && (
              <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-[13.5px] text-red-800">
                {error}
              </p>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={!!saving}
                onClick={() => save(false)}
                className="btn btn-secondary"
              >
                {saving === "save" && <Loader2 className="h-4 w-4 animate-spin" />}
                Save draft
              </button>
              <button
                type="submit"
                disabled={!!saving}
                className="btn btn-primary"
              >
                {saving === "send" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Save and email offer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
