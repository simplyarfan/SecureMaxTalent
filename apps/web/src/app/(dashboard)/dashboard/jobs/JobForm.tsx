"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { Check, Plus, X } from "lucide-react";

export interface JobFormValues {
  title: string;
  department: string;
  employmentType: string;
  location: string;
  salaryCurrency: string;
  salaryMin: string;
  salaryMax: string;
  description: string;
  requirements: string[];
  requiredSkills: string[];
  preferredSkills: string[];
  benefits: string[];
}

export const EMPTY_JOB: JobFormValues = {
  title: "",
  department: "",
  employmentType: "FULL_TIME",
  location: "",
  salaryCurrency: "SAR",
  salaryMin: "",
  salaryMax: "",
  description: "",
  requirements: [],
  requiredSkills: [],
  preferredSkills: [],
  benefits: [],
};

const EMPLOYMENT_TYPES = [
  { value: "FULL_TIME", label: "Full-time" },
  { value: "PART_TIME", label: "Part-time" },
  { value: "CONTRACT", label: "Contract" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "TEMPORARY", label: "Temporary" },
];

const DEPARTMENTS = [
  "Cyber Security",
  "Data",
  "Engineering",
  "Infrastructure",
  "ERP",
  "Product",
  "Design",
  "Sales",
  "Marketing",
  "Operations",
  "Finance",
  "HR",
  "Customer Support",
  "Legal",
];

/** Common benefits, ticked on or off. Anything else can still be added by hand. */
const BENEFIT_OPTIONS = [
  "Medical insurance",
  "Family medical insurance",
  "Annual bonus",
  "Housing allowance",
  "Transport allowance",
  "Annual flight tickets",
  "Paid annual leave",
  "Paid certifications",
  "Training budget",
  "Flexible hours",
  "Hybrid work",
  "End of service benefits",
];

/** Skills people often ask for, by department. Shown as quick picks. */
const SKILL_OPTIONS: Record<string, string[]> = {
  "cyber security": ["SIEM", "Incident response", "Threat hunting", "Penetration testing", "Vulnerability management", "Firewalls", "IAM", "ISO 27001", "NCA ECC", "Cloud security", "Python", "Splunk"],
  data: ["SQL", "Python", "ETL", "Data modelling", "Power BI", "Spark", "Airflow", "Azure Data Factory", "Data warehousing", "Statistics"],
  engineering: ["TypeScript", "React", "Node.js", "Java", "Python", "REST APIs", "SQL", "Git", "Docker", "CI/CD", "Testing", "System design"],
  infrastructure: ["Linux", "Windows Server", "Networking", "VMware", "Azure", "AWS", "Kubernetes", "Terraform", "Monitoring", "Backup and recovery"],
  erp: ["Oracle ERP", "SAP", "Oracle Database", "PL/SQL", "Business analysis", "Finance processes", "Supply chain", "Integration"],
  product: ["Roadmapping", "User research", "Agile", "Analytics", "Stakeholder management", "Writing specs"],
  design: ["Figma", "UX research", "Prototyping", "Design systems", "Accessibility", "Visual design"],
  sales: ["B2B sales", "Account management", "CRM", "Negotiation", "Pipeline management", "Public sector sales"],
  marketing: ["Content", "SEO", "Paid ads", "Social media", "Events", "Analytics"],
  operations: ["Project management", "Process improvement", "Vendor management", "Reporting", "Planning"],
  finance: ["Accounting", "IFRS", "Budgeting", "Financial analysis", "Excel", "ZATCA e-invoicing"],
  hr: ["Recruitment", "Onboarding", "Saudi Labour Law", "Payroll", "Employee relations", "HRIS"],
};
const GENERAL_SKILLS = ["Communication", "Arabic", "English", "Teamwork", "Problem solving", "Project management", "Microsoft 365"];

/** Quick-pick skills for a department, falling back to general ones. */
function skillOptionsFor(department: string): string[] {
  const key = department.trim().toLowerCase();
  const match = Object.keys(SKILL_OPTIONS).find((k) => key === k || key.includes(k));
  return match ? [...SKILL_OPTIONS[match], ...GENERAL_SKILLS.slice(0, 3)] : GENERAL_SKILLS;
}

const CURRENCIES = ["SAR", "AED", "USD", "EUR", "GBP"];

export type JobFormErrors = Partial<Record<keyof JobFormValues, string>>;

/** Checks what a job needs before it can go for approval or be published. Drafts skip this. */
export function validateJob(v: JobFormValues): JobFormErrors {
  const e: JobFormErrors = {};
  if (!v.title.trim()) e.title = "Give the job a title";
  if (!v.department.trim()) e.department = "Pick a department";
  if (!v.location.trim()) e.location = "Where is the job based?";
  if (v.description.trim().length < 40) e.description = "Write at least a couple of sentences about the role";
  if (v.requirements.length === 0) e.requirements = "Add at least one thing you're looking for";
  if (v.requiredSkills.length === 0) e.requiredSkills = "Add at least one must-have skill";
  const min = Number(v.salaryMin);
  const max = Number(v.salaryMax);
  if (v.salaryMin && (Number.isNaN(min) || min < 0)) e.salaryMin = "Enter a number";
  if (v.salaryMax && (Number.isNaN(max) || max < 0)) e.salaryMax = "Enter a number";
  if (v.salaryMin && v.salaryMax && min > max) e.salaryMax = "Must be more than the lowest";
  return e;
}

/** The body the jobs API expects. */
export function toJobPayload(v: JobFormValues) {
  return {
    title: v.title.trim(),
    department: v.department.trim(),
    employmentType: v.employmentType,
    location: v.location.trim(),
    salaryCurrency: v.salaryCurrency,
    salaryMin: v.salaryMin ? Number(v.salaryMin) : null,
    salaryMax: v.salaryMax ? Number(v.salaryMax) : null,
    description: v.description.trim(),
    requirements: v.requirements,
    requiredSkills: v.requiredSkills,
    preferredSkills: v.preferredSkills,
    benefits: v.benefits,
  };
}

const field =
  "h-10 w-full rounded-lg border bg-white px-3 text-[14px] text-ink placeholder:text-ink-soft focus:outline-none focus:ring-2 focus:ring-ink/10";

function fieldClass(error?: string) {
  return clsx(field, error ? "border-primary" : "border-line focus:border-ink/30");
}

interface JobFormProps {
  values: JobFormValues;
  errors: JobFormErrors;
  onChange: (next: JobFormValues) => void;
}

/** The job fields, grouped into cards. The page around it owns saving. */
export function JobForm({ values, errors, onChange }: JobFormProps) {
  const set = <K extends keyof JobFormValues>(key: K, value: JobFormValues[K]) => onChange({ ...values, [key]: value });

  return (
    <div className="flex flex-col gap-5">
      <Section step={1} title="The basics" hint="What candidates see first on the careers site.">
        <Field label="Job title" error={errors.title} htmlFor="job-title">
          <input
            id="job-title"
            value={values.title}
            onChange={(e) => set("title", e.target.value)}
            placeholder="Senior Security Analyst"
            className={fieldClass(errors.title)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Department" error={errors.department} htmlFor="job-dept">
            <input
              id="job-dept"
              list="job-departments"
              value={values.department}
              onChange={(e) => set("department", e.target.value)}
              placeholder="Pick or type one"
              className={fieldClass(errors.department)}
            />
            <datalist id="job-departments">
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </Field>
          <Field label="Location" error={errors.location} htmlFor="job-location">
            <input
              id="job-location"
              value={values.location}
              onChange={(e) => set("location", e.target.value)}
              placeholder="Riyadh, Saudi Arabia"
              className={fieldClass(errors.location)}
            />
          </Field>
        </div>
        <Field label="Type of work">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Type of work">
            {EMPLOYMENT_TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                role="radio"
                aria-checked={values.employmentType === t.value}
                onClick={() => set("employmentType", t.value)}
                className={clsx(
                  "btn h-9 rounded-[10px] text-[13.5px]",
                  values.employmentType === t.value ? "btn-dark" : "btn-secondary"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </Field>
      </Section>

      <Section step={2} title="Salary" hint="Optional. Leave it blank to keep it off the careers site.">
        <div className="grid gap-4 sm:grid-cols-[110px_1fr_1fr]">
          <Field label="Currency" htmlFor="job-currency">
            <select id="job-currency" value={values.salaryCurrency} onChange={(e) => set("salaryCurrency", e.target.value)} className={fieldClass()}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="From (per month)" error={errors.salaryMin} htmlFor="job-min">
            <input
              id="job-min"
              inputMode="numeric"
              value={values.salaryMin}
              onChange={(e) => set("salaryMin", e.target.value.replace(/[^\d]/g, ""))}
              placeholder="20000"
              className={fieldClass(errors.salaryMin)}
            />
          </Field>
          <Field label="To (per month)" error={errors.salaryMax} htmlFor="job-max">
            <input
              id="job-max"
              inputMode="numeric"
              value={values.salaryMax}
              onChange={(e) => set("salaryMax", e.target.value.replace(/[^\d]/g, ""))}
              placeholder="28000"
              className={fieldClass(errors.salaryMax)}
            />
          </Field>
        </div>
      </Section>

      <Section step={3} title="About the role" hint="A short intro, then what they'll do. A line followed by a list with dashes becomes its own section.">
        <Field label="Description" error={errors.description} htmlFor="job-desc">
          <textarea
            id="job-desc"
            rows={10}
            value={values.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder={"You'll join the team that keeps our clients safe.\n\nWhat you will do\n- Watch and respond to security alerts\n- Run regular security reviews"}
            className={clsx(fieldClass(errors.description), "h-auto py-2.5 leading-relaxed")}
          />
        </Field>
        <ListField
          label="What we're looking for"
          placeholder="5+ years in a security operations role"
          items={values.requirements}
          error={errors.requirements}
          onChange={(items) => set("requirements", items)}
          variant="list"
        />
      </Section>

      <Section step={4} title="Skills and benefits" hint="Must-have skills are used for AI matching against CVs.">
        <ChoiceField
          label="Must-have skills"
          hint="Tap to add. Suggestions follow the department."
          options={skillOptionsFor(values.department).filter((o) => !hasItem(values.preferredSkills, o))}
          placeholder="Add another skill"
          items={values.requiredSkills}
          error={errors.requiredSkills}
          onChange={(items) => set("requiredSkills", items)}
        />
        <ChoiceField
          label="Nice-to-have skills"
          options={skillOptionsFor(values.department).filter((o) => !hasItem(values.requiredSkills, o))}
          placeholder="Add another skill"
          items={values.preferredSkills}
          onChange={(items) => set("preferredSkills", items)}
        />
        <ChoiceField
          label="Benefits"
          options={BENEFIT_OPTIONS}
          placeholder="Add another benefit"
          items={values.benefits}
          onChange={(items) => set("benefits", items)}
        />
      </Section>
    </div>
  );
}

function Section({ step, title, hint, children }: { step: number; title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-[12.5px] font-semibold text-white">{step}</span>
        <div>
          <h2 className="text-[16px] font-semibold text-ink">{title}</h2>
          <p className="text-[13.5px] text-ink-muted">{hint}</p>
        </div>
      </div>
      <div className="flex flex-col gap-4 sm:pl-10">{children}</div>
    </section>
  );
}

function Field({ label, error, htmlFor, children }: { label: string; error?: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[13.5px] font-medium text-ink">
        {label}
      </label>
      {children}
      {error && (
        <p role="alert" className="text-[12.5px] text-primary">
          {error}
        </p>
      )}
    </div>
  );
}

function hasItem(items: string[], value: string): boolean {
  const v = value.trim().toLowerCase();
  return items.some((i) => i.toLowerCase() === v);
}

/**
 * A set of common options to tick on or off, plus a small box to add your own.
 * Your own additions show as ticked chips next to the presets.
 */
function ChoiceField({
  label,
  hint,
  options,
  placeholder,
  items,
  error,
  onChange,
}: {
  label: string;
  hint?: string;
  options: string[];
  placeholder: string;
  items: string[];
  error?: string;
  onChange: (items: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const custom = items.filter((i) => !hasItem(options, i));
  const toggle = (value: string) =>
    onChange(hasItem(items, value) ? items.filter((i) => i.toLowerCase() !== value.toLowerCase()) : [...items, value]);
  const add = () => {
    const value = draft.trim();
    if (value && !hasItem(items, value)) onChange([...items, value]);
    setDraft("");
  };

  return (
    <Field label={label} error={error}>
      {hint && <p className="-mt-1 text-[12.5px] text-ink-muted">{hint}</p>}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {[...options, ...custom].map((option) => {
          const on = hasItem(items, option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(option)}
              className={clsx("btn btn-sm", on ? "btn-dark" : "btn-secondary")}
            >
              {on ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />}
              {option}
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex max-w-[420px] gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          aria-label={`Add to ${label.toLowerCase()}`}
          className={fieldClass()}
        />
        <button type="button" onClick={add} disabled={!draft.trim()} className="btn btn-secondary shrink-0">
          <Plus className="h-4 w-4" aria-hidden="true" /> Add
        </button>
      </div>
    </Field>
  );
}

/** Type and press Enter to add. "chips" for short skills, "list" for sentences. */
function ListField({
  label,
  placeholder,
  items,
  error,
  onChange,
  variant = "chips",
}: {
  label: string;
  placeholder: string;
  items: string[];
  error?: string;
  onChange: (items: string[]) => void;
  variant?: "chips" | "list";
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const value = draft.trim();
    if (!value || items.some((i) => i.toLowerCase() === value.toLowerCase())) {
      setDraft("");
      return;
    }
    onChange([...items, value]);
    setDraft("");
  };
  const remove = (index: number) => onChange(items.filter((_, i) => i !== index));

  return (
    <Field label={label} error={error}>
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          aria-label={`Add to ${label.toLowerCase()}`}
          className={fieldClass(error)}
        />
        <button
          type="button"
          onClick={add}
          disabled={!draft.trim()}
          className="btn btn-secondary shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Add
        </button>
      </div>
      {items.length > 0 &&
        (variant === "chips" ? (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {items.map((item, i) => (
              <span key={item} className="inline-flex items-center gap-1 rounded-full bg-surface py-1 pl-3 pr-1.5 text-[13px] text-ink">
                {item}
                <button type="button" onClick={() => remove(i)} aria-label={`Remove ${item}`} className="grid h-5 w-5 place-items-center rounded-full hover:bg-line">
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <ul className="mt-1 divide-y divide-line rounded-xl border border-line">
            {items.map((item, i) => (
              <li key={item} className="flex items-center gap-3 px-3.5 py-2.5 text-[14px] text-ink">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                <span className="flex-1">{item}</span>
                <button type="button" onClick={() => remove(i)} aria-label={`Remove ${item}`} className="btn btn-ghost btn-sm btn-icon">
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ))}
    </Field>
  );
}

/** Bar that stays at the bottom of the screen while you scroll a long form. */
export function FormFooter({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-line bg-surface/80 px-4 py-3 backdrop-blur-xl sm:-mx-8 sm:px-8">
      <div className="flex items-center justify-between gap-3">{children}</div>
    </div>
  );
}
