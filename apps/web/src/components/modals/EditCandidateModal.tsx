"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, Loader2, X } from "lucide-react";
import { useDialog } from "@/hooks/useDialog";
import { LinkedInField, PhoneField, TextField } from "@/components/forms/ContactFields";
import { linkedInHandle, normalizeLinkedInUrl } from "@/lib/linkedin";
import { isInternationalPhone, joinPhone, phoneHint, splitPhone } from "@/lib/phone";

export interface EditableCandidate {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  location: string | null;
  currentTitle: string | null;
  linkedinUrl: string | null;
}

interface EditCandidateModalProps {
  candidate: EditableCandidate;
  onClose: () => void;
  onSaved: () => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_LOCATION_LENGTH = 2;

type FieldKey = "fullName" | "email" | "phone" | "location" | "linkedinUrl";

/**
 * Edit a candidate's contact details. The same fields and rules as Add candidate:
 * name, email, phone with country code and location are required; title and LinkedIn are optional.
 */
export default function EditCandidateModal({ candidate, onClose, onSaved }: EditCandidateModalProps) {
  const [saving, setSaving] = useState(false);
  const dialogRef = useDialog(onClose, { preventClose: saving });
  const initialPhone = splitPhone(candidate.phone);
  const [callingCode, setCallingCode] = useState(initialPhone.callingCode);
  const [form, setForm] = useState({
    fullName: candidate.fullName,
    email: candidate.email,
    phone: initialPhone.localNumber,
    location: candidate.location ?? "",
    currentTitle: candidate.currentTitle ?? "",
    linkedinUrl: linkedInHandle(candidate.linkedinUrl),
  });
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const phone = joinPhone(callingCode, form.phone);
    const linkedinUrl = form.linkedinUrl ? normalizeLinkedInUrl(form.linkedinUrl) : null;
    const problems: Partial<Record<FieldKey, string>> = {};
    if (form.fullName.trim().length < 2) problems.fullName = "Enter their full name.";
    if (!EMAIL_PATTERN.test(form.email.trim())) problems.email = "Enter a valid email address.";
    if (!isInternationalPhone(phone)) problems.phone = phoneHint(callingCode);
    if (form.location.trim().length < MIN_LOCATION_LENGTH) problems.location = "Enter the city and country they live in.";
    if (form.linkedinUrl && !linkedinUrl) problems.linkedinUrl = "Enter their LinkedIn name, the part after linkedin.com/in/.";
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;

    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/candidates/${candidate.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          email: form.email.trim().toLowerCase(),
          phone,
          location: form.location.trim(),
          currentTitle: form.currentTitle.trim() || null,
          linkedinUrl,
        }),
      });
      const json: { success?: boolean; error?: string } = await res.json();
      if (!res.ok || json.success === false) throw new Error(json.error || "Couldn't save the changes.");
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the changes.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="edit-cand-title" className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={() => !saving && onClose()} />
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-modal">
        <div className="flex items-start justify-between gap-4 border-b border-line px-7 py-5">
          <div>
            <h2 id="edit-cand-title" className="text-[20px] font-semibold tracking-tight text-ink">
              Edit details
            </h2>
            <p className="text-[14px] text-ink-muted">Changes show everywhere {candidate.fullName.split(" ")[0]} appears.</p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Close" className="btn btn-ghost btn-icon">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={submit} noValidate className="flex flex-col gap-5 overflow-y-auto px-7 py-6">
          {error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="edit-name" label="Full name" required value={form.fullName} onChange={(e) => set("fullName", e.target.value)} autoComplete="off" error={errors.fullName} />
            <TextField id="edit-email" label="Email" required type="email" value={form.email} onChange={(e) => set("email", e.target.value)} autoComplete="off" error={errors.email} />
            <PhoneField
              id="edit-phone"
              callingCode={callingCode}
              onCallingCodeChange={(code) => {
                setCallingCode(code);
                setErrors((prev) => ({ ...prev, phone: undefined }));
              }}
              value={form.phone}
              onChange={(v) => set("phone", v)}
              error={errors.phone}
            />
            <TextField id="edit-location" label="Location" required placeholder="Riyadh, Saudi Arabia" value={form.location} onChange={(e) => set("location", e.target.value)} error={errors.location} />
            <TextField id="edit-title" label="Current title" hint="Optional" value={form.currentTitle} onChange={(e) => set("currentTitle", e.target.value)} />
            <LinkedInField id="edit-linkedin" value={form.linkedinUrl} onChange={(v) => set("linkedinUrl", v)} error={errors.linkedinUrl} />
          </div>

          <div className="flex justify-end gap-3 border-t border-line pt-5">
            <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
