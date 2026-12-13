"use client";

import { clsx } from "clsx";
import { Select } from "@/components/ui/Select";
import { LINKEDIN_PREFIX, linkedInHandle } from "@/lib/applicant-details";
import { COUNTRY_CALLING_CODES } from "@/lib/phone";

export interface ApplicantDetailsValue {
  callingCode: string;
  localNumber: string;
  location: string;
  linkedinUrl: string;
}

export type ApplicantDetailsErrors = Partial<Record<"phone" | "location" | "linkedinUrl", string>>;

interface ApplicantDetailsFieldsProps {
  idPrefix: string;
  value: ApplicantDetailsValue;
  onChange: (next: ApplicantDetailsValue) => void;
  errors: ApplicantDetailsErrors;
}

const CALLING_CODE_OPTIONS = COUNTRY_CALLING_CODES.map((entry) => ({
  value: entry.code,
  label: `${entry.flag} ${entry.code}`,
}));

/**
 * Phone (with country code), current location and LinkedIn.
 * The same fields and rules as "Add candidate" in Talent.
 */
export function ApplicantDetailsFields({ idPrefix, value, onChange, errors }: ApplicantDetailsFieldsProps) {
  const set = (patch: Partial<ApplicantDetailsValue>) => onChange({ ...value, ...patch });
  const phoneId = `${idPrefix}-phone`;
  const locationId = `${idPrefix}-location`;
  const linkedinId = `${idPrefix}-linkedin`;

  return (
    <div className="grid grid-cols-1 gap-4">
      <div>
        <label htmlFor={phoneId} className="mb-1.5 flex text-sm font-medium text-ink">
          Phone <span className="ml-1 text-primary-600">*</span>
        </label>
        <div className="flex gap-2">
          <Select
            value={value.callingCode}
            onChange={(callingCode) => set({ callingCode })}
            options={CALLING_CODE_OPTIONS}
            aria-label="Country code"
            className="!h-12 w-[116px] shrink-0 !rounded-lg"
          />
          <input
            id={phoneId}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder={COUNTRY_CALLING_CODES.find((c) => c.code === value.callingCode)?.example ?? "Phone number"}
            value={value.localNumber}
            onChange={(e) => set({ localNumber: e.target.value })}
            aria-invalid={!!errors.phone}
            aria-describedby={errors.phone ? `${phoneId}-error` : undefined}
            className="input min-w-0"
          />
        </div>
        <FieldError id={`${phoneId}-error`} message={errors.phone} />
      </div>

      <div>
        <label htmlFor={locationId} className="mb-1.5 flex text-sm font-medium text-ink">
          Current location <span className="ml-1 text-primary-600">*</span>
        </label>
        <input
          id={locationId}
          type="text"
          autoComplete="address-level2"
          placeholder="Riyadh, Saudi Arabia"
          value={value.location}
          onChange={(e) => set({ location: e.target.value })}
          aria-invalid={!!errors.location}
          aria-describedby={errors.location ? `${locationId}-error` : undefined}
          className="input"
        />
        <FieldError id={`${locationId}-error`} message={errors.location} />
      </div>

      <div>
        <label htmlFor={linkedinId} className="mb-1.5 flex items-baseline justify-between text-sm font-medium text-ink">
          <span>LinkedIn</span>
          <span className="text-xs font-normal text-n-500">Optional</span>
        </label>
        {/* The link always starts with the profile address; they only type their name */}
        <div
          className={clsx(
            "flex h-12 items-center overflow-hidden rounded-lg border bg-white transition-colors focus-within:border-ink focus-within:ring-2 focus-within:ring-ink/10",
            errors.linkedinUrl ? "border-primary" : "border-line"
          )}
        >
          <span className="flex h-full shrink-0 items-center border-r border-line bg-surface px-3 text-[14px] text-ink-muted">
            {LINKEDIN_PREFIX.replace("https://", "")}
          </span>
          <input
            id={linkedinId}
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="your-name"
            value={value.linkedinUrl}
            // Pasting the whole link keeps only the name
            onChange={(e) => set({ linkedinUrl: linkedInHandle(e.target.value) })}
            aria-invalid={!!errors.linkedinUrl}
            aria-describedby={errors.linkedinUrl ? `${linkedinId}-error` : undefined}
            className="h-full min-w-0 flex-1 bg-transparent px-3 text-body text-ink outline-none placeholder:text-gray-400"
          />
        </div>
        <FieldError id={`${linkedinId}-error`} message={errors.linkedinUrl} />
      </div>
    </div>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-sm text-red-600">
      {message}
    </p>
  );
}
