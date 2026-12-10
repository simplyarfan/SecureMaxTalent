"use client";

import { useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";
import { clsx } from "clsx";

import { authInputClass, authLabelClass } from "./AuthShell";

// Shared by reset-password and set-password so the rules live in one place
export const MIN_PASSWORD_LENGTH = 8;

export const PASSWORD_RULES: { label: string; test: (value: string) => boolean }[] = [
  { label: `At least ${MIN_PASSWORD_LENGTH} characters`, test: (v) => v.length >= MIN_PASSWORD_LENGTH },
  { label: "One uppercase letter", test: (v) => /[A-Z]/.test(v) },
  { label: "One lowercase letter", test: (v) => /[a-z]/.test(v) },
  { label: "One number", test: (v) => /[0-9]/.test(v) },
];

/** Returns the first problem with the pair, or null when it is good to submit. */
export function passwordProblem(password: string, confirm: string): string | null {
  const failed = PASSWORD_RULES.find((rule) => !rule.test(password));
  if (failed) return `Password needs: ${failed.label.toLowerCase()}`;
  if (password !== confirm) return "The two passwords don't match";
  return null;
}

interface PasswordFieldsProps {
  password: string;
  confirm: string;
  onPasswordChange: (value: string) => void;
  onConfirmChange: (value: string) => void;
}

function PasswordInput({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={authLabelClass}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
          autoComplete="new-password"
          className={clsx(authInputClass, "pr-11")}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-soft transition-colors hover:text-ink"
        >
          {visible ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
        </button>
      </div>
    </div>
  );
}

export function PasswordFields({ password, confirm, onPasswordChange, onConfirmChange }: PasswordFieldsProps) {
  return (
    <div className="space-y-4">
      <PasswordInput id="new-password" label="New password" value={password} onChange={onPasswordChange} />
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5" aria-label="Password requirements">
        {PASSWORD_RULES.map((rule) => {
          const met = rule.test(password);
          return (
            <li
              key={rule.label}
              className={clsx("flex items-center gap-1.5 text-[13px] transition-colors", met ? "text-ink" : "text-ink-soft")}
            >
              <span
                className={clsx(
                  "grid h-4 w-4 shrink-0 place-items-center rounded-full transition-colors",
                  met ? "bg-ink text-white" : "border border-[#c6c6cd]"
                )}
                aria-hidden="true"
              >
                {met && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
              </span>
              {rule.label}
            </li>
          );
        })}
      </ul>
      <PasswordInput id="confirm-password" label="Confirm new password" value={confirm} onChange={onConfirmChange} />
    </div>
  );
}
