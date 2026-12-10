"use client";

import { clsx } from "clsx";
import { Select } from "@/components/ui/Select";
import { LINKEDIN_PREFIX, linkedInHandle } from "@/lib/linkedin";
import { COUNTRY_CALLING_CODES } from "@/lib/phone";

const CALLING_CODE_OPTIONS = COUNTRY_CALLING_CODES.map((c) => ({ value: c.code, label: `${c.flag} ${c.code}` }));

export function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-1.5 text-[13px] text-red-700">
      {children}
    </p>
  );
}

/** Label, input and its own error, in the style of every candidate form. */
export function TextField({
  id,
  label,
  required,
  hint,
  error,
  ...inputProps
}: { id: string; label: string; required?: boolean; hint?: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between text-sm font-medium text-ink">
        <span>
          {label} {required && <span className="text-ink">*</span>}
        </span>
        {hint && <span className="text-xs font-normal text-ink-muted">{hint}</span>}
      </label>
      <input
        id={id}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={clsx("input", error && "!border-red-300")}
        {...inputProps}
      />
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}

/** Country code picker plus the local number. */
export function PhoneField({
  id,
  callingCode,
  onCallingCodeChange,
  value,
  onChange,
  error,
}: {
  id: string;
  callingCode: string;
  onCallingCodeChange: (code: string) => void;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        Phone <span className="text-ink">*</span>
      </label>
      <div className="flex gap-2">
        <Select
          aria-label="Country code"
          value={callingCode}
          onChange={onCallingCodeChange}
          options={CALLING_CODE_OPTIONS}
          className="!h-12 w-[124px] shrink-0 !rounded-lg"
        />
        <input
          id={id}
          type="tel"
          inputMode="tel"
          placeholder={COUNTRY_CALLING_CODES.find((c) => c.code === callingCode)?.example ?? "Phone number"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className={clsx("input min-w-0 flex-1", error && "!border-red-300")}
        />
      </div>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}

/** LinkedIn with the profile address fixed in front, so only the name is typed. Pasting a full link keeps the name. */
export function LinkedInField({
  id,
  value,
  onChange,
  error,
}: {
  id: string;
  value: string;
  onChange: (handle: string) => void;
  error?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between text-sm font-medium text-ink">
        <span>LinkedIn</span>
        <span className="text-xs font-normal text-ink-muted">Optional</span>
      </label>
      <div
        className={clsx(
          "flex h-12 items-center overflow-hidden rounded-lg border bg-white transition-colors focus-within:border-ink focus-within:ring-2 focus-within:ring-ink/10",
          error ? "border-red-300" : "border-line"
        )}
      >
        <span className="flex h-full shrink-0 items-center border-r border-line bg-surface px-3 text-[14px] text-ink-muted">
          {LINKEDIN_PREFIX.replace("https://", "")}
        </span>
        <input
          id={id}
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="their-name"
          value={value}
          onChange={(e) => onChange(linkedInHandle(e.target.value))}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] text-ink outline-none placeholder:text-ink-soft"
        />
      </div>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}
