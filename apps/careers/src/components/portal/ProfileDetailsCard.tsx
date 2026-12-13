"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";

import {
  ApplicantDetailsFields,
  type ApplicantDetailsErrors,
  type ApplicantDetailsValue,
} from "@/components/ApplicantDetailsFields";
import { linkedInHandle, validateApplicantDetails } from "@/lib/applicant-details";
import { joinPhone, splitPhone } from "@/lib/phone";

export interface ProfileDetails {
  phone?: string | null;
  location?: string | null;
  linkedinUrl?: string | null;
}

interface ProfileDetailsCardProps {
  details: ProfileDetails | undefined;
  /** Called after a save so the page can reload the profile */
  onSaved: () => Promise<unknown>;
}

interface SaveResult {
  success: boolean;
  error?: string;
}

/** How long the "Saved" tick stays up */
const SAVED_NOTICE_MS = 3000;

function toValue(details: ProfileDetails | undefined): ApplicantDetailsValue {
  return {
    ...splitPhone(details?.phone),
    location: details?.location || "",
    linkedinUrl: linkedInHandle(details?.linkedinUrl),
  };
}

/**
 * Phone, location and LinkedIn on My profile. These fill every application,
 * so a candidate types them once. The same fields and rules as the apply form.
 */
export function ProfileDetailsCard({ details, onSaved }: ProfileDetailsCardProps) {
  const [value, setValue] = useState<ApplicantDetailsValue>(() => toValue(details));
  const [errors, setErrors] = useState<ApplicantDetailsErrors>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");

  // Show what's saved once the profile arrives (or after a save reloads it)
  useEffect(() => {
    setValue(toValue(details));
  }, [details]);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), SAVED_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [saved]);

  const original = toValue(details);
  const changed =
    value.callingCode !== original.callingCode ||
    value.localNumber.trim() !== original.localNumber ||
    value.location.trim() !== original.location ||
    value.linkedinUrl.trim() !== original.linkedinUrl;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError("");
    const checked = validateApplicantDetails({
      phone: joinPhone(value.callingCode, value.localNumber),
      location: value.location,
      linkedinUrl: value.linkedinUrl,
    });
    if ("errors" in checked) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const res = await fetch("/api/portal/my-profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: checked.data.phone,
          location: checked.data.location,
          linkedinUrl: checked.data.linkedinUrl ?? "",
        }),
      });
      const result = (await res.json().catch(() => ({ success: false }))) as SaveResult;
      if (!res.ok || !result.success) throw new Error(result.error || "We couldn't save your details.");
      await onSaved();
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "We couldn't save your details.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-white p-6">
      <div className="mb-4">
        <h2 className="text-[16px] font-semibold text-ink">Your details</h2>
        <p className="mt-1 text-[13.5px] text-ink-muted">Filled in for you on every application. Change them here any time.</p>
      </div>
      <form onSubmit={save} noValidate>
        <ApplicantDetailsFields idPrefix="my-profile" value={value} onChange={setValue} errors={errors} />
        {saveError && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {saveError}
          </p>
        )}
        <div className="mt-5 flex items-center gap-3">
          <button type="submit" disabled={saving || !changed} className="btn-primary btn-sm">
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Save details
          </button>
          {saved && (
            <span role="status" className="flex items-center gap-1.5 text-[13.5px] text-green-700">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Saved
            </span>
          )}
        </div>
      </form>
    </section>
  );
}
